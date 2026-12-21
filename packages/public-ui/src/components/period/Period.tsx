/** One end of a period, as text and as a `<time>` value. */
export interface PeriodPoint {
  /** The month and year in the page's Locale, e.g. "April 2025". */
  text: string;
  /** `YYYY-MM`. */
  dateTime: string;
}

/** A period as the Owner supplied it (a Project's, an entry's). */
export interface PeriodValue {
  /** The visually hidden key, e.g. "Period:". */
  label: string;
  start: PeriodPoint;
  /** Omitted while ongoing. */
  end?: PeriodPoint;
  /** The end of an ongoing period, e.g. "present". */
  ongoing: string;
}

export interface PeriodProps {
  period: PeriodValue;
  className?: string;
}

/**
 * "April 2025 – November 2026", "April 2025 – present" or "April 2025"
 * (story 8.8; the Profile's entries, story 13.2), with machine-readable
 * dates and a visually hidden key. Styled by the composition.
 */
export function Period({ period, className }: PeriodProps) {
  const { label, start, end, ongoing } = period;
  const single = end !== undefined && end.dateTime === start.dateTime;
  return (
    <span className={className}>
      <span className="visually-hidden">{label} </span>
      <time dateTime={start.dateTime}>{start.text}</time>
      {!single && (
        <>
          {" – "}
          {end === undefined ? (
            ongoing
          ) : (
            <time dateTime={end.dateTime}>{end.text}</time>
          )}
        </>
      )}
    </span>
  );
}
