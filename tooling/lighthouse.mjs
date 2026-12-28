// Page speed of a running site (story 19.2; NFR-PERF-1, NFR-CI-2): the median
// of several cold Lighthouse runs per kind of page, Locale and theme, against
// LCP 2.5 s, CLS 0.1 and TBT 200 ms. By hand only, on an idle computer: CI
// runs no browser (Owner, 2026-12-22) and checks the script budget instead.
// Version and mobile profile are those of the approved baseline (spike 6.8).
//
//   node tooling/lighthouse.mjs https://maksymchernenko.com [runs, default 5]
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium } from "@playwright/test";
import { crawl } from "./check-links.mjs";

const LIGHTHOUSE = "lighthouse@13.6.0";
export const LIMITS = { lcp: 2_500, cls: 0.1, tbt: 200 };
// Chromium's own switch for `prefers-color-scheme`, which the site follows.
const THEMES = { dark: 0, light: 1 };

const LOCALES = ["en", "uk"];
/** What must be measured in every Locale for the run to count (NFR-PERF-1). */
export const REQUIRED = [
  "home",
  "work",
  "profile",
  "accessibility",
  "case study",
  "adr",
];
const FIXED = { "": "home", "work/": "work", "profile/": "profile" };

/** The kind of a page and its Locale, or `undefined` for any other address. */
function kindOf({ url, links }) {
  const [, locale, rest] =
    /^\/(en|uk)\/(.*)$/.exec(new URL(url).pathname) ?? [];
  if (locale === undefined) return undefined;
  if (rest === "accessibility/") return { locale, kind: rest.slice(0, -1) };
  if (rest in FIXED) return { locale, kind: FIXED[rest] };
  if (/^work\/[^/]+\/adr\/\d+\/$/.test(rest)) return { locale, kind: "adr" };
  if (!/^work\/[^/]+\/$/.test(rest)) return undefined;
  // A Project with ADRs of its own is the deep kind: a Case Study.
  const deep = links.some((link) => link.startsWith(`${url}adr/`));
  return { locale, kind: deep ? "case study" : "project" };
}

/**
 * One address of every kind of page per Locale, from the site's own pages,
 * and the required ones the site does not have.
 */
export function samplePages(pages) {
  const sample = new Map();
  for (const page of pages) {
    const found = kindOf(page);
    if (found === undefined) continue;
    const key = `${found.kind} (${found.locale})`;
    if (!sample.has(key)) sample.set(key, page.url);
  }
  return {
    urls: [...sample.values()],
    missing: LOCALES.flatMap((locale) =>
      REQUIRED.map((kind) => `${kind} (${locale})`),
    ).filter((key) => !sample.has(key)),
  };
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

export const withinLimits = ({ lcp, cls, tbt }) =>
  lcp <= LIMITS.lcp && cls <= LIMITS.cls && tbt <= LIMITS.tbt;

const flagsFor = (theme) =>
  `--blink-settings=preferredColorScheme=${THEMES[theme]}`;

/** Throws unless the switch really shows the site in that theme. */
async function checkTheme(origin, theme) {
  const browser = await chromium.launch({ args: [flagsFor(theme)] });
  try {
    // `null`: Playwright's own colour scheme would hide the switch.
    const page = await browser.newPage({ colorScheme: null });
    await page.goto(`${origin}/en/`);
    const shown = await page.locator("html").getAttribute("data-theme");
    if (shown !== theme) throw new Error(`the site is ${shown}, not ${theme}`);
  } finally {
    await browser.close();
  }
}

async function measure(url, theme, file) {
  await promisify(execFile)(
    "pnpm",
    [
      "dlx",
      LIGHTHOUSE,
      url,
      "--only-categories=performance",
      "--form-factor=mobile",
      "--throttling-method=simulate",
      "--output=json",
      `--output-path=${file}`,
      `--chrome-flags=--headless=new ${flagsFor(theme)}`,
      "--quiet",
    ],
    { env: { ...process.env, CHROME_PATH: chromium.executablePath() } },
  );
  const report = JSON.parse(readFileSync(file, "utf8"));
  if (report.runtimeError) throw new Error(report.runtimeError.message);
  const value = (audit) => report.audits[audit].numericValue;
  return {
    lcp: value("largest-contentful-paint"),
    cls: value("cumulative-layout-shift"),
    tbt: value("total-blocking-time"),
  };
}

async function main() {
  const origin = new URL(process.argv[2]).origin;
  const runs = Number(process.argv[3] ?? 5);
  const { urls: pages, missing } = samplePages(await crawl(origin));
  for (const theme of Object.keys(THEMES)) await checkTheme(origin, theme);
  const folder = mkdtempSync(path.join(tmpdir(), "lighthouse-"));
  let missed = 0;
  try {
    for (const url of pages) {
      for (const theme of Object.keys(THEMES)) {
        const results = [];
        // One after another: parallel runs would slow each other down.
        for (let run = 0; run < runs; run += 1) {
          results.push(
            await measure(url, theme, path.join(folder, "report.json")),
          );
        }
        const of = (key) => median(results.map((result) => result[key]));
        const medians = { lcp: of("lcp"), cls: of("cls"), tbt: of("tbt") };
        const good = withinLimits(medians);
        if (!good) missed += 1;
        console.log(
          `${good ? "ok  " : "MISS"} ${theme.padEnd(5)} LCP ${Math.round(medians.lcp)} ms  CLS ${medians.cls.toFixed(3)}  TBT ${Math.round(medians.tbt)} ms  ${new URL(url).pathname}`,
        );
      }
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  console.log(
    `${pages.length} pages, both themes, ${runs} runs each: ${missed === 0 ? "all within the limits" : `${missed} over a limit`}`,
  );
  if (missing.length > 0) {
    console.log(`INCOMPLETE, the site has no: ${missing.join(", ")}`);
  }
  process.exitCode = missed === 0 && missing.length === 0 ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
