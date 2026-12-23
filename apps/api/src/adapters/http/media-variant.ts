// What the two routes that serve a media byte share (stories 15.1 and 15.2):
// the Owner's `GET /media/:id/:width` (./media.ts) and the site build's
// `GET /export/media/:id/:width` (./export.ts). Each route decides on its own
// whether its caller may have the variant and sets its own cache policy; this
// only reads the address and streams the object from the private bucket.
import { mediaAssetIdSchema } from "@portfolio/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  MediaStorageError,
  type MediaStorage,
} from "#api/adapters/media-storage.js";
import { sendProblem } from "./problem.js";

/** A route-defined width: digits, no leading zero. */
const WIDTH = /^[1-9][0-9]{0,4}$/;

/**
 * The variant that a `/:id/:width` address names, or `undefined` for a
 * malformed one, which names none: 404 without a query.
 */
export function variantAddress(
  request: FastifyRequest,
): { readonly id: string; readonly width: number } | undefined {
  const { id, width } = request.params as { id: string; width: string };
  return mediaAssetIdSchema.safeParse(id).success && WIDTH.test(width)
    ? { id, width: Number(width) }
    : undefined;
}

/**
 * Streams the object of a variant the caller may have. The row is `ready`, so
 * a missing object is a fault: the private log names the asset, the answer
 * does not.
 */
export async function sendVariant(
  request: FastifyRequest,
  reply: FastifyReply,
  storage: MediaStorage,
  assetId: string,
  key: string,
) {
  try {
    const object = await storage.get(key);
    if (object === undefined) {
      request.log.error({ assetId }, "media object missing");
      return sendProblem(reply, "upstream_unavailable");
    }
    if (object.size !== undefined) {
      reply.header("content-length", object.size);
    }
    return reply.type("image/webp").send(object.body);
  } catch (error) {
    if (!(error instanceof MediaStorageError)) throw error;
    request.log.error({ err: error, assetId }, "media storage failed");
    return sendProblem(reply, "upstream_unavailable");
  }
}
