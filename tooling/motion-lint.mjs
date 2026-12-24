// Motion style lint (story 6.4, R7: no decorative motion). Run as
// `pnpm lint:motion`. Scans hand-written .scss, .sass and .css files under
// apps/ and packages/ (build output, dependencies and generated token files
// are skipped) and fails on any declared motion:
//   transition and transition-*, animation and animation-* (also vendor-
//   prefixed), @keyframes, and scroll-behavior: smooth.
// Every declaration counts, including `none` resets, so a reviewer sees each
// one. A functional exception goes in ALLOWLIST with a reason: two CMS
// transitions, and the tiers EXPERIENCE.md "Motion" names (M1).
// e2e/site/motion.spec.ts checks the computed result in browsers.
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OUTPUTS, SCAN_ROOTS, stripComments, styleFiles } from "./tokens.mjs";

/**
 * Allowed motion declarations: { file, property, reason }. `file` is the
 * repository-relative path, `property` the reported name (`transition`,
 * `animation-duration`, `@keyframes`, `scroll-behavior: smooth`).
 * @type {{ file: string, property: string, reason: string }[]}
 */
export const ALLOWLIST = [
  {
    file: "apps/cms/components/delayed-loading/DelayedLoading.module.scss",
    property: "transition",
    reason:
      "Story 8.1 follow-up (Owner request, 2026-12-14; maintenance 2026-12-16): the CMS loading indicator (session and page loading) fades in by opacity only after 200 ms of a pending request; `none` under prefers-reduced-motion.",
  },
  {
    file: "apps/cms/components/cms-shell/CmsShell.module.scss",
    property: "transition",
    reason:
      "Maintenance 2026-12-16 (Owner request): hiding or showing the desktop CMS nav slides the column (grid columns and the nav's transform) in 180 ms, so the change of layout is followed; `none` under prefers-reduced-motion.",
  },
  {
    file: "packages/public-ui/src/styles/_states.scss",
    property: "transition",
    reason:
      "Story 17.2 (Owner-approved 2026-12-24): the hover ease, 120 ms on colour only, in both apps; only under prefers-reduced-motion: no-preference.",
  },
  {
    file: "packages/public-ui/src/styles/_motion.scss",
    property: "transition",
    reason:
      "Story 17.2, EXPERIENCE.md M1 (Owner, 2026-12-24): what opens and closes in both apps (dialogs, popups, panels, the Menu) fades and moves a little, 160 ms in and 120 ms away; only under prefers-reduced-motion: no-preference.",
  },
  {
    file: "packages/public-ui/src/styles/_motion.scss",
    property: "animation",
    reason:
      "Story 17.2, EXPERIENCE.md M1: the compact header's swap (160 ms), only under prefers-reduced-motion: no-preference.",
  },
  {
    file: "packages/public-ui/src/components/site-header/SiteHeader.module.scss",
    property: "@keyframes",
    reason:
      "Story 17.2, EXPERIENCE.md M1: the compact header slides in, and the full one's row fades back in; opacity and transform only.",
  },
];

const STYLE_FILE = /\.(s[ac]ss|css)$/;
// A property name must not continue a word, variable, selector or at-rule:
// `$transition:`, `.transition:hover` and `view-transition-name:` do not count.
const MOTION_PROPERTY =
  /(?<![\w$@.#%-])(?:-[a-z]+-)?(?:transition|animation)(?:-[a-z]+)*(?=\s*:)/gi;
const KEYFRAMES = /@(?:-[a-z]+-)?keyframes\b/gi;
const SMOOTH_SCROLL = /(?<![\w$@.#%-])scroll-behavior\s*:\s*smooth\b/gi;

// Plain CSS has no line comments (`url(//host)` is not one); Sass does.
function withoutComments(file, text) {
  if (file.endsWith(".css")) {
    return text.replace(/\/\*[\s\S]*?\*\//g, (comment) =>
      comment.replace(/[^\n]/g, " "),
    );
  }
  return stripComments(text);
}

/**
 * Finds every motion declaration in the hand-written style files of a
 * repository root.
 * @returns {{ file: string, line: number, property: string }[]}
 */
export function findMotion(root, skip = Object.values(OUTPUTS)) {
  const skipped = new Set(skip);
  const found = [];
  for (const file of SCAN_ROOTS.flatMap((dir) =>
    styleFiles(path.join(root, dir), root, skipped, STYLE_FILE),
  )) {
    const text = withoutComments(
      file,
      readFileSync(path.join(root, file), "utf8"),
    );
    text.split("\n").forEach((source, i) => {
      const properties = [
        ...[...source.matchAll(MOTION_PROPERTY)].map((m) => m[0].toLowerCase()),
        ...[...source.matchAll(KEYFRAMES)].map(() => "@keyframes"),
        ...[...source.matchAll(SMOOTH_SCROLL)].map(
          () => "scroll-behavior: smooth",
        ),
      ];
      for (const property of properties) {
        found.push({ file, line: i + 1, property });
      }
    });
  }
  return found;
}

/**
 * Splits findings into violations and allowed ones. An allowlist entry needs a
 * file, a property and a non-empty reason; an invalid entry is an error and
 * allows nothing.
 * @returns {{ violations: object[], errors: string[] }}
 */
export function applyAllowlist(findings, allowlist) {
  const errors = [];
  const allowed = new Set();
  allowlist.forEach((entry, i) => {
    const ok = (field) =>
      typeof entry?.[field] === "string" && entry[field].trim() !== "";
    const missing = ["file", "property", "reason"].filter((f) => !ok(f));
    if (missing.length > 0) {
      errors.push(`ALLOWLIST[${i}]: missing ${missing.join(", ")}`);
    } else {
      allowed.add(`${entry.file}\0${entry.property}`);
    }
  });
  const violations = findings.filter(
    ({ file, property }) => !allowed.has(`${file}\0${property}`),
  );
  return { violations, errors };
}

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

/** Runs the lint against a repository root. @returns {number} exit code */
export function main(root = REPO_ROOT, allowlist = ALLOWLIST) {
  const { violations, errors } = applyAllowlist(findMotion(root), allowlist);
  for (const error of errors)
    console.error(`tooling/motion-lint.mjs: ${error}`);
  for (const { file, line, property } of violations) {
    console.error(
      `${file}:${line}: ${property} declares motion; remove it or add an ALLOWLIST entry with a reason in tooling/motion-lint.mjs`,
    );
  }
  if (errors.length > 0 || violations.length > 0) return 1;
  console.log("Motion lint passed: no motion declared outside the allowlist.");
  return 0;
}

// Compare realpaths, as in tokens.mjs: a mismatch would skip main().
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === realpathSync(process.argv[1])
) {
  process.exit(main());
}
