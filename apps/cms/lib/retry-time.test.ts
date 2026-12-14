import { describe, expect, it } from "vitest";
import { clockTime, retryMinute, throttledMessage } from "./retry-time";

// A local time, so the HH:MM shown is the one constructed here.
const at = (h: number, m: number, s = 0, ms = 0) =>
  new Date(2026, 11, 14, h, m, s, ms);

describe("throttledMessage", () => {
  it("states seconds below a minute, singular and plural", () => {
    expect(throttledMessage(1, at(9, 0))).toBe(
      "Too many attempts. You can try again in 1 second.",
    );
    expect(throttledMessage(10, at(9, 0))).toBe(
      "Too many attempts. You can try again in 10 seconds.",
    );
    expect(throttledMessage(59, at(9, 0, 30))).toBe(
      "Too many attempts. You can try again in 59 seconds.",
    );
  });

  it("states the clock time from 60 s on (no off-by-one at 59/60)", () => {
    expect(throttledMessage(60, at(9, 0))).toBe(
      "Too many attempts. You can try again after 09:01.",
    );
    expect(throttledMessage(60, at(9, 0, 0, 1))).toBe(
      "Too many attempts. You can try again after 09:02.",
    );
    expect(throttledMessage(900, at(23, 50, 10))).toBe(
      "Too many attempts. You can try again after 00:06.",
    );
  });

  it("says try again later for a missing or invalid Retry-After", () => {
    for (const value of [null, 0, -5, 1.5, Number.NaN]) {
      expect(throttledMessage(value, at(9, 0)), String(value)).toBe(
        "Too many attempts. Try again later.",
      );
    }
  });
});

describe("retryMinute", () => {
  it("is never earlier than arrival + Retry-After, and on a whole minute", () => {
    const arrived = at(12, 34, 56, 789);
    for (const seconds of [60, 61, 119, 120, 599, 900]) {
      const minute = retryMinute(seconds, arrived);
      const allowed = arrived.getTime() + seconds * 1000;
      expect(minute.getTime()).toBeGreaterThanOrEqual(allowed);
      expect(minute.getTime() - allowed).toBeLessThan(60_000);
      expect(minute.getSeconds()).toBe(0);
      expect(minute.getMilliseconds()).toBe(0);
    }
  });

  it("keeps a moment that is already a whole minute", () => {
    expect(retryMinute(120, at(8, 0)).getTime()).toBe(at(8, 2).getTime());
  });
});

describe("clockTime", () => {
  it("is 24-hour HH:MM", () => {
    expect(clockTime(at(0, 5))).toBe("00:05");
    expect(clockTime(at(23, 59))).toBe("23:59");
  });
});
