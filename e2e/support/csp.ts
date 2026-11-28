// CSP violation capture for the site specs (story 6.6). The site is served
// under the option-B emulation (static-host.mjs), so every violation is a
// real policy failure: none is ever ignored (SP-F3 D1, D2).
import type { Page } from "@playwright/test";

declare global {
  interface Window {
    __cspViolations?: string[];
  }
}

export interface CspCapture {
  /** Violations in the current document, then CSP console messages so far. */
  violations(): Promise<string[]>;
  /** Whether the current document carries the emulated meta CSP. */
  delivered(): Promise<boolean>;
}

/**
 * Records `securitypolicyviolation` events in every document of the page
 * (installed before any of its scripts) and every console message about the
 * Content Security Policy. Call it before the first navigation.
 */
export async function captureCsp(page: Page): Promise<CspCapture> {
  const consoleMessages: string[] = [];
  page.on("console", (message) => {
    if (/content.security.policy/i.test(message.text())) {
      consoleMessages.push(`console: ${message.text().slice(0, 240)}`);
    }
  });
  await page.addInitScript(() => {
    const list: string[] = (window.__cspViolations = []);
    document.addEventListener("securitypolicyviolation", (event) => {
      list.push(
        `${event.effectiveDirective} blocked ${event.blockedURI || "inline"}: ${(event.sample || "").slice(0, 60)}`,
      );
    });
  });
  return {
    async violations() {
      const inPage = await page.evaluate(() => window.__cspViolations ?? []);
      return [...inPage, ...consoleMessages];
    },
    delivered() {
      return page.evaluate(
        () =>
          document.querySelector(
            'head > meta[http-equiv="Content-Security-Policy"]',
          ) !== null,
      );
    },
  };
}
