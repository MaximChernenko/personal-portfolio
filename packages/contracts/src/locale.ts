import { z } from "zod";

/** Public and CMS content locales (AD-8, AD-19). English is the default. */
export const LOCALES = ["en", "uk"] as const;

export type Locale = (typeof LOCALES)[number];

export const localeSchema = z.enum(LOCALES);
