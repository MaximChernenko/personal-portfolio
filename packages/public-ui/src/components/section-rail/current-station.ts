/** What decides which section is being read, in viewport pixels. */
export interface ReadingPosition {
  /** Each section's top edge, in page order. */
  readonly tops: readonly number[];
  /** A section is read once its top has passed this line. */
  readonly line: number;
  /** The page scrolls and is at its end. */
  readonly atEnd: boolean;
  /** The section the reader just jumped to by its anchor, or -1. */
  readonly jumped: number;
}

/**
 * The index of the current section (story 14.2). An anchor's target counts
 * from the jump until the reader scrolls, even where the page is too short
 * to bring it to the top. Otherwise the last section is current at the end
 * of a page that scrolls, since it may never reach the line; before that,
 * the last section whose top has passed the line, or the first.
 */
export function currentStation({
  tops,
  line,
  atEnd,
  jumped,
}: ReadingPosition): number {
  if (jumped >= 0) return jumped;
  if (atEnd) return tops.length - 1;
  return Math.max(
    0,
    tops.findLastIndex((top) => top <= line),
  );
}
