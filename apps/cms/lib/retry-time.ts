// The throttled sign-in message (story 8.1, Owner Decision D4 b): when the
// Owner may try again, from the response's actual `Retry-After`, and never
// earlier than the server allows. Under a minute the wait is stated in
// seconds; from 60 s on, as the clock time after it, rounded up to the next
// whole minute. Nothing retries on its own.

/** Waits shorter than this are stated in seconds. */
export const SECONDS_LIMIT = 60;

const MINUTE_MS = 60_000;

/** `HH:MM` (24-hour, local time) of a moment. */
export function clockTime(at: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/**
 * The earliest whole minute at or after `arrivedAt` + `retryAfter` seconds:
 * a time the server's refusal has always ended by.
 */
export function retryMinute(retryAfter: number, arrivedAt: Date): Date {
  const allowed = arrivedAt.getTime() + retryAfter * 1000;
  return new Date(Math.ceil(allowed / MINUTE_MS) * MINUTE_MS);
}

/**
 * The message for a 429. `retryAfter` is the `Retry-After` seconds (a
 * positive integer) or `null` when the header was missing or invalid;
 * `arrivedAt` is when the response arrived.
 */
export function throttledMessage(
  retryAfter: number | null,
  arrivedAt: Date,
): string {
  if (retryAfter === null || !Number.isInteger(retryAfter) || retryAfter < 1) {
    return "Too many attempts. Try again later.";
  }
  if (retryAfter < SECONDS_LIMIT) {
    const unit = retryAfter === 1 ? "second" : "seconds";
    return `Too many attempts. You can try again in ${retryAfter} ${unit}.`;
  }
  return `Too many attempts. You can try again after ${clockTime(retryMinute(retryAfter, arrivedAt))}.`;
}
