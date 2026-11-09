// axe accessibility gate (story 1.8, AD-20). Fails on serious and critical
// violations only; moderate and minor findings are not reported.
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

// One line per blocking violation: impact, rule id, help text, help URL and
// the CSS target of every element it found.
export async function blockingViolations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return results.violations
    .filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ""))
    .map((violation) => {
      const targets = violation.nodes
        .map((node) => node.target.map(String).join(" >>> "))
        .join(", ");
      return `[${violation.impact}] ${violation.id}: ${violation.help} (${violation.helpUrl}) targets: ${targets}`;
    });
}

export async function expectNoBlockingViolations(page: Page): Promise<void> {
  const violations = await blockingViolations(page);
  expect(
    violations,
    `Serious or critical axe violations:\n${violations.join("\n")}`,
  ).toEqual([]);
}
