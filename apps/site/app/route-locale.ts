// The `[locale]` route segment (story 6.6): one static tree per Locale, and
// no other value (`dynamicParams = false` in the layout).
import { notFound } from "next/navigation";
import { LOCALES, type Locale } from "@portfolio/contracts";

export function localeParams(): { locale: Locale }[] {
  return LOCALES.map((locale) => ({ locale }));
}

/** The segment's Locale; any other value has no page. */
export function routeLocale(value: string): Locale {
  const locale = LOCALES.find((l) => l === value);
  if (!locale) notFound();
  return locale;
}

/**
 * The Locale the Language Switch leads to (story 6.7): the one Locale that is
 * not `locale`. The switch is a single link, so it needs exactly two Locales.
 */
export function otherLocale(locale: Locale): Locale {
  const [other, ...rest] = LOCALES.filter((l) => l !== locale);
  if (other === undefined || rest.length > 0) {
    throw new Error(
      `The Language Switch needs exactly two Locales, not ${LOCALES.length}.`,
    );
  }
  return other;
}
