// The CMS rich-text editor's schema (story 8.3 D17, D19; AD-18): Tiptap
// configured so its JSON is exactly the stored canonical form of
// `richTextSchema` (packages/contracts/src/rich-text.ts), so loading a doc
// and reading it back is an identity, and anything the Owner can type,
// paste or drop stays inside the contract:
//
// - only the AD-18 nodes and marks, H2/H3 only, no hard break;
// - `codeBlock` and `orderedList` carry no attrs, `link` only its `href`;
// - a list item is a paragraph then paragraphs or lists, and lists nest at
//   most two levels (a transaction that would go deeper is refused);
// - pasted HTML loses scripts, styles, media and handlers before it is
//   parsed (sanitizePastedHtml);
// - pasted or dropped text loses the characters the contract forbids, a
//   link survives only with an allowed href (R9), and everything else the
//   schema has no place for (underline, tables, images, HTML) is dropped by
//   ProseMirror's schema-driven parser;
// - Tab and Shift+Tab always leave the field (EXPERIENCE.md Field): lists
//   nest with Mod-] and Mod-[ or the toolbar.
//
// No React here, so the schema is testable in Node (rich-text-extensions.test.ts).
import {
  FORBIDDEN_CODE_POINT_RANGES,
  isAllowedLinkHref,
  RICH_TEXT_LIMITS,
} from "@portfolio/contracts";
import { Extension, type AnyExtension } from "@tiptap/core";
import Bold from "@tiptap/extension-bold";
import Code from "@tiptap/extension-code";
import CodeBlock from "@tiptap/extension-code-block";
import Document from "@tiptap/extension-document";
import Heading from "@tiptap/extension-heading";
import Italic from "@tiptap/extension-italic";
import Link from "@tiptap/extension-link";
import {
  BulletList,
  ListItem,
  ListKeymap,
  OrderedList,
} from "@tiptap/extension-list";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import { UndoRedo } from "@tiptap/extensions";
import {
  Fragment,
  Slice,
  type Node as PmNode,
  type Schema,
} from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";

const LIST_TYPES = new Set(["bulletList", "orderedList"]);

/** How deeply lists nest in `node` (0: no list). */
export function listDepth(node: PmNode): number {
  let deepest = 0;
  node.forEach((child) => {
    const own = LIST_TYPES.has(child.type.name) ? 1 : 0;
    deepest = Math.max(deepest, own + listDepth(child));
  });
  return deepest;
}

const isForbidden = (codePoint: number, allowLineFeed: boolean) =>
  !(allowLineFeed && codePoint === 0x0a) &&
  FORBIDDEN_CODE_POINT_RANGES.some(
    ([first, last]) => codePoint >= first && codePoint <= last,
  );

/**
 * `text` without the code points the contract forbids (LF kept only in a
 * code block; a CR LF or lone CR there becomes one LF), and with lone
 * surrogates dropped. Only for pasted and dropped text: typed text is never
 * rewritten, and Save validation reports what remains.
 */
export function stripForbidden(text: string, inCode: boolean): string {
  const normalized = inCode ? text.replace(/\r\n?/g, "\n") : text;
  let out = "";
  for (const character of normalized) {
    const codePoint = character.codePointAt(0)!;
    const lone = codePoint >= 0xd800 && codePoint <= 0xdfff;
    if (!lone && !isForbidden(codePoint, inCode)) out += character;
  }
  return out;
}

/** Whole elements whose content never belongs in rich text. */
const DROPPED_BLOCKS =
  /<(script|style|template|iframe|object|embed|noscript|svg|math|head|title)\b[\s\S]*?<\/\1\s*>/gi;
/** Any left-over opening or closing tag of those, and media or document tags. */
const DROPPED_TAGS =
  /<\/?(?:script|style|template|iframe|object|embed|noscript|svg|math|head|title|img|image|picture|source|video|audio|track|link|meta|base|input|form|button)\b[^>]*>/gi;
/** Event handlers, inline styles and resource attributes, quoted or not. */
const DROPPED_ATTRIBUTES =
  /([\s/"'])(?:on[a-z0-9_-]*|style|src|srcset|background|formaction|action|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi;

/**
 * Pasted HTML without scripts, styles, media, event handlers or inline
 * styles, before ProseMirror parses it. ProseMirror parses in a detached
 * document under the page's CSP, which already refuses inline handlers and
 * styles; this keeps a paste from Word or a web page from raising those
 * refusals (and loading nothing). The schema then keeps only AD-18 nodes,
 * marks and allowed links. Defence in depth, not the security boundary:
 * the CSP and the contract are.
 */
export function sanitizePastedHtml(html: string): string {
  let previous: string;
  let out = html;
  do {
    previous = out;
    out = out
      .replace(DROPPED_BLOCKS, "")
      .replace(DROPPED_TAGS, "")
      .replace(DROPPED_ATTRIBUTES, "$1");
  } while (out !== previous);
  return out;
}

function cleanFragment(
  fragment: Fragment,
  schema: Schema,
  inCode: boolean,
): Fragment {
  const nodes: PmNode[] = [];
  fragment.forEach((node) => {
    if (node.isText) {
      const text = stripForbidden(node.text ?? "", inCode);
      if (text !== "") nodes.push(schema.text(text, node.marks));
    } else {
      const code = node.type.spec.code === true;
      nodes.push(node.copy(cleanFragment(node.content, schema, code)));
    }
  });
  return Fragment.fromArray(nodes);
}

/**
 * Positions of line breaks (CR or LF) in text outside code blocks. They
 * reach a paragraph through commands that keep a code block's text while
 * changing its type (clear formatting, a list toggle's fallback) or a paste
 * or drop of code text into a paragraph. Each becomes one space, as
 * ProseMirror's own `setBlockType` does (R6).
 */
export function strayLineBreaks(doc: PmNode): { from: number; to: number }[] {
  const found: { from: number; to: number }[] = [];
  doc.descendants((node, pos, parent) => {
    if (!node.isText || parent?.type.spec.code === true) return;
    for (const match of (node.text ?? "").matchAll(/\r\n?|\n/g)) {
      found.push({
        from: pos + match.index,
        to: pos + match.index + match[0].length,
      });
    }
  });
  return found;
}

/** The list depth limit, the line-break guard and the paste and drop clean-up. */
const CanonicalGuard = Extension.create({
  name: "canonicalGuard",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("canonicalGuard"),
        filterTransaction: (transaction) =>
          !transaction.docChanged ||
          listDepth(transaction.doc) <= RICH_TEXT_LIMITS.maxListDepth,
        appendTransaction: (transactions, _old, state) => {
          if (!transactions.some((each) => each.docChanged)) return null;
          const breaks = strayLineBreaks(state.doc);
          if (breaks.length === 0) return null;
          const tr = state.tr;
          // From the end, so earlier positions stay valid.
          for (const { from, to } of breaks.reverse()) {
            tr.insertText(" ", from, to);
          }
          return tr;
        },
        props: {
          transformPastedHTML: (html) => sanitizePastedHtml(html),
          transformPasted: (slice, view) => {
            const $from = view.state.selection.$from;
            const inCode = $from.parent.type.spec.code === true;
            return new Slice(
              cleanFragment(slice.content, view.state.schema, inCode),
              slice.openStart,
              slice.openEnd,
            );
          },
        },
      }),
    ];
  },
});

/** The list item: no Tab binding; Mod-] and Mod-[ nest and un-nest. */
const CmsListItem = ListItem.extend({
  content: "paragraph (paragraph | bulletList | orderedList)*",
  addKeyboardShortcuts() {
    return {
      Enter: () => this.editor.commands.splitListItem(this.name),
      "Mod-]": () => this.editor.commands.sinkListItem(this.name),
      "Mod-[": () => this.editor.commands.liftListItem(this.name),
    };
  },
});

/** ListKeymap's Backspace and Delete handling, without its Tab. */
const CmsListKeymap = ListKeymap.extend({
  addKeyboardShortcuts() {
    const shortcuts = { ...this.parent?.() };
    delete shortcuts.Tab;
    return shortcuts;
  },
});

/** Shift+Enter starts a new block as Enter does (there is no hard break). */
const NoHardBreak = Extension.create({
  name: "noHardBreak",
  addKeyboardShortcuts() {
    return {
      "Shift-Enter": ({ editor }) =>
        editor.commands.first(({ commands }) => [
          () => commands.newlineInCode(),
          () => commands.splitListItem("listItem"),
          () => commands.splitBlock(),
        ]),
    };
  },
});

/** Every extension of the CMS rich-text editor, in schema order. */
export function richTextExtensions(): AnyExtension[] {
  return [
    Document,
    Paragraph,
    Text,
    Heading.configure({ levels: [2, 3] }),
    Bold,
    Italic,
    Code,
    CodeBlock.extend({
      addAttributes: () => ({}),
    }).configure({ enableTabIndentation: false, HTMLAttributes: {} }),
    Link.extend({
      addAttributes: () => ({
        href: {
          default: null,
          parseHTML: (element) => element.getAttribute("href"),
        },
      }),
    }).configure({
      openOnClick: false,
      enableClickSelection: false,
      autolink: false,
      linkOnPaste: true,
      defaultProtocol: "https",
      protocols: [],
      isAllowedUri: (url) => isAllowedLinkHref(url),
      shouldAutoLink: () => false,
      HTMLAttributes: { rel: "noopener noreferrer nofollow", target: null },
    }),
    BulletList,
    OrderedList.extend({ addAttributes: () => ({}) }),
    CmsListItem,
    CmsListKeymap,
    NoHardBreak,
    UndoRedo,
    CanonicalGuard,
  ];
}
