// The English Project page, statically generated from the validated site
// export (story 6.1, AD-12, AD-24) in its complete composition (story 6.5).
// Only the export's slugs are built; any other slug has no page. The literal
// `en/` folder is replaced by the locale routing of 6.6.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routePath } from "@portfolio/contracts";
import { ProjectPage } from "@portfolio/public-ui";
import { siteRouteHref } from "@/app/site-addressing";
import { siteExport } from "@/app/site-export";
import { identity, labels } from "@/app/site-identity";

export const dynamicParams = false;

export function generateStaticParams(): { slug: string }[] {
  return siteExport().projects.map(({ slug }) => ({ slug }));
}

/** The English page of the Project, checked against this route's path. */
function englishPage(slug: string) {
  const project = siteExport().projects.find((p) => p.slug === slug);
  if (!project) notFound();
  const page = project.locales.en;
  const expected = `/en/work/${slug}/`;
  const actual = routePath(page.route);
  if (actual !== expected) {
    throw new Error(
      `Project "${slug}": its English route is ${actual}, not ${expected}.`,
    );
  }
  return page;
}

export async function generateMetadata({
  params,
}: PageProps<"/en/work/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: `${englishPage(slug).title} — ${identity.name}` };
}

export default async function Page({ params }: PageProps<"/en/work/[slug]">) {
  const { slug } = await params;
  const page = englishPage(slug);
  return (
    <ProjectPage
      title={page.title}
      summary={page.summary}
      role={page.role}
      keyOutcomes={page.keyOutcomes}
      labels={labels.project}
      levelNav={{
        label: labels.levelNav.label,
        levelKey: labels.levelNav.levelKey,
        // Home (L0) only: the Work cell (L1) arrives with the Work index
        // story (Owner Decision 1).
        ancestors: [
          {
            ref: { kind: "home", locale: page.route.locale },
            label: labels.levelNav.home,
            level: 0,
          },
        ],
      }}
      routeHref={siteRouteHref}
    />
  );
}
