"use client";

// A full-date picker (story 14.2, an ADR's date): the month picker's trigger
// and popover with a day grid in front. The header's month opens the month
// grid, and its year the 12-year grid. In the day grid the arrows move by a
// day or a week, Home and End to the week's ends, Page Up and Page Down by a
// month, across months; Enter or Space chooses. The value stays the stored
// `YYYY-MM-DD` text (`""`: none), a calendar day in no time zone
// (lib/calendar.ts).
import { clsx } from "clsx";
import { useEffect, useRef, useState, type RefObject } from "react";
import {
  addMonths,
  type CalendarDay,
  dayForKey,
  formatDay,
  inMonth,
  MAX_YEAR,
  MIN_YEAR,
  MONTH_NAMES,
  parseIsoDay,
  sameDay,
  today,
  toIsoDay,
  WEEKDAY_NAMES,
  weeksOf,
} from "@/lib/calendar";
import { focusFor } from "@/lib/focus";
import { GridHeader, MonthGrid, PICKER_COPY, YearGrid } from "./CalendarGrids";
import styles from "./DatePicker.module.scss";
import shared from "./MonthYearPicker.module.scss";
import { PickerPopover, type PickerProps } from "./PickerPopover";

/** Draft copy. */
const PLACEHOLDER = "Choose a date";

export interface DatePickerProps extends PickerProps {
  /** `YYYY-MM-DD`, or `""` for no date. */
  readonly value: string;
  onChange(value: string): void;
}

export function DatePicker({ value, onChange, ...field }: DatePickerProps) {
  const { id } = field;
  const chosen = parseIsoDay(value);
  const [view, setView] = useState<"days" | "months" | "years">("days");
  // The day the keyboard is on; its month is the one shown.
  const [active, setActive] = useState(chosen ?? today);
  return (
    <PickerPopover
      {...field}
      // A value that names no day is shown as it is.
      text={chosen === null ? value || null : formatDay(chosen)}
      placeholder={PLACEHOLDER}
      view={view}
      onOpen={() => {
        setView("days");
        setActive(chosen ?? today());
      }}
      onClear={() => onChange("")}
      className={styles.popover}
    >
      {(close, initialFocus) => {
        switch (view) {
          case "days":
            return (
              <DayGrid
                active={active}
                chosen={chosen}
                onActive={setActive}
                onMonths={() => setView("months")}
                onChoose={(day) => {
                  onChange(toIsoDay(day));
                  close();
                }}
                initialFocus={initialFocus}
              />
            );
          case "months":
            return (
              <MonthGrid
                id={id}
                year={active.year}
                value={active}
                onYear={(year) =>
                  setActive(inMonth(active, year, active.month))
                }
                onYears={() => setView("years")}
                onChoose={(month) => {
                  setActive(inMonth(active, active.year, month));
                  setView("days");
                }}
                initialFocus={initialFocus}
              />
            );
          case "years":
            return (
              <YearGrid
                id={id}
                year={active.year}
                onChoose={(year) => {
                  setActive(inMonth(active, year, active.month));
                  setView("months");
                }}
                initialFocus={initialFocus}
              />
            );
        }
      }}
    </PickerPopover>
  );
}

function DayGrid({
  active,
  chosen,
  onActive,
  onMonths,
  onChoose,
  initialFocus,
}: {
  readonly active: CalendarDay;
  readonly chosen: CalendarDay | null;
  onActive(day: CalendarDay): void;
  onMonths(): void;
  onChoose(day: CalendarDay): void;
  readonly initialFocus: RefObject<HTMLButtonElement | null>;
}) {
  const { year, month } = active;
  const title = `${MONTH_NAMES[month - 1]} ${year}`;
  const now = today();
  // A key press moves focus with the active day; a step button keeps it.
  const followFocus = useRef(false);
  useEffect(() => {
    if (!followFocus.current) return;
    followFocus.current = false;
    focusFor(initialFocus.current);
  }, [active, initialFocus]);
  return (
    <>
      <GridHeader
        previous={PICKER_COPY.previousMonth}
        next={PICKER_COPY.nextMonth}
        onPrevious={
          year <= MIN_YEAR && month === 1
            ? null
            : () => onActive(addMonths(active, -1))
        }
        onNext={
          year >= MAX_YEAR && month === 12
            ? null
            : () => onActive(addMonths(active, 1))
        }
      >
        <button
          type="button"
          className={shared.heading}
          aria-label={PICKER_COPY.chooseMonth(title)}
          onClick={onMonths}
        >
          <span aria-live="polite">{title}</span>
        </button>
      </GridHeader>
      <div
        role="group"
        aria-label={`Days of ${title}`}
        className={styles.weeks}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey) return;
          const next = dayForKey(active, event.key);
          if (next === null) return;
          event.preventDefault();
          followFocus.current = true;
          onActive(next);
        }}
      >
        {/* Each day names its weekday itself. */}
        <div className={styles.week} aria-hidden="true">
          {WEEKDAY_NAMES.map((name) => (
            <span key={name} className={styles.weekday}>
              {name.slice(0, 2)}
            </span>
          ))}
        </div>
        {weeksOf(year, month).map((week, index) => (
          <div key={index} className={styles.week}>
            {week.map((day, weekday) =>
              day === null ? (
                <span key={weekday} />
              ) : (
                <button
                  key={weekday}
                  type="button"
                  ref={sameDay(day, active) ? initialFocus : undefined}
                  tabIndex={sameDay(day, active) ? 0 : -1}
                  aria-pressed={sameDay(day, chosen)}
                  aria-current={sameDay(day, now) ? "date" : undefined}
                  className={clsx(
                    shared.cell,
                    sameDay(day, now) && styles.today,
                  )}
                  onClick={() => onChoose(day)}
                >
                  {day.day}
                  <span className={shared.visuallyHidden}>
                    {" "}
                    {title}, {WEEKDAY_NAMES[weekday]}
                  </span>
                </button>
              ),
            )}
          </div>
        ))}
      </div>
    </>
  );
}
