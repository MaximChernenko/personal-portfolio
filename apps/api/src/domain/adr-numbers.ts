// Public ADR numbering (story 14.2; AD-8). The one rule Publish and Preview
// share: an ADR keeps the number the registry holds for it, and every other
// ADR of the body gets the next number after the highest ever assigned in
// this Project, in authored order. The registry keeps the numbers of removed
// ADRs, so a number is never reused. Publish stores the added numbers;
// Preview only shows them. Framework-free: it imports only
// `@portfolio/contracts`.
import { entryIdSchema } from "@portfolio/contracts";

/** ADR numbers by ADR id. */
export type AdrNumbers = Readonly<Record<string, number>>;

/** The registry's numbers plus one for every id it does not hold yet. */
export function assignAdrNumbers(
  ids: readonly string[],
  registered: AdrNumbers,
): {
  readonly numbers: AdrNumbers;
  readonly added: readonly { readonly id: string; readonly number: number }[];
} {
  const numbers: Record<string, number> = { ...registered };
  const added: { id: string; number: number }[] = [];
  let last = Math.max(0, ...Object.values(registered));
  for (const id of ids) {
    if (Object.hasOwn(numbers, id)) continue;
    last += 1;
    numbers[id] = last;
    added.push({ id, number: last });
  }
  return { numbers, added };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The ADR ids of a stored body, read without trusting it (Preview numbers a
 * body before the builder validates it): anything that is no id is skipped,
 * and the builder then refuses the body.
 */
export function storedAdrIds(body: unknown): string[] {
  const adrs = isRecord(body) ? body.adrs : undefined;
  if (!Array.isArray(adrs)) return [];
  return (adrs as unknown[]).flatMap((adr) => {
    const id = entryIdSchema.safeParse(isRecord(adr) ? adr.id : undefined);
    return id.success ? [id.data] : [];
  });
}

/** Stored numbers as `AdrNumbers`, or `undefined` for anything else. */
export function readAdrNumbers(value: unknown): AdrNumbers | undefined {
  if (!isRecord(value)) return undefined;
  const valid = Object.values(value).every(
    (number) => Number.isSafeInteger(number) && Number(number) >= 1,
  );
  return valid ? (value as AdrNumbers) : undefined;
}
