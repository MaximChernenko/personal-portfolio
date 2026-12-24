// The link preview card (story 18.1, G1): no request, the same bytes for the
// same words, and its character list equal to what its font files hold.
import net from "node:net";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type CardText,
  cardWords,
  drawableCard,
  drawableCharacters,
  drawableText,
} from "./card-text";
import { cardFonts, renderCard, titleSize, withoutNetwork } from "./og-card";
import { indexablePages, pageFacts } from "./page-metadata";
import { readSiteExport } from "./site-export";

const fonts = cardFonts(path.join(__dirname, ".."));
const data = readSiteExport(
  path.join(__dirname, "../fixtures/site-export.json"),
);
const WHO = {
  name: "Максим Черненко",
  professionalTitle: "Senior Frontend Engineer",
};

/** The code points of a font's Unicode BMP `cmap`, format 4. */
function codePoints(font: Buffer): Set<number> {
  const tables = font.readUInt16BE(4);
  const records = Array.from({ length: tables }, (_, i) => 12 + i * 16);
  const record = records.find(
    (at) => font.toString("latin1", at, at + 4) === "cmap",
  )!;
  const cmap = font.readUInt32BE(record + 8);
  const at = Array.from(
    { length: font.readUInt16BE(cmap + 2) },
    (_, i) => cmap + 4 + i * 8,
  )
    .filter((entry) => font.readUInt16BE(entry) === 3)
    .map((entry) => cmap + font.readUInt32BE(entry + 4))[0]!;
  expect(font.readUInt16BE(at)).toBe(4);
  const size = font.readUInt16BE(at + 6);
  const column = (index: number) => at + 14 + index * size + (index && 2);
  const points = new Set<number>();
  for (let i = 0; i < size; i += 2) {
    const end = font.readUInt16BE(column(0) + i);
    const start = font.readUInt16BE(column(1) + i);
    const delta = font.readUInt16BE(column(2) + i);
    const offsetAt = column(3) + i;
    const offset = font.readUInt16BE(offsetAt);
    for (let code = start; code <= end && code !== 0xffff; code += 1) {
      const glyph =
        offset === 0
          ? code + delta
          : font.readUInt16BE(offsetAt + offset + (code - start) * 2);
      if ((glyph & 0xffff) !== 0) points.add(code);
    }
  }
  return points;
}

/** A PNG's width and height, from its header. */
function pngSize(png: ArrayBuffer): [number, number] {
  const bytes = Buffer.from(png);
  expect(bytes.toString("latin1", 1, 4)).toBe("PNG");
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

const same = (a: ArrayBuffer, b: ArrayBuffer) =>
  Buffer.from(a).equals(Buffer.from(b));

describe("the characters a card can draw", () => {
  it("are exactly those both font files have, but CR and the BOM, which no text holds", () => {
    const listed = drawableCharacters().map((c) => c.codePointAt(0)!);
    for (const font of [fonts.text, fonts.display]) {
      const held = [...codePoints(font)].filter(
        (code) => code !== 0x0d && code !== 0xfeff,
      );
      expect(held.sort((a, b) => a - b)).toEqual(listed);
    }
  });

  it("include the Ukrainian alphabet and exclude emoji and CJK", () => {
    const card = (title: string): CardText => ({ title, ...WHO });
    const alphabet = "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя’ʼ«»№₴—";
    const both = card(alphabet + alphabet.toUpperCase());
    expect(drawableCard(both)).toEqual(both);
    // A name or a professional title counts as the title does.
    expect(drawableCard({ ...card("A"), name: "名前" })).toBeUndefined();
    expect(
      drawableCard({ ...card("A"), professionalTitle: "✨" }),
    ).toBeUndefined();
    expect(cardWords({ section: "S", title: "T", ...WHO })).toBe(
      "S — T — Максим Черненко — Senior Frontend Engineer",
    );
  });
});

describe("drawableText", () => {
  it.each([
    // Common signs become the nearest the faces have.
    ["Monolith → Services", "Monolith › Services"],
    ["Моноліт ➡️ сервіси", "Моноліт › сервіси"],
    ["A ← B ↔ C", "A ‹ B – C"],
    ["p95 ≤ 200 ms, ≈ 2×", "p95 <= 200 ms, ~ 2×"],
    ["Non\u2011breaking\u202fspace", "Non-breaking space"],
    // Emoji go, with the gap or separator they leave.
    ["Rocket 🚀 launch", "Rocket launch"],
    ["🚀 Launch 👩‍💻", "Launch"],
    ["🚀 — Launch", "Launch"],
    ["Launch: 🚀", "Launch"],
    ["Fast ⚡, safe 🔒!", "Fast, safe!"],
    ["Made in 🇺🇦 👍🏽", "Made in"],
    ["Step 1️⃣", "Step 1"],
    // Drawable signs that count as emoji stay, and so does the rest.
    ["React® & Vue™ ©", "React® & Vue™ ©"],
    ["C++ .NET 🚀", "C++ .NET"],
    ["Мій".normalize("NFD"), "Мій"],
  ])("%s becomes %s", (text, drawn) => {
    expect(drawableText(text)).toBe(drawn);
  });

  it.each(["日本語", "Rocket 🚀 日本語", "∑ of parts", "🚀 👩‍💻"])(
    "gives up on %s: its meaning would be lost",
    (text) => {
      expect(drawableText(text)).toBeUndefined();
    },
  );
});

describe("renderCard with the network blocked (G1)", () => {
  const connect = vi.spyOn(net.Socket.prototype, "connect");
  const fetchSpy = vi.spyOn(globalThis, "fetch");
  beforeEach(() => {
    connect.mockReset().mockImplementation(() => {
      throw new Error("The network is blocked.");
    });
    fetchSpy.mockClear();
  });
  afterEach(() => {
    expect(connect).not.toHaveBeenCalled();
    for (const [input] of fetchSpy.mock.calls) {
      expect(String(input).slice(0, 5)).toBe("data:");
    }
  });

  it("draws every page of the fixture twice with the same bytes, 1200×630 and under 300 KB", async () => {
    for (const ref of indexablePages(data)) {
      const { lang, card } = pageFacts(ref, data);
      const png = await renderCard(lang, card, fonts);
      expect(pngSize(png)).toEqual([1200, 630]);
      expect(png.byteLength).toBeLessThan(300_000);
      expect(same(png, await renderCard(lang, card, fonts))).toBe(true);
    }
  });

  it("draws every character it accepts without asking for another font", async () => {
    const characters = drawableCharacters();
    for (let at = 0; at < characters.length; at += 60) {
      const title = characters.slice(at, at + 60).join("");
      await renderCard(
        "en",
        { section: "S", title, name: title, professionalTitle: title },
        fonts,
      );
    }
  });

  it("draws a title without its emoji, and the fixed card for one with CJK, the same twice", async () => {
    const draw = (title: string, lang: "en" | "uk" = "en") =>
      renderCard(lang, drawableCard({ section: "Work", title, ...WHO }), fonts);
    const rocket = await draw("Rocket → 🚀 orbit");
    expect(same(await draw("Rocket → 🚀 orbit"), rocket)).toBe(true);
    expect(same(await draw("Rocket › orbit"), rocket)).toBe(true);
    const fixed = await renderCard("en", undefined, fonts);
    expect(same(rocket, fixed)).toBe(false);
    expect(same(await draw("Rocket 🚀 日本語"), fixed)).toBe(true);
    expect(same(await draw("Rocket 🚀 日本語", "uk"), fixed)).toBe(false);
  });
});

describe("titleSize", () => {
  it("is large for a short title and smaller where its lines or a word would not fit", () => {
    expect(titleSize("Work")).toBe(132);
    expect(titleSize("Maksym Chernenko")).toBe(132);
    // Few characters, but long words that leave their lines half empty.
    expect(titleSize("Для документообігу для")).toBe(100);
    expect(titleSize("Керування впровадження впровадження документами")).toBe(
      76,
    );
    // One word of 29 letters stays whole.
    expect(titleSize("дихлордифенілтрихлорметилметан")).toBeLessThan(76);
    expect(titleSize("Щ".repeat(200))).toBe(50);
  });
});

describe("withoutNetwork", () => {
  it("rejects when a request was tried, even one whose failure was swallowed", async () => {
    const { fetch } = globalThis;
    await expect(
      withoutNetwork(async () => {
        await fetch_("https://fonts.googleapis.com/css2").catch(() => null);
        return "drawn";
      }),
    ).rejects.toThrow("A link preview card tried a request.");
    // The next one starts clean, with the process's own fetch back after it.
    await expect(withoutNetwork(async () => "drawn")).resolves.toBe("drawn");
    expect(globalThis.fetch).toBe(fetch);
  });
});

/** `fetch` as the renderer calls it: looked up when called. */
function fetch_(url: string) {
  return globalThis.fetch(url);
}
