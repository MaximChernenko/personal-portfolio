// Contrast of the token pairs in use, in each theme on its own (story 17.1;
// WCAG 2.2 AA, NFR-A11Y-1). axe cannot judge text over the chamfered
// pseudo-element fills, so this is the proof for them: every pair of
// DESIGN.md "Contrast targets", with the ratio it states, and every pair the
// CMS uses. Text needs 4.5:1; control edges, graphics and focus need 3:1.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadTokens, TOKENS_FILE } from "./tokens.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const colors = loadTokens(path.join(ROOT, TOKENS_FILE)).get("colors");

const TEXT = 4.5;
const EDGE = 3;
const THEMES = ["dark", "light"];

const channels = (hex) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance(hex) {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** `share` of `top` over `base`, as `color-mix(in srgb, …)` paints it. */
function mix(top, base, share) {
  const [a, b] = [channels(top), channels(base)];
  return `#${a
    .map((value, i) => Math.round(value * share + b[i] * (1 - share)))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** A token's own alpha (its last two of eight digits). */
const alpha = (hex) =>
  hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1;

/** `name` painted over `base`, by its own alpha. */
function paint(theme, name, base) {
  const top = colors.get(`${theme}-${name}`);
  return mix(top, base, alpha(top));
}

// The page ground's extremes under the effects (story 17.2): the Dark wash's
// peak; the Light sheen's darkest stop, and its lightest under the streak
// (packages/public-ui/src/styles/_layout.scss: 34% of `engrave`). DESIGN.md's
// text grounds are the worst case, the first of each.
const GROUNDS = {
  dark: [
    paint("dark", "wash", colors.get("dark-surface")),
    colors.get("dark-surface"),
  ],
  light: [
    colors.get("light-sheen-bottom"),
    mix(colors.get("light-engrave"), colors.get("light-sheen-top"), 0.34),
  ],
};
const WORST_GROUND = { dark: GROUNDS.dark[0], light: GROUNDS.light[0] };

function role(theme, name) {
  if (name === "worst-ground") return WORST_GROUND[theme];
  const value = colors.get(`${theme}-${name}`);
  if (value === undefined) throw new Error(`no ${theme}-${name}`);
  return value;
}

// [foreground, background, threshold, DESIGN.md's Dark ratio, its Light one]
const DESIGN_PAIRS = [
  ["ink", "worst-ground", TEXT, 15.34, 13.37],
  ["ink", "surface-raised", TEXT, 14.87, 17.2],
  ["ink", "surface-sunken", TEXT, 16.81, 16.58],
  ["ink", "surface-chrome", TEXT, 15.83, 16.58],
  ["ink-muted", "worst-ground", TEXT, 7.3, 6.39],
  ["ink-muted", "surface-raised", TEXT, 7.08, 8.22],
  ["band-ink", "band", TEXT, 13.64, 15.19],
  ["signal", "band", TEXT, 10.01, 9.53],
  ["data", "worst-ground", TEXT, 11.67, 5.49],
  ["data", "surface-raised", TEXT, 11.32, 7.06],
  ["data", "surface-chrome", TEXT, 12.04, 6.81],
  ["data", "surface-sunken", TEXT, 12.79, 6.81],
  ["signal-text", "surface-raised", TEXT, 10.91, 6.97],
  ["signal-text", "worst-ground", TEXT, 11.26, 5.42],
  ["signal-ink", "signal", TEXT, 11.98, 10.91],
  ["line-strong", "worst-ground", EDGE, 3.71, 4.3],
  ["line-strong", "surface-raised", EDGE, 3.6, 5.53],
  ["line-strong", "surface-chrome", EDGE, 3.83, 5.33],
  ["line-strong", "surface-sunken", EDGE, 4.06, 5.33],
  ["frame", "worst-ground", EDGE, 3.71, 12.26],
  ["focus", "worst-ground", EDGE, 11.67, 4.15],
  ["focus", "surface-raised", EDGE, 11.32, 5.34],
  ["level-marker", "surface", EDGE, 6.15, 4.7],
];

const SURFACES = [
  "surface",
  "surface-raised",
  "surface-sunken",
  "surface-chrome",
];
const on = (names, backgrounds, threshold) =>
  names.flatMap((name) =>
    backgrounds.map((background) => [name, background, threshold]),
  );

// The public site's and the CMS's other pairs.
const USED_PAIRS = [
  ...on(["ink", "ink-muted", "data", "signal-text", "error"], SURFACES, TEXT),
  ...on(["label-personal", "label-commercial"], SURFACES, TEXT),
  // Control edges, frames and the focus ring; hovered, open, error edges.
  ...on(
    ["line-strong", "frame", "focus", "ink", "ink-muted", "error", "data"],
    SURFACES,
    EDGE,
  ),
  // Inverted plates: pressed, chosen and checked fills, the pressed Theme
  // switch, a locale's error mark.
  ["surface", "ink", TEXT],
  ["surface", "error", TEXT],
  // Inline code, and the primary button's plate against the page.
  ["band-ink", "band", TEXT],
  ["signal-ink", "signal", TEXT],
  ["signal-edge", "surface", EDGE],
  ["signal-edge", "surface-chrome", EDGE],
];

const name = (theme, pair) => `${theme}-${pair}`;

describe.each(THEMES)("%s contrast", (theme) => {
  it("DESIGN.md's load-bearing pairs pass, at the ratios it states", () => {
    const index = THEMES.indexOf(theme);
    for (const [text, ground, threshold, ...stated] of DESIGN_PAIRS) {
      const value = ratio(role(theme, text), role(theme, ground));
      const pair = `${name(theme, text)} on ${ground}`;
      expect(value, pair).toBeGreaterThanOrEqual(threshold);
      expect(value, `${pair}: DESIGN.md's ratio`).toBeCloseTo(stated[index], 1);
    }
  });

  it("what the page ground carries passes on its darkest and lightest point", () => {
    for (const ground of GROUNDS[theme]) {
      for (const [name, threshold] of [
        ["ink", TEXT],
        ["ink-muted", TEXT],
        ["data", TEXT],
        ["signal-text", TEXT],
        ["label-personal", TEXT],
        ["label-commercial", TEXT],
        ["line-strong", EDGE],
        ["frame", EDGE],
        ["focus", EDGE],
        ["signal-edge", EDGE],
      ]) {
        expect(
          ratio(role(theme, name), ground),
          `${name} on ${ground}`,
        ).toBeGreaterThanOrEqual(threshold);
      }
    }
  });

  // Decoration, but a slab nobody sees is not worth its paint.
  it("a plate's slab shows on the ground, and only one theme has each effect", () => {
    const surface = colors.get(`${theme}-surface`);
    expect(ratio(paint(theme, "slab", surface), surface)).toBeGreaterThan(1.05);
    const own = {
      dark: ["lit-edge", "lit-glow", "wash"],
      light: ["engrave", "sheen-top", "sheen-bottom"],
    };
    const [mine, others] =
      theme === "dark" ? [own.dark, own.light] : [own.light, own.dark];
    for (const name of mine)
      expect(alpha(colors.get(`${theme}-${name}`)), name).toBeGreaterThan(0);
    for (const name of others)
      expect(alpha(colors.get(`${theme}-${name}`)), name).toBe(0);
  });

  it("every other pair in use passes", () => {
    for (const [text, ground, threshold] of USED_PAIRS) {
      expect(
        ratio(role(theme, text), role(theme, ground)),
        `${name(theme, text)} on ${ground}`,
      ).toBeGreaterThanOrEqual(threshold);
    }
  });

  // apps/cms/styles/_cms.scss `$state-fill` and `$state-edge`: they show, and
  // the text on the fill stays readable.
  it("the CMS's state fill and edge stand out, and keep their text readable", () => {
    // The gutter and the EN / УКР switch (ground, and cards: raised), the
    // toolbar (sunken) and the nav column (chrome).
    for (const surface of SURFACES) {
      const base = role(theme, surface);
      const fill = mix(role(theme, "line"), base, 0.4);
      // Dark's card is its lightest surface: 1.08:1 there.
      const dark = surface === "surface-raised" ? 1.07 : 1.09;
      expect(ratio(fill, base), `fill on ${surface}`).toBeGreaterThan(
        theme === "light" ? 1.2 : dark,
      );
      expect(ratio(role(theme, "ink"), fill)).toBeGreaterThanOrEqual(TEXT);
    }
    const edge = mix(role(theme, "ink"), role(theme, "frame"), 0.4);
    expect(ratio(edge, role(theme, "surface-sunken"))).toBeGreaterThan(EDGE);
    expect(ratio(edge, role(theme, "line-strong"))).toBeGreaterThan(1.5);
  });
});

// apps/cms/styles/_cms.scss `$nav-hover-fill` and `$nav-current-fill`.
it.each(THEMES)(
  "%s: the CMS navigation's current row stands out more than a hovered one, and both stay readable",
  (theme) => {
    const chrome = role(theme, "surface-chrome");
    const hover = mix(role(theme, "line"), chrome, 0.25);
    const current = mix(role(theme, "line"), chrome, 0.6);
    // Before: `surface-raised`, 1.04:1 in Light and 1.06:1 in Dark.
    const [atLeast, apart] = theme === "light" ? [1.4, 1.25] : [1.12, 1.07];
    expect(ratio(current, chrome)).toBeGreaterThan(atLeast);
    expect(ratio(current, hover)).toBeGreaterThan(apart);
    expect(ratio(hover, chrome)).toBeGreaterThan(1.04);
    expect(ratio(role(theme, "ink"), current)).toBeGreaterThanOrEqual(TEXT);
    expect(ratio(role(theme, "focus"), current)).toBeGreaterThanOrEqual(EDGE);
  },
);

// packages/public-ui/src/styles/_states.scss, in both apps (story 17.2): a
// hovered or pressed fill stands out from its surface (1.15:1; in Light a
// weaker one does not show) and from each other, and the text on it stays
// readable.
describe.each(THEMES)("%s interactive states", (theme) => {
  const own = (name) => role(theme, name);

  it("a secondary control's hover and press", () => {
    const [hover, press] =
      theme === "light"
        ? [
            ["line", 0.4],
            ["line", 0.75],
          ]
        : [
            ["line", 0.8],
            ["line-strong", 0.4],
          ];
    // The Preview bar's buttons sit on Dark's band; their edges change too.
    for (const surface of SURFACES) {
      const base = own(surface);
      const hovered = mix(own(hover[0]), base, hover[1]);
      const pressed = mix(own(press[0]), base, press[1]);
      expect(ratio(hovered, base), surface).toBeGreaterThanOrEqual(1.15);
      expect(ratio(pressed, hovered), surface).toBeGreaterThanOrEqual(1.15);
      expect(ratio(own("ink"), hovered)).toBeGreaterThanOrEqual(TEXT);
      expect(ratio(own("ink"), pressed)).toBeGreaterThanOrEqual(TEXT);
    }
    const edge = mix(own("ink"), own("frame"), 0.4);
    expect(ratio(edge, own("line-strong"))).toBeGreaterThan(1.5);
  });

  it("the signal plate's", () => {
    const rest = own("signal");
    const light = own(theme === "light" ? "surface-raised" : "ink");
    const hovered = mix(light, rest, 0.24);
    const pressed = mix(own("signal-ink"), rest, 0.09);
    // Lighter, then darker than at rest, and never far from its yellow (story
    // 19.2); the edge's two widths carry the rest of the difference.
    expect(ratio(hovered, rest)).toBeGreaterThanOrEqual(1.05);
    expect(ratio(pressed, rest)).toBeGreaterThanOrEqual(1.15);
    expect(ratio(pressed, rest)).toBeLessThan(1.25);
    expect(ratio(pressed, hovered)).toBeGreaterThanOrEqual(1.25);
    for (const fill of [hovered, pressed]) {
      expect(ratio(own("signal-ink"), fill)).toBeGreaterThanOrEqual(TEXT);
    }
  });

  // `row-hover-fill` and `row-press-fill` (story 20.3, Owner 2026-12-30): a
  // row's is far quieter in Light than a control's, and the row's line, its
  // focus rails and the press say the rest.
  it("a linked row's hover and press", () => {
    const [hover, press] =
      theme === "light"
        ? [
            ["line", 0.14],
            ["line", 0.4],
          ]
        : [
            ["line", 0.8],
            ["line-strong", 0.4],
          ];
    const base = own("surface");
    const hovered = mix(own(hover[0]), base, hover[1]);
    const pressed = mix(own(press[0]), base, press[1]);
    expect(ratio(hovered, base)).toBeGreaterThan(1.05);
    if (theme === "light") expect(ratio(hovered, base)).toBeLessThan(1.12);
    expect(ratio(pressed, hovered)).toBeGreaterThanOrEqual(1.1);
    for (const fill of [hovered, pressed]) {
      for (const text of ["ink", "ink-muted", "data", "signal-text"]) {
        expect(ratio(own(text), fill), text).toBeGreaterThanOrEqual(TEXT);
      }
      expect(ratio(own("focus"), fill)).toBeGreaterThanOrEqual(EDGE);
    }
  });

  it("an inverted plate's and a chosen fill's: still inverted", () => {
    const tone = (share) => mix(own("ink"), own("surface"), share);
    expect(ratio(tone(0.88), own("ink"))).toBeGreaterThanOrEqual(1.15);
    expect(ratio(tone(0.78), tone(0.88))).toBeGreaterThanOrEqual(1.15);
    expect(ratio(own("surface"), tone(0.78))).toBeGreaterThanOrEqual(TEXT);
  });

  it("the CMS navigation's current row: its hover and press only strengthen it", () => {
    const chrome = own("surface-chrome");
    const current = mix(own("line"), chrome, 0.6);
    const hovered = mix(own("line"), chrome, theme === "light" ? 0.85 : 1);
    const pressed = mix(own("line-strong"), chrome, 0.55);
    const steps = [current, hovered, pressed].map((fill) =>
      ratio(fill, chrome),
    );
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(ratio(hovered, current)).toBeGreaterThan(1.1);
    expect(ratio(pressed, hovered)).toBeGreaterThanOrEqual(1.15);
    expect(ratio(own("ink"), pressed)).toBeGreaterThanOrEqual(TEXT);
  });

  it("the destructive button's tint and the ADR port's", () => {
    const raised = own("surface-raised");
    const tint = mix(own("error"), raised, 0.12);
    // Dark's is 1.14:1 beside a 1px edge; a press doubles that edge.
    expect(ratio(tint, raised)).toBeGreaterThanOrEqual(1.13);
    expect(ratio(own("error"), tint)).toBeGreaterThanOrEqual(TEXT);
    for (const face of ["surface", "surface-raised"]) {
      const tinted = mix(own("data"), own(face), 0.14);
      expect(ratio(own("data"), tinted), face).toBeGreaterThanOrEqual(TEXT);
    }
  });
});

// packages/public-ui/src/styles/_ground.scss: 35% of `grid-line`.
it("the structural grid keeps `line` in Dark and paints V2's fainter colour in Light", () => {
  expect(role("dark", "grid-line")).toBe(role("dark", "line"));
  expect(mix(role("light", "grid-line"), role("light", "surface"), 0.35)).toBe(
    "#d8dbdb",
  );
});

it("the Preview bar's Dark pairs pass, whatever theme is shown", () => {
  for (const [text, threshold] of [
    ["band-ink", TEXT],
    ["ink", TEXT],
    ["line-strong", EDGE],
    ["focus", EDGE],
  ]) {
    expect(
      ratio(role("dark", text), role("dark", "band")),
      text,
    ).toBeGreaterThanOrEqual(threshold);
  }
});
