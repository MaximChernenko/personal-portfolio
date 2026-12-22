// Calendar days for the date pickers (story 14.2): a day is year, month and
// day numbers and its stored form `YYYY-MM-DD`, never a moment in time.
// Arithmetic runs on UTC midnights only, so no time zone or clock change can
// shift a date. The Owner's own clock is read once, for "today".
import { PROJECT_LIMITS } from "@portfolio/contracts";

export interface CalendarDay {
  readonly year: number;
  /** 1 to 12. */
  readonly month: number;
  readonly day: number;
}

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Monday first, as in both of the site's languages. */
export const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const { periodMinYear: MIN_YEAR, periodMaxYear: MAX_YEAR } =
  PROJECT_LIMITS;

const FIRST_DAY: CalendarDay = { year: MIN_YEAR, month: 1, day: 1 };
const LAST_DAY: CalendarDay = { year: MAX_YEAR, month: 12, day: 31 };

const utc = ({ year, month, day }: CalendarDay) =>
  new Date(Date.UTC(year, month - 1, day));

const fromUtc = (date: Date): CalendarDay => ({
  year: date.getUTCFullYear(),
  month: date.getUTCMonth() + 1,
  day: date.getUTCDate(),
});

export const sameDay = (a: CalendarDay | null, b: CalendarDay | null) =>
  a !== null &&
  b !== null &&
  a.year === b.year &&
  a.month === b.month &&
  a.day === b.day;

/** The nearest day the pickers offer. */
export function clampDay(day: CalendarDay): CalendarDay {
  if (utc(day) < utc(FIRST_DAY)) return FIRST_DAY;
  return utc(day) > utc(LAST_DAY) ? LAST_DAY : day;
}

/** `YYYY-MM-DD`, the stored form. */
export const toIsoDay = ({ year, month, day }: CalendarDay) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** The day a stored `YYYY-MM-DD` names, or `null` for anything else. */
export function parseIsoDay(value: string): CalendarDay | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (match === null) return null;
  const day = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
  // 30 February and the like come back as another day.
  return sameDay(fromUtc(utc(day)), day) ? day : null;
}

/** "21 December 2026". */
export const formatDay = ({ year, month, day }: CalendarDay) =>
  `${day} ${MONTH_NAMES[month - 1]} ${year}`;

export const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** 0 for Monday to 6 for Sunday. */
export const weekdayOf = (day: CalendarDay) => (utc(day).getUTCDay() + 6) % 7;

export const addDays = (from: CalendarDay, days: number) =>
  clampDay(fromUtc(utc({ ...from, day: from.day + days })));

/** The same day `months` later, or that month's last day. */
export function addMonths(from: CalendarDay, months: number): CalendarDay {
  const index = from.year * 12 + (from.month - 1) + months;
  return inMonth(from, Math.floor(index / 12), (index % 12) + 1);
}

/** `from`'s day in another month, or that month's last day. */
export const inMonth = (from: CalendarDay, year: number, month: number) =>
  clampDay({ year, month, day: Math.min(from.day, daysInMonth(year, month)) });

/** A month's weeks, Monday first; `null` where another month's day would be. */
export function weeksOf(
  year: number,
  month: number,
): readonly (readonly (CalendarDay | null)[])[] {
  const cells: (CalendarDay | null)[] = Array.from(
    { length: weekdayOf({ year, month, day: 1 }) },
    () => null,
  );
  for (let day = 1; day <= daysInMonth(year, month); day += 1) {
    cells.push({ year, month, day });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) =>
    cells.slice(week * 7, week * 7 + 7),
  );
}

/** Where an arrow, Home, End or Page key leads from `from` (APG date grid). */
export function dayForKey(from: CalendarDay, key: string): CalendarDay | null {
  switch (key) {
    case "ArrowLeft":
      return addDays(from, -1);
    case "ArrowRight":
      return addDays(from, 1);
    case "ArrowUp":
      return addDays(from, -7);
    case "ArrowDown":
      return addDays(from, 7);
    case "Home":
      return addDays(from, -weekdayOf(from));
    case "End":
      return addDays(from, 6 - weekdayOf(from));
    case "PageUp":
      return addMonths(from, -1);
    case "PageDown":
      return addMonths(from, 1);
    default:
      return null;
  }
}

/** Today by the Owner's clock. */
export function today(now = new Date()): CalendarDay {
  return clampDay({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  });
}
