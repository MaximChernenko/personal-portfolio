import { z } from "zod";

/**
 * A content item id: a PostgreSQL `bigint` identity, carried as its decimal
 * string because it can exceed JavaScript's safe-integer range. Positive, no
 * leading zero, at most the `bigint` maximum.
 */
export const CONTENT_ITEM_ID_MAX = "9223372036854775807";

export const contentItemIdSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,18}$/)
  // Digit strings of equal length compare like their numbers; the check is
  // safe on any string, since Zod runs it even when the pattern fails.
  .refine(
    (id) =>
      id.length < CONTENT_ITEM_ID_MAX.length ||
      (id.length === CONTENT_ITEM_ID_MAX.length && id <= CONTENT_ITEM_ID_MAX),
    "Out of range.",
  );
