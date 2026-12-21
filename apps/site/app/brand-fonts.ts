import localFont from "next/font/local";

// Each family's fallback is a metric-matched local face from
// @portfolio/public-ui base.css ("Portfolio … Fallback", refinement
// 2026-12-21), not next/font's generated Arial: on a cold cache the swap
// then changes the glyphs without moving the layout. Keep the two in step.

// The self-hosted brand faces of the font verdict (story 6.11), one
// next/font/local call per family. next/font hashes each family name, so the
// faces are reached only through their CSS variables: the layout puts the
// variable classes on <html>, and tokens.json's fontStacks start with these
// variables. Licences and provenance: ./fonts/README.md.

// Display: header identity, nav and the hero name (the likely LCP element).
// The only preloaded face.
export const displayFont = localFont({
  src: "./fonts/fira-sans-extra-condensed-800.woff2",
  weight: "800",
  style: "normal",
  display: "swap",
  preload: true,
  variable: "--font-face-display",
  adjustFontFallback: false,
  fallback: ["Portfolio Display Fallback"],
});

// Text: reading and UI.
export const textFont = localFont({
  src: [
    { path: "./fonts/fira-sans-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/fira-sans-600.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  preload: false,
  variable: "--font-face-text",
  adjustFontFallback: false,
  fallback: ["Portfolio Text Fallback"],
});

// Mono: labels, ids and the Language Switch. Instanced at wdth 87.5, so the
// face declares font-stretch 87.5% to match `font-stretch: 87.5%` in the
// label styles; weight stays a 500–600 variable axis.
export const monoFont = localFont({
  src: "./fonts/martian-mono-500-600.woff2",
  weight: "500 600",
  style: "normal",
  display: "swap",
  preload: false,
  variable: "--font-face-mono",
  adjustFontFallback: false,
  fallback: ["Portfolio Mono Fallback"],
  declarations: [{ prop: "font-stretch", value: "87.5%" }],
});
