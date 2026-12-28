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

/**
 * Letters NFKD does not decompose, folded to ASCII before lowercasing
 * (Story 9.5 criterion 7, Owner D4). The uppercase forms fold like their
 * lowercase letters, so the result does not depend on case.
 */
const SLUG_FOLDS: Readonly<Record<string, string>> = {
  ß: "ss",
  ẞ: "ss",
  æ: "ae",
  Æ: "ae",
  œ: "oe",
  Œ: "oe",
  ø: "o",
  Ø: "o",
  ł: "l",
  Ł: "l",
  đ: "d",
  Đ: "d",
  ð: "d",
  Ð: "d",
  þ: "th",
  Þ: "th",
  ı: "i",
};

const SLUG_FOLD_PATTERN = new RegExp(
  `[${Object.keys(SLUG_FOLDS).join("")}]`,
  "gu",
);

/**
 * `slug` cut to at most `max` characters at a word boundary: at the last
 * hyphen that leaves at most `max` characters, or, when there is none, at
 * `max` itself. A slug never has two hyphens in a row, so the result never
 * ends in one.
 */
function cutSlug(slug: string, max: number): string {
  if (slug.length <= max) return slug;
  const hyphen = slug.lastIndexOf("-", max);
  return hyphen > 0 ? slug.slice(0, hyphen) : slug.slice(0, max);
}

/**
 * The base slug of a title (Story 9.5 criterion 7): a pure function of the
 * title. Unicode NFKD with combining marks removed; the fixed folds ß→ss,
 * æ→ae, œ→oe, ø→o, ł→l, đ→d, ð→d, þ→th, ı→i; lowercase; every run of
 * characters outside ASCII `a–z` and `0–9` becomes one hyphen, and leading
 * and trailing hyphens are removed; an empty result becomes `project`. A base
 * longer than `SLUG_MAX_LENGTH` is cut at the last hyphen within the limit,
 * or at the limit when it has none. Letters outside the fold list (Cyrillic,
 * for example) become separators. Every result matches `slugSchema`.
 */
export function slugify(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(SLUG_FOLD_PATTERN, (letter) => SLUG_FOLDS[letter] ?? letter)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug === "" ? "project" : cutSlug(slug, SLUG_MAX_LENGTH);
}

/**
 * The `n`th slug candidate for a base from `slugify`: the base itself for
 * `n = 1`, otherwise `<base>-<n>`, with the base cut by `slugify`'s rule so
 * the candidate stays within `SLUG_MAX_LENGTH`. The slug registry decides
 * which candidate is free. Throws a `RangeError` for an `n` that is not a
 * positive safe integer.
 */
export function slugCandidate(base: string, n: number): string {
  if (!Number.isSafeInteger(n) || n < 1) {
    throw new RangeError(`Slug candidate ${n} is not a positive integer.`);
  }
  if (n === 1) return base;
  const suffix = `-${n}`;
  return `${cutSlug(base, SLUG_MAX_LENGTH - suffix.length)}${suffix}`;
}

export const ROUTE_KINDS = [
  "home",
  "work_index",
  "project",
  "adr",
  "profile",
  "accessibility",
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
  // One Public ADR of a Project: the Project's slug and the ADR's permanent
  // number within that Project (AD-8, story 14.2).
  z.strictObject({
    kind: z.literal("adr"),
    locale: localeSchema,
    slug: slugSchema,
    number: z.int().positive(),
  }),
  z.strictObject({ kind: z.literal("profile"), locale: localeSchema }),
  // The accessibility statement (FR-43, story 19.2).
  z.strictObject({ kind: z.literal("accessibility"), locale: localeSchema }),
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
    case "adr":
      return `${prefix}work/${route.slug}/adr/${route.number}/`;
    case "profile":
      return `${prefix}profile/`;
    case "accessibility":
      return `${prefix}accessibility/`;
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
