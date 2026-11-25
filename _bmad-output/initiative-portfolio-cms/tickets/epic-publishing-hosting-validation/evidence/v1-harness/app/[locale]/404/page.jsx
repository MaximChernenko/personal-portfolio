import { strings } from "../../../lib/dictionary.mjs";

// Rendered at /<locale>/404/ and moved to out/<locale>/404.html by
// scripts/build.mjs, so the host can serve it for unknown paths in that locale.
export default async function LocaleNotFound({ params }) {
  const { locale } = await params;
  return (
    <main data-not-found={locale}>
      <h1>{strings[locale].notFound}</h1>
      <p>{strings[locale].notFoundBody}</p>
    </main>
  );
}
