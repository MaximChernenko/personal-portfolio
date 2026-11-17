import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  PRECONDITION_REASONS,
  PROBLEM_CODES,
  PROBLEM_CODE_VALUES,
  type ProblemCode,
  fieldErrorSchema,
  problemCodeSchema,
  problemDocumentSchema,
  problemStatus,
} from "./problem.js";

function problem(fields: Record<string, unknown>) {
  return problemDocumentSchema.safeParse({ title: "Problem", ...fields });
}

describe("problem code registry", () => {
  it("lists every code exactly once", () => {
    expect(new Set(PROBLEM_CODE_VALUES).size).toBe(PROBLEM_CODE_VALUES.length);
    expect(Object.keys(PROBLEM_CODES).sort()).toEqual(
      [...PROBLEM_CODE_VALUES].sort(),
    );
  });

  it.each(PROBLEM_CODE_VALUES)(
    "%s is snake_case with one HTTP status and a description",
    (code) => {
      const { status, description } = PROBLEM_CODES[code];
      expect(code).toMatch(/^[a-z]+(?:_[a-z]+)*$/);
      expect(Number.isInteger(status)).toBe(true);
      expect(status).toBeGreaterThanOrEqual(400);
      expect(status).toBeLessThan(600);
      expect(problemStatus(code)).toBe(status);
      expect(description.trim()).not.toBe("");
      expect(description).not.toContain("\n");
    },
  );

  it("rejects a code outside the registry", () => {
    expect(problemCodeSchema.safeParse("oops").success).toBe(false);
    // @ts-expect-error -- "oops" is not a ProblemCode.
    const unknown: ProblemCode = "oops";
    expect(unknown).toBe("oops");
  });
});

describe("problemDocumentSchema", () => {
  it("accepts an RFC 9457 document whose status matches its code", () => {
    const result = problem({
      type: "about:blank",
      status: 404,
      code: "not_found",
      detail: "No such item.",
      instance: "/api/items/1",
    });
    expect(result.success).toBe(true);
  });

  it.each(PROBLEM_CODE_VALUES.filter((c) => c !== "precondition_failed"))(
    "accepts %s with its registry status and no reason",
    (code) => {
      expect(problem({ code, status: problemStatus(code) }).success).toBe(true);
    },
  );

  it("rejects an unknown code", () => {
    expect(problem({ code: "oops", status: 400 }).success).toBe(false);
  });

  it("rejects a status that differs from the registry", () => {
    const result = problem({ code: "not_found", status: 500 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["status"]);
  });

  it.each(PRECONDITION_REASONS)("accepts a 412 with reason %s", (reason) => {
    expect(
      problem({ code: "precondition_failed", status: 412, reason }).success,
    ).toBe(true);
  });

  it("rejects a 412 without a reason", () => {
    const result = problem({ code: "precondition_failed", status: 412 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["reason"]);
  });

  it("rejects a 412 with an unknown reason", () => {
    expect(
      problem({ code: "precondition_failed", status: 412, reason: "other" })
        .success,
    ).toBe(false);
  });

  it("rejects a reason on any other code", () => {
    const result = problem({
      code: "conflict",
      status: 409,
      reason: "published",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["reason"]);
  });

  it("keeps extension members untouched", () => {
    const result = problem({
      code: "rate_limited",
      status: 429,
      retryAfter: "2026-11-11T12:00:00.000Z",
    });
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      retryAfter: "2026-11-11T12:00:00.000Z",
    });
  });

  it("requires a title, a code and a status", () => {
    expect(problemDocumentSchema.safeParse({}).success).toBe(false);
    expect(
      problemDocumentSchema.safeParse({ code: "not_found", status: 404 })
        .success,
    ).toBe(false);
  });
});

describe("fieldErrorSchema", () => {
  it.each([
    { path: [], message: "Invalid input." },
    { path: ["body", "title", "en"], message: "Too long." },
    { path: ["body", "technologies", 2], message: "Duplicate technology." },
    {
      path: ["body", "summary", "en", "content", 0, "content", 1],
      message: "x",
    },
  ])("accepts $path", (error) => {
    expect(fieldErrorSchema.parse(error)).toEqual(error);
  });

  it.each([
    ["a negative index", { path: [-1], message: "x" }],
    ["a fractional index", { path: [1.5], message: "x" }],
    ["a non-key path element", { path: [null], message: "x" }],
    ["an empty message", { path: [], message: "" }],
    ["a missing path", { message: "x" }],
    ["a missing message", { path: [] }],
    ["an unknown member", { path: [], message: "x", code: "too_big" }],
  ])("rejects %s", (_name, error) => {
    expect(fieldErrorSchema.safeParse(error).success).toBe(false);
  });

  it("validates a 422 problem's errors member when parsed explicitly", () => {
    const document = problemDocumentSchema.parse({
      title: "Unprocessable Entity",
      status: 422,
      code: "validation_failed",
      errors: [{ path: ["body"], message: "Required." }],
    });
    expect(z.array(fieldErrorSchema).parse(document.errors)).toEqual([
      { path: ["body"], message: "Required." },
    ]);
  });
});
