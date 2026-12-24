import { z } from "zod";

/**
 * A `deploy-site` run on GitHub, as the API builds the link: the configured
 * repository and a numeric run id, never a URL copied from a response.
 */
export const runUrlSchema = z
  .string()
  .regex(
    /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/actions\/runs\/[1-9][0-9]{0,18}$/,
  );
