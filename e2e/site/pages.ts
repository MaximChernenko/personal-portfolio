import { readFileSync } from "node:fs";
import path from "node:path";
import { exportSchema, routePath } from "@portfolio/contracts";

// The committed fixture export the site is built from (story 6.1), parsed
// with the same schema as the build, so the specs assert its real content.
const SITE_EXPORT_FIXTURE = path.resolve(
  __dirname,
  "../../apps/site/fixtures/site-export.json",
);
export const SITE_EXPORT = exportSchema.parse(
  JSON.parse(readFileSync(SITE_EXPORT_FIXTURE, "utf8")),
);

const [project] = SITE_EXPORT.projects;
if (!project) throw new Error(`${SITE_EXPORT_FIXTURE} holds no Project.`);
/** The fixture's one Project. */
export const PROJECT = project;

// Every built public page with its document language. The site specs
// (pages, header, fonts, motion) run over this list: add each new page here.
export const PAGES = [
  { path: "/", lang: "en" },
  { path: routePath(PROJECT.locales.en.route), lang: "en" },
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
