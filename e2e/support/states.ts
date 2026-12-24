// What a control looks like at rest, hovered and pressed (story 17.2).
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * A computed colour as `rgb(r, g, b)` (`rgba` when it is see-through),
 * however it was written: a state's colour is a mix, which computes as
 * `color(srgb …)`.
 */
export function paintedColour(
  locator: Locator,
  property: "backgroundColor" | "color" = "backgroundColor",
  pseudo?: string,
): Promise<string> {
  return locator.evaluate(
    (element, [name, part]) => {
      const context = document.createElement("canvas").getContext("2d")!;
      context.fillStyle = getComputedStyle(element, part)[
        name as "backgroundColor" | "color"
      ];
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return a === 255
        ? `rgb(${r}, ${g}, ${b})`
        : `rgba(${r}, ${g}, ${b}, ${a})`;
    },
    [property, pseudo] as const,
  );
}

/** Every colour and line a state may change, and where the control is. */
const look = (control: Locator) =>
  control.evaluate((element) => {
    const paint = [element, ...element.querySelectorAll("*")].flatMap((each) =>
      [null, "::before", "::after"].map((pseudo) => {
        const style = getComputedStyle(each, pseudo);
        return [
          style.backgroundColor,
          style.backgroundImage,
          style.borderColor,
          style.color,
          style.textDecorationColor,
          style.textDecorationThickness,
          style.inset,
          style.opacity,
        ].join(" ");
      }),
    );
    // In its parent: a sticky control moves with the page's scroll.
    const { x, y, width, height } = element.getBoundingClientRect();
    const parent = element.parentElement!.getBoundingClientRect();
    return {
      paint: paint.join("|"),
      box: [x - parent.x, y - parent.y, width, height].map(Math.round),
    };
  });

/**
 * Each control looks different hovered than at rest and pressed than at rest,
 * and never moves. Run it under reduced motion, where hover does not ease.
 */
export async function expectStates(
  page: Page,
  controls: Readonly<Record<string, Locator>>,
): Promise<void> {
  for (const [name, control] of Object.entries(controls)) {
    await control.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    const rest = await look(control);
    await control.hover();
    const hovered = await look(control);
    expect(hovered.paint, `${name}: hover shows`).not.toBe(rest.paint);
    expect(hovered.box, `${name}: hover moves nothing`).toEqual(rest.box);
    await page.mouse.down();
    const pressed = await look(control);
    expect(pressed.paint, `${name}: press shows`).not.toBe(rest.paint);
    expect(pressed.box, `${name}: press moves nothing`).toEqual(rest.box);
    // Released elsewhere: a press, not a click.
    await page.mouse.move(0, 0);
    await page.mouse.up();
    // A pressed field keeps focus, which is a state of its own.
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    expect(await look(control), `${name}: back to rest`).toEqual(rest);
  }
}

/** A disabled control answers neither. */
export async function expectNoStates(
  page: Page,
  control: Locator,
): Promise<void> {
  await control.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const rest = await look(control);
  await control.hover({ force: true });
  expect(await look(control), "hovered").toEqual(rest);
  await page.mouse.down();
  expect(await look(control), "pressed").toEqual(rest);
  await page.mouse.move(0, 0);
  await page.mouse.up();
}
