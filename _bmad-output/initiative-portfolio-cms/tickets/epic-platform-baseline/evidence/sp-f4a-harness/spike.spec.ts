// SP-F4a disposable spike: drives every matrix row through the real editor
// and writes results.json. Soft expectations mark findings; they never stop
// the run, and results.json is written even when some fail.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { expect, test, type Page } from "@playwright/test";
import { candidateDoc, fromTiptap, toTiptap, OutOfSubsetError } from "./candidate";
import {
  clipboardEventFixtureId,
  clipboardEventPlainText,
  invalidStoredBodies,
  outOfSubsetTiptapJson,
  pasteFixtures,
  roundTripSamples,
  type PasteFixture,
} from "./samples";

type Class = "exact" | "normalized" | "loss/unsupported";
type Para = { type: string; content?: { type: string; text: string }[] };
type Doc = { type: string; content?: Para[] };

const RESULTS = path.join(__dirname, "results.json");

// Strings travel as JSON text so lone surrogates and controls arrive intact.
async function call<T>(page: Page, fn: string, ...args: unknown[]): Promise<T> {
  const out = await page.evaluate(
    async ([name, a]) => {
      const spike = window.spike as unknown as Record<string, (...x: unknown[]) => unknown>;
      return JSON.stringify(await spike[name](...(JSON.parse(a) as unknown[])));
    },
    [fn, JSON.stringify(args)] as const,
  );
  return JSON.parse(out) as T;
}

const short = (v: unknown) => {
  const s = JSON.stringify(v);
  return s === undefined ? "undefined" : s.length > 160 ? `${s.slice(0, 160)}…` : s;
};

function diff(a: unknown, b: unknown, at = "$"): string[] {
  if (isDeepStrictEqual(a, b)) return [];
  if (Array.isArray(a) && Array.isArray(b)) {
    const out: string[] = [];
    if (a.length !== b.length) out.push(`${at}.length: ${a.length} → ${b.length}`);
    for (let i = 0; i < Math.min(a.length, b.length); i++) out.push(...diff(a[i], b[i], `${at}[${i}]`));
    return out;
  }
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].flatMap((k) =>
      diff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`),
    );
  }
  return [`${at}: ${short(a)} → ${short(b)}`];
}

// The expected ProseMirror normalizations, named up front (plan Design Notes).
// Applied to the input to explain a difference; never used to hide one.
function expectedNormalization(body: Doc): { doc: Doc; causes: string[] } {
  const causes = new Set<string>();
  let content = (body.content ?? []).map((para) => {
    if (para.content && para.content.length === 0) {
      causes.add("empty `content: []` omitted: Node.toJSON writes content only when childCount > 0");
      return { type: "paragraph" };
    }
    if (para.content && para.content.length > 1) {
      causes.add("adjacent text nodes joined: Fragment.fromArray merges same-mark text nodes on load");
      return { type: "paragraph", content: [{ type: "text", text: para.content.map((t) => t.text).join("") }] };
    }
    return para;
  });
  if (content.length === 0) {
    causes.add("empty doc filled with one empty paragraph: doc content is `block+`");
    content = [{ type: "paragraph" }];
  }
  return { doc: { type: "doc", content }, causes: [...causes] };
}

const paraTexts = (doc: Doc) => (doc.content ?? []).map((p) => (p.content ?? []).map((t) => t.text).join(""));
const sha = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
const chars = (doc: Doc) => paraTexts(doc).reduce((n, t) => n + t.length, 0);
const errText = (e: unknown) => (e instanceof OutOfSubsetError ? e.issues.join("; ") : String(e));

function versions() {
  const nm = path.join(__dirname, "node_modules");
  const v = (p: string) => (JSON.parse(readFileSync(path.join(nm, p, "package.json"), "utf8")) as { version: string }).version;
  const pm = path.join(nm, ".pnpm");
  const pmPkgs = Object.fromEntries(
    ["prosemirror-model", "prosemirror-view", "prosemirror-state", "prosemirror-transform"].map((name) => {
      const dir = readdirSync(pm).find((d) => d.startsWith(`${name}@`));
      return [name, dir ? dir.split("@")[1] : "missing"];
    }),
  );
  const rootPkg = (name: string) =>
    (JSON.parse(readFileSync(require.resolve(`${name}/package.json`), "utf8")) as { version: string }).version;
  return {
    node: process.version,
    "@playwright/test": rootPkg("@playwright/test"),
    vite: rootPkg("vite"),
    "@tiptap/core": v("@tiptap/core"),
    "@tiptap/pm": v("@tiptap/pm"),
    "@tiptap/extension-document": v("@tiptap/extension-document"),
    "@tiptap/extension-paragraph": v("@tiptap/extension-paragraph"),
    "@tiptap/extension-text": v("@tiptap/extension-text"),
    zod: v("zod"),
    ...pmPkgs,
  };
}

type LoadResult = { output: Doc | null; contentError: string | null; thrown: string | null; ms: number; domParagraphs: string[] };
type PasteResult = { handled: boolean; output: Doc; xss: number; domElements: string[]; domAttributes: string[]; defaultPrevented?: boolean };

function classifyPaste(f: PasteFixture, r: PasteResult) {
  const schema = candidateDoc.safeParse(r.output);
  const got = paraTexts(r.output);
  const json = JSON.stringify(r.output);
  const forbiddenFound = (f.forbidden ?? []).filter((s) => json.includes(s));
  // Plain-text paste dropping blank lines is detected and its cause named, but
  // it is NOT a normalization: the source's empty paragraphs are lost (Owner
  // verdict 2026-11-12, point 3). `normalized` is reserved for transformations
  // that keep meaningful content and paragraph structure.
  const blankLinesDroppedOnly =
    f.kind === "plain" &&
    !isDeepStrictEqual(got, f.expectParagraphs) &&
    isDeepStrictEqual(got, f.expectParagraphs.filter((t) => t !== ""));
  const textOutcome = isDeepStrictEqual(got, f.expectParagraphs)
    ? "identical"
    : blankLinesDroppedOnly
      ? "identical except dropped blank lines"
      : "visible text or block boundaries differ";
  const causes: string[] = [];
  if (blankLinesDroppedOnly)
    causes.push("blank lines dropped: prosemirror-view pasteText splits plain text on /(?:\\r\\n?|\\n)+/");
  else if (textOutcome !== "identical") {
    const blanksExpected = f.expectParagraphs.filter((t) => t.trim() === "").length;
    const blanksGot = got.filter((t) => t.trim() === "").length;
    if (blanksExpected !== blanksGot) causes.push(`blank paragraphs: expected ${blanksExpected}, got ${blanksGot}`);
    if (got.length !== f.expectParagraphs.length) causes.push(`paragraphs: expected ${f.expectParagraphs.length}, got ${got.length}`);
  }
  let cls: Class;
  if (!schema.success || r.xss > 0 || forbiddenFound.length > 0) {
    cls = "loss/unsupported";
    if (!schema.success) causes.push("doc FAILS candidate schema");
    if (r.xss > 0) causes.push(`script ran ${r.xss}×`);
    if (forbiddenFound.length) causes.push(`forbidden content survived: ${forbiddenFound.join(", ")}`);
  } else if (f.unsupported.length > 0) {
    cls = "loss/unsupported";
    causes.unshift(`not in subset, dropped or flattened: ${f.unsupported.join(", ")}`);
  } else if (textOutcome === "identical") cls = "exact";
  else cls = "loss/unsupported";
  return {
    class: cls,
    causes,
    textOutcome,
    differences: diff(f.expectParagraphs, got),
    schemaValid: schema.success,
    schemaIssues: schema.success ? [] : schema.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
    expectParagraphs: f.expectParagraphs,
    outputParagraphs: got,
    forbiddenFound,
  };
}

test("SP-F4a round-trip, negatives and paste", async ({ page, browser }) => {
  const results: Record<string, unknown> = {
    spike: "SP-F4a",
    run: new Date().toISOString(),
    browser: `chromium ${browser.version()}`,
    versions: versions(),
  };
  try {
    await page.goto("/");
    await page.waitForFunction(() => typeof window.spike === "object");

    await test.step("round-trip: 20 samples", async () => {
      const rows = [];
      for (const s of roundTripSamples) {
        const body = s.body as Doc;
        const large = s.id === "20-large-probe";
        const row: Record<string, unknown> = { id: s.id, covers: s.covers };
        row.inputValid = candidateDoc.safeParse(body).success;
        const t0 = performance.now();
        let tiptapIn: unknown;
        try {
          tiptapIn = toTiptap(body);
        } catch (e) {
          row.class = "loss/unsupported";
          row.causes = [`toTiptap refused: ${errText(e)}`];
          rows.push(row);
          continue;
        }
        const t1 = performance.now();
        const loaded = await call<LoadResult>(page, "load", tiptapIn);
        const t2 = performance.now();
        let back: Doc | null = null;
        let fromError: string | null = null;
        try {
          back = fromTiptap(loaded.output);
        } catch (e) {
          fromError = errText(e);
        }
        const t3 = performance.now();
        const result = back ?? loaded.output;
        const differences = diff(body, result);
        let cls: Class;
        let causes: string[] = [];
        if (loaded.thrown || loaded.contentError || fromError || !back) {
          cls = "loss/unsupported";
          if (loaded.thrown) causes.push(`editor threw: ${loaded.thrown}`);
          if (loaded.contentError) causes.push(`contentError (enableContentCheck): ${loaded.contentError}`);
          if (fromError) causes.push(`fromTiptap refused: ${fromError}`);
        } else if (differences.length === 0) {
          cls = "exact";
        } else {
          const n = expectedNormalization(body);
          if (isDeepStrictEqual(n.doc, back)) {
            cls = "normalized";
            causes = n.causes;
          } else {
            cls = "loss/unsupported";
            causes = ["difference not explained by a named ProseMirror normalization"];
          }
        }
        const outParas = result ? paraTexts(result).map((t) => `P:${t}`) : [];
        Object.assign(row, {
          class: cls,
          causes,
          differences,
          contentError: loaded.contentError,
          domMatchesOutput: isDeepStrictEqual(loaded.domParagraphs, outParas),
          ms: {
            toTiptap: +(t1 - t0).toFixed(2),
            editorLoadAndGetJSON: +loaded.ms.toFixed(2),
            pageCallWall: +(t2 - t1).toFixed(2),
            fromTiptap: +(t3 - t2).toFixed(2),
          },
          input: large ? { paragraphs: (body.content ?? []).length, chars: chars(body), sha256_16: sha(body) } : body,
          output: large && result ? { paragraphs: (result.content ?? []).length, chars: chars(result), sha256_16: sha(result) } : result,
        });
        rows.push(row);
        expect.soft(row.inputValid, `${s.id} input valid`).toBe(true);
        expect.soft(cls, `${s.id} class`).not.toBe("loss/unsupported");
      }
      results.roundTrip = rows;
      // Reference for the empty-body rule: what a new, empty editor emits.
      const empty = await call<LoadResult>(page, "load", "");
      results.emptyEditorDefault = { output: empty.output, contentError: empty.contentError };
    });

    await test.step("edit path: type one character at the end", async () => {
      // Loading is not the only path: the first keystroke makes prosemirror-view
      // re-read the changed paragraph from the DOM (readDOMChange).
      const sample = (id: string) => roundTripSamples.find((s) => s.id === id)!;
      const cases = [
        { ...sample("09-lf-in-text"), at: "first" as const },
        { ...sample("09-lf-in-text"), id: "09-lf-in-text (doc end)", at: "end" as const },
        { ...sample("10-crlf-cr-in-text"), at: "first" as const },
        { id: "control-spaces-tab", covers: "control: double space and tab, no line breaks", at: "first" as const, body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "a  b\tc d" }] }] } },
      ];
      const rows = [];
      for (const s of cases) {
        const loaded = await call<{ doc: Doc; focused: boolean; cursor: number }>(page, "setMain", toTiptap(s.body), s.at);
        const before = loaded.doc;
        expect(loaded.focused, `${s.id} editor focused before typing`).toBe(true);
        await page.keyboard.type("X");
        const after = await call<Doc>(page, "mainJSON");
        // Expected: the loaded doc with "X" appended at the cursor's paragraph.
        const expected = structuredClone(before);
        const target = expected.content![s.at === "end" ? expected.content!.length - 1 : 0];
        target.content![target.content!.length - 1].text += "X";
        const differences = diff(expected, after);
        const cls: Class = differences.length === 0 ? "exact" : "loss/unsupported";
        rows.push({
          id: s.id,
          covers: s.covers,
          cursor: `${s.at === "end" ? "end of doc" : "end of first paragraph"} (pos ${loaded.cursor})`,
          class: cls,
          causes:
            cls === "exact"
              ? []
              : !paraTexts(before).some((t) => /[\r\n]/.test(t))
                ? ["difference not explained by a named cause"]
                : [
                  "readDOMChange re-parses the edited paragraph with preserveWhitespace: true; prosemirror-model's DOMParser replaces \\r?\\n|\\r with a space",
                ],
          differences,
          before,
          after,
        });
        expect.soft(cls, `${s.id} edit path`).toBe("exact");
      }
      results.editPath = rows;
    });

    await test.step("invalid stored bodies", async () => {
      const rows = [];
      for (const n of invalidStoredBodies) {
        let converter: string;
        let refused = false;
        try {
          toTiptap(n.body);
          converter = "ACCEPTED";
        } catch (e) {
          refused = e instanceof OutOfSubsetError;
          converter = `refused: ${errText(e)}`;
        }
        // Editor behaviour when the raw body bypasses the converter.
        const loaded = await call<LoadResult>(page, "load", n.body);
        const editor = loaded.thrown
          ? `threw: ${loaded.thrown}`
          : loaded.contentError
            ? `contentError: ${loaded.contentError}; editor fell back to ${short(loaded.output)}`
            : isDeepStrictEqual(loaded.output, n.body)
              ? "loaded unchanged, no error"
              : `loaded WITHOUT error but changed to ${short(loaded.output)}`;
        rows.push({ id: n.id, covers: n.covers, refused, converter, editor, input: n.body });
        expect.soft(refused, `${n.id} refused`).toBe(true);
      }
      results.invalidStored = rows;
    });

    await test.step("out-of-subset Tiptap JSON", async () => {
      const rows = [];
      for (const n of outOfSubsetTiptapJson) {
        let refused = false;
        let converter: string;
        try {
          fromTiptap(n.body);
          converter = "ACCEPTED";
        } catch (e) {
          refused = e instanceof OutOfSubsetError;
          converter = `refused: ${errText(e)}`;
        }
        rows.push({ id: n.id, covers: n.covers, refused, converter, input: n.body });
        expect.soft(refused, `${n.id} refused`).toBe(true);
      }
      results.outOfSubsetTiptap = rows;
    });

    await test.step("paste fixtures", async () => {
      const rows = [];
      const byId: Record<string, PasteResult> = {};
      for (const f of pasteFixtures) {
        const r = await call<PasteResult>(page, f.kind === "plain" ? "pasteText" : "pasteHTML", f.input);
        byId[f.id] = r;
        const c = classifyPaste(f, r);
        rows.push({
          id: f.id,
          kind: f.kind,
          api: f.kind === "plain" ? "view.pasteText" : "view.pasteHTML",
          handled: r.handled,
          ...c,
          xss: r.xss,
          domElements: [...new Set(r.domElements)],
          domAttributes: [...new Set(r.domAttributes)],
          input: f.input,
          output: r.output,
        });
        expect.soft(c.schemaValid, `${f.id} schema-valid`).toBe(true);
        expect.soft(c.forbiddenFound, `${f.id} forbidden`).toEqual([]);
        expect.soft(r.xss, `${f.id} xss`).toBe(0);
      }
      const f = pasteFixtures.find((x) => x.id === clipboardEventFixtureId)!;
      const ev = await call<PasteResult>(page, "pasteEvent", f.input, clipboardEventPlainText);
      const sameAsPasteHTML = isDeepStrictEqual(ev.output, byId[f.id].output);
      rows.push({
        id: `E1-clipboard-event (${f.id})`,
        kind: "rich",
        api: "synthetic ClipboardEvent('paste') with text/html + text/plain on view.dom",
        handled: ev.defaultPrevented,
        sameAsPasteHTML,
        ...classifyPaste(f, ev),
        xss: ev.xss,
        domElements: [...new Set(ev.domElements)],
        domAttributes: [...new Set(ev.domAttributes)],
        input: { "text/html": f.input, "text/plain": clipboardEventPlainText },
        output: ev.output,
      });
      expect.soft(sameAsPasteHTML, "ClipboardEvent path matches pasteHTML").toBe(true);
      results.paste = rows;
    });
  } finally {
    writeFileSync(RESULTS, `${JSON.stringify(results, null, 2)}\n`);
  }
});
