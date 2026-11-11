import { z } from "zod";
import { localeSchema } from "./locale.js";

/*
 * Typed internal addresses (AD-24) and their public paths in the flat AD-8
 * scheme: locale-prefixed, one canonical trailing slash, non-localized slugs.
 */

/** Lowercase ASCII words joined by single hyphens (PRD-H3; `slugify` emits this). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SLUG_MAX_LENGTH = 100;

export const slugSchema = z
  .string()
  .min(1)
  .max(SLUG_MAX_LENGTH)
  .regex(SLUG_PATTERN);

export const ROUTE_KINDS = [
  "home",
  "work_index",
  "project",
  "case_study",
  "adr",
  "profile",
] as const;

export type RouteKind = (typeof ROUTE_KINDS)[number];

export const routeKindSchema = z.enum(ROUTE_KINDS);

export const routeRefSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("home"), locale: localeSchema }),
  z.strictObject({ kind: z.literal("work_index"), locale: localeSchema }),
  z.strictObject({
    kind: z.literal("project"),
    locale: localeSchema,
    slug: slugSchema,
  }),
  z.strictObject({
    kind: z.literal("case_study"),
    locale: localeSchema,
    slug: slugSchema,
  }),
  z.strictObject({
    kind: z.literal("adr"),
    locale: localeSchema,
    number: z.int().positive(),
    slug: slugSchema,
  }),
  z.strictObject({ kind: z.literal("profile"), locale: localeSchema }),
]);

export type RouteRef = z.infer<typeof routeRefSchema>;

/** The canonical public path of a route. Throws on an invalid `RouteRef`. */
export function routePath(ref: RouteRef): string {
  const route = routeRefSchema.parse(ref);
  const prefix = `/${route.locale}/`;
  switch (route.kind) {
    case "home":
      return prefix;
    case "work_index":
      return `${prefix}work/`;
    case "project":
      return `${prefix}work/${route.slug}/`;
    case "case_study":
      return `${prefix}case-studies/${route.slug}/`;
    case "adr":
      return `${prefix}adr/${route.number}-${route.slug}/`;
    case "profile":
      return `${prefix}profile/`;
  }
}

/** A media usage in a render model (AD-16, AD-24). Extended expand-only. */
export const mediaRefSchema = z.strictObject({
  assetId: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  width: z.int().positive(),
  height: z.int().positive(),
  variantWidths: z.array(z.int().positive()).min(1),
});

export type MediaRef = z.infer<typeof mediaRefSchema>;

/**
 * The public path of one WebP variant. Throws on an invalid `MediaRef` or a
 * width that is not one of its variant widths.
 */
export function mediaPath(ref: MediaRef, width: number): string {
  const media = mediaRefSchema.parse(ref);
  if (!media.variantWidths.includes(width)) {
    throw new RangeError(
      `Width ${width} is not a variant of asset ${media.assetId}.`,
    );
  }
  return `/media/${media.sha256}/${width}.webp`;
}
