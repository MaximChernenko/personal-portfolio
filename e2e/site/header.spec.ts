// Persistent header, navigation and static Homepage (story 6.4: R1, R9, R10,
// R11, FR-1), in both Locales (story 6.6). Chromium runs every page; Firefox
// and WebKit run the Tab walk, reflow, no-JS, skip-link and first-viewport
// checks on the representative pages (story 6.9).
import { expect, test } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { tabKey } from "@e2e/support/keyboard";
import { reflowProblems } from "@e2e/support/reflow";
import {
  COMPLETE_PROJECT,
  CROSS_ENGINE,
  FOCUS_COLOR,
  HOMEPAGES,
  OWNER,
  PAGES,
  REPRESENTATIVE_NOT_FOUND,
  REPRESENTATIVE_PAGES,
  UI,
  expectLinkTarget,
  isRepresentative,
  linkName,
  onEngines,
} from "./pages";

for (const { path, locale } of PAGES) {
  const ui = UI[locale];
  // The main nav holds only real destinations: Contact (6.4 Decision 1).
  const NAV_LINKS = [ui.contact];

  test.describe(`header on ${path}`, () => {
    test("identity and navigation are text with enhancements blocked (R1), and every link points to something that exists (Decision 1)", async ({
      page,
      request,
    }) => {
      // Fonts, images, media and the Next.js scripts never load.
      await page.route("**/*", (route) => {
        const intercepted = route.request();
        const type = intercepted.resourceType();
        const nextScript =
          type === "script" &&
          new URL(intercepted.url()).pathname.startsWith("/_next/static/");
        if (["font", "image", "media"].includes(type) || nextScript) {
          return route.abort();
        }
        return route.continue();
      });
      await page.goto(path);
      const banner = page.getByRole("banner");
      const identity = banner.getByRole("link", { name: ui.name, exact: true });
      await expect(identity).toBeVisible();
      await expect(identity).toHaveAttribute(
        "href",
        routePath({ kind: "home", locale }),
      );
      const nav = banner.getByRole("navigation", { name: ui.primaryNav });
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
  });
}

// Tab walk (R11): every representative page and one not-found body.
for (const { path, locale } of [
  ...REPRESENTATIVE_PAGES,
  REPRESENTATIVE_NOT_FOUND[0],
]) {
  const ui = UI[locale];

  test.describe(`header on ${path}`, () => {
    test(
      "every control is reachable in reading order with the focus ring (R11)",
      CROSS_ENGINE,
      async ({ page, browserName }) => {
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
          expect(focused!.outline, focused!.id).toBe(
            `solid 2px ${FOCUS_COLOR}`,
          );
          expect(focused!.offset, focused!.id).toBe("3px");
          // Focus not obscured (WCAG 2.4.11): every focused control is
          // fully in the viewport, including the switch and the breadcrumb.
          await expect(page.locator(":focus"), focused!.id).toBeInViewport({
            ratio: 1,
          });

          if (i === 0) {
            // The skip link comes first and shows while focused.
            const skip = page.getByRole("link", { name: ui.skipLink });
            await expect(skip).toBeFocused();
            await expect(skip).toBeInViewport({ ratio: 1 });
            const box = await skip.boundingBox();
            expect(box!.height).toBeGreaterThanOrEqual(44);
          }
        }
        expect(reached).toEqual(expected);
      },
    );
  });
}

// Reflow (WCAG 1.4.10, 1.4.12) on the representative pages, plus one English
// Project page on Chromium: English text wraps and overflows differently from
// Ukrainian (Owner decision, story 6.9 review).
for (const path of [
  ...REPRESENTATIVE_PAGES.map((page) => page.path),
  routePath(COMPLETE_PROJECT.locales.en.route),
]) {
  test.describe(`header on ${path}`, () => {
    // The text-spacing override stands in for a reader's user stylesheet,
    // which the page's CSP does not govern; the site's own CSP is unchanged.
    test.use({ bypassCSP: true });

    test(
      "reflows at 320 CSS px (400% zoom) without loss, also under WCAG 1.4.12 text spacing",
      onEngines(isRepresentative(path)),
      async ({ page }) => {
        // 320 CSS px is the layout width of a 1280px window at 400% zoom.
        await page.setViewportSize({ width: 320, height: 640 });
        await page.goto(path);
        expect(await reflowProblems(page), "default spacing").toEqual([]);
        await page.addStyleTag({
          content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important;
        word-spacing: 0.16em !important; }
        p { margin-block-end: 2em !important; }`,
        });
        expect(await reflowProblems(page), "text spacing").toEqual([]);
      },
    );
  });
}

for (const { path, locale } of HOMEPAGES) {
  const ui = UI[locale];
  const homeHref = routePath({ kind: "home", locale });
  const engines = onEngines(isRepresentative(path));

  test.describe(`Homepage ${path}`, () => {
    test(
      "shows the name and professional title in the first 360px viewport (FR-1)",
      engines,
      async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 640 });
        await page.goto(path);
        await expect(
          page.getByRole("heading", { level: 1, name: ui.name }),
        ).toBeInViewport({ ratio: 1 });
        await expect(
          page.getByText(OWNER.professionalTitle, { exact: true }),
        ).toBeInViewport({ ratio: 1 });
      },
    );

    test.describe("with JavaScript disabled (R9)", () => {
      test.use({ javaScriptEnabled: false });

      test(
        "identity, navigation and contact links are present and usable",
        engines,
        async ({ page }) => {
          await page.goto(path);
          const banner = page.getByRole("banner");
          await expect(
            banner.getByRole("link", { name: ui.name, exact: true }),
          ).toHaveAttribute("href", homeHref);

          const contact = banner
            .getByRole("navigation", { name: ui.primaryNav })
            .getByRole("link", { name: ui.contact });
          await expect(contact).toHaveAttribute("href", "#contact");
          await contact.click();
          await expect(page).toHaveURL(/#contact$/);
          await expect(page.locator("#contact")).toBeInViewport();

          const footer = page.getByRole("contentinfo");
          const hrefs = [OWNER.email, OWNER.github, OWNER.linkedin];
          for (const [index, name] of ui.channels.entries()) {
            const href = hrefs[index]!;
            const link = footer.getByRole("link", {
              name: linkName(name, href, ui.newTab),
              exact: true,
            });
            await expect(link).toHaveAttribute("href", href);
            await expectLinkTarget(link, href);
          }

          const plate = page.getByRole("region", { name: ui.contact });
          await expect(plate.getByRole("link")).toHaveText([
            "chernenko.maxim.14@gmail.com",
            `github.com/MaximChernenko ${ui.newTab}`,
            `linkedin.com/in/maksym-chernenko ${ui.newTab}`,
          ]);
          const github = plate.getByRole("link", {
            name: `github.com/MaximChernenko ${ui.newTab}`,
          });
          await expect(github).toHaveAttribute("href", OWNER.github);
          await expectLinkTarget(github, OWNER.github);
        },
      );

      test(
        "the skip link moves to main",
        engines,
        async ({ page, browserName }) => {
          await page.goto(path);
          await page.keyboard.press(tabKey(browserName));
          const skip = page.getByRole("link", { name: ui.skipLink });
          await expect(skip).toBeFocused();
          await page.keyboard.press("Enter");
          await expect(page).toHaveURL(/#main$/);
          await expect(page.getByRole("main")).toBeFocused();
        },
      );
    });
  });
}
