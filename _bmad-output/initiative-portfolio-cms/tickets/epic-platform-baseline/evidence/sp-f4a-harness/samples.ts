// SP-F4a inputs: 20 round-trip samples, the large-probe generator, the invalid
// stored bodies, the out-of-subset Tiptap JSON and the paste fixtures.
// Disposable spike code.

type Json = unknown;

const p = (...texts: string[]) =>
  texts.length === 0
    ? { type: "paragraph" }
    : {
        type: "paragraph",
        content: texts.map((text) => ({ type: "text", text })),
      };
const doc = (...content: Json[]) => ({ type: "doc", content });

// ≥1 000 paragraphs and ≥100 000 characters, mixed Latin, Cyrillic, emoji and
// whitespace. A probe of conversion cost, not a length limit (1.6 sets limits).
export function largeProbe(paragraphs = 1000) {
  const pieces = [
    "Project brief, phase two: ship the case study without regressions.",
    "Пʼять ґанків у Києві — «Їжак» №1, ціна 5 ₴; є і ї.",
    "Emoji 👩‍💻🇺🇦 and NBSP here, tab\there.",
  ];
  const content = [];
  for (let i = 0; i < paragraphs; i++)
    content.push(p(`${i + 1}. ${pieces[i % 3]} ${pieces[(i + 1) % 3]}`));
  return doc(...content);
}

export type RoundTripSample = { id: string; covers: string; body: Json };

export const roundTripSamples: RoundTripSample[] = [
  { id: "01-empty-body", covers: "empty body (0 paragraphs)", body: doc() },
  {
    id: "02-single-paragraph",
    covers: "baseline",
    body: doc(p("Senior frontend engineer building portfolio CMS.")),
  },
  {
    id: "03-html-like-text",
    covers: "text that looks like HTML or entities stays literal text",
    body: doc(
      p('<script>alert("x")</script> & &amp; <b>not bold</b>'),
      p("javascript:alert(1) \"quotes\" 'single' `tick` \\ backslash"),
    ),
  },
  {
    id: "04-adjacent-text-nodes",
    covers: "2+ text nodes in one paragraph",
    body: doc(p("First half, ", "second half", " and a third.")),
  },
  {
    id: "05-empty-paragraph",
    covers: "empty paragraph between paragraphs (no content key)",
    body: doc(p("Before"), p(), p("After")),
  },
  {
    id: "06-empty-content-array",
    covers: "empty paragraph written as content: []",
    body: doc(p("Before"), { type: "paragraph", content: [] }, p("After")),
  },
  {
    id: "07-spaces",
    covers: "leading, trailing and multiple spaces",
    body: doc(p("  two leading, three   inner, two trailing  "), p(" ")),
  },
  {
    id: "08-tab-nbsp",
    covers: "tab and NBSP",
    body: doc(p("col1\tcol2\t\tcol4"), p("5 ₴ and 10 km ")),
  },
  {
    id: "09-lf-in-text",
    covers: "\\n inside a text node",
    body: doc(p("line one\nline two\n"), p("\n")),
  },
  {
    id: "10-crlf-cr-in-text",
    covers: "\\r\\n and lone \\r inside a text node",
    body: doc(p("windows\r\nline\rold-mac")),
  },
  {
    id: "11-whitespace-only-paragraphs",
    covers: "whitespace-only paragraphs",
    body: doc(p("   "), p("\t"), p("  "), p("　")),
  },
  {
    id: "12-ukrainian",
    covers: "Ukrainian incl. ʼ U+02BC, ґ є і ї, «», №, ₴, typographic apostrophe",
    body: doc(
      p("Пʼять ґанків у Києві — «Їжак» №1, ціна 5 ₴."),
      p("Мʼята, обʼєкт, Мар’яна (U+2019), ЄДРПОУ, Ґудзь, їжачок."),
    ),
  },
  {
    id: "13-nfc-vs-nfd",
    covers: "NFC vs NFD forms kept byte-exact",
    body: doc(
      p("NFC: é й ї"),
      p("NFD: é й ї"),
    ),
  },
  {
    id: "14-emoji-zwj",
    covers: "emoji ZWJ sequences, flags, skin tones, variation selectors",
    body: doc(
      p(
        "👩‍💻 👨‍👩‍👧‍👦 🏳️‍🌈 🇺🇦 👍🏽 ❤️ ☺︎",
      ),
    ),
  },
  {
    id: "15-combining-marks",
    covers: "combining marks: stress accent, stacked diacritics",
    body: doc(p("за́мок, замо́к"), p("Z͑ͣͫa͒l͉g͙ó")),
  },
  {
    id: "16-rtl-bidi",
    covers: "RTL scripts and bidi controls (LRM, RLM, RLO, PDF, isolates)",
    body: doc(
      p("שלום world مرحبا 123"),
      p("‎ltr mark ‏rtl mark ‮override‬ ⁧isolate⁩"),
    ),
  },
  {
    id: "17-zero-width",
    covers: "zero-width and invisible characters",
    body: doc(
      p("zw​sp zw‌nj zw‍j word⁠joiner soft­hyphen bom﻿"),
    ),
  },
  {
    id: "18-controls-separators",
    covers: "C0/C1 controls other than U+0000, U+2028/U+2029, U+FFFD, astral",
    body: doc(
      p("bel\u0007 esc\u001B del\u007F c1\u0085 ls ps  rep�"),
      p("𝕏 𝔘 𠜎 (astral, surrogate pairs)"),
    ),
  },
  {
    id: "19-long-realistic",
    covers: "long realistic body: 40 paragraphs, one 12 000-char word",
    body: doc(
      ...Array.from({ length: 39 }, (_, i) =>
        p(
          `${i + 1}. The portfolio case study explains the problem, the constraints and the measurable outcome. ` +
            "Кейс пояснює проблему, обмеження та вимірюваний результат. ".repeat(3),
        ),
      ),
      p("x".repeat(12000)),
    ),
  },
  {
    id: "20-large-probe",
    covers: "generated probe ≥100 000 chars / ≥1 000 paragraphs",
    body: largeProbe(),
  },
];

export type NegativeCase = { id: string; covers: string; body: Json };

// Invalid stored bodies: toTiptap must refuse every one.
export const invalidStoredBodies: NegativeCase[] = [
  {
    id: "N1-unknown-node",
    covers: "unknown node (heading)",
    body: doc({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "H" }] }),
  },
  {
    id: "N2-mark",
    covers: "mark on text (bold)",
    body: doc({ type: "paragraph", content: [{ type: "text", text: "b", marks: [{ type: "bold" }] }] }),
  },
  {
    id: "N3-paragraph-attr",
    covers: "attribute on paragraph",
    body: doc({ type: "paragraph", attrs: { textAlign: "center" }, content: [{ type: "text", text: "a" }] }),
  },
  {
    id: "N4-nested-paragraph",
    covers: "paragraph inside paragraph",
    body: doc({ type: "paragraph", content: [p("inner")] }),
  },
  {
    id: "N5-empty-text",
    covers: "empty text node",
    body: doc({ type: "paragraph", content: [{ type: "text", text: "" }] }),
  },
  {
    id: "N6-nul",
    covers: "U+0000 in text",
    body: doc(p("before\u0000after")),
  },
  {
    id: "N7-lone-high-surrogate",
    covers: "lone high surrogate",
    body: doc(p("broken \uD83D emoji")),
  },
  {
    id: "N8-lone-low-surrogate",
    covers: "lone low surrogate",
    body: doc(p("broken \uDE00 emoji")),
  },
  {
    id: "N9-text-at-doc-level",
    covers: "text node directly in doc",
    body: doc({ type: "text", text: "loose" }),
  },
  {
    id: "N10-hard-break",
    covers: "hardBreak node",
    body: doc({ type: "paragraph", content: [{ type: "text", text: "a" }, { type: "hardBreak" }, { type: "text", text: "b" }] }),
  },
  {
    id: "N11-extra-key",
    covers: "unknown key on doc",
    body: { type: "doc", version: 2, content: [p("x")] },
  },
];

// Hand-made Tiptap JSON outside the subset: fromTiptap must refuse every one.
export const outOfSubsetTiptapJson: NegativeCase[] = [
  {
    id: "T1-bold-mark",
    covers: "text with a bold mark",
    body: doc({ type: "paragraph", content: [{ type: "text", text: "b", marks: [{ type: "bold" }] }] }),
  },
  {
    id: "T2-heading",
    covers: "heading node",
    body: doc({ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "H" }] }),
  },
  {
    id: "T3-link-mark",
    covers: "link mark with href",
    body: doc({ type: "paragraph", content: [{ type: "text", text: "l", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }),
  },
  {
    id: "T4-paragraph-attrs",
    covers: "paragraph with attrs (textAlign)",
    body: doc({ type: "paragraph", attrs: { textAlign: "right" }, content: [{ type: "text", text: "r" }] }),
  },
  {
    id: "T5-empty-marks",
    covers: "text with an empty marks array",
    body: doc({ type: "paragraph", content: [{ type: "text", text: "m", marks: [] }] }),
  },
];

export type PasteFixture = {
  id: string;
  kind: "plain" | "rich";
  input: string;
  // The principle, fixed before the run: every source line or text block
  // (p, h*, li, td/th, br-separated line) becomes one paragraph with its
  // visible text. Only used to class the outcome; never tuned to the result.
  expectParagraphs: string[];
  // Formatting or structure the subset cannot carry (meaning lost by design).
  unsupported: string[];
  // Substrings that must not appear anywhere in the resulting JSON.
  forbidden?: string[];
};

const XSS = "window.__spikeXss++";

const gdocsSpan = (weight: number, text: string) =>
  `<span style="font-size:11pt;font-family:Arial,sans-serif;color:#000000;background-color:transparent;font-weight:${weight};font-style:normal;font-variant:normal;text-decoration:none;vertical-align:baseline;white-space:pre;white-space:pre-wrap;">${text}</span>`;
const gdocsP = (inner: string, extra = "") =>
  `<p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;"${extra}>${inner}</p>`;

export const pasteFixtures: PasteFixture[] = [
  {
    id: "P1-plain-multiline",
    kind: "plain",
    input: "Line one\nLine two\nLine three",
    expectParagraphs: ["Line one", "Line two", "Line three"],
    unsupported: [],
  },
  {
    id: "P2-plain-blank-lines",
    kind: "plain",
    input: "First paragraph\n\nSecond paragraph\n\n\nThird",
    expectParagraphs: ["First paragraph", "", "Second paragraph", "", "", "Third"],
    unsupported: [],
  },
  {
    id: "P3-plain-crlf",
    kind: "plain",
    input: "Windows one\r\nWindows two\r\n\r\nAfter blank\rOld Mac",
    expectParagraphs: ["Windows one", "Windows two", "", "After blank", "Old Mac"],
    unsupported: [],
  },
  {
    id: "P4-plain-tabs",
    kind: "plain",
    input: "Name\tRole\tYear\n\tIndented line\nTrailing tab\t",
    expectParagraphs: ["Name\tRole\tYear", "\tIndented line", "Trailing tab\t"],
    unsupported: [],
  },
  {
    id: "P5-plain-spaces-unicode",
    kind: "plain",
    input: "  two leading, three   inner, trailing  \nПʼять ґанків 👩‍💻 é NBSP​",
    expectParagraphs: [
      "  two leading, three   inner, trailing  ",
      "Пʼять ґанків 👩‍💻 é NBSP​",
    ],
    unsupported: [],
  },
  {
    id: "R1-bold-italic",
    kind: "rich",
    input:
      "<p>Plain <b>bold</b> <strong>strong</strong> <i>italic</i> <em>em</em> <u>under</u> <code>code</code></p>",
    expectParagraphs: ["Plain bold strong italic em under code"],
    unsupported: ["bold", "italic", "underline", "inline code"],
  },
  {
    id: "R2-headings",
    kind: "rich",
    input: "<h1>Title</h1><h2>Subtitle</h2><p>Body text</p>",
    expectParagraphs: ["Title", "Subtitle", "Body text"],
    unsupported: ["heading levels"],
  },
  {
    id: "R3-lists",
    kind: "rich",
    input:
      "<ul><li>One</li><li>Two<ul><li>Nested</li></ul></li></ul><ol><li>First</li><li><p>Para in item</p></li></ol>",
    expectParagraphs: ["One", "Two", "Nested", "First", "Para in item"],
    unsupported: ["bullet list", "ordered list", "nesting"],
  },
  {
    id: "R4-links",
    kind: "rich",
    input:
      '<p>See <a href="https://example.com/x" title="t" target="_blank" rel="noopener">the site</a> and <a href="javascript:window.__spikeXss++">bad</a>.</p>',
    expectParagraphs: ["See the site and bad."],
    unsupported: ["link (href, title, target)"],
    forbidden: ["example.com", "javascript:", "href", "__spikeXss"],
  },
  {
    id: "R5-images",
    kind: "rich",
    input: `<p>Before<img src="x" alt="alt text" onerror="${XSS}">After</p><img src="data:image/png;base64,iVBORw0KGgo=" alt="second">`,
    expectParagraphs: ["BeforeAfter"],
    unsupported: ["image (src, alt)"],
    forbidden: ["alt text", "second", "onerror", "data:image", "__spikeXss"],
  },
  {
    id: "R6-table",
    kind: "rich",
    input:
      "<table><thead><tr><th>Col A</th><th>Col B</th></tr></thead><tbody><tr><td>A1</td><td>B1</td></tr></tbody></table>",
    expectParagraphs: ["Col A", "Col B", "A1", "B1"],
    unsupported: ["table structure"],
  },
  {
    id: "R7-hostile-html",
    kind: "rich",
    input:
      `<p style="color:red" onclick="${XSS}" class="x" id="y" data-foo="bar">Styled</p>` +
      `<script>${XSS}</script><style>p{color:red}</style>` +
      `<svg onload="${XSS}"></svg><iframe src="javascript:${XSS}"></iframe>` +
      `<img src="x" onerror="${XSS}"><p>End</p>`,
    expectParagraphs: ["Styled", "End"],
    unsupported: ["inline style", "class/id/data attributes", "script", "style", "svg", "iframe", "image"],
    forbidden: ["color", "__spikeXss", "onclick", "onload", "onerror", "data-foo", "javascript:"],
  },
  {
    id: "R8-line-breaks",
    kind: "rich",
    input: "<p>Line one<br>Line two</p><p>Next<br><br>After double</p>",
    expectParagraphs: ["Line one", "Line two", "Next", "", "After double"],
    unsupported: ["hard break"],
  },
  {
    id: "R9-google-docs-style",
    kind: "rich",
    input:
      '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1a2b3c4d-7fff-1234-5678-9abcdef01234">' +
      gdocsP(gdocsSpan(700, "Bold lead") + gdocsSpan(400, " and normal text.")) +
      "<br>" +
      gdocsP(gdocsSpan(400, "Пʼять ґанків у Києві.")) +
      '<ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;"><li dir="ltr" style="list-style-type:disc;font-size:11pt;font-family:Arial,sans-serif;" aria-level="1">' +
      gdocsP(gdocsSpan(400, "Bullet item"), ' role="presentation"') +
      "</li></ul>" +
      gdocsP(gdocsSpan(400, "Soft") + "<br>" + gdocsSpan(400, "break")) +
      '</b><br class="Apple-interchange-newline">',
    expectParagraphs: ["Bold lead and normal text.", "", "Пʼять ґанків у Києві.", "Bullet item", "Soft", "break"],
    unsupported: ["bold (span font-weight:700)", "bullet list", "hard break (Shift+Enter)", "inline styles"],
    forbidden: ["docs-internal-guid", "font-weight", "Arial"],
  },
  {
    id: "R10-word-style",
    kind: "rich",
    input:
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta http-equiv=Content-Type content="text/html; charset=utf-8"><meta name=Generator content="Microsoft Word 15"><style><!-- p.MsoNormal {margin:0cm; font-size:12.0pt; font-family:"Calibri",sans-serif;} --></style></head>' +
      "<body lang=UK style='tab-interval:36.0pt'><!--StartFragment-->" +
      "<p class=MsoNormal><b><span lang=EN-US style='mso-ansi-language:EN-US'>Bold first line</span></b><span lang=EN-US><o:p></o:p></span></p>" +
      "<p class=MsoNormal><span lang=UK>Текст з апострофом пʼять</span><span lang=EN-US style='mso-tab-count:1'>\t</span><span lang=EN-US>after tab<o:p></o:p></span></p>" +
      "<p class=MsoListParagraphCxSpFirst style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-fareast-font-family:Symbol;mso-bidi-font-family:Symbol'><span style='mso-list:Ignore'>·<span style='font:7.0pt \"Times New Roman\"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span></span><![endif]><span lang=EN-US>List item<o:p></o:p></span></p>" +
      "<p class=MsoNormal><o:p>&nbsp;</o:p></p>" +
      "<!--EndFragment--></body></html>",
    expectParagraphs: ["Bold first line", "Текст з апострофом пʼять\tafter tab", "List item", ""],
    unsupported: ["bold", "Word list (mso-list)", "inline styles", "tab stop"],
    forbidden: ["mso-", "Calibri", "MsoNormal", "StartFragment"],
  },
  {
    id: "R11-prosemirror-origin",
    kind: "rich",
    input:
      '<h2 data-pm-slice="1 1 []">Heading from a richer ProseMirror editor</h2><ul><li><p><strong>Bold</strong> list item</p></li></ul>',
    expectParagraphs: ["Heading from a richer ProseMirror editor", "Bold list item"],
    unsupported: ["heading", "bullet list", "bold"],
    forbidden: ["data-pm-slice"],
  },
  {
    id: "R12-prosemirror-origin-context",
    kind: "rich",
    input:
      '<li data-pm-slice="2 2 [&quot;bulletList&quot;,null]"><p>Copied list item</p></li><li><p>Second item</p></li>',
    expectParagraphs: ["Copied list item", "Second item"],
    unsupported: ["bullet list (slice context)"],
    forbidden: ["bulletList", "data-pm-slice"],
  },
];

// The synthetic ClipboardEvent case replays this fixture through the browser's
// paste handler (text/html + text/plain) and compares with pasteHTML.
export const clipboardEventFixtureId = "R9-google-docs-style";
export const clipboardEventPlainText =
  "Bold lead and normal text.\n\nПʼять ґанків у Києві.\nBullet item\nSoft\nbreak";
