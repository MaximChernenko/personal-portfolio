// Motion style lint (story 6.4, R7). Each case writes style files into a
// temporary repository root and runs the lint against it.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALLOWLIST, applyAllowlist, findMotion, main } from "./motion-lint.mjs";
import { OUTPUTS } from "./tokens.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MODULE = "packages/public-ui/src/x/X.module.scss";

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function repo(files) {
  const root = mkdtempSync(path.join(tmpdir(), "motion-lint-"));
  dirs.push(root);
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
}

function run(root, allowlist) {
  const out = [];
  const log = vi.spyOn(console, "log").mockImplementation((l) => out.push(l));
  const err = vi.spyOn(console, "error").mockImplementation((l) => out.push(l));
  try {
    return { code: main(root, allowlist), out: out.join("\n") };
  } finally {
    log.mockRestore();
    err.mockRestore();
  }
}

describe("motion lint", () => {
  it("fails on a transition with file:line and the property", () => {
    const root = repo({
      [MODULE]: ".a {\n  color: red;\n  transition: color 1s;\n}\n",
    });
    expect(run(root, [])).toEqual({
      code: 1,
      out: `${MODULE}:3: transition declares motion; remove it or add an ALLOWLIST entry with a reason in tooling/motion-lint.mjs`,
    });
  });

  it("finds every motion property, prefixed and longhand, and @keyframes", () => {
    const root = repo({
      [MODULE]: [
        ".a { transition-duration: 1s; -webkit-transition: none; }",
        ".b { animation: spin 1s; animation-name: spin; }",
        "@keyframes spin { to { opacity: 0; } }",
        "@-webkit-keyframes spin { to { opacity: 0; } }",
      ].join("\n"),
    });
    expect(
      findMotion(root).map(({ line, property }) => [line, property]),
    ).toEqual([
      [1, "transition-duration"],
      [1, "-webkit-transition"],
      [2, "animation"],
      [2, "animation-name"],
      [3, "@keyframes"],
      [4, "@keyframes"],
    ]);
  });

  it("fails on scroll-behavior: smooth only", () => {
    const root = repo({
      "apps/site/app/global.css":
        "html { scroll-behavior: smooth; }\nbody { scroll-behavior: auto; }\n",
    });
    expect(findMotion(root)).toEqual([
      {
        file: "apps/site/app/global.css",
        line: 1,
        property: "scroll-behavior: smooth",
      },
    ]);
  });

  it("scans .scss, .sass and .css under apps/ and packages/", () => {
    const root = repo({
      "apps/site/app/a.scss": ".a { transition: none; }",
      "apps/cms/app/b.sass": ".b\n  animation: none\n",
      "packages/public-ui/src/c.css": ".c { transition: none; }",
      "tooling/d.css": ".d { transition: none; }",
    });
    expect(findMotion(root).map(({ file }) => file)).toEqual([
      "apps/cms/app/b.sass",
      "apps/site/app/a.scss",
      "packages/public-ui/src/c.css",
    ]);
  });

  it("skips generated token files, dependencies and build output", () => {
    const motion = ".x { transition: color 1s; }";
    const root = repo({
      [OUTPUTS.css]: motion,
      [OUTPUTS.scss]: motion,
      "packages/public-ui/node_modules/lib/x.css": motion,
      "apps/site/.next/static/x.css": motion,
      "apps/site/out/_next/x.css": motion,
      "packages/contracts/dist/x.css": motion,
    });
    expect(findMotion(root)).toEqual([]);
  });

  it("ignores comments, variables, selectors and look-alike properties", () => {
    const root = repo({
      [MODULE]: [
        "// transition: color 1s;",
        "/* animation: spin 1s;",
        "   @keyframes spin */",
        "$transition: 1s;",
        ".transition:hover { color: red; }",
        ".a { view-transition-name: x; }",
        "@include transition(color);",
      ].join("\n"),
      "apps/site/app/a.css":
        ".a { background: url(//example.test/x.png); color: red; }",
    });
    expect(findMotion(root)).toEqual([]);
  });

  it("passes an allowlisted entry with a reason", () => {
    const root = repo({ [MODULE]: ".a { transition: color 1s; }" });
    const allowlist = [
      { file: MODULE, property: "transition", reason: "functional fixture" },
    ];
    expect(run(root, allowlist)).toEqual({
      code: 0,
      out: "Motion lint passed: no motion declared outside the allowlist.",
    });
  });

  it("rejects an allowlist entry without a reason, and it allows nothing", () => {
    const root = repo({ [MODULE]: ".a { transition: color 1s; }" });
    const allowlist = [{ file: MODULE, property: "transition", reason: " " }];
    const { code, out } = run(root, allowlist);
    expect(code).toBe(1);
    expect(out).toContain(
      "tooling/motion-lint.mjs: ALLOWLIST[0]: missing reason",
    );
    expect(out).toContain(`${MODULE}:1: transition declares motion`);
  });

  it("allows only the listed file and property", () => {
    const findings = [
      { file: MODULE, line: 1, property: "transition" },
      { file: MODULE, line: 2, property: "animation" },
      { file: "apps/site/app/a.scss", line: 1, property: "transition" },
    ];
    const allowlist = [{ file: MODULE, property: "transition", reason: "r" }];
    expect(applyAllowlist(findings, allowlist)).toEqual({
      violations: findings.slice(1),
      errors: [],
    });
  });

  it("allows only the CMS's two transitions, the hover ease and the M1 entrances and passes on this repository", () => {
    // Story 8.1 follow-up and maintenance 2026-12-16 (Owner requests): the
    // two functional exceptions. Story 17.2: EXPERIENCE.md's M1.
    expect(ALLOWLIST.map(({ file, property }) => ({ file, property }))).toEqual(
      [
        {
          file: "apps/cms/components/delayed-loading/DelayedLoading.module.scss",
          property: "transition",
        },
        {
          file: "apps/cms/components/cms-shell/CmsShell.module.scss",
          property: "transition",
        },
        {
          file: "packages/public-ui/src/styles/_states.scss",
          property: "transition",
        },
        {
          file: "packages/public-ui/src/styles/_motion.scss",
          property: "animation",
        },
        {
          file: "packages/public-ui/src/components/site-header/SiteHeader.module.scss",
          property: "@keyframes",
        },
        {
          file: "packages/public-ui/src/components/contact-disclosure/ContactDisclosure.module.scss",
          property: "@keyframes",
        },
      ],
    );
    for (const { property, reason } of ALLOWLIST) {
      // Keyframes run only through the mixin, which has the condition.
      if (property === "@keyframes") expect(reason).toMatch(/M1/);
      else expect(reason).toMatch(/prefers-reduced-motion/);
    }
    expect(run(REPO, ALLOWLIST).code).toBe(0);
  });
});
