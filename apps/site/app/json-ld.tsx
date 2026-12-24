// Structured data (story 18.1, D7; AD-17): the one place a value becomes
// JSON-LD, and the only object there is, the Homepage's `Person`. It names no
// employer, e-mail, Experience or Education, so no Anonymized name has a way
// in. A CSP does not run it as a script, so the release hashes none
// (tooling/site-release/csp.mjs).
import type { Export, Locale } from "@portfolio/contracts";
import { pageFacts, pageMetadata } from "./page-metadata";
import type { SiteSettings } from "./site-settings";

/**
 * JSON that is safe inside a <script> element: no `<`, `>` or `&` can end the
 * element or open a comment, and no U+2028 or U+2029 can end a line.
 * `JSON.stringify` escapes the C0 control characters.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>&\u2028\u2029]/g,
    (character) =>
      `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/** The Owner, as the Homepage in `locale` presents them. */
export function personJsonLd(
  locale: Locale,
  data: Export,
  settings: SiteSettings,
) {
  const ref = { kind: "home", locale } as const;
  const { lang, description } = pageFacts(ref, data);
  const { name, professionalTitle } = data.profile.locales[lang];
  const { github, linkedin } = data.profile.contact;
  const sameAs = [github, linkedin].flatMap((link) => link?.href ?? []);
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name,
    jobTitle: professionalTitle,
    description,
    url: pageMetadata(ref, data, settings).alternates!.canonical as string,
    ...(sameAs.length > 0 && { sameAs }),
  };
}

export function JsonLd({ value }: { value: unknown }) {
  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger -- JSON-LD must be the element's raw text; every value passes the one escaping serializer above.
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(value) }}
    />
  );
}
