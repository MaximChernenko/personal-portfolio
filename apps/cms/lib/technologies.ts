// Adding technologies from the add input (story 8.3 chips; bulk addition,
// maintenance 2026-12-16). The input takes one name or several separated
// by commas: "React, TypeScript, Next.js". Each entry is trimmed and empty
// ones are ignored. Valid entries are added in their order after the
// existing chips; every refused entry stays in the input, and the message
// names it and why, so nothing is dropped silently. Names compare ignoring
// case, as the contract does, against the list and within the batch.
import { PROJECT_LIMITS } from "@portfolio/contracts";

/** Draft copy. */
export const ADD_COPY = {
  duplicate: (name: string) =>
    `"${name}" is already listed. Names are compared ignoring case.`,
  tooLong: `Use at most ${PROJECT_LIMITS.technologyMaxLength} characters.`,
  full: `List at most ${PROJECT_LIMITS.technologiesMaxItems} technologies. Remove one to add another.`,
  duplicates: (names: readonly string[]) =>
    `Already listed (names are compared ignoring case): ${names.join(", ")}.`,
  tooLongMany: (names: readonly string[]) =>
    `Longer than ${PROJECT_LIMITS.technologyMaxLength} characters: ${names.join(", ")}.`,
  fullMany: (names: readonly string[]) =>
    `List at most ${PROJECT_LIMITS.technologiesMaxItems} technologies; not added: ${names.join(", ")}.`,
} as const;

/** The entries of the add input: split on commas, trimmed, none empty. */
export function technologyEntries(input: string): string[] {
  return input
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
}

export interface TechnologyAddPlan {
  /** Names to append, in input order. */
  readonly added: readonly string[];
  /** What the input keeps: the refused entries, comma-separated. */
  readonly remaining: string;
  /** Why entries were refused, or `null` when all were added. */
  readonly message: string | null;
}

type Reason = "duplicate" | "tooLong" | "full";

/** What adding `input` to the `existing` names does; nothing is applied. */
export function planTechnologyAdd(
  input: string,
  existing: readonly string[],
): TechnologyAddPlan {
  const entries = technologyEntries(input);
  const seen = new Map(existing.map((name) => [name.toLowerCase(), name]));
  const added: string[] = [];
  const refused: { name: string; reason: Reason; listed?: string }[] = [];
  for (const name of entries) {
    const listed = seen.get(name.toLowerCase());
    if (listed !== undefined) {
      refused.push({ name, reason: "duplicate", listed });
    } else if ([...name].length > PROJECT_LIMITS.technologyMaxLength) {
      refused.push({ name, reason: "tooLong" });
    } else if (
      existing.length + added.length >=
      PROJECT_LIMITS.technologiesMaxItems
    ) {
      refused.push({ name, reason: "full" });
    } else {
      added.push(name);
      seen.set(name.toLowerCase(), name);
    }
  }
  return {
    added,
    remaining: refused.map(({ name }) => name).join(", "),
    message: refusalMessage(entries.length, refused),
  };
}

function refusalMessage(
  count: number,
  refused: readonly { name: string; reason: Reason; listed?: string }[],
): string | null {
  if (refused.length === 0) return null;
  // One entry: the single-item messages.
  if (count === 1) {
    const [only] = refused;
    if (only!.reason === "duplicate") return ADD_COPY.duplicate(only!.listed!);
    return only!.reason === "tooLong" ? ADD_COPY.tooLong : ADD_COPY.full;
  }
  const names = (reason: Reason) =>
    refused.filter((entry) => entry.reason === reason).map(({ name }) => name);
  const parts = [
    names("duplicate").length > 0 && ADD_COPY.duplicates(names("duplicate")),
    names("tooLong").length > 0 && ADD_COPY.tooLongMany(names("tooLong")),
    names("full").length > 0 && ADD_COPY.fullMany(names("full")),
  ].filter((part): part is string => typeof part === "string");
  return parts.join(" ");
}
