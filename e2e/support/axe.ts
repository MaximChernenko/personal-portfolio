// axe accessibility gate (story 1.8, AD-20). Fails on serious and critical
// violations only; moderate and minor findings are not reported.
//
// Both themes (story 17.1): every checked state is checked in full in the
// theme it is in, then its colours only in the other one, so dialogs, menus,
// errors and chips are covered in Light and Dark wherever a test opens them.
// axe cannot judge text over the chamfered pseudo-element fills; the token
// pairs are proved in tooling/token-contrast.test.mjs.
//
// This is an automated subset of WCAG checks, not a WCAG 2.2 AA audit. Manual
// checks (keyboard, screen reader, both themes) remain required by the PRD.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

// WCAG 2.0, 2.1 and 2.2 levels A and AA, plus axe best practices. axe-core
// has no `wcag22a` tag: its WCAG 2.2 rules are tagged `wcag22aa`.
export const AXE_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];

const BLOCKING_IMPACTS = new Set(["serious", "critical"]);

/** The rules whose result depends on the theme. */
const COLOUR_RULES = ["color-contrast", "link-in-text-block"];

// One line per blocking violation: impact, rule id, help text, help URL and
// the CSS target of every element it found.
export async function blockingViolations(page: Page): Promise<string[]> {
  return analyze(new AxeBuilder({ page }).withTags(AXE_TAGS));
}

async function analyze(builder: AxeBuilder): Promise<string[]> {
  const results = await builder.analyze();
  return results.violations
    .filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ""))
    .map((violation) => {
      const targets = violation.nodes
        .map((node) => node.target.map(String).join(" >>> "))
        .join(", ");
      return `[${violation.impact}] ${violation.id}: ${violation.help} (${violation.helpUrl}) targets: ${targets}`;
    });
}

/**
 * No skipped heading level. axe rates `heading-order` moderate, which the
 * gate above does not report, so pages with authored subheadings check it by
 * name.
 */
export async function expectHeadingOrder(page: Page): Promise<void> {
  const { violations, passes } = await new AxeBuilder({ page })
    .withRules(["heading-order"])
    .analyze();
  expect(
    violations.flatMap(({ nodes }) => nodes.map(({ html }) => html)),
    "headings that skip a level",
  ).toEqual([]);
  expect(passes, "heading-order ran").toHaveLength(1);
}

/**
 * Shows the other theme by the attribute alone, on the page and on a page
 * CMS Preview shows inside it; the Preview bar is always Dark. The theme
 * store does not see it, and a second call restores the first theme. False
 * for a document with no theme (the axe gate's own fixtures).
 */
function flipTheme(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const themed = document.querySelectorAll(
      "html[data-theme], [data-preview-view][data-theme]",
    );
    for (const element of themed) {
      const next =
        element.getAttribute("data-theme") === "dark" ? "light" : "dark";
      element.setAttribute("data-theme", next);
    }
    return themed.length > 0;
  });
}

export async function expectNoBlockingViolations(page: Page): Promise<void> {
  const violations = await blockingViolations(page);
  if (await flipTheme(page)) {
    try {
      const colours = await analyze(
        new AxeBuilder({ page }).withRules(COLOUR_RULES),
      );
      violations.push(...colours.map((line) => `(other theme) ${line}`));
    } finally {
      await flipTheme(page);
    }
  }
  expect(
    violations,
    `Serious or critical axe violations:\n${violations.join("\n")}`,
  ).toEqual([]);
}
