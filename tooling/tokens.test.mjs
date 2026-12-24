import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { format } from "prettier";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stringify } from "yaml";
import {
  OUTPUTS,
  TOKENS_FILE,
  TokenError,
  checkGenerated,
  designDrift,
  findScssDuplicates,
  generate,
  loadTokens,
  main,
  parseTokens,
  reconcile,
  sectionHashes,
  tokenNames,
} from "./tokens.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = "DESIGN.md";

// DESIGN.md frontmatter sections, shaped like the real file.
function designData() {
  return {
    name: "Fixture",
    colors: {
      "dark-surface": "#0b0d10",
      "dark-ink": "#ebece8",
      "light-surface": "#e4e6e5",
      "light-ink": "#121417",
      "dark-lit-glow": "#ffc21a6b",
    },
    typography: {
      body: {
        fontFamily: "Fira Sans",
        fontWeight: "400",
        fontSize: "16px",
        note: "prose only",
      },
    },
    rounded: { none: "0px" },
    chamfer: { sm: "6px" },
    borderWidth: {
      hairline: "1px",
      "dark-frame": "1px",
      "light-frame": "1.5px",
    },
    spacing: { 0.5: "2px", 4: "16px", "bp-medium": "720px" },
    effects: { "dark-glow": "0 0 12px {colors.dark-lit-glow}" },
    components: { header: { backgroundColor: "{colors.surface}" } },
  };
}

function designText(data = designData()) {
  return `---\n${stringify(data)}---\n\n# Body\n`;
}

// designData() has a Launch effect colour that tokens.json leaves out on purpose.
const EFFECT_DIVERGENCE = {
  path: "colors.dark-lit-glow",
  reason: "Launch effect colour, out of MVP scope",
};

// Every role in both themes.
const COLORS = {
  "dark-surface": "#0b0d10",
  "dark-ink": "#ebece8",
  "light-surface": "#e4e6e5",
  "light-ink": "#121417",
};

// A valid tokens.json reconciled with designText(); overrides replace sections.
function tokensObject(overrides = {}) {
  return {
    reconciledWith: { source: SOURCE, sections: sectionHashes(designText()) },
    divergences: [EFFECT_DIVERGENCE],
    fontStacks: { text: "'Fira Sans', system-ui, sans-serif" },
    colors: COLORS,
    typography: {
      body: { fontFamily: "Fira Sans", fontWeight: "400", fontSize: "16px" },
    },
    rounded: { none: "0px" },
    chamfer: { sm: "6px" },
    borderWidth: {
      hairline: "1px",
      "dark-frame": "1px",
      "light-frame": "1.5px",
    },
    spacing: { 0.5: "2px", 4: "16px", "bp-medium": "720px" },
    ...overrides,
  };
}

// JSON.stringify moves integer-like keys first; restore the file order DESIGN.md
// uses ("0.5" before "4") so the order tests mean something.
const tokensText = (overrides) =>
  `${JSON.stringify(tokensObject(overrides), null, 2)}\n`.replace(
    '"4": "16px",\n    "0.5": "2px"',
    '"0.5": "2px",\n    "4": "16px"',
  );
const tokens = (overrides) => parseTokens(tokensText(overrides));

const dirs = [];
function tempRoot() {
  const dir = mkdtempSync(path.join(tmpdir(), "tokens-"));
  dirs.push(dir);
  return dir;
}
function write(root, file, content) {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}
// A repository root with tokens.json, DESIGN.md and current generated files.
function repo(overrides) {
  const root = tempRoot();
  write(root, TOKENS_FILE, tokensText(overrides));
  write(root, SOURCE, designText());
  for (const [file, content] of Object.entries(generate(tokens(overrides)))) {
    write(root, file, content);
  }
  return root;
}
function run(command, root) {
  const out = [];
  const log = vi.spyOn(console, "log").mockImplementation((l) => out.push(l));
  const err = vi.spyOn(console, "error").mockImplementation((l) => out.push(l));
  try {
    return { code: main(command, root), out: out.join("\n") };
  } finally {
    log.mockRestore();
    err.mockRestore();
  }
}
function generationErrors(overrides) {
  try {
    generate(tokens(overrides));
  } catch (error) {
    expect(error).toBeInstanceOf(TokenError);
    return error.errors;
  }
  throw new Error("generation did not refuse");
}

afterEach(() => {
  while (dirs.length > 0) rmSync(dirs.pop(), { recursive: true, force: true });
});

describe("generated files", () => {
  it("current: tokens:check passes when the committed files equal a fresh generation", () => {
    const root = repo();
    expect(checkGenerated(root, generate(tokens()))).toEqual([]);
    expect(run("check", root)).toMatchObject({ code: 0 });
  });

  it("stale: an edit without regeneration fails and names each stale or missing file", () => {
    const root = repo();
    write(
      root,
      TOKENS_FILE,
      tokensText({
        colors: { ...COLORS, "dark-surface": "#000000" },
      }),
    );
    rmSync(path.join(root, OUTPUTS.ts));
    const { code, out } = run("check", root);
    expect(code).toBe(1);
    expect(out).toContain(`${OUTPUTS.css}: stale`);
    expect(out).toContain(`${OUTPUTS.ts}: missing`);
    expect(out).not.toContain(OUTPUTS.scss);
    expect(out).toContain("pnpm tokens");
  });

  it("is deterministic: two runs produce identical output", () => {
    expect(generate(tokens())).toEqual(generate(tokens()));
  });

  it("follows the tokens.json order, including integer-like keys", () => {
    const css = generate(tokens())[OUTPUTS.css];
    expect(css.indexOf("--space-0_5")).toBeLessThan(css.indexOf("--space-4"));
  });

  it("writes type sizes in rem, so text follows the reader's font size, and keeps px elsewhere", () => {
    const files = generate(
      tokens({
        typography: {
          body: {
            fontFamily: "Fira Sans",
            fontWeight: "400",
            fontSize: "16px",
            fontSizeDesktop: "17px",
            fluid: "clamp(1rem, 2vw, 2rem)",
          },
        },
      }),
    );
    const css = files[OUTPUTS.css];
    expect(css).toContain("--type-body-font-size: 1rem;");
    expect(css).toContain("--type-body-font-size-desktop: 1.0625rem;");
    expect(css).toContain("--type-body-fluid: clamp(1rem, 2vw, 2rem);");
    expect(css).toContain("--space-4: 16px;");
    expect(files[OUTPUTS.ts]).toContain('"fontSize": "16px"');
  });

  it("the site's own tokens hold no type size in px", () => {
    const css = generate(loadTokens(path.join(REPO, TOKENS_FILE)))[OUTPUTS.css];
    expect(css).not.toMatch(/--type-[\w-]*font-size[\w-]*: [\d.]+px/);
  });

  it("maps Dark roles under data-theme and keeps breakpoints out of CSS", () => {
    const files = generate(tokens());
    const css = files[OUTPUTS.css];
    expect(css).toContain("--color-dark-surface: #0b0d10;");
    expect(css).toContain(
      ':root, [data-theme="dark"] {\n  color-scheme: dark;\n  --color-surface: var(--color-dark-surface);',
    );
    expect(css).toContain(
      "--border-width-frame: var(--border-width-dark-frame);",
    );
    expect(css).toContain("--type-body-font-family: var(--font-text);");
    expect(css).not.toContain("bp-medium");
    expect(files[OUTPUTS.scss]).toContain("$bp-medium: 720px;");
    for (const content of Object.values(files)) {
      expect(content).toMatch(/^(\/\*|\/\/) Generated by tooling\/tokens\.mjs/);
    }
  });

  it("maps the same roles to Light under data-theme, and for a document without one that prefers light", () => {
    const css = generate(tokens())[OUTPUTS.css];
    const roles =
      "color-scheme: light; --color-surface: var(--color-light-surface); --color-ink: var(--color-light-ink); --border-width-frame: var(--border-width-light-frame); }";
    const flat = css.replace(/\s+/g, " ");
    expect(flat).toContain(`} [data-theme="light"] { ${roles}`);
    expect(flat).toContain(
      `@media (prefers-color-scheme: light) { :root:not([data-theme]) { ${roles} }`,
    );
    // After the Dark default, which has the same specificity.
    expect(css.indexOf('[data-theme="light"]')).toBeGreaterThan(
      css.indexOf('[data-theme="dark"]'),
    );
  });

  it("maps a family to a stack that starts with a var() whose fallback names it", () => {
    const css = generate(
      tokens({
        fontStacks: {
          text: "var(--font-face-text, 'Fira Sans'), system-ui, sans-serif",
        },
      }),
    )[OUTPUTS.css];
    expect(css).toContain(
      "--font-text: var(--font-face-text, 'Fira Sans'), system-ui, sans-serif;",
    );
    expect(css).toContain("--type-body-font-family: var(--font-text);");
  });

  it("refuses a family whose stack starts with a var() without that fallback", () => {
    expect(
      generationErrors({
        fontStacks: { text: "var(--font-face-text), 'Fira Sans', sans-serif" },
      }),
    ).toEqual([
      'typography.body.fontFamily: no fontStacks entry starts with "Fira Sans"',
    ]);
  });
});

describe("committed tokens", () => {
  const committed = loadTokens(path.join(REPO, TOKENS_FILE));
  const css = readFileSync(path.join(REPO, OUTPUTS.css), "utf8");

  it.each([
    ["dark", ':root, [data-theme="dark"] {'],
    ["light", '[data-theme="light"] {'],
    ["light", ":root:not([data-theme]) {"],
  ])("maps every %s role under %s", (theme, selector) => {
    const start = css.indexOf(selector);
    expect(start).toBeGreaterThan(-1);
    const block = css.slice(start, css.indexOf("}", start));
    const keys = [...committed.get("colors").keys()].filter((k) =>
      k.startsWith(`${theme}-`),
    );
    // 22 roles and the 7 effect colours (story 17.2).
    expect(keys).toHaveLength(29);
    for (const key of keys) {
      const role = key.slice(theme.length + 1);
      expect(block).toContain(`--color-${role}: var(--color-${key});`);
    }
    expect(block).toContain(
      `--border-width-frame: var(--border-width-${theme}-frame);`,
    );
    expect(block).toContain(`--space-slab-lg: var(--space-${theme}-slab-lg);`);
    expect(block).toContain(`color-scheme: ${theme};`);
  });
});

describe("invalid source", () => {
  it("refuses a bad hex colour", () => {
    expect(
      generationErrors({
        colors: { ...COLORS, "dark-surface": "#0b0d1" },
      }),
    ).toEqual(['colors.dark-surface: "#0b0d1" is not a hex colour']);
  });

  it("refuses a non-string value", () => {
    expect(generationErrors({ chamfer: { sm: 6 } })).toEqual([
      "chamfer.sm: value must be a string",
    ]);
  });

  it("refuses a divergence without a reason", () => {
    expect(
      generationErrors({ divergences: [{ path: "colors.dark-ink" }] }),
    ).toEqual(["divergences[0]: missing reason"]);
  });

  it("refuses a value that opens or closes a CSS comment", () => {
    expect(generationErrors({ chamfer: { sm: "6px /* x" } })).toEqual([
      "chamfer.sm: empty value or unsafe character",
    ]);
    expect(generationErrors({ chamfer: { sm: "6px */" } })).toEqual([
      "chamfer.sm: empty value or unsafe character",
    ]);
  });

  it("refuses two paths that produce one CSS name", () => {
    expect(generationErrors({ spacing: { 0.5: "2px", "0_5": "3px" } })).toEqual(
      ['spacing.0_5: produces "space-0_5", also produced by spacing.0.5'],
    );
  });

  it("refuses a role with a value in one theme only, and unknown sections", () => {
    expect(
      generationErrors({
        effects: {},
        colors: { ...COLORS, "dark-band": "#1c2128" },
        borderWidth: { "light-frame": "1.5px" },
      }),
    ).toEqual([
      "effects: unknown section",
      "colors.dark-band: no light-band for the light theme",
      "borderWidth.light-frame: no dark-frame for the dark theme",
    ]);
  });

  it("makes tokens:check exit 1 with the offending path", () => {
    const root = repo();
    write(root, TOKENS_FILE, tokensText({ chamfer: { sm: 6 } }));
    expect(run("check", root)).toEqual({
      code: 1,
      out: `${TOKENS_FILE}: chamfer.sm: value must be a string`,
    });
  });
});

describe("SCSS duplicates", () => {
  const names = tokenNames(tokens());

  it("fails on a hand-written variable with a token name, with - or _", () => {
    const root = repo();
    write(
      root,
      "apps/site/app/page.module.scss",
      [
        "// $color-surface: #000; is a comment, /* not a block",
        "$color-surface: #000;",
        "/* $color-ink: #fff;",
        "   still a comment */",
        ".a { $color_surface : red; color: $color-surface; }",
        "$local-only: 1px;",
      ].join("\n"),
    );
    expect(findScssDuplicates(root, names)).toEqual([
      {
        file: "apps/site/app/page.module.scss",
        line: 2,
        variable: "$color-surface",
        token: "color-surface",
      },
      {
        file: "apps/site/app/page.module.scss",
        line: 5,
        variable: "$color_surface",
        token: "color-surface",
      },
    ]);
    const { code, out } = run("check", root);
    expect(code).toBe(1);
    expect(out).toContain(
      'apps/site/app/page.module.scss:2: SCSS variable $color-surface duplicates token "color-surface"',
    );
  });

  it("scans .sass files too", () => {
    const root = repo();
    write(root, "apps/site/app/theme.sass", ".a\n  $color-surface: #000\n");
    expect(findScssDuplicates(root, names)).toEqual([
      {
        file: "apps/site/app/theme.sass",
        line: 2,
        variable: "$color-surface",
        token: "color-surface",
      },
    ]);
  });

  it("does not scan the generated breakpoints partial", () => {
    const root = repo();
    expect(readFileSync(path.join(root, OUTPUTS.scss), "utf8")).toContain(
      "$bp-medium:",
    );
    expect(findScssDuplicates(root, names)).toEqual([]);
    write(root, "packages/public-ui/src/_local.scss", "$bp-medium: 700px;\n");
    expect(findScssDuplicates(root, names)).toMatchObject([
      {
        file: "packages/public-ui/src/_local.scss",
        line: 1,
        token: "bp-medium",
      },
    ]);
  });
});

describe("DESIGN.md drift", () => {
  it("reports nothing when reconciled and equal", () => {
    expect(designDrift(tokens(), designText())).toEqual([]);
  });

  it("ignores comment and whitespace edits", () => {
    const text = designText().replace("colors:\n", "colors:   # palette\n\n");
    expect(designDrift(tokens(), text)).toEqual([]);
  });

  it("section: names the changed section(s)", () => {
    const data = designData();
    data.effects["dark-glow"] = "0 0 16px {colors.dark-lit-glow}";
    data.chamfer.md = "10px";
    const warnings = designDrift(tokens(), designText(data));
    expect(warnings).toHaveLength(2); // plus the DESIGN.md-only chamfer.md
    expect(warnings[1]).toMatch(/^chamfer\.md: /);
    expect(warnings[0]).toContain(
      "changed since the last reconcile: chamfer, effects.",
    );
  });

  it("value: names the path and both values", () => {
    const data = designData();
    data.colors["dark-ink"] = "#ffffff";
    const warnings = designDrift(tokens(), designText(data));
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain("colors");
    expect(warnings[1]).toBe(
      'colors.dark-ink: DESIGN.md has "#ffffff", tokens.json has "#ebece8". ' +
        "Align the values or record a divergence with a reason.",
    );
  });

  it("value: a listed divergence suppresses the value warning", () => {
    const data = designData();
    data.colors["dark-ink"] = "#ffffff";
    const text = designText(data);
    const reconciled = tokens({
      reconciledWith: { source: SOURCE, sections: sectionHashes(text) },
      divergences: [
        EFFECT_DIVERGENCE,
        { path: "colors.dark-ink", reason: "contrast fix pending UX" },
      ],
    });
    expect(designDrift(reconciled, text)).toEqual([]);
  });

  it("value: a divergence without a reason does not suppress the warning", () => {
    const data = designData();
    data.colors["dark-ink"] = "#ffffff";
    const text = designText(data);
    const reconciled = tokens({
      reconciledWith: { source: SOURCE, sections: sectionHashes(text) },
      divergences: [
        EFFECT_DIVERGENCE,
        { path: "colors.dark-ink", reason: " " },
      ],
    });
    expect(designDrift(reconciled, text)).toEqual([
      'colors.dark-ink: DESIGN.md has "#ffffff", tokens.json has "#ebece8". ' +
        "Align the values or record a divergence with a reason.",
    ]);
  });

  it("DESIGN.md-only path: warns before and after reconcile", () => {
    const data = designData();
    data.colors["dark-rail"] = "#123456";
    const text = designText(data);
    const only =
      'colors.dark-rail: DESIGN.md has "#123456", tokens.json has no value. ' +
      "Add it to tokens.json or record a divergence with a reason.";
    const before = designDrift(tokens(), text);
    expect(before).toHaveLength(2);
    expect(before[0]).toContain("changed since the last reconcile: colors.");
    expect(before[1]).toBe(only);
    const after = parseTokens(reconcile(tokensText(), text));
    expect(designDrift(after, text)).toEqual([only]);
  });

  it("DESIGN.md-only path: a Light value warns like a Dark one", () => {
    const data = designData();
    data.colors["light-ink"] = "#000000";
    data.colors["light-rail"] = "#123456";
    const warnings = designDrift(tokens(), designText(data));
    expect(warnings).toHaveLength(3); // plus the changed section
    expect(warnings[1]).toMatch(/^colors\.light-ink: DESIGN\.md has "#000000"/);
    expect(warnings[2]).toMatch(/^colors\.light-rail: .*no value/);
  });

  it("DESIGN.md-only path: a typography note and a reasoned divergence are silent", () => {
    const data = designData();
    data.typography.body.note = "changed note";
    const text = designText(data);
    const reconciled = (divergences) =>
      tokens({
        reconciledWith: { source: SOURCE, sections: sectionHashes(text) },
        divergences,
      });
    expect(designDrift(reconciled([EFFECT_DIVERGENCE]), text)).toEqual([]);
    expect(designDrift(reconciled([]), text)).toEqual([
      'colors.dark-lit-glow: DESIGN.md has "#ffc21a6b", tokens.json has no value. ' +
        "Add it to tokens.json or record a divergence with a reason.",
    ]);
  });

  it("source unreadable: one warning, never throws", () => {
    expect(designDrift(tokens(), null)).toEqual([
      "Cannot read the token sections of DESIGN.md: no YAML frontmatter",
    ]);
    expect(designDrift(tokens(), "---\ncolors: [\n---\n")).toHaveLength(1);
  });

  it("tokens:drift prints ::warning annotations and exits 0", () => {
    const root = repo();
    rmSync(path.join(root, SOURCE));
    const { code, out } = run("drift", root);
    expect(code).toBe(0);
    expect(out).toMatch(
      /^::warning file=.*title=DESIGN\.md drift::Cannot read/,
    );
  });
});

describe("reconcile", () => {
  const changed = () => {
    const data = designData();
    data.colors["dark-ink"] = "#ffffff";
    return designText(data);
  };

  it("rewrites only the reconciledWith hashes; output is Prettier-stable", async () => {
    const before = tokensText({
      reconciledWith: { source: SOURCE, sections: {} },
    });
    const after = reconcile(before, changed());
    expect(await format(after, { parser: "json" })).toBe(after);
    const expected = JSON.parse(before);
    expected.reconciledWith.sections = sectionHashes(changed());
    expect(JSON.parse(after)).toEqual(expected);
    // integer-like keys keep their file position
    expect(after.indexOf('"0.5"')).toBeLessThan(after.indexOf('"4"'));
  });

  it("with a mismatch: the section warning goes, the value warning remains", () => {
    const after = parseTokens(reconcile(tokensText(), changed()));
    expect(designDrift(after, changed())).toEqual([
      'colors.dark-ink: DESIGN.md has "#ffffff", tokens.json has "#ebece8". ' +
        "Align the values or record a divergence with a reason.",
    ]);
  });

  it("tokens:reconcile writes tokens.json in place", () => {
    const root = repo({ reconciledWith: { source: SOURCE, sections: {} } });
    expect(run("reconcile", root).code).toBe(0);
    const written = loadTokens(path.join(root, TOKENS_FILE));
    expect(designDrift(written, designText())).toEqual([]);
  });
});
