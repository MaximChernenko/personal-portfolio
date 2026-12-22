import { z } from "zod";
import { richTextImages, type RichText } from "./rich-text.js";
import { type MediaRef, mediaRefSchema } from "./routes.js";

/*
 * The images of a render model (AD-16, AD-24, story 15.1). Its rich text is
 * the stored one, so an image in it names its asset by id; the model's
 * optional `media` holds what a page needs to show each of those assets, once.
 * A model without images has no `media` key, so it is the model it was before
 * images existed.
 */

export const renderMediaSchema = z.array(mediaRefSchema).min(1);

/**
 * Checks that `media` holds exactly the assets that `docs` place, each once.
 * `issue` receives a message for the model's `media` key.
 */
export function checkRenderMedia(
  docs: readonly RichText[],
  media: readonly MediaRef[] | undefined,
  issue: (message: string) => void,
): void {
  const placed = new Set(
    docs.flatMap((doc) =>
      richTextImages(doc).map(({ attrs }) => attrs.assetId),
    ),
  );
  const ids = (media ?? []).map(({ assetId }) => assetId);
  if (new Set(ids).size !== ids.length) {
    issue("An asset is listed once.");
  }
  if (ids.some((id) => !placed.has(id))) {
    issue("Media lists only assets the content places.");
  }
  if ([...placed].some((id) => !ids.includes(id))) {
    issue("Every image's asset is in media.");
  }
}
