"use client";

// The grids of the date pickers (story 8.3; shared with the day picker by
// story 14.2): a header with a step on each side, a month grid under its
// year, and a 12-year grid, so any year is a few presses away. Arrow keys
// move within a grid, Enter or Space chooses.
import {
  Composite,
  CompositeItem,
  CompositeRow,
  useCompositeStore,
} from "@ariakit/react";
import { useState, type ReactNode, type RefObject } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons/Icons";
import { MAX_YEAR, MIN_YEAR, MONTH_NAMES } from "@/lib/calendar";
import type { YearMonth } from "@/lib/project-form";
import styles from "./MonthYearPicker.module.scss";

const YEARS_PER_PAGE = 12;
/** The first year of the 12-year page holding `year`. */
const pageStart = (year: number) =>
  MIN_YEAR + Math.floor((year - MIN_YEAR) / YEARS_PER_PAGE) * YEARS_PER_PAGE;

/** Draft copy. */
export const PICKER_COPY = {
  previousMonth: "Previous month",
  nextMonth: "Next month",
  chooseMonth: (month: string) => `${month}, choose another month`,
  previousYear: "Previous year",
  nextYear: "Next year",
  chooseYear: (year: number) => `${year}, choose another year`,
  previousYears: "Earlier years",
  nextYears: "Later years",
  clear: "Clear date",
} as const;

const rows = <T,>(items: readonly T[]) =>
  [0, 1, 2, 3].map((row) => items.slice(row * 3, row * 3 + 3));

/** A grid's title between its two steps; a step to nowhere is `null`. */
export function GridHeader({
  previous,
  next,
  onPrevious,
  onNext,
  children,
}: {
  readonly previous: string;
  readonly next: string;
  readonly onPrevious: (() => void) | null;
  readonly onNext: (() => void) | null;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.header}>
      <button
        type="button"
        className={styles.step}
        aria-label={previous}
        aria-disabled={onPrevious === null ? true : undefined}
        onClick={() => onPrevious?.()}
      >
        <ChevronLeftIcon />
      </button>
      {children}
      <button
        type="button"
        className={styles.step}
        aria-label={next}
        aria-disabled={onNext === null ? true : undefined}
        onClick={() => onNext?.()}
      >
        <ChevronRightIcon />
      </button>
    </div>
  );
}

/** The 3 × 4 month grid under its year. */
export function MonthGrid({
  id,
  year,
  value,
  onYear,
  onYears,
  onChoose,
  initialFocus,
}: {
  readonly id: string;
  readonly year: number;
  readonly value: YearMonth | null;
  onYear(year: number): void;
  onYears(): void;
  onChoose(month: number): void;
  readonly initialFocus: RefObject<HTMLButtonElement | null>;
}) {
  const now = new Date();
  const target =
    value?.year === year
      ? value.month
      : year === now.getFullYear()
        ? now.getMonth() + 1
        : 1;
  const composite = useCompositeStore({
    // Arrows run on from one row's end to the next row, as in a calendar.
    focusWrap: true,
    defaultActiveId: `${id}-month-${target}`,
  });
  const months = MONTH_NAMES.map((name, index) => ({ name, month: index + 1 }));
  return (
    <>
      <GridHeader
        previous={PICKER_COPY.previousYear}
        next={PICKER_COPY.nextYear}
        onPrevious={year <= MIN_YEAR ? null : () => onYear(year - 1)}
        onNext={year >= MAX_YEAR ? null : () => onYear(year + 1)}
      >
        <button
          type="button"
          className={styles.heading}
          aria-label={PICKER_COPY.chooseYear(year)}
          onClick={onYears}
        >
          {year}
        </button>
      </GridHeader>
      <Composite
        store={composite}
        role="group"
        aria-label={`Months of ${year}`}
        className={styles.grid}
      >
        {rows(months).map((row, index) => (
          <CompositeRow key={index} className={styles.row}>
            {row.map(({ name, month }) => {
              const selected = value?.year === year && value.month === month;
              return (
                <CompositeItem
                  key={month}
                  id={`${id}-month-${month}`}
                  ref={month === target ? initialFocus : undefined}
                  aria-pressed={selected}
                  className={styles.cell}
                  onClick={() => onChoose(month)}
                >
                  {name}
                  <span className={styles.visuallyHidden}> {year}</span>
                </CompositeItem>
              );
            })}
          </CompositeRow>
        ))}
      </Composite>
    </>
  );
}

/** The 12-year grid; its steps stay mounted, so they keep focus. */
export function YearGrid({
  id,
  year,
  onChoose,
  initialFocus,
}: {
  readonly id: string;
  readonly year: number;
  onChoose(year: number): void;
  readonly initialFocus: RefObject<HTMLButtonElement | null>;
}) {
  const [first, setFirst] = useState(pageStart(year));
  const last = Math.min(first + YEARS_PER_PAGE - 1, MAX_YEAR);
  return (
    <>
      <GridHeader
        previous={PICKER_COPY.previousYears}
        next={PICKER_COPY.nextYears}
        onPrevious={
          first <= MIN_YEAR ? null : () => setFirst(first - YEARS_PER_PAGE)
        }
        onNext={
          last >= MAX_YEAR ? null : () => setFirst(first + YEARS_PER_PAGE)
        }
      >
        <p className={styles.heading} aria-live="polite">
          {first}–{last}
        </p>
      </GridHeader>
      <YearPage
        // A new page, a new roving-focus store whose active year exists.
        key={first}
        id={id}
        year={year}
        first={first}
        last={last}
        onChoose={onChoose}
        initialFocus={initialFocus}
      />
    </>
  );
}

function YearPage({
  id,
  year,
  first,
  last,
  onChoose,
  initialFocus,
}: {
  readonly id: string;
  readonly year: number;
  readonly first: number;
  readonly last: number;
  onChoose(year: number): void;
  readonly initialFocus: RefObject<HTMLButtonElement | null>;
}) {
  const years = Array.from(
    { length: last - first + 1 },
    (_, index) => first + index,
  );
  const target = years.includes(year) ? year : first;
  const composite = useCompositeStore({
    // Arrows run on from one row's end to the next row, as in a calendar.
    focusWrap: true,
    defaultActiveId: `${id}-year-${target}`,
  });
  return (
    <Composite
      store={composite}
      role="group"
      aria-label={`Years ${first} to ${last}`}
      className={styles.grid}
    >
      {rows(years).map((row, index) => (
        <CompositeRow key={index} className={styles.row}>
          {row.map((candidate) => (
            <CompositeItem
              key={candidate}
              id={`${id}-year-${candidate}`}
              ref={candidate === target ? initialFocus : undefined}
              aria-pressed={candidate === year}
              className={styles.cell}
              onClick={() => onChoose(candidate)}
            >
              {candidate}
            </CompositeItem>
          ))}
        </CompositeRow>
      ))}
    </Composite>
  );
}
