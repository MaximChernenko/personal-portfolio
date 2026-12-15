"use client";

// A month-and-year picker (story 8.3 UX upgrade; the period's precision is
// a month, so there is no day grid). One trigger shows "March 2021"; its
// popover holds a year header and a 3 × 4 month grid, and the year itself
// opens a 12-year grid, so any year is a few presses away. Arrow keys move
// within a grid, Enter or Space chooses, Escape closes without a change,
// and focus returns to the trigger. [Clear] empties the date. The popover
// flips and shifts to stay in the viewport (Ariakit, inline style only).
import { PROJECT_LIMITS } from "@portfolio/contracts";
import {
  Composite,
  CompositeItem,
  CompositeRow,
  Popover,
  PopoverDisclosure,
  useCompositeStore,
  usePopoverStore,
  useStoreState,
} from "@ariakit/react";
import { clsx } from "clsx";
import { useRef, useState } from "react";
import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@/components/icons/Icons";
import type { YearMonth } from "@/lib/project-form";
import styles from "./MonthYearPicker.module.scss";

const MONTH_NAMES = [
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
];

/** "March 2021". */
export const formatYearMonth = ({ year, month }: YearMonth) =>
  `${MONTH_NAMES[month - 1]} ${year}`;

const { periodMinYear: MIN_YEAR, periodMaxYear: MAX_YEAR } = PROJECT_LIMITS;
const YEARS_PER_PAGE = 12;
const clampYear = (year: number) =>
  Math.min(MAX_YEAR, Math.max(MIN_YEAR, year));
/** The first year of the 12-year page holding `year`. */
const pageStart = (year: number) =>
  MIN_YEAR + Math.floor((year - MIN_YEAR) / YEARS_PER_PAGE) * YEARS_PER_PAGE;

/** Draft copy. */
export const PICKER_COPY = {
  placeholder: "Choose month and year",
  previousYear: "Previous year",
  nextYear: "Next year",
  chooseYear: (year: number) => `${year}, choose another year`,
  previousYears: "Earlier years",
  nextYears: "Later years",
  clear: "Clear date",
} as const;

const rows = <T,>(items: readonly T[]) =>
  [0, 1, 2, 3].map((row) => items.slice(row * 3, row * 3 + 3));

export interface MonthYearPickerProps {
  /** The trigger's DOM id (the field id, for focus and links). */
  readonly id: string;
  readonly labelledBy: string;
  readonly describedBy?: string;
  readonly invalid?: boolean;
  /** The popover's name, e.g. "Start date". */
  readonly label: string;
  readonly value: YearMonth | null;
  onChange(value: YearMonth | null): void;
  /** The year shown when there is no value yet. */
  readonly defaultYear: number;
}

export function MonthYearPicker({
  id,
  labelledBy,
  describedBy,
  invalid = false,
  label,
  value,
  onChange,
  defaultYear,
}: MonthYearPickerProps) {
  const popover = usePopoverStore({ placement: "bottom-start" });
  const open = useStoreState(popover, "open");
  const [view, setView] = useState<"months" | "years">("months");
  const [shownYear, setShownYear] = useState(value?.year ?? defaultYear);
  const initialFocus = useRef<HTMLButtonElement>(null);

  const choose = (next: YearMonth | null) => {
    onChange(next);
    popover.hide();
  };

  return (
    <>
      <PopoverDisclosure
        store={popover}
        id={id}
        // Named by the label and the shown value, so the visible text is
        // part of the name (WCAG 2.5.3): "Start date March 2021".
        aria-labelledby={`${labelledBy} ${id}-value`}
        aria-describedby={describedBy}
        aria-invalid={invalid ? true : undefined}
        className={styles.trigger}
        onClick={() => {
          // Every opening starts on the chosen month, or the default year.
          setView("months");
          setShownYear(clampYear(value?.year ?? defaultYear));
        }}
      >
        <span
          id={`${id}-value`}
          className={clsx(styles.value, value === null && styles.placeholder)}
        >
          {value === null ? PICKER_COPY.placeholder : formatYearMonth(value)}
        </span>
        <CalendarIcon />
      </PopoverDisclosure>
      {open && (
        <Popover
          store={popover}
          gutter={4}
          portal={false}
          aria-label={label}
          className={styles.popover}
          initialFocus={initialFocus}
        >
          {view === "months" ? (
            <MonthGrid
              id={id}
              year={shownYear}
              value={value}
              onYear={setShownYear}
              onYears={() => setView("years")}
              onChoose={(month) => choose({ year: shownYear, month })}
              initialFocus={initialFocus}
            />
          ) : (
            <YearGrid
              id={id}
              year={shownYear}
              onChoose={(year) => {
                setShownYear(year);
                setView("months");
              }}
              initialFocus={initialFocus}
            />
          )}
          {value !== null && (
            <div className={styles.footer}>
              <button
                type="button"
                className={styles.clear}
                onClick={() => choose(null)}
              >
                {PICKER_COPY.clear}
              </button>
            </div>
          )}
        </Popover>
      )}
    </>
  );
}

function MonthGrid({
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
  readonly initialFocus: React.RefObject<HTMLButtonElement | null>;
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
      <div className={styles.header}>
        <button
          type="button"
          className={styles.step}
          aria-label={PICKER_COPY.previousYear}
          aria-disabled={year <= MIN_YEAR ? true : undefined}
          onClick={() => {
            if (year > MIN_YEAR) onYear(year - 1);
          }}
        >
          <ChevronLeftIcon />
        </button>
        <button
          type="button"
          className={styles.heading}
          aria-label={PICKER_COPY.chooseYear(year)}
          onClick={onYears}
        >
          {year}
        </button>
        <button
          type="button"
          className={styles.step}
          aria-label={PICKER_COPY.nextYear}
          aria-disabled={year >= MAX_YEAR ? true : undefined}
          onClick={() => {
            if (year < MAX_YEAR) onYear(year + 1);
          }}
        >
          <ChevronRightIcon />
        </button>
      </div>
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

function YearGrid({
  id,
  year,
  onChoose,
  initialFocus,
}: {
  readonly id: string;
  readonly year: number;
  onChoose(year: number): void;
  readonly initialFocus: React.RefObject<HTMLButtonElement | null>;
}) {
  const [first, setFirst] = useState(pageStart(year));
  return (
    <YearPage
      // A new page, a new roving-focus store whose active year exists.
      key={first}
      id={id}
      year={year}
      first={first}
      onPage={setFirst}
      onChoose={onChoose}
      initialFocus={initialFocus}
    />
  );
}

function YearPage({
  id,
  year,
  first,
  onPage,
  onChoose,
  initialFocus,
}: {
  readonly id: string;
  readonly year: number;
  readonly first: number;
  onPage(first: number): void;
  onChoose(year: number): void;
  readonly initialFocus: React.RefObject<HTMLButtonElement | null>;
}) {
  const setFirst = onPage;
  const years = Array.from(
    { length: YEARS_PER_PAGE },
    (_, index) => first + index,
  ).filter((candidate) => candidate <= MAX_YEAR);
  const target = years.includes(year) ? year : years[0]!;
  const composite = useCompositeStore({
    // Arrows run on from one row's end to the next row, as in a calendar.
    focusWrap: true,
    defaultActiveId: `${id}-year-${target}`,
  });
  const last = years[years.length - 1]!;
  return (
    <>
      <div className={styles.header}>
        <button
          type="button"
          className={styles.step}
          aria-label={PICKER_COPY.previousYears}
          aria-disabled={first <= MIN_YEAR ? true : undefined}
          onClick={() => {
            if (first > MIN_YEAR) setFirst(first - YEARS_PER_PAGE);
          }}
        >
          <ChevronLeftIcon />
        </button>
        <p className={styles.heading} aria-live="polite">
          {first}–{last}
        </p>
        <button
          type="button"
          className={styles.step}
          aria-label={PICKER_COPY.nextYears}
          aria-disabled={last >= MAX_YEAR ? true : undefined}
          onClick={() => {
            if (last < MAX_YEAR) setFirst(first + YEARS_PER_PAGE);
          }}
        >
          <ChevronRightIcon />
        </button>
      </div>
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
    </>
  );
}
