import {
  type RichText as RichTextDoc,
  richTextSchema,
} from "@portfolio/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type HeadingLevel, RichText } from "./RichText";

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
): string {
  return renderToStaticMarkup(
    <RichText
      doc={value}
      lang={lang}
      headingLevel={headingLevel}
      newTab="(opens in a new tab)"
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
