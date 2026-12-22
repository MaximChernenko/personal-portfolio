import { afterEach, describe, expect, it } from "vitest";
import { adrDateSchema } from "@portfolio/contracts";
import {
  addDays,
  addMonths,
  dayForKey,
  formatDay,
  parseIsoDay,
  toIsoDay,
  today,
  weekdayOf,
  weeksOf,
} from "./calendar";

const day = (iso: string) => parseIsoDay(iso)!;

describe("stored days", () => {
  const zone = process.env.TZ;
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  // Far behind and ahead of UTC, and Kyiv, whose clocks change at 03:00.
  it.each(["Pacific/Kiritimati", "Pacific/Pago_Pago", "Europe/Kyiv", "UTC"])(
    "keeps the calendar day in %s",
    (name) => {
      process.env.TZ = name;
      for (const iso of ["2026-03-29", "2026-10-25", "2024-02-29"]) {
        expect(toIsoDay(day(iso))).toBe(iso);
        expect(toIsoDay(addDays(addDays(day(iso), 1), -1))).toBe(iso);
        expect(adrDateSchema.safeParse(toIsoDay(day(iso))).success).toBe(true);
      }
      expect(formatDay(day("2026-12-21"))).toBe("21 December 2026");
      expect(toIsoDay(addDays(day("2026-12-31"), 1))).toBe("2027-01-01");
    },
  );

  it("takes today from the Owner's clock, not from UTC", () => {
    process.env.TZ = "Europe/Kyiv";
    // 22:30 UTC on the 21st is already the 22nd in Kyiv.
    expect(toIsoDay(today(new Date("2026-12-21T22:30:00Z")))).toBe(
      "2026-12-22",
    );
  });

  it.each(["", "2026-02-30", "2026-13-01", "21.12.2026", "2026-1-2"])(
    "reads %j as no day",
    (value) => {
      expect(parseIsoDay(value)).toBeNull();
    },
  );
});

describe("the day grid", () => {
  it("lays a month out in weeks from Monday", () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const weeks = weeksOf(2026, 12);
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0]!.map((cell) => cell?.day ?? null)).toEqual([
      null,
      1,
      2,
      3,
      4,
      5,
      6,
    ]);
    expect(weeks[4]!.filter((cell) => cell !== null)).toHaveLength(4);
    expect(weekdayOf(day("2026-12-21"))).toBe(0);
    // Four full weeks.
    expect(weeksOf(2027, 2)).toHaveLength(4);
  });

  it.each([
    ["ArrowLeft", "2026-12-31"],
    ["ArrowRight", "2027-01-02"],
    ["ArrowUp", "2026-12-25"],
    ["ArrowDown", "2027-01-08"],
    ["Home", "2026-12-28"],
    ["End", "2027-01-03"],
    ["PageUp", "2026-12-01"],
    ["PageDown", "2027-02-01"],
  ])("%s crosses months and years", (key, expected) => {
    expect(toIsoDay(dayForKey(day("2027-01-01"), key)!)).toBe(expected);
  });

  it("ignores other keys, keeps short months whole and stays in range", () => {
    expect(dayForKey(day("2026-12-21"), "Enter")).toBeNull();
    expect(toIsoDay(addMonths(day("2024-01-31"), 1))).toBe("2024-02-29");
    expect(toIsoDay(addMonths(day("2024-03-31"), -13))).toBe("2023-02-28");
    expect(toIsoDay(addDays(day("2100-12-31"), 1))).toBe("2100-12-31");
    expect(toIsoDay(addMonths(day("1900-01-15"), -1))).toBe("1900-01-01");
  });
});
