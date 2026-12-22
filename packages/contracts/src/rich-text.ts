import { z } from "zod";
import { mediaAssetIdSchema } from "./media-asset-id.js";
import {
  codePointLength,
  hasVisibleText,
  safeTextSchema,
  trimmedText,
} from "./text.js";

/*
 * The rich-text contract (AD-18): a ProseMirror-like `doc` tree in one
 * canonical form, so a stored doc and the CMS editor's JSON coincide and a
 * conversion is an identity behind this gate. SP-F4a (R1–R6, 2026-11-12)
 * fixed the paragraph/text subset; story 8.3 D17 (2026-12-15) adds AD-18's
 * subheadings, emphasis, inline code, lists, links and code blocks:
 *
 * - R1 a doc has at least one block;
 * - R2 adjacent text nodes have different marks (equal ones are one node),
 *   and a code block has at most one text node;
 * - R3 an empty paragraph, subheading or code block has no `content`;
 * - R4 text is non-empty, has no U+0000 and is well-formed UTF-16;
 * - R5 strict objects: only the nodes, marks and attrs below, no unknown keys;
 *   a text node without marks has no `marks` key;
 * - R6 no CR or LF in text, except LF inside a code block;
 * - R7 marks are unique, ordered link, bold, italic, code, and inline code
 *   carries no other mark;
 * - R8 lists nest at most two levels, and a list item starts with a
 *   paragraph followed by paragraphs or (on the first level) lists;
 * - R9 a link's href is an `https://` URL with a host and no credentials or a
 *   `mailto:` address, with no whitespace;
 * - R10 an image is a block of the doc itself, never inside a list. It names
 *   its asset by id, never by a URL, and carries this placement's own alt
 *   text, its meaningful or decorative choice and its Illustrative label
 *   (story 15.1). A decorative image has no alt text and is never
 *   Illustrative. A meaningful one may be saved without alt text; Publish
 *   refuses it. Its optional `width` is its share of the content column in
 *   percent, and its optional `align` its side of that column. Each has one
 *   stored form: the defaults, the whole column and the left side, are left
 *   out. An image is never drawn larger than it is, whatever its `width`.
 *
 * Blocks: `paragraph`, `heading` (`attrs.level` 2 or 3: levels relative to a
 * document titled by an h1; a renderer offsets them below the heading the
 * doc renders under), `bulletList`, `orderedList` (always numbered from 1),
 * `codeBlock`, `image`. Marks: `link` (`attrs.href`), `bold`, `italic`, `code`.
 *
 * R4 and R6 are part of the shared text-safety rule in `text.ts`. Invalid input
 * is rejected, never repaired, stripped or normalized. No editor library is
 * imported here: the stored shape stays editor-independent.
 */

/** Limits for one rich-text value (one field in one locale). */
export const RICH_TEXT_LIMITS = {
  /** Blocks (paragraphs, subheadings, code blocks, images, also in lists). */
  maxBlocks: 200,
  /** Code points, summed over every text node of the doc. */
  maxCharacters: 20_000,
  /** List levels: a list inside a list item, and no deeper. */
  maxListDepth: 2,
  /** Code points in one link href. */
  maxLinkLength: 2_048,
  /** Code points in one image's alt text. */
  maxAltLength: 500,
} as const;

/**
 * An image's display width (R10), in percent of the content column: from
 * `min` to `max` in steps of `step`. `max` is the default and never stored.
 * Steps, because a page's CSP allows no inline style: each has its own rule
 * (public-ui, `_image-placement.scss`).
 */
export const IMAGE_WIDTH = { min: 10, max: 100, step: 5 } as const;

/** The link schemes a stored href may use (R9). */
export const RICH_TEXT_LINK_SCHEMES = ["https:", "mailto:"] as const;

/**
 * `true` when `href` is a link R9 allows: `https://` with a host and no
 * credentials, or `mailto:` with an address; no whitespace or control
 * characters, at most `maxLinkLength` code points. Renderers recheck every
 * href with this before it becomes an `href` attribute.
 */
export function isAllowedLinkHref(href: unknown): href is string {
  if (typeof href !== "string" || href === "" || !href.isWellFormed()) {
    return false;
  }
  if (codePointLength(href) > RICH_TEXT_LIMITS.maxLinkLength) return false;
  // Whitespace, controls, separators, bidi embeddings and overrides
  // (U+202A–202E), BOM, tag characters. Isolates and marks stay allowed, as
  // in every stored string; the scheme and host rules keep them harmless.
  if (
    /[\s\p{Cc}\u2028\u2029\u202a-\u202e\ufeff\u{e0000}-\u{e007f}]/u.test(href)
  )
    return false;
  const lower = href.toLowerCase();
  if (lower.startsWith("mailto:")) return href.length > "mailto:".length;
  if (!lower.startsWith("https://")) return false;
  // A backslash reads as "/" in a browser's URL parser: never allowed.
  if (href.includes("\\")) return false;
  // The authority, up to the path, query or fragment: a host with an
  // optional port, and no credentials ("user@" can disguise the real host).
  const authority = /^[^/?#]*/u.exec(href.slice("https://".length))![0];
  const host =
    /^(?:\[[0-9a-f:.]+\]|[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?(?:\.[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?)*\.?)(?::[0-9]{1,5})?$/iu;
  if (!host.test(authority)) return false;
  const port = /:([0-9]{1,5})$/.exec(authority);
  return port === null || Number(port[1]) <= 65_535;
}

const linkHrefSchema = z
  .string()
  .refine(
    isAllowedLinkHref,
    "R9: a link is an https:// URL or a mailto: address.",
  );

/** The mark order (R7), as ProseMirror ranks them in the editor's schema. */
export const RICH_TEXT_MARK_ORDER = ["link", "bold", "italic", "code"] as const;

export type RichTextMarkType = (typeof RICH_TEXT_MARK_ORDER)[number];

const linkMarkSchema = z.strictObject({
  type: z.literal("link"),
  attrs: z.strictObject({ href: linkHrefSchema }),
});
const boldMarkSchema = z.strictObject({ type: z.literal("bold") });
const italicMarkSchema = z.strictObject({ type: z.literal("italic") });
const codeMarkSchema = z.strictObject({ type: z.literal("code") });

const markSchema = z.discriminatedUnion("type", [
  linkMarkSchema,
  boldMarkSchema,
  italicMarkSchema,
  codeMarkSchema,
]);

const marksSchema = z
  .array(markSchema)
  .min(1, "R5: a text node without marks has no marks key.")
  .superRefine((marks, ctx) => {
    const ranks = marks.map((mark) => RICH_TEXT_MARK_ORDER.indexOf(mark.type));
    if (ranks.some((rank, index) => index > 0 && rank <= ranks[index - 1]!)) {
      ctx.addIssue({
        code: "custom",
        message: "R7: marks are unique and ordered link, bold, italic, code.",
      });
    }
    if (marks.length > 1 && marks.some((mark) => mark.type === "code")) {
      ctx.addIssue({
        code: "custom",
        message: "R7: inline code carries no other mark.",
      });
    }
  });

const textNodeSchema = z.strictObject({
  type: z.literal("text"),
  text: safeTextSchema(1, RICH_TEXT_LIMITS.maxCharacters),
  marks: marksSchema.optional(),
});

/** The marks of a text node as one comparable key. */
const markKey = (node: { marks?: readonly unknown[] }) =>
  JSON.stringify(node.marks ?? []);

const inlineContentSchema = z
  .array(textNodeSchema)
  .min(1, "R3: an empty block has no content key.")
  .superRefine((nodes, ctx) => {
    nodes.forEach((node, index) => {
      if (index > 0 && markKey(node) === markKey(nodes[index - 1]!)) {
        ctx.addIssue({
          code: "custom",
          path: [index],
          message: "R2: adjacent text nodes have different marks.",
        });
      }
    });
  });

const paragraphSchema = z.strictObject({
  type: z.literal("paragraph"),
  content: inlineContentSchema.optional(),
});

const headingSchema = z.strictObject({
  type: z.literal("heading"),
  attrs: z.strictObject({ level: z.union([z.literal(2), z.literal(3)]) }),
  content: inlineContentSchema.optional(),
});

const codeTextSchema = z.strictObject({
  type: z.literal("text"),
  text: safeTextSchema(1, RICH_TEXT_LIMITS.maxCharacters, {
    allowLineFeed: true,
  }),
});

const codeBlockSchema = z.strictObject({
  type: z.literal("codeBlock"),
  content: z
    .array(codeTextSchema)
    .min(1, "R3: an empty code block has no content key.")
    .max(1, "R2: a code block has at most one text node.")
    .optional(),
});

/** A second-level list item: paragraphs only (R8). */
const nestedListItemSchema = z.strictObject({
  type: z.literal("listItem"),
  content: z.tuple([paragraphSchema], paragraphSchema),
});

const nestedListContent = z.array(nestedListItemSchema).min(1);

const nestedBulletListSchema = z.strictObject({
  type: z.literal("bulletList"),
  content: nestedListContent,
});

const nestedOrderedListSchema = z.strictObject({
  type: z.literal("orderedList"),
  content: nestedListContent,
});

const listItemSchema = z.strictObject({
  type: z.literal("listItem"),
  content: z.tuple(
    [paragraphSchema],
    z.discriminatedUnion("type", [
      paragraphSchema,
      nestedBulletListSchema,
      nestedOrderedListSchema,
    ]),
  ),
});

const listContent = z.array(listItemSchema).min(1);

const bulletListSchema = z.strictObject({
  type: z.literal("bulletList"),
  content: listContent,
});

const orderedListSchema = z.strictObject({
  type: z.literal("orderedList"),
  content: listContent,
});

const altTextSchema = trimmedText(RICH_TEXT_LIMITS.maxAltLength, "Alt text");

/** One placement of an image (R10). */
const imageSchema = z.strictObject({
  type: z.literal("image"),
  attrs: z
    .strictObject({
      assetId: mediaAssetIdSchema,
      alt: z.string().superRefine((alt, ctx) => {
        if (alt === "") return;
        const parsed = altTextSchema.safeParse(alt);
        for (const { message } of parsed.error?.issues ?? []) {
          ctx.addIssue({ code: "custom", message });
        }
      }),
      decorative: z.boolean(),
      illustrative: z.boolean(),
      width: z
        .int()
        .min(IMAGE_WIDTH.min)
        .lt(IMAGE_WIDTH.max)
        .multipleOf(IMAGE_WIDTH.step)
        .optional(),
      align: z.enum(["center", "right"]).optional(),
    })
    .superRefine(({ alt, decorative, illustrative }, ctx) => {
      if (decorative && alt !== "") {
        ctx.addIssue({
          code: "custom",
          path: ["alt"],
          message: "R10: a decorative image has no alt text.",
        });
      }
      if (decorative && illustrative) {
        ctx.addIssue({
          code: "custom",
          path: ["illustrative"],
          message: "R10: a decorative image is not Illustrative.",
        });
      }
    }),
});

const blockSchema = z.discriminatedUnion("type", [
  paragraphSchema,
  headingSchema,
  bulletListSchema,
  orderedListSchema,
  codeBlockSchema,
  imageSchema,
]);

/** The `content` array of a node-like value, or none. */
const children = (node: unknown): readonly unknown[] => {
  const content = (node as { content?: unknown } | null)?.content;
  return Array.isArray(content) ? content : [];
};

const typeOf = (node: unknown) => (node as { type?: unknown } | null)?.type;

/**
 * Every block that is not a list or a list item (paragraph, subheading, code
 * block, image) under `nodes`, in order. Defensive: the doc-level checks also
 * see input whose shape has already failed, so nothing here assumes a valid
 * tree.
 */
function* textBlocks(nodes: readonly unknown[]): Generator<unknown> {
  for (const node of nodes) {
    const type = typeOf(node);
    if (
      type === "bulletList" ||
      type === "orderedList" ||
      type === "listItem"
    ) {
      yield* textBlocks(children(node));
    } else {
      yield node;
    }
  }
}

/** Every text node's string of a doc, in order; an image has none. */
function* texts(doc: unknown): Generator<string> {
  for (const block of textBlocks(children(doc))) {
    for (const node of children(block)) {
      const text = (node as { text?: unknown } | null)?.text;
      if (typeof text === "string") yield text;
    }
  }
}

const docSchema = z
  .strictObject({
    type: z.literal("doc"),
    content: z.array(blockSchema).min(1, "R1: a doc has at least one block."),
  })
  .superRefine((doc, ctx) => {
    const blocks = [...textBlocks(doc.content)].length;
    if (blocks > RICH_TEXT_LIMITS.maxBlocks) {
      ctx.addIssue({
        code: "too_big",
        origin: "array",
        maximum: RICH_TEXT_LIMITS.maxBlocks,
        inclusive: true,
        input: doc,
        path: ["content"],
        message: `A doc has at most ${RICH_TEXT_LIMITS.maxBlocks} paragraphs, subheadings, code blocks and images.`,
      });
    }
    let characters = 0;
    for (const text of texts(doc)) {
      // A malformed node already has its own issue; it is not measured.
      if (text.isWellFormed()) characters += codePointLength(text);
    }
    if (characters > RICH_TEXT_LIMITS.maxCharacters) {
      ctx.addIssue({
        code: "too_big",
        origin: "string",
        maximum: RICH_TEXT_LIMITS.maxCharacters,
        inclusive: true,
        input: doc,
        message: `Rich text has at most ${RICH_TEXT_LIMITS.maxCharacters} characters.`,
      });
    }
  });

type DocSchema = typeof docSchema;

/**
 * The schema's type under one name. The emitted declarations then refer to
 * it instead of repeating the whole tree at every use, which TypeScript cuts
 * short (`any`) once it is nested deep enough (the case study, story 14.2).
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- an alias would be expanded
export interface RichTextSchema extends DocSchema {}

export const richTextSchema: RichTextSchema = docSchema;

export type RichText = z.infer<typeof docSchema>;
export type RichTextBlock = z.infer<typeof blockSchema>;
export type RichTextListItem = z.infer<typeof listItemSchema>;
export type RichTextNestedListItem = z.infer<typeof nestedListItemSchema>;
export type RichTextText = z.infer<typeof textNodeSchema>;
export type RichTextMark = z.infer<typeof markSchema>;
export type RichTextImage = z.infer<typeof imageSchema>;

/**
 * `true` when any text node holds a visible character (see `hasVisibleText`).
 * An image is no text, whatever its alt text says.
 */
export function richTextHasText(doc: RichText): boolean {
  for (const text of texts(doc)) if (hasVisibleText(text)) return true;
  return false;
}

/**
 * The plain text of every text block (paragraph, subheading, code block,
 * also inside lists), in order: each block's text nodes joined across their
 * marks, so `Ac` + bold `me` reads `Acme` (story 13.3, D5). An image reads as
 * its alt text, which is as public as the text around it.
 */
export function richTextBlockTexts(doc: RichText): string[] {
  const out: string[] = [];
  for (const block of textBlocks(doc.content)) {
    if (typeOf(block) === "image") {
      out.push((block as RichTextImage).attrs.alt);
      continue;
    }
    let text = "";
    for (const node of children(block)) {
      const value = (node as { text?: unknown } | null)?.text;
      if (typeof value === "string") text += value;
    }
    out.push(text);
  }
  return out;
}

/** Every link `href` of a doc, in order (story 13.3, D5). */
export function richTextLinkHrefs(doc: RichText): string[] {
  const out: string[] = [];
  for (const block of textBlocks(doc.content)) {
    for (const node of children(block)) {
      const marks = (node as { marks?: unknown } | null)?.marks;
      if (!Array.isArray(marks)) continue;
      for (const mark of marks as { type?: unknown; attrs?: unknown }[]) {
        const href = (mark.attrs as { href?: unknown } | undefined)?.href;
        if (mark.type === "link" && typeof href === "string") out.push(href);
      }
    }
  }
  return out;
}

/** Every image of a doc, in order: only the doc itself holds any (R10). */
export function richTextImages(doc: RichText): RichTextImage[] {
  return doc.content.filter((block) => block.type === "image");
}

/** One rich-text value of a body, with its path from the body. */
export interface LocatedRichText {
  readonly path: readonly (string | number)[];
  readonly doc: RichText;
}

/** The ids of the assets these values place, each once, in order. */
export function placedAssetIds(values: readonly LocatedRichText[]): string[] {
  return [
    ...new Set(
      values.flatMap(({ doc }) =>
        richTextImages(doc).map(({ attrs }) => attrs.assetId),
      ),
    ),
  ];
}

/** Publish's refusal of a meaningful image without alt text. */
export const IMAGE_ALT_MESSAGE =
  "Add alt text to every image, or mark it as decorative.";

/** Publish's refusal of a value that holds an image and no text. */
export const IMAGE_TEXT_MESSAGE =
  "Add text to this field: it holds only an image.";

/**
 * The publish tier's image rules on one value, in either Locale: text beside
 * an image, because a value without text counts as absent on the public page
 * and its image would silently go with it; then alt text on every meaningful
 * image. Returns the one message to show, or `undefined`.
 */
export function imagePublishProblem(doc: RichText): string | undefined {
  const images = richTextImages(doc);
  if (images.length === 0) return undefined;
  if (!richTextHasText(doc)) return IMAGE_TEXT_MESSAGE;
  return images.some(({ attrs }) => !attrs.decorative && attrs.alt === "")
    ? IMAGE_ALT_MESSAGE
    : undefined;
}
