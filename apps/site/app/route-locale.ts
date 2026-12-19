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
