// The check from outside (story 12.1; AD-11; Owner decisions D1, D5): which
// answers count, how many passes it takes, and when it gives up. Pure but for
// the injected question, clock and pause, so every rule is tested without a
// network.
//
// - Every address is asked in two forms: plain, as a visitor asks, and with a
//   query no cache has seen. Only a 404 to both means gone.
// - A pass asks every address in both forms. `removed` needs two passes in a
//   row with nothing but 404s.
// - An address that answers ends the check at once: `reachable`. It is an old
//   copy in a cache only if the same address is known to be gone past it.
// - A doubtful answer (a 5xx, none in time, Access, anything unknown) never
//   counts as gone: the pass is not clean, and the next one starts over.
import type { InconclusiveCause } from "@portfolio/contracts";
import type { CheckOutcome } from "./removal.js";

/** How one address answered in one form. */
export type ProbeAnswer =
  | { readonly kind: "gone" }
  | { readonly kind: "reachable" }
  | {
      readonly kind: "doubtful";
      readonly cause: Exclude<InconclusiveCause, "site_version" | "time_limit">;
    };

export type ProbeForm = "plain" | "past_cache";

/** Asks one address once; never throws, and answers within `timeoutMs`. */
export type Ask = (
  path: string,
  form: ProbeForm,
  timeoutMs: number,
) => Promise<ProbeAnswer>;

export interface CheckLimits {
  readonly requestMs: number;
  readonly parallel: number;
  /** Between two passes. */
  readonly pauseMs: number;
  readonly passes: number;
  /** For the whole check; no request starts, or outlives, its end. */
  readonly totalMs: number;
}

/** Owner decision D5, 2026-12-24. */
export const CHECK_LIMITS: CheckLimits = {
  requestMs: 5_000,
  parallel: 10,
  pauseMs: 10_000,
  passes: 4,
  totalMs: 60_000,
};

export interface CheckClock {
  readonly now: () => number;
  readonly pause: (ms: number) => Promise<void>;
}

/** The cause that says most, when a pass met several. */
const WEIGHT = ["access", "server_error", "no_answer", "unexpected"] as const;

interface Pass {
  /** Every address was asked in both forms. */
  readonly complete: boolean;
  /** Each asked address with its answers; none past the cache if time ran out. */
  readonly asked: readonly {
    readonly plain: ProbeAnswer;
    readonly pastCache: ProbeAnswer | null;
  }[];
}

/**
 * One pass. An address is asked plain, then past the cache, by one of the
 * parallel askers. Once an address answers, no other address is started: that
 * ends the check. Its other form is still asked, because the two together say
 * what was found.
 */
async function runPass(
  paths: readonly string[],
  ask: Ask,
  limits: CheckLimits,
  { now }: CheckClock,
  end: number,
): Promise<Pass> {
  const asked: { plain: ProbeAnswer; pastCache: ProbeAnswer | null }[] = [];
  let next = 0;
  let found = false;
  const question = async (path: string, form: ProbeForm) => {
    const left = end - now();
    if (left <= 0) return null;
    const answer = await ask(
      path,
      form,
      Math.ceil(Math.min(limits.requestMs, left)),
    );
    if (answer.kind === "reachable") found = true;
    return answer;
  };
  const asker = async () => {
    while (!found && next < paths.length) {
      const path = paths[next++]!;
      const plain = await question(path, "plain");
      if (plain === null) return;
      asked.push({ plain, pastCache: await question(path, "past_cache") });
    }
  };
  await Promise.all(Array.from({ length: limits.parallel }, asker));
  return {
    complete:
      asked.length === paths.length &&
      asked.every(({ pastCache }) => pastCache !== null),
    asked,
  };
}

/** Checks these public paths; `paths` is never empty. */
export async function checkRemoval(
  paths: readonly string[],
  ask: Ask,
  clock: CheckClock,
  limits: CheckLimits = CHECK_LIMITS,
): Promise<CheckOutcome> {
  if (paths.length === 0) throw new Error("a removal has at least one address");
  const end = clock.now() + limits.totalMs;
  let clean = 0;
  let cause: InconclusiveCause = "time_limit";
  for (let pass = 1; pass <= limits.passes; pass += 1) {
    const { complete, asked } = await runPass(paths, ask, limits, clock, end);
    const found = asked.filter(
      ({ plain, pastCache }) =>
        plain.kind === "reachable" || pastCache?.kind === "reachable",
    );
    if (found.length > 0) {
      return {
        result: "reachable",
        // An old copy only when each of these is known to be gone past the
        // cache; a doubtful or missing answer there does not say so.
        cause: found.every(({ pastCache }) => pastCache?.kind === "gone")
          ? "cached_copy"
          : "still_served",
      };
    }
    const doubts = asked
      .flatMap(({ plain, pastCache }) => [plain, pastCache])
      .flatMap((answer) => (answer?.kind === "doubtful" ? [answer.cause] : []));
    if (doubts.length > 0) {
      clean = 0;
      cause = WEIGHT.find((candidate) => doubts.includes(candidate))!;
    } else if (complete) {
      clean += 1;
      if (clean === 2) return { result: "removed" };
    }
    if (!complete) break;
    if (pass < limits.passes) {
      if (clock.now() + limits.pauseMs >= end) break;
      await clock.pause(limits.pauseMs);
    }
  }
  return { result: "inconclusive", cause };
}
