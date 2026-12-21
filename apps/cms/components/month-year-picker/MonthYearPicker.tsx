"use client";

// A month-and-year picker (story 8.3 UX upgrade; the period's precision is
// a month, so there is no day grid; an ADR's date uses DatePicker). One
// trigger shows "March 2021"; its popover (PickerPopover) holds a year
// header and a 3 × 4 month grid, and the year itself opens a 12-year grid
// (CalendarGrids).
import { useState } from "react";
import { MAX_YEAR, MIN_YEAR, MONTH_NAMES } from "@/lib/calendar";
import type { YearMonth } from "@/lib/project-form";
import { MonthGrid, YearGrid } from "./CalendarGrids";
import { PickerPopover, type PickerProps } from "./PickerPopover";

/** "March 2021". */
export const formatYearMonth = ({ year, month }: YearMonth) =>
  `${MONTH_NAMES[month - 1]} ${year}`;

const clampYear = (year: number) =>
  Math.min(MAX_YEAR, Math.max(MIN_YEAR, year));

/** Draft copy. */
const PLACEHOLDER = "Choose month and year";

export interface MonthYearPickerProps extends PickerProps {
  readonly value: YearMonth | null;
  onChange(value: YearMonth | null): void;
  /** The year shown when there is no value yet. */
  readonly defaultYear: number;
}

export function MonthYearPicker({
  value,
  onChange,
  defaultYear,
  ...field
}: MonthYearPickerProps) {
  const { id } = field;
  const [view, setView] = useState<"months" | "years">("months");
  const [shownYear, setShownYear] = useState(value?.year ?? defaultYear);
  return (
    <PickerPopover
      {...field}
      text={value === null ? null : formatYearMonth(value)}
      placeholder={PLACEHOLDER}
      view={view}
      onOpen={() => {
        // The chosen month, or the default year.
        setView("months");
        setShownYear(clampYear(value?.year ?? defaultYear));
      }}
      onClear={() => onChange(null)}
    >
      {(close, initialFocus) =>
        view === "months" ? (
          <MonthGrid
            id={id}
            year={shownYear}
            value={value}
            onYear={setShownYear}
            onYears={() => setView("years")}
            onChoose={(month) => {
              onChange({ year: shownYear, month });
              close();
            }}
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
        )
      }
    </PickerPopover>
  );
}
