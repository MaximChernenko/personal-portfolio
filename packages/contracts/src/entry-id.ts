import { z } from "zod";

/**
 * The id of one entry of a repeatable section (a Profile Experience entry; a
 * Project's key decision, evidence row or ADR): a lowercase UUID, created
 * once in the CMS and kept through every edit and reorder. Owner-only: it
 * never reaches a render model.
 */
export const entryIdSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u,
    "An entry id is a lowercase UUID.",
  );
