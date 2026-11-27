// Page-agnostic reflow check shared by the site specs (WCAG 1.4.10, 1.4.12).
import type { Page } from "@playwright/test";

// Every problem that would lose content at a narrow width: horizontal page
// scroll, text outside the viewport, or a box that clips its own content.
// Visually hidden elements (the unfocused skip link) are hidden on purpose.
export async function reflowProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const root = document.documentElement;
    const width = root.clientWidth;
    if (root.scrollWidth > width) {
      problems.push(
        `page scrolls horizontally: ${root.scrollWidth} > ${width}`,
      );
    }
    const name = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).split(" ")[0]}` : ""}`;
    for (const el of document.body.querySelectorAll("*")) {
      const box = el.getBoundingClientRect();
      if (box.width <= 1 && box.height <= 1) continue;
      const style = getComputedStyle(el);
      const clips = (value: string) => value === "hidden" || value === "clip";
      if (
        (clips(style.overflowX) && el.scrollWidth > el.clientWidth + 1) ||
        (clips(style.overflowY) && el.scrollHeight > el.clientHeight + 1)
      ) {
        problems.push(`${name(el)} clips its content`);
      }
    }
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      const parent = node.parentElement;
      if (!parent || parent.closest("script, style, [hidden]")) continue;
      const box = parent.getBoundingClientRect();
      if (box.width <= 1 && box.height <= 1) continue;
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.right > width + 0.5 || rect.left < -0.5) {
          problems.push(`"${node.textContent.trim()}" leaves the viewport`);
          break;
        }
      }
    }
    return problems;
  });
}
