import localFont from "next/font/local";

// Each family's fallback is a metric-matched local face from
// @portfolio/public-ui base.css ("Portfolio … Fallback", refinement
// 2026-12-21), not next/font's generated Arial: on a cold cache the swap
// then changes the glyphs without moving the layout. Keep the two in step.

// The brand faces in the CMS register (story 8.1; DESIGN.md "CMS visual
// register"), one next/font/local call per family, as apps/site does. The
// layout puts the variable classes on <html>; tokens.css's font stacks start
// with these variables. Licences and provenance: ./fonts/README.md.

// Text: every CMS reading and editing surface. Preloaded: the sign-in form
// and the list are text.
export const textFont = localFont({
  src: [
    { path: "./fonts/fira-sans-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/fira-sans-600.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  preload: true,
  variable: "--font-face-text",
  adjustFontFallback: false,
  fallback: ["Portfolio Text Fallback"],
});

// Display: the page H1 (`heading-section`) only.
export const displayFont = localFont({
  src: "./fonts/fira-sans-extra-condensed-800.woff2",
  weight: "800",
  style: "normal",
  display: "swap",
  preload: false,
  variable: "--font-face-display",
  adjustFontFallback: false,
  fallback: ["Portfolio Display Fallback"],
});

// Mono: metadata only (state chips, timestamps, table headers). Instanced at
// wdth 87.5, so the face declares the matching font-stretch.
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
