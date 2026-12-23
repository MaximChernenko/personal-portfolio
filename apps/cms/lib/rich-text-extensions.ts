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
//   parsed (sanitizePastedHtml); preformatted HTML (an IDE's
//   `white-space: pre` lines) first becomes one code block with its
//   indentation and blank lines (preformattedToCodeBlock);
// - Code block over several selected paragraphs or subheadings makes one
//   code block, a line per block (codeBlockFromLines), not one per line;
// - pasted or dropped text loses the characters the contract forbids, a
//   link survives only with an allowed href (R9), and everything else the
//   schema has no place for (underline, tables, images, HTML) is dropped by
//   ProseMirror's schema-driven parser;
// - Tab and Shift+Tab always leave the field (EXPERIENCE.md Field): lists
//   nest with Mod-] and Mod-[ or the toolbar. From a selected image Tab
//   goes to its alignment buttons first (RichTextEditor);
// - an image (story 15.1) is a block of the doc itself that names an asset.
//   It comes from the image dialog only: a pasted `<img>`, file or address
//   never becomes one. Cut and paste within the editors moves it, as markup
//   that holds its attrs and no address. Its width and side are attrs too,
//   null for the defaults, which the stored form leaves out
//   (`storedRichText`).
//
// No React here, so the schema is testable in Node (rich-text-extensions.test.ts).
import {
  FORBIDDEN_CODE_POINT_RANGES,
  IMAGE_WIDTH,
  isAllowedLinkHref,
  type Locale,
  RICH_TEXT_LIMITS,
  type RichText,
  type RichTextImage,
  richTextSchema,
} from "@portfolio/contracts";
import {
  Extension,
  Node as TiptapNode,
  type AnyExtension,
  type NodeViewRenderer,
} from "@tiptap/core";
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
import { closeHistory } from "@tiptap/pm/history";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@tiptap/pm/state";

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

/** Block elements that end a line in preformatted HTML. */
const LINE_BLOCKS = new Set(["div", "p", "li", "tr", "pre"]);
const PREFORMATTED = /white-space\s*:\s*(?:pre|pre-wrap|break-spaces)\b/i;

/**
 * The text of a run of preformatted nodes: one line per block, `<br>` a
 * break.
 */
function preformattedText(run: readonly Node[]): string {
  let out = "";
  const walk = (node: Node) => {
    if (node.nodeType === node.TEXT_NODE) {
      out += node.textContent ?? "";
    } else if (node.nodeType === node.ELEMENT_NODE) {
      const tag = (node as Element).tagName.toLowerCase();
      if (tag === "br") {
        out += "\n";
      } else if (LINE_BLOCKS.has(tag)) {
        if (out !== "" && !out.endsWith("\n")) out += "\n";
        node.childNodes.forEach(walk);
        if (!out.endsWith("\n")) out += "\n";
      } else {
        node.childNodes.forEach(walk);
      }
    }
  };
  run.forEach(walk);
  return out.replace(/\n$/, "");
}

/** Markup between two siblings that does not separate them: blank text, comments. */
const isGap = (node: Node) =>
  node.nodeType === node.COMMENT_NODE ||
  (node.nodeType === node.TEXT_NODE && /^\s*$/.test(node.textContent ?? ""));

/** Whether `next` follows `previous` as a sibling with only gaps between. */
function adjacent(previous: Element, next: Element): boolean {
  for (let node = previous.nextSibling; node; node = node.nextSibling) {
    if (node === next) return true;
    if (!isGap(node)) return false;
  }
  return false;
}

/**
 * Pasted HTML whose elements declare `white-space: pre` (code copied from
 * an IDE, which draws each line as a block and an empty line as `<br>`),
 * with each run of adjacent outermost such elements turned into one
 * `<pre>`: ProseMirror then parses it as one code block keeping the
 * indentation, the line breaks and the blank lines, instead of paragraphs
 * with collapsed spaces once the inline styles are stripped.
 *
 * A run, not each element: a browser that copies a rendered selection
 * writes the computed style onto every line it serializes, so the IDE's
 * one `white-space: pre` wrapper arrives as a `white-space: pre` `<div>`
 * per line and a `<br>` per blank line, siblings with no wrapper
 * (Chromium and WebKit, refinement 2026-12-19). Each became its own code
 * block. A real `<pre>`, or any other content between two runs, still
 * separates them, so intentionally separate code blocks stay separate.
 * Parsed in an inert document (no script runs, no style applies, nothing
 * loads); without `DOMParser` (in Node) the HTML is returned as it is.
 */
export function preformattedToCodeBlock(html: string): string {
  if (typeof DOMParser === "undefined" || !PREFORMATTED.test(html)) {
    return html;
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const preformatted = (element: Element) =>
    element.tagName.toLowerCase() === "pre" ||
    PREFORMATTED.test(element.getAttribute("style") ?? "");
  // The outermost preformatted elements that are not already a <pre>, in
  // document order.
  const blocks = [...doc.body.querySelectorAll("[style]")].filter((element) => {
    if (!preformatted(element) || element.tagName.toLowerCase() === "pre") {
      return false;
    }
    for (let up = element.parentElement; up; up = up.parentElement) {
      if (preformatted(up)) return false;
    }
    return true;
  });
  const runs: Element[][] = [];
  for (const element of blocks) {
    const run = runs.at(-1);
    if (run !== undefined && adjacent(run.at(-1)!, element)) run.push(element);
    else runs.push([element]);
  }
  for (const run of runs) {
    // A stray preformatted line break alone is not code.
    if (run.every((element) => element.tagName.toLowerCase() === "br")) {
      continue;
    }
    const pre = doc.createElement("pre");
    pre.textContent = preformattedText(run);
    run[0]!.before(pre);
    for (const element of run) element.remove();
  }
  return doc.body.innerHTML;
}

/**
 * Code block over a selection spanning several top-level paragraphs or
 * subheadings: the range and the text of one code block, a line per block
 * (an empty paragraph is a blank line). `null` for any other selection,
 * which the default command handles (one block, or into lists).
 */
export function codeBlockFromLines(
  state: EditorState,
): { from: number; to: number; text: string } | null {
  const { from, to } = state.selection;
  // The top-level blocks the selection touches (any selection kind,
  // select-all included).
  const blocks: { node: PmNode; offset: number }[] = [];
  state.doc.forEach((node, offset) => {
    if (offset < to && offset + node.nodeSize > from) {
      blocks.push({ node, offset });
    }
  });
  if (blocks.length < 2) return null;
  if (
    blocks.some(
      ({ node }) =>
        node.type.name !== "paragraph" && node.type.name !== "heading",
    )
  ) {
    return null;
  }
  const last = blocks.at(-1)!;
  return {
    from: blocks[0]!.offset,
    to: last.offset + last.node.nodeSize,
    text: blocks.map(({ node }) => node.textContent).join("\n"),
  };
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
          transformPastedHTML: (html) =>
            sanitizePastedHtml(preformattedToCodeBlock(html)),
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

/** One placement's settings: the image node's attrs (R10). */
export type ImageAttrs = RichTextImage["attrs"];

/** The settings when the contract allows them, or the message why not. */
export function checkImageAttrs(attrs: ImageAttrs): string | null {
  const parsed = richTextSchema.safeParse({
    type: "doc",
    content: [{ type: "image", attrs }],
  });
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? "");
}

/** A placement's side of the column; left is the default, never stored. */
export type ImageAlign = "left" | "center" | "right";

/** An image node's settings in the stored form, without the defaults. */
export function imageAttrs(node: { readonly attrs: object }): ImageAttrs {
  const { width, align, ...attrs } = node.attrs as ImageAttrs & {
    readonly width?: number | null;
    readonly align?: ImageAttrs["align"] | null;
  };
  return {
    ...attrs,
    ...(width == null ? {} : { width }),
    ...(align == null ? {} : { align }),
  };
}

/** The editor's JSON as the contract stores it. */
export function storedRichText(json: unknown): RichText {
  const doc = json as RichText;
  return {
    ...doc,
    content: doc.content.map((block) =>
      block.type === "image" ? { ...block, attrs: imageAttrs(block) } : block,
    ),
  };
}

/**
 * The stored width for an image drawn `pixels` wide in a column: the nearest
 * step, or `undefined`, the default, from the point where it fills the column
 * or reaches its own size, since it is never drawn larger.
 */
export function widthFromPixels(
  pixels: number,
  column: number,
  natural: number,
): number | undefined {
  if (pixels >= Math.min(column, natural)) return undefined;
  const { min, max, step } = IMAGE_WIDTH;
  const share = Math.round((pixels / column) * (max / step)) * step;
  // Rounded up to where the image is at its own size again: the default.
  if (share >= max || (share / max) * column >= natural) return undefined;
  return Math.max(min, share);
}

/** The attribute that marks an image in the editor's own clipboard. */
const IMAGE_MARKUP = "data-media-asset";

/** The attrs of the editor's own image markup, or `false` for anything else. */
function parsedImageAttrs(element: HTMLElement): ImageAttrs | false {
  const attrs: ImageAttrs = {
    assetId: element.getAttribute(IMAGE_MARKUP) ?? "",
    alt: element.getAttribute("data-alt") ?? "",
    decorative: element.getAttribute("data-decorative") === "true",
    illustrative: element.getAttribute("data-illustrative") === "true",
    ...(element.hasAttribute("data-width") && {
      width: Number(element.getAttribute("data-width")),
    }),
    ...(element.hasAttribute("data-align") && {
      align: element.getAttribute("data-align") as ImageAttrs["align"],
    }),
  };
  return checkImageAttrs(attrs) === null && attrs;
}

/** What draws an image, and the Locale of its Illustrative label. */
export interface ImageOptions {
  readonly view: NodeViewRenderer | null;
  readonly locale: Locale;
}

/**
 * The image node: a selectable block without content. `renderHTML` is what
 * the clipboard gets; the editor draws it with its node view.
 */
const CmsImage = TiptapNode.create<ImageOptions>({
  name: "image",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addOptions: () => ({ view: null, locale: "en" }),
  addAttributes: () => ({
    assetId: { default: "" },
    alt: { default: "" },
    decorative: { default: false },
    illustrative: { default: false },
    width: { default: null },
    align: { default: null },
  }),
  parseHTML: () => [
    { tag: `figure[${IMAGE_MARKUP}]`, getAttrs: parsedImageAttrs },
  ],
  renderHTML: ({ node }) => {
    const { assetId, alt, decorative, illustrative, width, align } =
      imageAttrs(node);
    return [
      "figure",
      {
        [IMAGE_MARKUP]: assetId,
        "data-alt": alt,
        "data-decorative": String(decorative),
        "data-illustrative": String(illustrative),
        ...(width !== undefined && { "data-width": String(width) }),
        ...(align !== undefined && { "data-align": align }),
      },
    ];
  },
  addNodeView() {
    return this.options.view;
  },
});

/**
 * Adds an image below the block that holds the end of the selection (below
 * the whole list, for a list), or in place of an empty paragraph. The caret
 * goes to the text after it, which is made when there is none, so the Owner
 * types on and never over the image.
 */
export function insertImage(
  state: EditorState,
  attrs: ImageAttrs,
): Transaction {
  const { schema, selection, doc } = state;
  const { $to } = selection;
  const image = schema.nodes.image!.create(attrs);
  const block = $to.depth === 0 ? null : $to.node(1);
  const after = block === null ? selection.to : $to.after(1);
  const from =
    block?.type.name === "paragraph" && block.content.size === 0
      ? after - block.nodeSize
      : after;
  const next = doc.nodeAt(after);
  const nodes =
    next === null || next.type.name === "image"
      ? [image, schema.nodes.paragraph!.create()]
      : [image];
  const tr = state.tr.replaceWith(from, after, nodes);
  return tr
    .setSelection(Selection.near(tr.doc.resolve(from + image.nodeSize)))
    .scrollIntoView();
}

/**
 * Gives the image at `pos` other settings and leaves it selected, or, for a
 * finger, leaves the selection alone. One undo step of its own, whatever was
 * typed just before.
 */
export function setImage(
  state: EditorState,
  pos: number,
  attrs: ImageAttrs,
  { select = true }: { readonly select?: boolean } = {},
): Transaction {
  const tr = closeHistory(state.tr).setNodeMarkup(pos, null, attrs);
  return select ? tr.setSelection(NodeSelection.create(tr.doc, pos)) : tr;
}

/** What a caller may add to the schema: how an image is drawn. */
export interface RichTextExtensionOptions {
  readonly imageView?: NodeViewRenderer;
  /** The field's language. */
  readonly locale?: Locale;
}

/** Every extension of the CMS rich-text editor, in schema order. */
export function richTextExtensions({
  imageView,
  locale = "en",
}: RichTextExtensionOptions = {}): AnyExtension[] {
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
      addCommands() {
        const parent = this.parent?.();
        return {
          ...parent,
          // Several paragraphs become one code block (codeBlockFromLines).
          toggleCodeBlock: (attributes) => (props) => {
            const lines = codeBlockFromLines(props.state);
            if (lines === null) {
              return parent?.toggleCodeBlock?.(attributes)(props) ?? false;
            }
            if (props.dispatch) {
              const { schema } = props.state;
              const node = schema.nodes.codeBlock!.create(
                null,
                lines.text === "" ? null : schema.text(lines.text),
              );
              props.tr.replaceWith(lines.from, lines.to, node);
              props.tr.setSelection(
                TextSelection.create(
                  props.tr.doc,
                  lines.from + 1,
                  lines.from + 1 + lines.text.length,
                ),
              );
            }
            return true;
          },
        };
      },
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
    CmsImage.configure({ view: imageView ?? null, locale }),
    CmsListItem,
    CmsListKeymap,
    NoHardBreak,
    UndoRedo,
    CanonicalGuard,
  ];
}
