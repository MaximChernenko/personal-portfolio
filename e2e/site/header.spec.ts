// Persistent header, navigation and static Homepage (story 6.4: R1, R9, R10,
// R11, FR-1), in both Locales (story 6.6). Chromium runs every page; Firefox
// and WebKit run the Tab walk, reflow, no-JS, skip-link and first-viewport
// checks on the representative pages (story 6.9).
import { expect, test, type Page } from "@playwright/test";
import { routePath } from "@portfolio/contracts";
import { expectNoBlockingViolations } from "@e2e/support/axe";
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
  contactButton,
  expectLinkTarget,
  isRepresentative,
  linkName,
  onEngines,
  themeSwitch,
} from "./pages";

for (const { path, locale } of PAGES) {
  const ui = UI[locale];
  // The main nav holds only real destinations (6.4 Decision 1): the Work
  // index and the Profile page (story 13.2). Contact is the disclosure,
  // a link to the footer's contact group while scripts are blocked.
  const NAV_LINKS = [ui.work, ui.profile];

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
      await expect(
        banner.getByRole("link", { name: ui.contact, exact: true }),
      ).toHaveAttribute("href", "#contact");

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
        // Hydrated: Contact is the disclosure's button (story 13.2).
        await expect(contactButton(page, locale)).toBeVisible();
        const describe = () =>
          page.evaluate(() => {
            const el = document.activeElement;
            if (!el || el === document.body) return null;
            // The ring of the EN / УКР plate is drawn around its one link.
            const plate = el.closest("[role=group]:has(> [aria-current])");
            const style = getComputedStyle(plate ?? el);
            const reach =
              parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
            const box = (plate ?? el).getBoundingClientRect();
            const inset = el.closest("header nav li, nav > ol > li:has(+ li)");
            return {
              inset: inset !== null && plate === null,
              // How far the ring is from the viewport's nearest edge.
              room: Math.min(
                box.left - reach,
                box.top - reach,
                document.documentElement.clientWidth - box.right - reach,
              ),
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
                  !(el as HTMLButtonElement).disabled &&
                  // Not the closed Contact panel's controls (story 13.2), nor
                  // the other layout's Contact and the Menu (story 17.2).
                  el.checkVisibility(),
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
          // Inside a cell that fills its bar, or 3px outside: never cut off
          // by the viewport's edge (story 19.2).
          expect(focused!.offset, focused!.id).toBe(
            focused!.inset ? "-2px" : "3px",
          );
          expect(focused!.room, focused!.id).toBeGreaterThanOrEqual(0);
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
          page
            .getByRole("main")
            .getByText(OWNER.professionalTitle, { exact: true }),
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

          // The disclosure's no-JavaScript form (story 13.2, D6).
          const contact = banner.getByRole("link", { name: ui.contact });
          await expect(banner.getByRole("button")).toHaveCount(0);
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

// ------------------------------------------------------------ story 13.2

// The header's cells: Work, then Profile, each current across its section.
for (const [path, locale, current] of [
  ["/en/", "en", [null, null]],
  ["/uk/work/", "uk", ["page", null]],
  [routePath(COMPLETE_PROJECT.locales.uk.route), "uk", ["true", null]],
  ["/en/profile/", "en", [null, "page"]],
] as const) {
  test(`header on ${path}: Work and Profile cells, current ${JSON.stringify(current)}`, async ({
    page,
  }) => {
    const ui = UI[locale];
    await page.goto(path);
    const cells = page
      .getByRole("banner")
      .getByRole("navigation", { name: ui.primaryNav })
      .getByRole("link");
    await expect(cells).toHaveText([ui.work, ui.profile]);
    const hrefs = [
      routePath({ kind: "work_index", locale }),
      routePath({ kind: "profile", locale }),
    ];
    for (const [index, href] of hrefs.entries()) {
      const cell = cells.nth(index);
      await expect(cell).toHaveAttribute("href", href);
      const value = current[index];
      if (value === null)
        await expect(cell).not.toHaveAttribute("aria-current");
      else await expect(cell).toHaveAttribute("aria-current", value);
    }
  });
}

test(
  "at 320px in Ukrainian: header row 2 holds the cells, then the two switches, with no overlap",
  CROSS_ENGINE,
  async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/uk/work/");
    const banner = page.getByRole("banner");
    const header = (await banner.boundingBox())!;
    const identity = (await banner
      .getByRole("link", { name: UI.uk.name, exact: true })
      .boundingBox())!;
    const contact = (await contactButton(page, "uk").boundingBox())!;
    const cells = await banner
      .getByRole("navigation", { name: UI.uk.primaryNav })
      .getByRole("link")
      .evaluateAll((links) =>
        links.map((link) => {
          const box = link.getBoundingClientRect();
          return { x: box.x, y: box.y, width: box.width, height: box.height };
        }),
      );
    const language = (await banner
      .getByRole("link", { name: UI.en.languageSwitch.name })
      .boundingBox())!;
    const theme = (await themeSwitch(page, "uk").boundingBox())!;
    expect(theme.width).toBeGreaterThanOrEqual(44);
    const row1 = Math.max(
      identity.y + identity.height,
      contact.y + contact.height,
    );
    // Row 1: the identity, then Contact; row 2: the cells, then the Language
    // and Theme switches.
    expect(identity.x + identity.width).toBeLessThanOrEqual(contact.x);
    const boxes = [...cells, language, theme];
    for (const [index, box] of boxes.entries()) {
      expect(box.y, `row 2 box ${index}`).toBeGreaterThanOrEqual(row1);
      expect(box.height, `row 2 box ${index}`).toBeGreaterThanOrEqual(44);
      expect(box.x, `row 2 box ${index}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `row 2 box ${index}`).toBeLessThanOrEqual(320);
      expect(box.y + box.height).toBeLessThanOrEqual(header.y + header.height);
      if (index > 0) {
        const before = boxes[index - 1]!;
        expect(box.x, `row 2 box ${index}`).toBeGreaterThanOrEqual(
          before.x + before.width,
        );
      }
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  },
);

/** The Contact panel: the element the trigger's `aria-controls` names. */
async function contactPanel(page: Page, locale: "en" | "uk") {
  const id = await contactButton(page, locale).getAttribute("aria-controls");
  return page.locator(`[id="${id}"]`);
}

test.describe("the Contact disclosure (story 13.2, D6)", () => {
  // The Ukrainian Homepage: the longest labels, a representative page.
  const ui = UI.uk;

  test(
    "opens from the keyboard with focus kept on the trigger; Escape inside it returns focus there",
    CROSS_ENGINE,
    async ({ page, browserName }) => {
      await page.goto("/uk/");
      const trigger = contactButton(page, "uk");
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      const panel = await contactPanel(page, "uk");
      await expect(panel).toBeHidden();
      await trigger.focus();
      await page.keyboard.press("Enter");
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      await expect(trigger).toBeFocused();
      await expect(panel).toBeVisible();
      // The name and professional title as text, then the three channels.
      await expect(panel).toContainText(OWNER.professionalTitle);
      await expect(panel.getByText(ui.name, { exact: true })).toBeVisible();
      await expect(panel.getByRole("link")).toHaveText([
        "chernenko.maxim.14@gmail.com",
        `github.com/MaximChernenko ${ui.newTab}`,
        `linkedin.com/in/maksym-chernenko ${ui.newTab}`,
      ]);
      // In DOM order the panel follows its trigger: Tab enters it.
      await page.keyboard.press(tabKey(browserName));
      await expect(panel.getByRole("link").first()).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      await expect(trigger).toBeFocused();
      // Space toggles it too; Escape on the trigger keeps focus there.
      await page.keyboard.press("Space");
      await expect(panel).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(trigger).toBeFocused();
    },
  );

  test(
    "Close returns focus to the trigger; Tab out of it closes it without moving focus back",
    CROSS_ENGINE,
    async ({ page, browserName }) => {
      await page.goto("/uk/");
      const trigger = contactButton(page, "uk");
      const panel = await contactPanel(page, "uk");
      await trigger.click();
      const close = panel.getByRole("button", { name: ui.close });
      await close.click();
      await expect(panel).toBeHidden();
      await expect(trigger).toBeFocused();

      await page.keyboard.press("Enter");
      await expect(panel).toBeVisible();
      // Through the three links and Close, then out to the Language Switch.
      for (let i = 0; i < 4; i++)
        await page.keyboard.press(tabKey(browserName));
      await expect(close).toBeFocused();
      await page.keyboard.press(tabKey(browserName));
      await expect(panel).toBeHidden();
      await expect(
        page.getByRole("link", { name: UI.en.languageSwitch.name }),
      ).toBeFocused();
      // Shift+Tab back to the trigger leaves it closed.
      await page.keyboard.press(`Shift+${tabKey(browserName)}`);
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
    },
  );

  test(
    "an outside click closes it, without moving focus; a click inside does not",
    CROSS_ENGINE,
    async ({ page }) => {
      await page.goto("/uk/");
      const trigger = contactButton(page, "uk");
      const panel = await contactPanel(page, "uk");
      await trigger.click();
      await panel.getByText(OWNER.professionalTitle).click();
      await expect(panel).toBeVisible();
      await page.getByRole("heading", { level: 1 }).click();
      await expect(panel).toBeHidden();
      await expect(trigger).not.toBeFocused();
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
    },
  );

  test.describe("at 320px with 200% text", () => {
    test.use({ viewport: { width: 320, height: 640 } });

    test(
      "fits the viewport with no horizontal scroll, each link a 44px target, and nothing focused obscured",
      CROSS_ENGINE,
      async ({ page, browserName }) => {
        await page.goto("/uk/");
        await expect(contactButton(page, "uk")).toBeVisible();
        // Browser text zoom: the root font size doubled (every size is rem).
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
        const trigger = contactButton(page, "uk");
        await trigger.click();
        const panel = await contactPanel(page, "uk");
        await expect(panel).toBeVisible();
        // Measured where it comes to rest (story 20.3), not on the way.
        await panel.evaluate((element) =>
          Promise.all(element.getAnimations().map(({ finished }) => finished)),
        );
        const box = (await panel.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(320);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        ).toBeLessThanOrEqual(0);
        const controls = panel.locator("a, button");
        await expect(controls).toHaveCount(4);
        for (const control of await controls.all()) {
          const target = (await control.boundingBox())!;
          expect(target.height).toBeGreaterThanOrEqual(44);
          expect(target.x + target.width).toBeLessThanOrEqual(320);
          // Scrolled to, every control is wholly visible (2.4.11).
          await page.keyboard.press(tabKey(browserName));
          await expect(control).toBeFocused();
          await expect(control).toBeInViewport({ ratio: 1 });
        }
      },
    );

    test(
      "Tab faster than the panel slides out still ends on a control in view",
      CROSS_ENGINE,
      async ({ page, browserName }) => {
        await page.goto("/uk/");
        const trigger = contactButton(page, "uk");
        await expect(trigger).toBeVisible();
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
        await trigger.focus();
        await page.keyboard.press("Enter");
        for (let press = 0; press < 3; press += 1) {
          await page.keyboard.press(tabKey(browserName));
        }
        const last = (await contactPanel(page, "uk")).getByRole("link").nth(2);
        await expect(last).toBeFocused();
        await expect(last).toBeInViewport({ ratio: 1 });
      },
    );
  });

  test("focus on the no-JavaScript link before hydration moves to the button that replaces it", async ({
    page,
  }) => {
    // Hold the scripts until the link has focus.
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/_next/static/**/*.js", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/uk/", { waitUntil: "domcontentloaded" });
    const link = page
      .getByRole("banner")
      .getByRole("link", { name: ui.contact, exact: true });
    await link.focus();
    await expect(link).toBeFocused();
    release();
    const trigger = contactButton(page, "uk");
    await expect(trigger).toBeVisible();
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  test("open, it has no serious or critical axe violations", async ({
    page,
  }) => {
    await page.goto("/en/");
    await contactButton(page, "en").click();
    await expect(await contactPanel(page, "en")).toBeVisible();
    await expectNoBlockingViolations(page);
  });
});
