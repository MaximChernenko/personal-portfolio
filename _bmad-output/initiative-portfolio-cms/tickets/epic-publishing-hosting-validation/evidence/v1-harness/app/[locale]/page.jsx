import Link from "next/link";
import { strings } from "../../lib/dictionary.mjs";
import { release, workSlugs } from "../../lib/release.mjs";

export default async function LocaleHome({ params }) {
  const { locale } = await params;
  return (
    <main data-page={`${locale}-home`}>
      <h1>
        {strings[locale].home} ({release()})
      </h1>
      {locale === "en" ? (
        <ul>
          {workSlugs().map((slug) => (
            <li key={slug}>
              <Link href={`/en/work/${slug}/`} data-work-link={slug}>
                Work {slug}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}
