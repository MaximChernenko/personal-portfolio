// The publish-tier rules themselves are pinned by the contracts tests
// (`packages/contracts/src/project.test.ts`). These tests prove that the
// readiness check delegates to the schema it is given and shapes the result
// for the 422 path.
import {
  fieldErrorSchema,
  PROJECT_FIELDS,
  type ProjectFieldName,
  type ProjectSave,
  problemDocumentSchema,
  projectPublishSchema,
  projectSaveSchema,
  type RichText,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { validationProblemBody } from "#api/adapters/http/problem.js";
import {
  checkProjectPublishReadiness,
  type PublishReadiness,
} from "./publish-readiness.js";

function doc(...paragraphs: string[]): RichText {
  return {
    type: "doc",
    content: paragraphs.map((text) =>
      text === ""
        ? { type: "paragraph" }
        : { type: "paragraph", content: [{ type: "text", text }] },
    ),
  };
}

/** Complete in English, Personal, no Ukrainian, no technologies or period. */
function base(): ProjectSave {
  return {
    body: {
      title: { en: "Portfolio CMS" },
      summary: { en: doc("A headless CMS for this portfolio.") },
      role: { en: doc("Sole developer.") },
      keyOutcomes: { en: doc("Shipped the first accessible release.") },
    },
    governance: { evidenceLabel: "personal" },
  };
}

function paths(result: PublishReadiness): string[] {
  return result.ready ? [] : result.issues.map(({ path }) => path.join("."));
}

const REQUIRED_FIELDS = (
  Object.keys(PROJECT_FIELDS) as ProjectFieldName[]
).filter((name) => PROJECT_FIELDS[name].publish === "required");

/** The base Working Copy without `field`, and the issue path it must raise. */
function withoutField(field: ProjectFieldName): {
  workingCopy: ProjectSave;
  path: string;
} {
  const workingCopy = base();
  if (PROJECT_FIELDS[field].group === "governance") {
    delete workingCopy.governance[field as keyof ProjectSave["governance"]];
    return { workingCopy, path: `governance.${field}` };
  }
  delete workingCopy.body[field as keyof ProjectSave["body"]];
  return { workingCopy, path: `body.${field}.en` };
}

describe("publish readiness with the contracts publish schema", () => {
  it("is ready for a Working Copy complete in English (AC2 base)", () => {
    expect(checkProjectPublishReadiness(base())).toEqual({ ready: true });
  });

  it("covers every required field the classification names", () => {
    expect(REQUIRED_FIELDS).toEqual([
      "title",
      "summary",
      "role",
      "keyOutcomes",
      "evidenceLabel",
    ]);
  });

  it.each(REQUIRED_FIELDS)(
    "is not ready without the required %s, naming it (AC1)",
    (field) => {
      const { workingCopy, path } = withoutField(field);
      const result = checkProjectPublishReadiness(workingCopy);
      expect(result.ready).toBe(false);
      expect(paths(result)).toEqual([path]);
    },
  );

  it("treats a whitespace-only English title as missing", () => {
    const workingCopy = base();
    // Spaces and TAB only: storable at the save tier, blank for Publish.
    workingCopy.body.title = { en: " \t  " };
    expect(paths(checkProjectPublishReadiness(workingCopy))).toEqual([
      "body.title.en",
    ]);
  });

  it("treats an English summary with no text as missing", () => {
    const workingCopy = base();
    workingCopy.body.summary = { en: doc("") };
    expect(paths(checkProjectPublishReadiness(workingCopy))).toEqual([
      "body.summary.en",
    ]);
  });

  it("is ready with a partial Ukrainian translation (AC2)", () => {
    const workingCopy = base();
    workingCopy.body.title = { en: "Portfolio CMS", uk: "Портфоліо CMS" };
    expect(checkProjectPublishReadiness(workingCopy)).toEqual({ ready: true });
  });

  it("names every required field for an Empty Draft the save tier admits", () => {
    const emptyDraft: ProjectSave = { body: {}, governance: {} };
    expect(projectSaveSchema.safeParse(emptyDraft).success).toBe(true);
    const result = checkProjectPublishReadiness(emptyDraft);
    expect(result.ready).toBe(false);
    expect(paths(result)).toEqual([
      "body.title.en",
      "body.summary.en",
      "body.role.en",
      "body.keyOutcomes.en",
      "governance.evidenceLabel",
    ]);
  });

  it("is not ready when the period ends before it starts", () => {
    const workingCopy = base();
    workingCopy.body.period = {
      start: { year: 2026, month: 3 },
      end: { year: 2025, month: 9 },
    };
    expect(paths(checkProjectPublishReadiness(workingCopy))).toEqual([
      "body.period",
    ]);
  });

  it("is not ready for a Commercial Project without the NDA flag", () => {
    const workingCopy = base();
    workingCopy.governance = { evidenceLabel: "commercial" };
    expect(paths(checkProjectPublishReadiness(workingCopy))).toEqual([
      "governance.ndaSensitive",
    ]);
  });

  it("is ready for a Commercial, NDA-sensitive Project (the 409 is Publish's)", () => {
    const workingCopy = base();
    workingCopy.governance = {
      evidenceLabel: "commercial",
      ndaSensitive: true,
    };
    expect(checkProjectPublishReadiness(workingCopy)).toEqual({ ready: true });
  });

  it("returns each issue's path and message only, as Zod reports them", () => {
    const workingCopy = base();
    delete workingCopy.body.role;
    const expected = projectPublishSchema.safeParse(workingCopy).error?.issues;
    const result = checkProjectPublishReadiness(workingCopy);
    expect(result).toEqual({
      ready: false,
      issues: expected?.map(({ path, message }) => ({ path, message })),
    });
    expect(result).toEqual({
      ready: false,
      issues: [
        {
          path: ["body", "role", "en"],
          message: "Required in English for Publish.",
        },
      ],
    });
  });

  it("never changes the Working Copy", () => {
    const workingCopy = base();
    workingCopy.body.period = { start: { year: 2025, month: 9 } };
    const before = structuredClone(workingCopy);
    checkProjectPublishReadiness(workingCopy);
    expect(workingCopy).toEqual(before);
  });

  it("yields a valid 422 problem with the issue paths", () => {
    const result = checkProjectPublishReadiness({ body: {}, governance: {} });
    if (result.ready) throw new Error("expected not ready");
    const problem = problemDocumentSchema.parse(
      JSON.parse(validationProblemBody(result.issues)),
    );
    expect(problem).toMatchObject({ status: 422, code: "validation_failed" });
    const fieldErrors = fieldErrorSchema.array().parse(problem.errors);
    expect(fieldErrors.map(({ path }) => path)).toEqual([
      ["body", "title", "en"],
      ["body", "summary", "en"],
      ["body", "role", "en"],
      ["body", "keyOutcomes", "en"],
      ["governance", "evidenceLabel"],
    ]);
  });
});

describe("publish readiness delegates to the schema it is given (AC3)", () => {
  const requiresTechnologies = projectPublishSchema.superRefine(
    ({ body }, ctx) => {
      if (body.technologies === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["body", "technologies"],
          message: "Required for Publish.",
        });
      }
    },
  );

  it("is not ready under a stricter schema that the default passes", () => {
    const workingCopy = base();
    expect(checkProjectPublishReadiness(workingCopy)).toEqual({ ready: true });
    const result = checkProjectPublishReadiness(
      workingCopy,
      requiresTechnologies,
    );
    expect(result.ready).toBe(false);
    expect(paths(result)).toEqual(["body.technologies"]);
  });

  it("is ready under the save tier for an Empty Draft the default rejects", () => {
    const emptyDraft: ProjectSave = { body: {}, governance: {} };
    expect(checkProjectPublishReadiness(emptyDraft).ready).toBe(false);
    expect(checkProjectPublishReadiness(emptyDraft, projectSaveSchema)).toEqual(
      { ready: true },
    );
  });
});
