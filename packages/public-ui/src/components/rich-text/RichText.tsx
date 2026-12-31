import {
  IMAGE_WIDTH,
  isAllowedLinkHref,
  type MediaRef,
  type RichText as RichTextDoc,
  type RichTextBlock,
  type RichTextImage,
  type RichTextListItem,
  type RichTextNestedListItem,
  type RichTextText,
} from "@portfolio/contracts";
import { clsx } from "clsx";
import { Fragment, type ReactNode } from "react";
import { EvidenceLabel } from "#components/evidence-label";
import { ExternalLink } from "#components/external-link";
import styles from "./RichText.module.scss";

/*
 * Rich text (AD-18, story 8.3 D17) as React elements: every value becomes a
 * text node, never HTML, so authored markup-like text stays literal. Empty
 * paragraphs, subheadings and code blocks render nothing. A link becomes an
 * `<a>` only when its href passes the render-time recheck
 * (`isAllowedLinkHref`): anything else renders as its text, whatever the
 * stored value claims to be. An image (story 15.1) names its asset by id;
 * its address comes only from the app's `MediaHref`.
 */

/** A heading level an HTML document can render. */
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * The app's addressing function for media (AD-24), beside `RouteHref`: the
 * href of the variant of this width.
 */
export type MediaHref = (ref: MediaRef, width: number) => string;

/** What a page needs to show the images of its rich text. */
export interface RichTextMedia {
  /** The render model's assets; an image without one is left out. */
  readonly refs: readonly MediaRef[];
  readonly href: MediaHref;
  /** The Illustrative Evidence Label in the page's Locale. */
  readonly illustrative: { readonly text: string; readonly prefix: string };
}

export interface RichTextProps {
  readonly doc: RichTextDoc;
  /** The content's language, set on every block element. */
  readonly lang: string;
  /**
   * The level of the heading this rich text renders under. Stored
   * subheadings are levels 2 and 3 of a document titled by an h1, so they
   * render one and two levels below it: under an `<h2>`, as `<h3>` and
   * `<h4>` (EXPERIENCE.md Field: "the level directly below the section
   * heading"). A level 3 with no level 2 before it renders one level below
   * too, so no level is skipped; its style stays that of a level 3.
   */
  readonly headingLevel: HeadingLevel;
  /**
   * The visually hidden note on an `https:` link, which opens in a new tab,
   * in the page's Locale, e.g. "(opens in a new tab)".
   */
  readonly newTab: string;
  /**
   * `null` leaves images out: the Work index and the Homepage show the
   * Overview's text only (Owner decision D5, 2026-12-22).
   */
  readonly media: RichTextMedia | null;
  /**
   * Whether this is the page's first text. Its first image can stand in the
   * first screen and be the largest thing there, so it loads at once and before
   * the scripts (story 19.2: lazy, it missed NFR-PERF-1's LCP). Every other
   * image waits until the reader comes near it.
   */
  readonly first?: boolean;
  readonly className?: string;
}

type Inline = readonly RichTextText[];

/** The href of a node's link mark, or `null`. */
function linkOf(node: RichTextText): string | null {
  const link = node.marks?.find((mark) => mark.type === "link");
  return link?.type === "link" ? link.attrs.href : null;
}

/** One text node with its emphasis and code marks (the link is outside). */
function markedText(node: RichTextText, key: number): ReactNode {
  let element: ReactNode = node.text;
  // Canonical order (R7): link, bold, italic, code; wrap innermost first.
  for (const mark of [...(node.marks ?? [])].reverse()) {
    if (mark.type === "code") {
      element = <code className={styles.code}>{element}</code>;
    } else if (mark.type === "italic") {
      element = <em>{element}</em>;
    } else if (mark.type === "bold") {
      element = <strong className={styles.strong}>{element}</strong>;
    }
  }
  return <Fragment key={key}>{element}</Fragment>;
}

/**
 * Inline content: adjacent text nodes that share one allowed link become one
 * `<a>`, so a link with mixed emphasis is still a single link.
 */
function inline(nodes: Inline, newTab: string): ReactNode[] {
  const out: ReactNode[] = [];
  let index = 0;
  while (index < nodes.length) {
    const node = nodes[index]!;
    const href = linkOf(node);
    if (href === null || !isAllowedLinkHref(href)) {
      out.push(markedText(node, index));
      index += 1;
      continue;
    }
    const start = index;
    const run: ReactNode[] = [];
    while (index < nodes.length && linkOf(nodes[index]!) === href) {
      run.push(markedText(nodes[index]!, index));
      index += 1;
    }
    out.push(
      <ExternalLink
        key={start}
        href={href}
        newTab={newTab}
        className={styles.link}
      >
        {run}
      </ExternalLink>,
    );
  }
  return out;
}

function headingTag(level: number): `h${HeadingLevel}` {
  return `h${Math.min(Math.max(level, 1), 6) as HeadingLevel}`;
}

interface BlockContext {
  readonly lang: string;
  readonly headingLevel: HeadingLevel;
  readonly newTab: string;
  readonly media: RichTextMedia | null;
  /** The one image that does not wait, if any. */
  readonly urgent: RichTextBlock | undefined;
  /** Whether a level-2 subheading renders before this block. */
  readonly nested: boolean;
}

/** The content column's widest: `page-max` less the desktop gutters. */
const COLUMN_WIDTH = 1344;

/**
 * One placement of an image, where the Owner put it (D7): its own size up to
 * the column's width, with its size known before it loads. A placement with
 * its own width or side stands in a box that takes them
 * (`_image-placement.scss`). A decorative image has an empty `alt`; an
 * Illustrative one carries its label in a caption.
 */
function image(
  node: RichTextImage,
  key: number,
  { lang, media, urgent }: BlockContext,
): ReactNode {
  const { attrs } = node;
  const ref = media?.refs.find(({ assetId }) => assetId === attrs.assetId);
  if (media === null || ref === undefined) return null;
  const { width: share = IMAGE_WIDTH.max, align } = attrs;
  const shown = Math.min(
    ref.width,
    Math.round((COLUMN_WIDTH * share) / IMAGE_WIDTH.max),
  );
  // The viewport from which the image is at its widest.
  const from = Math.ceil((shown * IMAGE_WIDTH.max) / share);
  const widest = ref.variantWidths[ref.variantWidths.length - 1]!;
  const element = (
    // eslint-disable-next-line @next/next/no-img-element -- the variants are ours, already sized; no image service
    <img
      key={key}
      className={styles.image}
      src={media.href(ref, widest)}
      srcSet={ref.variantWidths
        .map((width) => `${media.href(ref, width)} ${width}w`)
        .join(", ")}
      sizes={`(min-width: ${from}px) ${shown}px, ${share}vw`}
      width={ref.width}
      height={ref.height}
      alt={attrs.decorative ? "" : attrs.alt}
      lang={lang}
      loading={node === urgent ? "eager" : "lazy"}
      fetchPriority={node === urgent ? "high" : undefined}
      decoding="async"
    />
  );
  const placed =
    attrs.width === undefined && align === undefined ? (
      element
    ) : (
      <div
        key={key}
        className={styles.placement}
        data-width={attrs.width}
        data-align={align}
      >
        {element}
      </div>
    );
  if (!attrs.illustrative) return placed;
  return (
    <figure key={key} className={styles.figure}>
      {placed}
      <figcaption className={styles.caption}>
        <EvidenceLabel kind="illustrative" {...media.illustrative} />
      </figcaption>
    </figure>
  );
}

function listItem(
  item: RichTextListItem | RichTextNestedListItem,
  key: number,
  context: BlockContext,
): ReactNode {
  const children = item.content
    .map((child, index) => block(child, index, context))
    .filter((child) => child !== null);
  // An item whose every block is empty renders nothing, never an empty row.
  if (children.length === 0) return null;
  return <li key={key}>{children}</li>;
}

function block(
  node: RichTextBlock,
  key: number,
  context: BlockContext,
): ReactNode {
  const { lang, headingLevel } = context;
  switch (node.type) {
    case "paragraph":
      return node.content ? (
        <p key={key} className={styles.paragraph} lang={lang}>
          {inline(node.content, context.newTab)}
        </p>
      ) : null;
    case "heading": {
      if (!node.content) return null;
      const depth = node.attrs.level === 3 && context.nested ? 2 : 1;
      const Tag = headingTag(headingLevel + depth);
      return (
        <Tag
          key={key}
          className={
            node.attrs.level === 2 ? styles.subheading : styles.minorHeading
          }
          lang={lang}
        >
          {inline(node.content, context.newTab)}
        </Tag>
      );
    }
    case "bulletList":
    case "orderedList": {
      const items = node.content
        .map((item, index) => listItem(item, index, context))
        .filter((item) => item !== null);
      if (items.length === 0) return null;
      return node.type === "bulletList" ? (
        <ul key={key} className={styles.list} lang={lang}>
          {items}
        </ul>
      ) : (
        <ol key={key} className={styles.list} lang={lang}>
          {items}
        </ol>
      );
    }
    case "codeBlock":
      return node.content ? (
        <pre key={key} className={styles.codeBlock} lang={lang}>
          <code>{node.content[0].text}</code>
        </pre>
      ) : null;
    case "image":
      return image(node, key, context);
  }
}

export function RichText({
  doc,
  lang,
  headingLevel,
  newTab,
  media,
  first = false,
  className,
}: RichTextProps) {
  const urgent = first
    ? doc.content.find(({ type }) => type === "image")
    : undefined;
  // An empty subheading renders nothing, so nothing can nest under it.
  const opening = doc.content.findIndex(
    (node) => node.type === "heading" && node.attrs.level === 2 && node.content,
  );
  return (
    <div className={clsx(styles.flow, className)}>
      {doc.content.map((node, index) =>
        block(node, index, {
          lang,
          headingLevel,
          newTab,
          media,
          urgent,
          nested: opening !== -1 && index > opening,
        }),
      )}
    </div>
  );
}
