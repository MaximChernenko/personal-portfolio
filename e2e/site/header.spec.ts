// Persistent header, navigation and static Homepage (story 6.4: R1, R9, R10,
// R11, FR-1). Runs on site-chromium, site-firefox and site-webkit.
import { expect, test, type Page } from "@playwright/test";
import { tokens } from "@portfolio/public-ui/tokens";
import { OWNER, PAGES } from "./pages";

// In 6.4 the Primary nav holds only real destinations: Contact (Decision 1).
const NAV_LINKS = ["Contact"];

// WebKit on macOS follows Safari's default and skips links on Tab; Alt+Tab
// moves through every control. Linux (CI) WebKit tabs to links.
function tabKey(browserName: string): string {
  return browserName === "webkit" && process.platform === "darwin"
    ? "Alt+Tab"
    : "Tab";
}

function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}
const FOCUS_COLOR = rgb(tokens.colors["dark-focus"]);

// Every problem that would lose content at a narrow width: horizontal page
// scroll, text outside the viewport, or a box that clips its own content.
// Visually hidden elements (the unfocused skip link) are hidden on purpose.
async function reflowProblems(page: Page): Promise<string[]> {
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

for (const { path } of PAGES) {
  test.describe(`header on ${path}`, () => {
    test("identity and navigation are text with enhancements blocked (R1)", async ({
      page,
    }) => {
      // Fonts, images, media and the Next.js scripts never load.
      await page.route("**/*", (route) => {
        const request = route.request();
        const type = request.resourceType();
        const nextScript =
          type === "script" &&
          new URL(request.url()).pathname.startsWith("/_next/static/");
        if (["font", "image", "media"].includes(type) || nextScript) {
          return route.abort();
        }
        return route.continue();
      });
      await page.goto(path);

      const banner = page.getByRole("banner");
      await expect(
        banner.getByRole("link", { name: OWNER.name, exact: true }),
      ).toBeVisible();
      const nav = banner.getByRole("navigation", { name: "Primary" });
      await expect(nav.getByRole("link")).toHaveText(NAV_LINKS);

      const order = await page.evaluate(() => {
        const header = document.querySelector("body header");
        const media = document.body.querySelectorAll(
          "img, picture, video, audio, iframe, object, embed",
        );
        // nomodule scripts never run in the supported browsers.
        const blocking = [...document.querySelectorAll("script[src]")]
          .filter(
            (s) =>
              !(s as HTMLScriptElement).async &&
              !(s as HTMLScriptElement).defer &&
              (s as HTMLScriptElement).type !== "module" &&
              !s.hasAttribute("nomodule"),
          )
          .map((s) => (s as HTMLScriptElement).src);
        return {
          hasHeader: header !== null,
          mediaBeforeHeader: [...media]
            .filter(
              (el) =>
                !(
                  header!.compareDocumentPosition(el) &
                  Node.DOCUMENT_POSITION_FOLLOWING
                ),
            )
            .map((el) => el.outerHTML.slice(0, 80)),
          blocking,
        };
      });
      expect(order.hasHeader).toBe(true);
      expect(order.mediaBeforeHeader, "media before the header").toEqual([]);
      expect(order.blocking, "render-blocking external scripts").toEqual([]);
    });

    test("every link points to something that exists (Decision 1)", async ({
      page,
      request,
    }) => {
      await page.goto(path);
      const origin = new URL(page.url()).origin;
      const links = await page.locator("a[href]").evaluateAll((anchors) =>
        anchors.map((a) => ({
          text: a.textContent?.trim() ?? "",
          href: a.getAttribute("href") ?? "",
          url: (a as HTMLAnchorElement).href,
        })),
      );
      expect(links.length).toBeGreaterThan(0);

      const problems: string[] = [];
      for (const link of links) {
        const url = new URL(link.url);
        const named = `"${link.text}" (${link.href})`;
        if (url.origin === origin) {
          const response = await request.get(url.pathname + url.search);
          if (response.status() !== 200) {
            problems.push(`${named}: HTTP ${response.status()}`);
            continue;
          }
          const id = decodeURIComponent(url.hash.slice(1));
          if (!id) continue;
          const found =
            url.pathname === new URL(page.url()).pathname
              ? await page.evaluate((x) => !!document.getElementById(x), id)
              : (await response.text()).includes(`id="${id}"`);
          if (!found) problems.push(`${named}: no element with id "${id}"`);
        } else if (url.protocol !== "mailto:" && url.protocol !== "https:") {
          problems.push(`${named}: ${url.protocol} links are not allowed`);
        }
      }
      expect(problems, "broken links").toEqual([]);
    });

    test("every control is reachable in reading order with the focus ring (R11)", async ({
      page,
      browserName,
    }) => {
      await page.goto(path);
      const describe = () =>
        page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const style = getComputedStyle(el);
          return {
            id: `${el.tagName.toLowerCase()} ${el.getAttribute("href") ?? ""} ${el.textContent?.trim()}`,
            focusVisible: el.matches(":focus-visible"),
            outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
            offset: style.outlineOffset,
          };
        });
      const expected = await page
        .locator("a[href], button, input, select, textarea, [tabindex]")
        .evaluateAll((els) =>
          els
            .filter(
              (el) =>
                el.getAttribute("tabindex") !== "-1" &&
                !(el as HTMLButtonElement).disabled,
            )
            .map(
              (el) =>
                `${el.tagName.toLowerCase()} ${el.getAttribute("href") ?? ""} ${el.textContent?.trim()}`,
            ),
        );

      const reached: string[] = [];
      for (let i = 0; i < expected.length; i++) {
        await page.keyboard.press(tabKey(browserName));
        const focused = await describe();
        expect(focused, `Tab ${i + 1} focuses a control`).not.toBeNull();
        reached.push(focused!.id);
        expect(focused!.focusVisible, focused!.id).toBe(true);
        expect(focused!.outline, focused!.id).toBe(`solid 2px ${FOCUS_COLOR}`);
        expect(focused!.offset, focused!.id).toBe("3px");

        if (i === 0) {
          // The skip link comes first and shows while focused.
          const skip = page.getByRole("link", { name: "Skip to content" });
          await expect(skip).toBeFocused();
          await expect(skip).toBeInViewport({ ratio: 1 });
          const box = await skip.boundingBox();
          expect(box!.height).toBeGreaterThanOrEqual(44);
        }
      }
      expect(reached).toEqual(expected);
    });

    test("reflows at 320 CSS px (400% zoom) without loss", async ({ page }) => {
      // 320 CSS px is the layout width of a 1280px window at 400% zoom.
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(path);
      expect(await reflowProblems(page)).toEqual([]);
    });

    test("keeps content under WCAG 1.4.12 text spacing at 320 CSS px", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(path);
      await page.addStyleTag({
        content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important;
          word-spacing: 0.16em !important; }
          p { margin-block-end: 2em !important; }`,
      });
      expect(await reflowProblems(page)).toEqual([]);
    });
  });
}

test.describe("Homepage", () => {
  test("shows the name and professional title in the first 360px viewport (FR-1)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { level: 1, name: OWNER.name }),
    ).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByText(OWNER.professionalTitle, { exact: true }),
    ).toBeInViewport({ ratio: 1 });
  });

  test.describe("with JavaScript disabled (R9)", () => {
    test.use({ javaScriptEnabled: false });

    test("identity, navigation and contact links are present and usable", async ({
      page,
    }) => {
      await page.goto("/");
      const banner = page.getByRole("banner");
      await expect(
        banner.getByRole("link", { name: OWNER.name, exact: true }),
      ).toHaveAttribute("href", "/");

      const contact = banner
        .getByRole("navigation", { name: "Primary" })
        .getByRole("link", { name: "Contact" });
      await expect(contact).toHaveAttribute("href", "#contact");
      await contact.click();
      await expect(page).toHaveURL(/#contact$/);
      await expect(page.locator("#contact")).toBeInViewport();

      const footer = page.getByRole("contentinfo");
      for (const [name, href] of [
        ["Email", OWNER.email],
        ["GitHub", OWNER.github],
        ["LinkedIn", OWNER.linkedin],
      ]) {
        await expect(
          footer.getByRole("link", { name, exact: true }),
        ).toHaveAttribute("href", href);
      }

      const plate = page.getByRole("region", { name: "Contact" });
      await expect(plate.getByRole("link")).toHaveText([
        "chernenko.maxim.14@gmail.com",
        "github.com/MaximChernenko",
        "linkedin.com/in/maksym-chernenko",
      ]);
      await expect(
        plate.getByRole("link", { name: "github.com/MaximChernenko" }),
      ).toHaveAttribute("href", OWNER.github);
    });

    test("the skip link moves to main", async ({ page, browserName }) => {
      await page.goto("/");
      await page.keyboard.press(tabKey(browserName));
      const skip = page.getByRole("link", { name: "Skip to content" });
      await expect(skip).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#main$/);
      await expect(page.getByRole("main")).toBeFocused();
    });
  });
});
