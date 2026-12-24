// The link preview card of a page (story 18.1, D6, G1): one 1200×630 PNG at
// `<page>og.png`, drawn at build time in the dark theme with two of the
// site's own faces.
//
// The renderer behind `next/og` asks Google Fonts or an emoji CDN for every
// character its fonts lack, which would send page content to a third party
// and make the image depend on the network. So a card gets only characters
// both faces have, or fixed text (./card-text), and while a card renders every
// request is refused and fails the build, should the renderer still try one.
import { readFileSync } from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import type { Locale, RouteRef } from "@portfolio/contracts";
import { dictionary, identity } from "@portfolio/public-ui/site";
import { tokens } from "@portfolio/public-ui/tokens";
import type { CardText } from "./card-text";
import { CARD_SIZE, pageFacts } from "./page-metadata";
import { siteExport } from "./site-export";

const DISPLAY = "Fira Sans Extra Condensed";
const TEXT = "Fira Sans";

const COLORS = tokens.colors;

interface CardFonts {
  readonly display: Buffer;
  readonly text: Buffer;
}

/**
 * The card's faces: the site's WOFF2 files unpacked, because the renderer
 * reads no WOFF2 (fonts/README.md). Read from the app directory, the working
 * directory of `next build`; never served.
 */
export function cardFonts(appDir: string = process.cwd()): CardFonts {
  const read = (file: string) =>
    readFileSync(path.join(appDir, "app/fonts/og", file));
  return {
    display: read("fira-sans-extra-condensed-800.ttf"),
    text: read("fira-sans-400.ttf"),
  };
}

const TITLE_WIDTH = 1036;
const TITLE_MAX_HEIGHT = 340;
const TITLE_LINE_HEIGHT = 1.04;
/** Room below the last line for its descenders, as a part of the size. */
const TITLE_DESCENT = 0.15;

/** How many lines `title` wraps to with `perLine` letters on each. */
function lineCount(title: string, perLine: number): number {
  let lines = 1;
  let used = 0;
  for (const word of title.trim().split(/\s+/u)) {
    const length = [...word].length;
    if (used > 0 && used + 1 + length > perLine) {
      lines += 1;
      used = 0;
    }
    used += (used > 0 ? 1 : 0) + length;
    // A word longer than a line is broken.
    lines += Math.ceil(used / perLine) - 1;
    used -= (Math.ceil(used / perLine) - 1) * perLine;
  }
  return lines;
}

/**
 * A card's title size, in pixels: the largest at which every word stays whole
 * and all lines fit, or the smallest. A letter counts as 0.52 of the size,
 * the width of a wide one, so a real title takes no more lines than counted.
 */
export function titleSize(title: string): number {
  const smallest = 50;
  const word = Math.max(...title.split(/\s+/u).map((w) => [...w].length));
  const fits = (size: number) => {
    const perLine = Math.floor(TITLE_WIDTH / (0.52 * size));
    const lines = lineCount(title, perLine);
    const height = (lines * TITLE_LINE_HEIGHT + TITLE_DESCENT) * size;
    return word <= perLine && height <= TITLE_MAX_HEIGHT;
  };
  return [132, 100, 76, 68, 60].find(fits) ?? smallest;
}

const oneLine = {
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
} as const;

/** The card. Without `card` it is the fixed one, in the page's language. */
function Card({ card, fallback }: { card?: CardText; fallback: string }) {
  const title = card?.title ?? fallback;
  const size = titleSize(title);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: "56px 72px 60px",
        borderLeft: `20px solid ${COLORS["dark-signal"]}`,
        backgroundColor: COLORS["dark-surface"],
        color: COLORS["dark-ink"],
        fontFamily: TEXT,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          height: 56,
          fontFamily: DISPLAY,
          fontSize: 44,
          lineHeight: 1,
        }}
      >
        <div style={{ display: "flex", color: COLORS["dark-signal-text"] }}>
          {card?.section ?? ""}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 84,
            height: 56,
            backgroundColor: COLORS["dark-signal"],
            color: COLORS["dark-signal-ink"],
          }}
        >
          {identity.monogram}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          maxHeight: TITLE_MAX_HEIGHT,
          overflow: "hidden",
          fontFamily: DISPLAY,
          fontSize: size,
          lineHeight: TITLE_LINE_HEIGHT,
          paddingBottom: Math.floor(size * TITLE_DESCENT),
          wordBreak: "break-word",
        }}
      >
        {title}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          paddingTop: 20,
          borderTop: `2px solid ${COLORS["dark-line-strong"]}`,
        }}
      >
        {card?.name !== undefined && (
          <div
            style={{ ...oneLine, display: "flex", fontSize: 36, height: 46 }}
          >
            {card.name}
          </div>
        )}
        <div
          style={{
            ...oneLine,
            display: "flex",
            height: 40,
            fontSize: 30,
            color: COLORS["dark-ink-muted"],
          }}
        >
          {card?.professionalTitle ?? ""}
        </div>
      </div>
    </div>
  );
}

let lastRender: Promise<unknown> = Promise.resolve();

/**
 * Runs `render` with every request refused, and rejects when one was tried,
 * whatever the renderer made of the refusal (it only logs a missing font).
 * A `data:` address is no request: the renderer loads its own WebAssembly
 * from one. One card at a time, because `fetch` is the whole process's.
 */
export function withoutNetwork<T>(render: () => Promise<T>): Promise<T> {
  const run = async () => {
    const { fetch } = globalThis;
    let tried = false;
    globalThis.fetch = (input, init) => {
      if (typeof input === "string" && input.startsWith("data:")) {
        return fetch(input, init);
      }
      tried = true;
      return Promise.reject(new Error("A card renders without the network."));
    };
    const [result] = await Promise.allSettled([render()]);
    globalThis.fetch = fetch;
    if (tried) throw new Error("A link preview card tried a request.");
    if (result.status === "rejected") throw result.reason;
    return result.value;
  };
  const result = lastRender.then(run);
  lastRender = result.catch(() => undefined);
  return result;
}

/** The PNG of `card` (`drawableCard`), or of the fixed one in `lang`. */
export function renderCard(
  lang: Locale,
  card: CardText | undefined,
  fonts: CardFonts = cardFonts(),
): Promise<ArrayBuffer> {
  return withoutNetwork(() =>
    new ImageResponse(
      <Card card={card} fallback={dictionary(lang).previewFallback} />,
      {
        ...CARD_SIZE,
        fonts: [
          { name: TEXT, data: fonts.text, weight: 400, style: "normal" },
          { name: DISPLAY, data: fonts.display, weight: 800, style: "normal" },
        ],
      },
    ).arrayBuffer(),
  );
}

const pngResponse = (png: ArrayBuffer) =>
  new Response(png, { headers: { "Content-Type": "image/png" } });

/** The response of a page's `og.png` route. */
export async function cardResponse(ref: RouteRef): Promise<Response> {
  const { lang, card } = pageFacts(ref, siteExport());
  return pngResponse(await renderCard(lang, card));
}

/** The fixed card's response, for an address that shows no page. */
export async function fixedCardResponse(lang: Locale): Promise<Response> {
  return pngResponse(await renderCard(lang, undefined));
}
