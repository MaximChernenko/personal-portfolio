// The sticky-chrome budget (EXPERIENCE.md, Focus and sticky chrome).

/** The most of the viewport's height the compact bar may take. */
const BUDGET = 0.25;

/**
 * Whether a bar of `height` may stick to a viewport of `viewport` pixels: not
 * in a short window or at 400% zoom, where it would cover what is being read.
 */
export function maySticky(height: number, viewport: number): boolean {
  return height > 0 && height <= viewport * BUDGET;
}

export interface HeaderPosition {
  /** The compact bar shows now. */
  readonly compact: boolean;
  /** The header's place in the page: its bottom edge in the viewport. */
  readonly bottom: number;
  /** The compact bar's height. */
  readonly bar: number;
}

/**
 * Whether the compact bar shows next. It appears once the full header has
 * scrolled away, and gives way when as much of the header is back as the bar
 * covers, so the screen's top is never empty.
 */
export function showsCompact({
  compact,
  bottom,
  bar,
}: HeaderPosition): boolean {
  return compact ? bottom < bar : bottom <= 0;
}
