import { readFileSync } from "node:fs";
import path from "node:path";
import { exportSchema, routePath } from "@portfolio/contracts";
import { tokens } from "@portfolio/public-ui/tokens";

// The committed fixture export the site is built from (story 6.1), parsed
// with the same schema as the build, so the specs assert its real content.
const SITE_EXPORT_FIXTURE = path.resolve(
  __dirname,
  "../../apps/site/fixtures/site-export.json",
);
export const SITE_EXPORT = exportSchema.parse(
  JSON.parse(readFileSync(SITE_EXPORT_FIXTURE, "utf8")),
);

function fixtureProject(slug: string) {
  const project = SITE_EXPORT.projects.find((p) => p.slug === slug);
  if (!project) throw new Error(`${SITE_EXPORT_FIXTURE} holds no "${slug}".`);
  return project;
}
/** The 6.1 tracer Project: plain content. */
export const PROJECT = fixtureProject("fixture-tracer-project");
/**
 * The 6.5 Project with every field filled: an end-dated period, a title at
 * the length limit with a long word, and hostile rich text.
 */
export const COMPLETE_PROJECT = fixtureProject("fixture-complete-project");
export const PROJECTS = [PROJECT, COMPLETE_PROJECT] as const;

// Every built public page with its document language. The site specs
// (pages, header, fonts, motion) run over this list: add each new page here.
export const PAGES = [
  { path: "/", lang: "en" },
  ...PROJECTS.map((project) => ({
    path: routePath(project.locales.en.route),
    lang: "en",
  })),
] as const;

// The Owner's public identity as shipped (story 6.4, Owner Decision 4); the
// specs assert this real content, not scaffold text.
export const OWNER = {
  name: "Maksym Chernenko",
  professionalTitle: "Senior Frontend Engineer",
  email: "mailto:chernenko.maxim.14@gmail.com",
  github: "https://github.com/MaximChernenko",
  linkedin: "https://www.linkedin.com/in/maksym-chernenko/",
} as const;

function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}
/** The focus ring colour as computed styles report it. */
export const FOCUS_COLOR = rgb(tokens.colors["dark-focus"]);
