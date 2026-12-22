import { z } from "zod";

/**
 * A media asset's id (AD-16, story 15.1): the lowercase UUID PostgreSQL gave
 * it. Every placement of an image names its asset by this id, never by a URL.
 */
export const mediaAssetIdSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u,
    "A media asset id is a lowercase UUID.",
  );
