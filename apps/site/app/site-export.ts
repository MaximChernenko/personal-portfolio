// The site build's only data source (AD-12, AD-24): one public export file,
// validated in full against `exportSchema` before any page is generated. An
// invalid file throws, so `next build` fails in "Collecting page data" and
// writes no page. Nothing is read at view time: the pages are static HTML.
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  type Export,
  exportSchema,
  type ProjectRenderModel,
} from "@portfolio/contracts";

/**
 * The one Project-route parameter built when the export has no Project
 * (deferred finding F6, story 9.15): `output: "export"` fails a route that
 * generates none, so a valid empty live set would otherwise block the whole
 * site, Homepage included. It is not a valid slug (`slugSchema` has no
 * underscore), the route renders not-found for it, and
 * scripts/finalize-export.mjs deletes its output (the same literal there).
 */
export const NO_PROJECTS_PARAM = "_no-projects";

/** The environment variable that names the export file. It has no default. */
export const SITE_EXPORT_FILE = "SITE_EXPORT_FILE";

/**
 * Reads, parses and validates one export file. Throws one `Error` that names
 * the file, and for a schema violation every issue as `path: message`.
 */
export function readSiteExport(file: string): Export {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    throw new Error(`Cannot read the site export ${file}: ${reason(error)}`);
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `The site export ${file} is not valid JSON: ${reason(error)}`,
    );
  }

  const result = exportSchema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map(
      (issue) =>
        `  ${issue.path.length > 0 ? issue.path.join(".") : "(root)"}: ${issue.message}`,
    );
    throw new Error(
      [`The site export ${file} is invalid:`, ...issues].join("\n"),
    );
  }
  return result.data;
}

/**
 * The export file named by `SITE_EXPORT_FILE`, resolved against the app
 * directory (the working directory of `next build` and `next dev`). Throws
 * when the variable is unset or empty: there is no fallback file.
 */
export function siteExportFile(
  env: Readonly<Record<string, string | undefined>> = process.env,
  appDir: string = process.cwd(),
): string {
  const file = env[SITE_EXPORT_FILE];
  if (!file) {
    throw new Error(
      `${SITE_EXPORT_FILE} is not set: name the site export file to build from.`,
    );
  }
  return path.resolve(appDir, file);
}

let cached: Export | undefined;

/**
 * The validated export, read once per build process. Every route's
 * `generateStaticParams` and page read it through here.
 */
export function siteExport(): Export {
  cached ??= readSiteExport(siteExportFile());
  return cached;
}

/** The Homepage's featured Projects, in the export's order (story 14.3). */
export function featuredModels(data: Export): ProjectRenderModel[] {
  // `exportSchema` refuses a slug that is not one of `projects`.
  return data.featured.flatMap(
    (slug) => data.projects.find((project) => project.slug === slug) ?? [],
  );
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
