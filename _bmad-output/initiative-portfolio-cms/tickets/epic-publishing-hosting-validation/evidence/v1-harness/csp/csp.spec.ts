// For each CSP option and page: CSP violations (securitypolicyviolation events
// and console CSP messages), head-script ordering (theme/locale ran before
// <body> existed, theme applied before first contentful paint where the engine
// reports it), hydration (proves Next's inline scripts ran), the delivered
// policy (header or meta, and whether a meta precedes every script), plus a
// client-side navigation (RSC payload fetch) and the stored-locale redirect.
// Each row is appended to results/<engine>/<option>.jsonl before asserting, so
// violations are recorded, never hidden (a failed test restarts its worker, so
// rows are not buffered in memory).
import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import options from "./options.json";

const PAGES = [
  { path: "/", status: 200 },
  { path: "/en/", status: 200 },
  { path: "/uk/", status: 200 },
  { path: "/en/work/a/", status: 200 },
  { path: "/en/work/b/", status: 200 },
  { path: "/en/x", status: 404, notFound: "en" },
  { path: "/uk/x", status: 404, notFound: "uk" },
  { path: "/x", status: 404, notFound: "root" },
];

type Row = Record<string, unknown>;

// Host mode (Phase 2): V1_HOST_BASE (a real provider URL, never recorded) and
// V1_HOST_OPTION run one option against the host; rows go to
// results/<engine>/<option>-<V1_HOST_LABEL>.jsonl with the hostname redacted.
const HOST_BASE = process.env.V1_HOST_BASE;
const HOST_OPTION = process.env.V1_HOST_OPTION;
const HOST_LABEL = process.env.V1_HOST_LABEL ?? "host";
type Run = { option: string; base: string; expected: string; file: string };
const RUNS: Run[] = HOST_BASE
  ? [
      {
        option: HOST_OPTION ?? "",
        base: HOST_BASE.replace(/\/$/, ""),
        expected: options[HOST_OPTION as keyof typeof options].expect,
        file: `${HOST_OPTION}-${HOST_LABEL}`,
      },
    ]
  : Object.entries(options).map(([option, { port, expect }]) => ({
      option,
      base: `http://127.0.0.1:${port}`,
      expected: expect,
      file: option,
    }));

function record(engine: string, file: string, row: Row) {
  const dir = path.join(__dirname, "results", engine);
  fs.mkdirSync(dir, { recursive: true });
  let line = JSON.stringify(row);
  if (HOST_BASE) line = line.split(new URL(HOST_BASE).host).join("<site>");
  fs.appendFileSync(path.join(dir, `${file}.jsonl`), line + "\n");
}

// React hydration errors (e.g. #418, which a host-injected <head> comment
// caused on Netlify), from console errors and uncaught page errors.
const REACT_ERROR = /Minified React error|hydrat|react\.dev\/errors/i;
const reactErrors = new WeakMap<Page, string[]>();

async function instrument(page: Page, consoleCsp: string[], storage: Record<string, string>) {
  const errors: string[] = [];
  reactErrors.set(page, errors);
  page.on("console", (msg) => {
    if (/content.security.policy/i.test(msg.text())) consoleCsp.push(msg.text().slice(0, 160));
    if (msg.type() === "error" && REACT_ERROR.test(msg.text())) errors.push(msg.text().slice(0, 120));
  });
  page.on("pageerror", (err) => {
    if (REACT_ERROR.test(err.message)) errors.push(err.message.slice(0, 120));
  });
  await page.addInitScript((items) => {
    const w = window as unknown as { __v1Violations: unknown[] };
    w.__v1Violations = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      w.__v1Violations.push({
        directive: e.effectiveDirective || e.violatedDirective,
        blocked: e.blockedURI,
        sample: (e.sample || "").slice(0, 40),
      });
    });
    try {
      for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
    } catch {
      // storage unavailable: recorded through the theme marker
    }
  }, storage);
}

async function observe(page: Page) {
  await page
    .waitForFunction(() => document.documentElement.dataset.hydrated === "1", null, { timeout: 5_000 })
    .catch(() => undefined);
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const w = window as unknown as {
      __v1Violations: { directive: string; blocked: string; sample: string }[];
      __v1Head?: { theme?: { ranAt: number; bodyWasNull: boolean; value: string }; locale?: unknown };
    };
    const meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    const firstScript = document.querySelector("script");
    const metaBeforeScripts =
      meta && firstScript
        ? Boolean(meta.compareDocumentPosition(firstScript) & Node.DOCUMENT_POSITION_FOLLOWING)
        : null;
    const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null;
    return {
      violations: w.__v1Violations,
      theme: w.__v1Head?.theme ?? null,
      locale: w.__v1Head?.locale ?? null,
      dataTheme: document.documentElement.getAttribute("data-theme"),
      hydrated: document.documentElement.dataset.hydrated === "1",
      metaCsp: meta?.getAttribute("content") ?? null,
      metaBeforeScripts,
      fcp,
      notFound: document.querySelector("[data-not-found]")?.getAttribute("data-not-found") ?? null,
      url: location.pathname,
    };
  });
}

for (const { option, base, expected, file } of RUNS) {
  test.describe(`option ${option}`, () => {

    for (const spec of PAGES) {
      test(`${option} ${spec.path}`, async ({ page, browserName }) => {
        const consoleCsp: string[] = [];
        await instrument(page, consoleCsp, { "v1-theme": "light" });
        const response = await page.goto(base + spec.path, { waitUntil: "load" });
        const seen = await observe(page);
        const header = response?.headers()["content-security-policy"] ?? null;
        const scriptPolicy = /script-src/.test(header ?? "")
          ? "header"
          : /script-src/.test(seen.metaCsp ?? "")
            ? "meta"
            : "none";
        const prePaint =
          seen.theme !== null &&
          seen.theme.bodyWasNull &&
          seen.dataTheme === "light" &&
          (seen.fcp === null || seen.theme.ranAt < seen.fcp);
        const row = {
          check: "page",
          path: spec.path,
          status: response?.status() ?? null,
          scriptPolicy,
          headerPolicyChars: header?.length ?? 0,
          metaPolicyChars: seen.metaCsp?.length ?? 0,
          metaBeforeScripts: seen.metaBeforeScripts,
          violations: seen.violations,
          consoleCsp,
          themePrePaint: prePaint,
          themeRanAt: seen.theme?.ranAt ?? null,
          fcp: seen.fcp,
          localeScriptRan: seen.locale !== null,
          hydrated: seen.hydrated,
          reactErrors: reactErrors.get(page) ?? [],
          notFound: seen.notFound,
          url: seen.url,
        };
        record(browserName, file, row);

        expect.soft(row.status).toBe(spec.status);
        if (spec.notFound) expect.soft(row.notFound).toBe(spec.notFound);
        if (option === "B") expect.soft(row.metaBeforeScripts).toBe(true);
        if (expected === "clean") {
          expect.soft(row.violations).toEqual([]);
          expect.soft(row.themePrePaint).toBe(true);
          expect.soft(row.localeScriptRan).toBe(true);
          expect.soft(row.hydrated).toBe(true);
          expect.soft(row.reactErrors).toEqual([]);
        } else {
          expect.soft(row.violations.length).toBeGreaterThan(0);
        }
      });
    }

    test(`${option} client navigation /en/ -> /en/work/a/`, async ({ page, browserName }) => {
      const consoleCsp: string[] = [];
      await instrument(page, consoleCsp, {});
      await page.goto(`${base}/en/`, { waitUntil: "load" });
      await observe(page);
      await page.evaluate(() => ((window as unknown as { __v1Same: boolean }).__v1Same = true));
      await page.click('[data-work-link="a"]');
      await page.waitForURL("**/en/work/a/", { timeout: 5_000 }).catch(() => undefined);
      await page.waitForSelector('[data-page="work-a"]', { timeout: 5_000 }).catch(() => undefined);
      const seen = await observe(page);
      const sameDocument = await page.evaluate(
        () => (window as unknown as { __v1Same?: boolean }).__v1Same === true,
      );
      const row = {
        check: "navigation",
        path: "/en/ -> /en/work/a/",
        url: seen.url,
        clientSide: sameDocument,
        violations: seen.violations,
        consoleCsp,
      };
      record(browserName, file, row);
      expect.soft(row.url).toBe("/en/work/a/");
      if (expected === "clean") {
        expect.soft(row.clientSide).toBe(true);
        expect.soft(row.violations).toEqual([]);
      }
    });

    test(`${option} stored uk preference redirects /`, async ({ page, browserName }) => {
      const consoleCsp: string[] = [];
      await instrument(page, consoleCsp, { "v1-locale": "uk" });
      await page.goto(`${base}/`, { waitUntil: "load" });
      await page.waitForURL("**/uk/", { timeout: 5_000 }).catch(() => undefined);
      const seen = await observe(page);
      const row = { check: "locale-redirect", path: "/", url: seen.url, violations: seen.violations, consoleCsp };
      record(browserName, file, row);
      if (expected === "clean") {
        expect.soft(row.url).toBe("/uk/");
        expect.soft(row.violations).toEqual([]);
      }
    });
  });
}
