import { strings } from "../../../../lib/dictionary.mjs";
import { release, workSlugs } from "../../../../lib/release.mjs";

export const dynamicParams = false;

// English-only work pages under a static /en/ segment (with output export a
// [locale] parent may not return an empty list for "uk"). R3 drops page b.
export function generateStaticParams() {
  return workSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  return {
    title: `Work ${slug}`,
    openGraph: slug === "a" ? { images: ["/og/project-a.png"] } : undefined,
  };
}

export default async function WorkPage({ params }) {
  const { slug } = await params;
  return (
    <main lang="en" data-page={`work-${slug}`}>
      <h1>
        {strings.en.work} {slug} ({release()})
      </h1>
      {slug === "b" ? (
        // The media variant removed in R3 together with this page.
        <img src="/media/project-b-640.png" alt="Release-coloured fixture media" width="64" height="32" />
      ) : null}
    </main>
  );
}
