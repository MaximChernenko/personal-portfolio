// The width a page is laid out in.
import type { Page } from "@playwright/test";

/**
 * Sizes the viewport so that the page itself is `width` wide, beside a
 * scrollbar that takes room (WebKit draws the site's own; the phones a narrow
 * width stands for have none).
 */
export async function setLayoutSize(
  page: Page,
  { width, height }: { readonly width: number; readonly height: number },
): Promise<void> {
  await page.setViewportSize({ width, height });
  const bar = await page.evaluate(
    () => window.innerWidth - document.documentElement.clientWidth,
  );
  if (bar > 0) await page.setViewportSize({ width: width + bar, height });
}
