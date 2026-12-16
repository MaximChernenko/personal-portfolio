import {
  isAllowedLinkHref,
  type RichText as RichTextDoc,
  type RichTextBlock,
  type RichTextListItem,
  type RichTextNestedListItem,
  type RichTextText,
} from "@portfolio/contracts";
import { clsx } from "clsx";
import { Fragment, type ReactNode } from "react";
import { ExternalLink } from "#components/external-link";
import styles from "./RichText.module.scss";

/*
 * Rich text (AD-18, story 8.3 D17) as React elements: every value becomes a
 * text node, never HTML, so authored markup-like text stays literal. Empty
 * paragraphs, subheadings and code blocks render nothing. A link becomes an
 * `<a>` only when its href passes the render-time recheck
 * (`isAllowedLinkHref`): anything else renders as its text, whatever the
 * stored value claims to be.
 */

/** A heading level an HTML document can render. */
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface RichTextProps {
  readonly doc: RichTextDoc;
  /** The content's language, set on every block element. */
  readonly lang: string;
  /**
   * The level of the heading this rich text renders under. Stored
   * subheadings are levels 2 and 3 of a document titled by an h1, so they
   * render one and two levels below it: under an `<h2>`, as `<h3>` and
   * `<h4>` (EXPERIENCE.md Field: "the level directly below the section
   * heading").
   */
  readonly headingLevel: HeadingLevel;
  /**
   * The visually hidden note on an `https:` link, which opens in a new tab,
   * in the page's Locale, e.g. "(opens in a new tab)".
   */
  readonly newTab: string;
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
      const Tag = headingTag(headingLevel + node.attrs.level - 1);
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
  }
}

export function RichText({
  doc,
  lang,
  headingLevel,
  newTab,
  className,
}: RichTextProps) {
  return (
    <div className={clsx(styles.flow, className)}>
      {doc.content.map((node, index) =>
        block(node, index, { lang, headingLevel, newTab }),
      )}
    </div>
  );
}
