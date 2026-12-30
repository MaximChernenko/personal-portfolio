// The case-study page and the ADR pages (story 14.2) from the fixture
// export: the outcome-first order, the rail, the language boundary, the
// decisions, the board and the records, complete without JavaScript; the
// rail's highlight and stickiness with it; reflow, enlarged text and
// keyboard on both templates. Smoke, CSP and axe run through PAGES; the
// language rules themselves are unit-tested (contracts, compose).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { LOCALES, routePath } from "@portfolio/contracts";
import { tabKey } from "@e2e/support/keyboard";
import { hydrated } from "@e2e/support/page-health";
import { reflowProblems } from "@e2e/support/reflow";
import { expectTheme } from "@e2e/support/theme";
import {
  adrPath,
  CASE_STUDY,
  CROSS_ENGINE,
  ENGLISH_BOUNDARY,
  UI,
} from "./pages";

const TEMPLATES = [
  ["case study", routePath(CASE_STUDY.locales.uk.route)],
  ["ADR", adrPath("uk", 2)],
] as const;

const IDS = [
  "project-summary",
  "project-key-outcomes",
  "project-context",
  "project-key-decisions",
  "project-evidence",
  "project-technologies",
];

const rail = (page: Page, locale: "en" | "uk") =>
  page.getByRole("navigation", { name: UI[locale].onThisPage });

for (const locale of LOCALES) {
  const ui = UI[locale];
  const model = CASE_STUDY.locales[locale];
  const detail = model.caseStudy!.detail!;

  test.describe(`case study (${locale}) without JavaScript`, () => {
    test.use({ javaScriptEnabled: false });

    test("shows every section in order, outcome first, with a complete table of contents", async ({
      page,
    }) => {
      await page.goto(routePath(model.route));
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 2 })).toHaveText([
        ...ui.caseStudySections,
        ui.relatedRecords,
      ]);
      await expect(
        main.locator('section [aria-hidden="true"]', { hasText: /^§\d\d$/ }),
      ).toHaveText(["§01", "§02", "§03", "§04", "§05", "§06"]);

      // Summary, role and problem, then the outcomes, before the detail.
      const summary = main.locator("#project-summary");
      await expect(summary.locator("dt")).toHaveText([
        ui.sections[1],
        ui.problem,
      ]);

      // Every numbered section is a station, and leads to it.
      const stations = rail(page, locale).getByRole("link");
      await expect(stations).toHaveCount(IDS.length);
      for (const [index, id] of IDS.entries()) {
        await expect(stations.nth(index)).toHaveAttribute("href", `#${id}`);
        await expect(main.locator(`#${id}`)).toHaveCount(1);
      }
      await expect(rail(page, locale).locator("[aria-current]")).toHaveCount(0);

      // The boundary: once, on the Ukrainian page only, before Context.
      const boundary = main.getByText(ENGLISH_BOUNDARY);
      await expect(main.getByRole("note")).toHaveCount(locale === "uk" ? 1 : 0);
      await expect(boundary).toHaveCount(locale === "uk" ? 1 : 0);
      const marked = locale === "uk" ? " EN" : "";
      await expect(stations.nth(1)).toHaveAccessibleName(
        `02 ${ui.caseStudySections[1]}`,
      );
      await expect(stations.nth(2)).toHaveAccessibleName(
        `03 ${ui.caseStudySections[2]}${marked}`,
      );
    });

    test("wires each decision to its ADR, and lists evidence and records", async ({
      page,
    }) => {
      await page.goto(routePath(model.route));
      const main = page.getByRole("main");
      const decisions = main.locator("#project-key-decisions ol > li");
      await expect(decisions).toHaveCount(detail.keyDecisions.length);
      for (const [index, decision] of detail.keyDecisions.entries()) {
        const item = decisions.nth(index);
        await expect(item.getByRole("heading", { level: 3 })).toHaveText(
          decision.title,
        );
        await expect(item).toContainText(decision.rationale);
        if (decision.adr === undefined) {
          await expect(item.getByText(ui.noAdr, { exact: true })).toBeVisible();
          await expect(item.getByRole("link")).toHaveCount(0);
          continue;
        }
        const adr = model.adrs.find(({ number }) => number === decision.adr)!;
        const tag = adr.lang === locale ? "" : ` ${UI.uk.linkTag}`;
        const port = item.getByRole("link");
        await expect(port).toHaveAccessibleName(
          `ADR-00${adr.number}: ${adr.title}${tag}`,
        );
        await expect(port).toHaveAttribute("href", routePath(adr.route));
      }

      // A real table, whatever the layout, of external links only.
      const board = main.getByRole("table", { name: ui.caseStudySections[4] });
      await expect(board.getByRole("columnheader")).toHaveCount(3);
      const rows = board.getByRole("rowheader");
      await expect(rows).toHaveCount(detail.evidence.length);
      for (const [index, row] of detail.evidence.entries()) {
        const link = rows.nth(index).getByRole("link");
        await expect(link).toHaveAccessibleName(
          `${row.label} ${ui.externalSite} ${ui.newTab}`,
        );
        await expect(link).toHaveAttribute("href", row.url);
        await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }

      const records = main
        .getByRole("region", { name: ui.relatedRecords })
        .getByRole("link");
      await expect(records).toHaveCount(model.adrs.length);
      for (const [index, adr] of model.adrs.entries()) {
        const link = records.nth(index);
        await expect(link).toHaveAttribute("href", routePath(adr.route));
        await expect(link.locator(`[lang="${adr.lang}"]`)).toHaveText(
          adr.title,
        );
        await expect(link.getByText(UI.uk.linkTag)).toHaveCount(
          adr.lang === locale ? 0 : 1,
        );
      }
    });

    test("opens an ADR directly: complete, with its Project and its siblings", async ({
      page,
    }) => {
      const adr = model.adrs[1];
      await page.goto(adrPath(locale, 2));
      // In the language of the ADR, which is English in both (18.1, D2).
      const { name } = UI[adr.lang];
      await expect(page).toHaveTitle(`ADR-002: ${adr.title} — ${name}`);
      const main = page.getByRole("main");
      const heading = main.getByRole("heading", { level: 1 });
      await expect(heading).toHaveText(adr.title);
      await expect(heading).toHaveAttribute("lang", "en");
      await expect(main.locator("time")).toHaveAttribute("datetime", adr.date);
      await expect(main.getByRole("heading", { level: 2 })).toHaveText([
        ...ui.adrSections,
      ]);
      await expect(main.getByText(ENGLISH_BOUNDARY)).toHaveCount(
        locale === "uk" ? 1 : 0,
      );
      const breadcrumb = page.getByRole("navigation", { name: ui.breadcrumb });
      await expect(breadcrumb.getByRole("link")).toHaveText([
        /L0/,
        /L1/,
        new RegExp(model.title),
      ]);
      await expect(breadcrumb.locator('[aria-current="page"]')).toContainText(
        "ADR-002",
      );
      const siblings = main.getByRole("navigation", { name: ui.adrNav });
      await expect(siblings).toContainText(ui.adrPosition);
      expect(
        await siblings
          .getByRole("link")
          .evaluateAll((links) => links.map((a) => a.getAttribute("href"))),
      ).toEqual([
        routePath(model.route),
        adrPath(locale, 1),
        adrPath(locale, 4),
      ]);
    });
  });
}

test(
  "the rail stays in view beside the article and marks the section being read",
  CROSS_ENGINE,
  async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(routePath(CASE_STUDY.locales.en.route));
    await hydrated(page);
    const nav = rail(page, "en");
    const current = nav.locator('[aria-current="location"]');
    await expect(current).toHaveAccessibleName("01 Summary");

    await nav.getByRole("link", { name: "04 Key decisions" }).click();
    await expect(page).toHaveURL(/#project-key-decisions$/);
    await expect(current).toHaveAccessibleName("04 Key decisions");
    await expect(page.locator("#project-key-decisions")).toBeInViewport();
    await expect(nav.getByRole("link").first()).toBeInViewport();
    await expect(nav.getByRole("link").last()).toBeInViewport();

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(current).toHaveAccessibleName("01 Summary");
  },
);

// Owner refinement, 2026-12-22: the last section may never reach the reading
// line, so the page's end makes it current, whatever anchor led there.
test(
  "the last section is current at the page's end; an anchor's own section until the reader scrolls",
  CROSS_ENGINE,
  async ({ page }) => {
    const path = routePath(CASE_STUDY.locales.en.route);
    const nav = rail(page, "en");
    const current = nav.locator('[aria-current="location"]');
    const scrollTo = (edge: "top" | "end") =>
      page.evaluate(
        (to) =>
          window.scrollTo(
            0,
            to === "end" ? document.documentElement.scrollHeight : 0,
          ),
        edge,
      );
    await page.setViewportSize({ width: 1280, height: 1200 });
    await page.goto(path);
    await hydrated(page);

    // Evidence, the penultimate one, cannot reach the top either.
    const evidence = nav.getByRole("link", { name: "05 Evidence" });
    await evidence.click();
    await expect(current).toHaveAccessibleName("05 Evidence");
    // The rail notes the click's jump two frames later, and `hashchange` may
    // mark the section before that: a scroll to the end in between, which no
    // reader makes, would be taken for the jump's own place. Nothing on the
    // page shows that moment (address, `aria-current` and `scrollend` all
    // come before it), so the test waits the same two frames.
    await page.evaluate(
      () =>
        new Promise((settled) =>
          requestAnimationFrame(() => requestAnimationFrame(settled)),
        ),
    );
    // On to the end and back, with #project-evidence still in the address.
    await scrollTo("top");
    await expect(current).toHaveAccessibleName("01 Summary");
    await scrollTo("end");
    await expect(page).toHaveURL(/#project-evidence$/);
    await expect(current).toHaveAccessibleName("06 Technologies");
    await scrollTo("top");
    await expect(current).toHaveAccessibleName("01 Summary");
    // The same anchor again changes no address, and still leads there.
    await evidence.click();
    await expect(current).toHaveAccessibleName("05 Evidence");

    // Opened at an anchor.
    await page.goto("about:blank");
    await page.goto(`${path}#project-evidence`);
    await hydrated(page);
    await expect(current).toHaveAccessibleName("05 Evidence");
    await scrollTo("top");
    await expect(current).toHaveAccessibleName("01 Summary");
    await scrollTo("end");
    await expect(current).toHaveAccessibleName("06 Technologies");

    // A window taller than the page: nothing scrolls, so nothing is "read
    // to the end"; an anchor still marks its section.
    await page.setViewportSize({ width: 1280, height: 5000 });
    await page.goto("about:blank");
    await page.goto(path);
    await hydrated(page);
    await expect(current).not.toHaveAccessibleName("06 Technologies");
    await nav.getByRole("link", { name: "02 Key outcomes" }).click();
    await expect(current).toHaveAccessibleName("02 Key outcomes");
  },
);

test("a language tag continues its title's line, or starts the next one without an indent", async ({
  page,
}) => {
  // From the end of the title's last line, or from its left edge.
  const placement = (tag: Locator) =>
    tag.evaluate((el) => {
      const title = el.parentElement!.firstElementChild!;
      const last = [...title.getClientRects()].at(-1)!;
      const box = el.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      const lines = el.getClientRects().length;
      return middle > last.top && middle < last.bottom
        ? { lines, sameLine: true, gap: Math.round(box.left - last.right) }
        : { lines, sameLine: false, gap: Math.round(box.left - last.left) };
    });
  const continues = async (tag: Locator) => {
    const { lines, sameLine, gap } = await placement(tag);
    expect(lines).toBe(1);
    if (sameLine) {
      expect(gap).toBeGreaterThanOrEqual(8);
      expect(gap).toBeLessThanOrEqual(16);
    } else {
      expect(gap).toBe(0);
    }
    return sameLine;
  };

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${TEMPLATES[0][1]}#project-key-decisions`);
  const station = rail(page, "uk").locator('a[href="#project-key-decisions"]');
  await expect(station).toHaveAttribute("aria-current", "location");
  // The tick's place leaves no room for the marker on this title's line.
  expect(await continues(station.getByText("EN"))).toBe(false);
  expect(
    await continues(
      rail(page, "uk").locator('a[href="#project-context"]').getByText("EN"),
    ),
  ).toBe(true);

  await page.goto(adrPath("uk", 2));
  const tag = page
    .getByRole("navigation", { name: UI.uk.adrNav })
    .getByText(UI.uk.linkTag);
  expect(await continues(tag)).toBe(true);
  await page.setViewportSize({ width: 800, height: 900 });
  expect(await continues(tag)).toBe(false);

  // The other titles with a tag; the ADR port's own is a line of its card.
  for (const [path, list, count] of [
    [TEMPLATES[0][1], 'section[aria-labelledby="project-records-heading"]', 2],
    [routePath({ kind: "work_index", locale: "uk" }), "main h2", null],
  ] as const) {
    await page.goto(path);
    const tags = page.locator(list).getByText(UI.uk.linkTag, { exact: true });
    if (count === null) await expect(tags).not.toHaveCount(0);
    else await expect(tags).toHaveCount(count);
    for (const width of [360, 800, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const each of await tags.all()) await continues(each);
    }
    // Pointed at too, the underline ends with the title; a Work row's title has
    // none, its row says it (story 20.3).
    await tags.first().hover();
    const lines = await tags.first().evaluate((el) => {
      const line = (node: Element) => getComputedStyle(node).textDecorationLine;
      return [
        line(el.parentElement!),
        line(el.parentElement!.firstElementChild!),
      ];
    });
    expect(lines).toEqual(["none", count === null ? "none" : "underline"]);
  }
});

test("the rail keeps its layout whichever section is current, long titles included", async ({
  page,
}) => {
  await page.goto(TEMPLATES[0][1]);
  await hydrated(page);
  const nav = rail(page, "uk");
  const links = nav.getByRole("link");
  // Longer than any section's name, on a station with a marker.
  await links
    .filter({ hasText: "Докази" })
    .getByText("Докази")
    .evaluate((el) => {
      el.textContent = "Докази, джерела та результати перевірок";
    });
  const layout = () =>
    nav.locator("ol, a, a span").evaluateAll((elements) => {
      const { left, top } = elements[0].getBoundingClientRect();
      return elements.map((el) =>
        [...el.getClientRects()].map((r) => [
          r.left - left,
          r.top - top,
          r.width,
          r.height,
        ]),
      );
    });
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 900 });
    const first = await layout();
    for (const link of await links.all()) {
      await link.click();
      await expect(link).toHaveAttribute("aria-current", "location");
      expect(await layout()).toEqual(first);
    }
  }
});

test("six stations and the current title stay close on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(routePath(CASE_STUDY.locales.en.route));
  const nav = rail(page, "en");
  await expect(nav.locator("[aria-current]")).toHaveCount(1);
  // The 44px targets, one 18px line and the row's own 8px above and below.
  expect((await nav.boundingBox())!.height).toBeLessThanOrEqual(82);
});

for (const theme of ["dark", "light"] as const) {
  test(`the ADR link's face changes under the pointer in Light only (${theme})`, async ({
    page,
  }) => {
    // Reduced motion: hover without its 120ms ease.
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(routePath(CASE_STUDY.locales.en.route));
    await expectTheme(page, theme);
    const item = page.locator("#project-key-decisions ol > li").first();
    const link = item.getByRole("link");
    const face = () =>
      link.evaluate((el) => getComputedStyle(el, "::after").backgroundColor);
    await page.mouse.move(0, 0);
    const rest = await face();
    await item.getByRole("heading").hover();
    expect(await face()).toBe(rest);
    await link.hover();
    if (theme === "light") expect(await face()).not.toBe(rest);
    else expect(await face()).toBe(rest);
  });
}

test("only the ADR link of a decision lights up, not the decision's text", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(routePath(CASE_STUDY.locales.en.route));
  const items = page.locator("#project-key-decisions ol > li");
  const wire = (index: number) =>
    items
      .nth(index)
      .locator(':scope > span[aria-hidden="true"]')
      .last()
      .evaluate((el) => getComputedStyle(el).borderBlockStartColor);
  const item = items.first();
  const link = item.getByRole("link");
  await page.mouse.move(0, 0);
  const rest = await wire(0);

  await item.getByRole("heading").hover();
  expect(await wire(0)).toBe(rest);
  await item.getByRole("paragraph").first().hover();
  expect(await wire(0)).toBe(rest);
  await link.hover();
  const lit = await wire(0);
  expect(lit).not.toBe(rest);
  await page.mouse.move(0, 0);
  expect(await wire(0)).toBe(rest);
  // The keyboard lights it too.
  await page.keyboard.press("Tab");
  await link.focus();
  // (`lit` is a mix at 100%, the same colour written another way.)
  const same = (colour: string) =>
    page.evaluate((value) => {
      const context = document.createElement("canvas").getContext("2d")!;
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    }, colour);
  expect(await same(await wire(0))).toEqual(await same(lit));

  // No ADR: nothing to light, wherever the pointer is.
  const none = items.last();
  await expect(none.getByRole("link")).toHaveCount(0);
  const unrecorded = await wire(2);
  await none.getByText("No ADR").hover();
  expect(await wire(2)).toBe(unrecorded);
});

test("the ADR footer keeps its three slots in place; a missing neighbour is a muted dash, not a link", async ({
  page,
}) => {
  const footer = page.getByRole("navigation", { name: UI.en.adrNav });
  const slots = footer.getByRole("listitem");
  const columns = () =>
    slots.evaluateAll((items) =>
      items.map((item) => {
        const { left, width } = item.getBoundingClientRect();
        return [Math.round(left), Math.round(width)];
      }),
    );
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(adrPath("en", 2));
  await expect(footer.getByRole("link")).toHaveCount(3);
  const middle = await columns();
  for (const [number, missing] of [
    [1, 1],
    [4, 2],
  ] as const) {
    await page.goto(adrPath("en", number));
    await expect(slots).toHaveCount(3);
    expect(await columns()).toEqual(middle);
    const none = slots.nth(missing);
    await expect(none).toHaveText(
      `${missing === 1 ? "Previous" : "Next"} record —`,
    );
    await expect(none.locator("a, button, [tabindex]")).toHaveCount(0);
    const dash = none.getByText("—");
    const style = () =>
      dash.evaluate((el) => {
        const { color, cursor, textDecorationLine } = getComputedStyle(el);
        return { color, cursor, textDecorationLine };
      });
    const rest = await style();
    expect(rest.textDecorationLine).toBe("none");
    // The same muted text as its key.
    await expect(none.getByText(/ record$/)).toHaveCSS("color", rest.color);
    await dash.hover();
    expect(await style()).toEqual(rest);
  }
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await reflowProblems(page)).toEqual([]);
});

for (const [name, path] of TEMPLATES) {
  test.describe(`${name}, reader's own styles`, () => {
    // As header.spec.ts: a user stylesheet the page's CSP does not govern.
    test.use({ bypassCSP: true });

    test("loses nothing at 320px, with 200% text or with text spacing", async ({
      page,
    }) => {
      for (const width of [320, 720, 1100]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        expect(await reflowProblems(page), `${width}px`).toEqual([]);
      }
      await page.addStyleTag({
        content: "html { font-size: 200% !important; }",
      });
      for (const width of [640, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        expect(await reflowProblems(page), `200% text, ${width}px`).toEqual([]);
      }
      // WCAG 1.4.12 at the narrow floor.
      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto(path);
      await page.addStyleTag({
        content:
          "* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-block-end: 2em !important; }",
      });
      expect(await reflowProblems(page), "text spacing").toEqual([]);
    });
  });

  test(`${name}: every link in the page is reached by keyboard, 44px tall, with a visible ring`, async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(path);
    await hydrated(page);
    const links = page.getByRole("main").getByRole("link");
    const count = await links.count();
    expect(count).toBeGreaterThan(2);
    await page.getByRole("main").focus();
    for (let index = 0; index < count; index += 1) {
      await page.keyboard.press(tabKey(browserName));
      const link = links.nth(index);
      await expect(link).toBeFocused();
      const drawn = await link.evaluate((element) => ({
        inline: getComputedStyle(element).display === "inline",
        outline: getComputedStyle(element).outlineStyle,
        height: element.getBoundingClientRect().height,
      }));
      expect(drawn.outline).toBe("solid");
      // A link inside a sentence is exempt from the target size (2.5.8).
      if (!drawn.inline) {
        expect(drawn.height).toBeGreaterThanOrEqual(44);
      }
    }
  });
}
