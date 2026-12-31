import {
  type MediaRef,
  type RichText as RichTextDoc,
  richTextSchema,
} from "@portfolio/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type HeadingLevel, RichText, type RichTextMedia } from "./RichText";

const t = (text: string, ...marks: unknown[]) =>
  marks.length === 0 ? { type: "text", text } : { type: "text", text, marks };
const p = (...content: unknown[]) =>
  content.length === 0 ? { type: "paragraph" } : { type: "paragraph", content };
const item = (...content: unknown[]) => ({ type: "listItem", content });
const link = (href: string) => ({ type: "link", attrs: { href } });
const doc = (...content: unknown[]) => ({ type: "doc", content });

/** A doc the contract accepts, so every case is a storable value. */
function valid(value: unknown): RichTextDoc {
  return richTextSchema.parse(value);
}

function render(
  value: RichTextDoc,
  headingLevel: HeadingLevel = 2,
  lang = "en",
  media: RichTextMedia | null = null,
  first = false,
): string {
  return renderToStaticMarkup(
    <RichText
      doc={value}
      lang={lang}
      headingLevel={headingLevel}
      newTab="(opens in a new tab)"
      media={media}
      first={first}
    />,
  );
}

/** The markup without class attributes, for structural assertions. */
const structure = (html: string) => html.replace(/ class="[^"]*"/g, "");

// An https link opens in a new tab and ends with the hidden note.
const NEW_TAB = "<span> (opens in a new tab)</span>";

describe("RichText", () => {
  it("renders paragraphs and skips empty ones", () => {
    const html = structure(
      render(valid(doc(p(), p(t("One")), p(), p(t("Two")), p()))),
    );
    expect(html).toBe('<div><p lang="en">One</p><p lang="en">Two</p></div>');
  });

  it.each<[HeadingLevel, string, string]>([
    [2, "h3", "h4"],
    [1, "h2", "h3"],
    [5, "h6", "h6"],
  ])(
    "renders subheadings below a level-%s heading as %s and %s",
    (level, first, second) => {
      const html = structure(
        render(
          valid(
            doc(
              { type: "heading", attrs: { level: 2 }, content: [t("Context")] },
              { type: "heading", attrs: { level: 3 }, content: [t("Detail")] },
              { type: "heading", attrs: { level: 3 } },
            ),
          ),
          level,
        ),
      );
      expect(html).toBe(
        `<div><${first} lang="en">Context</${first}><${second} lang="en">Detail</${second}></div>`,
      );
    },
  );

  /** The tag and style of every heading, in order: "h3 minorHeading". */
  const headings = (html: string) =>
    [...html.matchAll(/<(h[1-6]) class="[^"]*?(subheading|minorHeading)/g)].map(
      ([, tag, style]) => `${tag} ${style}`,
    );
  const h = (level: 2 | 3, text = "Part") => ({
    type: "heading",
    attrs: { level },
    ...(text === "" ? {} : { content: [t(text)] }),
  });

  // The style follows the stored level; the tag follows the outline.
  it.each<[string, HeadingLevel, unknown[], string[]]>([
    ["only level 3, under h2", 2, [h(3), h(3)], ["h3 minor", "h3 minor"]],
    ["only level 3, under h3", 3, [p(t("a")), h(3)], ["h4 minor"]],
    ["only level 2", 2, [h(2), h(2)], ["h3 sub", "h3 sub"]],
    [
      "level 3 below level 2",
      2,
      [h(2), h(3), h(3), h(2), h(3)],
      ["h3 sub", "h4 minor", "h4 minor", "h3 sub", "h4 minor"],
    ],
    [
      "level 3 before the first level 2",
      3,
      [h(3), h(2), h(3)],
      ["h4 minor", "h4 sub", "h5 minor"],
    ],
    [
      "an empty level 2 opens nothing",
      2,
      [h(2, ""), h(3), h(2), h(3)],
      ["h3 minor", "h3 sub", "h4 minor"],
    ],
  ])("keeps the outline and the styles: %s", (_, level, blocks, expected) => {
    expect(headings(render(valid(doc(...blocks)), level))).toEqual(
      expected.map((heading) =>
        heading.replace("minor", "minorHeading").replace("sub", "subheading"),
      ),
    );
  });

  // The rule of axe's `heading-order`, for every sequence of up to five
  // subheadings below every section level: CI runs no browser.
  it.each<HeadingLevel>([1, 2, 3, 4])(
    "never skips a heading level under an h%s",
    (level) => {
      let sequences: (2 | 3)[][] = [[]];
      for (let length = 1; length <= 5; length += 1) {
        sequences = sequences.flatMap((sequence) => [
          [...sequence, 2 as const],
          [...sequence, 3 as const],
        ]);
        for (const sequence of sequences) {
          const levels = headings(
            render(valid(doc(...sequence.map((each) => h(each)))), level),
          ).map((heading) => Number(heading[1]));
          expect(levels).toHaveLength(length);
          let previous: number = level;
          for (const current of levels) {
            expect(current, sequence.join()).toBeGreaterThan(level);
            expect(current, sequence.join()).toBeLessThanOrEqual(previous + 1);
            previous = current;
          }
        }
      }
    },
  );

  it("renders marks in their canonical nesting: link, strong, em; code alone", () => {
    const html = structure(
      render(
        valid(
          doc(
            p(
              t("a", { type: "bold" }),
              t("b", { type: "italic" }),
              t("c", { type: "bold" }, { type: "italic" }),
              t("d", { type: "code" }),
              t(
                "e",
                link("https://example.com/x"),
                { type: "bold" },
                { type: "italic" },
              ),
            ),
          ),
        ),
      ),
    );
    expect(html).toBe(
      '<div><p lang="en"><strong>a</strong><em>b</em><strong><em>c</em></strong><code>d</code>' +
        `<a href="https://example.com/x" target="_blank" rel="noopener noreferrer"><strong><em>e</em></strong>${NEW_TAB}</a></p></div>`,
    );
  });

  it("joins adjacent text nodes that share one link into one <a>", () => {
    const href = "https://example.com/";
    const html = structure(
      render(
        valid(
          doc(
            p(
              t("Read "),
              t("the ", link(href)),
              t("whole", link(href), { type: "bold" }),
              t(" record", link(href)),
              t(" or "),
              t("mail me", link("mailto:me@example.com")),
            ),
          ),
        ),
      ),
    );
    expect(html).toBe(
      `<div><p lang="en">Read <a href="https://example.com/" target="_blank" rel="noopener noreferrer">the <strong>whole</strong> record${NEW_TAB}</a>` +
        // mailto: keeps the normal behaviour: no new tab, no note.
        ' or <a href="mailto:me@example.com" rel="noopener noreferrer">mail me</a></p></div>',
    );
  });

  it("renders bulleted and numbered lists, nested, and skips empty items", () => {
    const html = structure(
      render(
        valid(
          doc(
            {
              type: "bulletList",
              content: [
                item(p(t("One"))),
                item(p(t("Two")), {
                  type: "orderedList",
                  content: [item(p(t("Two.1"))), item(p())],
                }),
                item(p()),
              ],
            },
            { type: "orderedList", content: [item(p())] },
          ),
        ),
        2,
        "uk",
      ),
    );
    expect(html).toBe(
      '<div><ul lang="uk"><li><p lang="uk">One</p></li><li><p lang="uk">Two</p>' +
        '<ol lang="uk"><li><p lang="uk">Two.1</p></li></ol></li></ul></div>',
    );
  });

  it("renders a code block with its whitespace and line feeds", () => {
    const code = "const a = 1;\n\tif (a < 2) {\n  b();\n}\n";
    const html = structure(
      render(
        valid(
          doc(
            { type: "codeBlock", content: [{ type: "text", text: code }] },
            { type: "codeBlock" },
          ),
        ),
      ),
    );
    expect(html).toBe(
      '<div><pre lang="en"><code>const a = 1;\n\tif (a &lt; 2) {\n  b();\n}\n</code></pre></div>',
    );
  });

  it("keeps markup-like text literal in every node", () => {
    const hostile =
      '<script>alert(1)</script><img src=x onerror=alert(1)>" onmouseover="x';
    const html = render(
      valid(
        doc(
          p(t(hostile, { type: "bold" })),
          { type: "heading", attrs: { level: 2 }, content: [t(hostile)] },
          {
            type: "bulletList",
            content: [item(p(t(hostile, { type: "code" })))],
          },
          { type: "codeBlock", content: [{ type: "text", text: hostile }] },
        ),
      ),
    );
    // No element or attribute comes from the text: only escaped copies.
    expect(html).not.toMatch(/<script|<img|\son\w+="/);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  // The render-time recheck: a value that bypassed the contract (an older
  // export, a bug, a tampered file) never becomes an href.
  it.each([
    "javascript:alert(1)",
    " JavaScript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "http://example.com",
    "https://user:pass@example.com",
    "https://example.com\\@evil.com",
    "//evil.com",
    "vbscript:x",
  ])("renders a link to %j as plain text", (href) => {
    const unchecked = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "before " },
            {
              type: "text",
              text: "click",
              marks: [{ type: "link", attrs: { href } }, { type: "bold" }],
            },
          ],
        },
      ],
    } as unknown as RichTextDoc;
    const html = structure(render(unchecked));
    expect(html).toBe(
      '<div><p lang="en">before <strong>click</strong></p></div>',
    );
    expect(html).not.toContain("href");
  });
});

describe("images (story 15.1)", () => {
  const ref = (width: number, variantWidths: number[]): MediaRef => ({
    assetId: "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00",
    sha256: "a".repeat(64),
    width,
    height: width / 2,
    variantWidths,
  });
  const media = (...refs: MediaRef[]): RichTextMedia => ({
    refs,
    href: (asset, width) => `/m/${asset.assetId.slice(0, 4)}/${width}`,
    illustrative: { text: "Illustrative", prefix: "Evidence label:" },
  });
  const image = (attrs: Record<string, unknown> = {}) => ({
    type: "image",
    attrs: {
      assetId: "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00",
      alt: "A <synthetic> diagram",
      decorative: false,
      illustrative: false,
      ...attrs,
    },
  });
  const SMALL = media(ref(700, [320, 640, 700]));

  it("shows every variant at its place, with its size, never larger than it is", () => {
    const html = structure(
      render(
        valid(doc(p(t("Before")), image(), p(t("After")))),
        2,
        "uk",
        SMALL,
      ),
    );
    expect(html).toBe(
      '<div><p lang="uk">Before</p>' +
        '<img src="/m/0b9f/700" srcSet="/m/0b9f/320 320w, /m/0b9f/640 640w, /m/0b9f/700 700w" sizes="(min-width: 700px) 700px, 100vw" width="700" height="350" alt="A &lt;synthetic&gt; diagram" lang="uk" loading="lazy" decoding="async"/>' +
        '<p lang="uk">After</p></div>',
    );
    const wide = render(
      valid(doc(p(t("a")), image())),
      2,
      "en",
      media(ref(2560, [320, 640, 960, 1280, 1920])),
    );
    expect(wide).toContain('sizes="(min-width: 1344px) 1344px, 100vw"');
    expect(wide).toContain('src="/m/0b9f/1920"');
  });

  it("lets one image load at once: the first, in the page's first text (story 19.2)", () => {
    const value = valid(doc(p(t("a")), image(), p(t("b")), image()));
    const loading = (first: boolean) =>
      [...render(value, 2, "en", SMALL, first).matchAll(/<img [^>]*>/g)].map(
        ([tag]) => /loading="[^>]*(?= decoding)/.exec(tag)![0],
      );
    expect(loading(true)).toEqual([
      'loading="eager" fetchPriority="high"',
      'loading="lazy"',
    ]);
    expect(loading(false)).toEqual(['loading="lazy"', 'loading="lazy"']);
  });

  it("gives a decorative image an empty alt, and an Illustrative one its label", () => {
    const decorative = render(
      valid(doc(p(t("a")), image({ alt: "", decorative: true }))),
      2,
      "en",
      SMALL,
    );
    expect(decorative).toContain('alt=""');
    expect(decorative).not.toContain("<figure");
    const illustrative = structure(
      render(
        valid(doc(p(t("a")), image({ illustrative: true }))),
        2,
        "en",
        SMALL,
      ),
    );
    expect(illustrative).toMatch(
      /<figure><img [^>]*\/><figcaption><span><span>Evidence label: <\/span><span aria-hidden="true"><\/span>Illustrative<\/span><\/figcaption><\/figure>/,
    );
  });

  it("stands in a box of its own only with a width or a side, and asks for the size it is drawn at", () => {
    const one = (attrs: Record<string, unknown>, asset = SMALL) =>
      structure(render(valid(doc(p(t("a")), image(attrs))), 2, "en", asset));
    expect(one({ width: 45, align: "center" })).toMatch(
      /<div data-width="45" data-align="center"><img [^>]*sizes="\(min-width: 1345px\) 605px, 45vw"[^>]*\/><\/div>/,
    );
    expect(one({ align: "right" })).toMatch(
      /<div data-align="right"><img [^>]*sizes="\(min-width: 700px\) 700px, 100vw"[^>]*\/><\/div>/,
    );
    // Its own size stays the limit.
    expect(one({ width: 95 })).toContain(
      'sizes="(min-width: 737px) 700px, 95vw"',
    );
    // The label stays under it, on its side.
    expect(one({ width: 45, align: "right", illustrative: true })).toMatch(
      /<figure><div data-width="45" data-align="right"><img [^>]*\/><\/div><figcaption>/,
    );
    // No inline style: the CSP allows none.
    expect(one({ width: 45, align: "center" })).not.toContain("style=");
  });

  it("leaves images out where the page asks for text only, or knows no such asset", () => {
    const value = valid(doc(p(t("a")), image({ illustrative: true })));
    for (const html of [
      render(value, 2, "en", null),
      render(value, 2, "en", media()),
    ]) {
      expect(structure(html)).toBe('<div><p lang="en">a</p></div>');
    }
  });
});
