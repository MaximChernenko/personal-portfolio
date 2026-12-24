// The rule and the limits of a removal's check (story 12.1; Owner decisions
// D1, D5), on a fake site and a fake clock.
import { describe, expect, it } from "vitest";
import {
  CHECK_LIMITS,
  checkRemoval,
  type Ask,
  type ProbeAnswer,
} from "./removal-check.js";

const PATHS = ["/en/work/x/", "/uk/work/x/", "/media/y/640.webp"];
const GONE: ProbeAnswer = { kind: "gone" };
const REACHABLE: ProbeAnswer = { kind: "reachable" };
const doubt = (
  cause: Extract<ProbeAnswer, { kind: "doubtful" }>["cause"],
): ProbeAnswer => ({ kind: "doubtful", cause });

/** Answers by pass (from 1); each question takes `takes` ms of the clock. */
function world(
  answer: (pass: number, path: string, form: string) => ProbeAnswer,
  takes = 0,
) {
  let time = 0;
  let pass = 1;
  const asked: { pass: number; path: string; form: string; limit: number }[] =
    [];
  const pauses: number[] = [];
  let running = 0;
  let most = 0;
  const ask: Ask = async (path, form, limit) => {
    asked.push({ pass, path, form, limit });
    running += 1;
    most = Math.max(most, running);
    // Questions asked at once end at once: they do not add up.
    const ends = time + Math.min(takes, limit);
    await Promise.resolve();
    time = Math.max(time, ends);
    running -= 1;
    return takes > limit ? doubt("no_answer") : answer(pass, path, form);
  };
  const clock = {
    now: () => time,
    pause: async (ms: number) => {
      pauses.push(ms);
      time += ms;
      pass += 1;
    },
  };
  return {
    asked,
    pauses,
    most: () => most,
    time: () => time,
    run: (paths = PATHS) => checkRemoval(paths, ask, clock),
  };
}

it("the limits are the approved ones", () => {
  expect(CHECK_LIMITS).toEqual({
    requestMs: 5_000,
    parallel: 10,
    pauseMs: 10_000,
    passes: 4,
    totalMs: 60_000,
  });
});

describe("removed", () => {
  it("takes two clean passes in a row, 10 s apart, over every address in both forms", async () => {
    const site = world(() => GONE);
    expect(await site.run()).toEqual({ result: "removed" });
    expect(site.pauses).toEqual([10_000]);
    for (const pass of [1, 2]) {
      const asked = site.asked
        .filter((entry) => entry.pass === pass)
        .map(({ path, form }) => `${form} ${path}`);
      expect(asked.sort()).toEqual(
        PATHS.flatMap((path) => [`plain ${path}`, `past_cache ${path}`]).sort(),
      );
    }
  });

  it("starts counting again after a pass that was not clean", async () => {
    const recovers = world((pass) => (pass === 2 ? doubt("no_answer") : GONE));
    expect(await recovers.run()).toEqual({ result: "removed" });
    expect(recovers.pauses).toHaveLength(3);
    const never = world((pass) => (pass % 2 === 0 ? doubt("no_answer") : GONE));
    expect(await never.run()).toEqual({
      result: "inconclusive",
      cause: "no_answer",
    });
    expect(never.pauses).toHaveLength(3);
  });
});

describe("reachable", () => {
  it("one plain answer is an old copy in the cache; one past the cache is a page still served; both end the check", async () => {
    const cached = world((_pass, path, form) =>
      path === PATHS[2] && form === "plain" ? REACHABLE : GONE,
    );
    expect(await cached.run()).toEqual({
      result: "reachable",
      cause: "cached_copy",
    });
    expect(cached.pauses).toEqual([]);
    const served = world((_pass, path) =>
      path === PATHS[0] ? REACHABLE : doubt("server_error"),
    );
    expect(await served.run()).toEqual({
      result: "reachable",
      cause: "still_served",
    });
  });

  it("is never called an old copy unless the address is known to be gone past the cache", async () => {
    for (const cause of ["server_error", "no_answer", "access"] as const) {
      const site = world((_pass, path, form) =>
        path !== PATHS[0] ? GONE : form === "plain" ? REACHABLE : doubt(cause),
      );
      expect(await site.run()).toEqual({
        result: "reachable",
        cause: "still_served",
      });
    }
  });

  it("starts no other address once one answered", async () => {
    const many = Array.from({ length: 200 }, (_, i) => `/en/work/x/${i}`);
    const site = world((_pass, path) => (path === many[0] ? REACHABLE : GONE));
    expect(await site.run(many)).toMatchObject({ result: "reachable" });
    // Only the ten addresses already under way, in both forms.
    expect(site.asked.length).toBeLessThanOrEqual(20);
  });

  it("also in the second pass, after a clean first one", async () => {
    const site = world((pass, _path, form) =>
      pass === 2 && form === "plain" ? REACHABLE : GONE,
    );
    expect(await site.run()).toMatchObject({ result: "reachable" });
  });
});

describe("inconclusive", () => {
  it.each(["server_error", "no_answer", "access", "unexpected"] as const)(
    "%s never counts as gone, however often",
    async (cause) => {
      const site = world((_pass, path) =>
        path === PATHS[1] ? doubt(cause) : GONE,
      );
      expect(await site.run()).toEqual({ result: "inconclusive", cause });
      expect(site.pauses).toHaveLength(3);
    },
  );

  it("ends within 60 s when the site is slow: no request outlives the end", async () => {
    // 100 addresses, both forms, 10 at once, each at its 5 s limit: 100 s.
    const many = Array.from({ length: 100 }, (_, i) => `/en/work/x/${i}`);
    const site = world(() => GONE, 9_999);
    expect(await site.run(many)).toEqual({
      result: "inconclusive",
      cause: "no_answer",
    });
    expect(site.time()).toBeLessThanOrEqual(60_000);
    expect(Math.max(...site.asked.map(({ limit }) => limit))).toBe(5_000);
    expect(site.most()).toBeLessThanOrEqual(10);
  });

  it("says so when time runs out without a doubtful answer", async () => {
    // 48 s for one clean pass, and the pause: no second one fits.
    const site = world(() => GONE, 1_000);
    const many = Array.from({ length: 240 }, (_, i) => `/en/work/x/${i}`);
    expect(await site.run(many)).toEqual({
      result: "inconclusive",
      cause: "time_limit",
    });
  });

  it("a check of nothing is an error, never a clean pass", async () => {
    await expect(world(() => GONE).run([])).rejects.toThrow();
  });
});
