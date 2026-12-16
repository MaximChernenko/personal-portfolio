import { PROJECT_LIMITS } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { ADD_COPY, planTechnologyAdd, technologyEntries } from "./technologies";

describe("technologyEntries", () => {
  it("splits on commas, trims, and drops empty entries", () => {
    expect(technologyEntries(" React,TypeScript ,, Next.js , ")).toEqual([
      "React",
      "TypeScript",
      "Next.js",
    ]);
    expect(technologyEntries(" , ,  ")).toEqual([]);
    expect(technologyEntries("")).toEqual([]);
  });
});

describe("planTechnologyAdd", () => {
  it("adds every new entry in input order after the existing ones", () => {
    expect(
      planTechnologyAdd("React, TypeScript, Next.js, Fastify, PostgreSQL", []),
    ).toEqual({
      added: ["React", "TypeScript", "Next.js", "Fastify", "PostgreSQL"],
      remaining: "",
      message: null,
    });
  });

  it("refuses duplicates ignoring case, against the list and in the batch", () => {
    const plan = planTechnologyAdd("react, Vue, vue, Go", ["React"]);
    expect(plan.added).toEqual(["Vue", "Go"]);
    expect(plan.remaining).toBe("react, vue");
    expect(plan.message).toBe(ADD_COPY.duplicates(["react", "vue"]));
  });

  it("keeps too-long entries in the input and says why", () => {
    const long = "x".repeat(PROJECT_LIMITS.technologyMaxLength + 1);
    const exact = "y".repeat(PROJECT_LIMITS.technologyMaxLength);
    const plan = planTechnologyAdd(`${long}, ${exact}`, []);
    expect(plan.added).toEqual([exact]);
    expect(plan.remaining).toBe(long);
    expect(plan.message).toBe(ADD_COPY.tooLongMany([long]));
  });

  it("stops at the collection limit and names what was not added", () => {
    const full = Array.from(
      { length: PROJECT_LIMITS.technologiesMaxItems - 1 },
      (_, index) => `T${index}`,
    );
    const plan = planTechnologyAdd("A, B, C", full);
    expect(plan.added).toEqual(["A"]);
    expect(plan.remaining).toBe("B, C");
    expect(plan.message).toBe(ADD_COPY.fullMany(["B", "C"]));
  });

  it("uses the single-item messages for one entry", () => {
    expect(planTechnologyAdd("REACT", ["React"]).message).toBe(
      ADD_COPY.duplicate("React"),
    );
    expect(
      planTechnologyAdd("z".repeat(PROJECT_LIMITS.technologyMaxLength + 1), [])
        .message,
    ).toBe(ADD_COPY.tooLong);
    const full = Array.from(
      { length: PROJECT_LIMITS.technologiesMaxItems },
      (_, index) => `T${index}`,
    );
    expect(planTechnologyAdd("New", full)).toEqual({
      added: [],
      remaining: "New",
      message: ADD_COPY.full,
    });
  });

  it("combines several reasons in one message", () => {
    const long = "x".repeat(PROJECT_LIMITS.technologyMaxLength + 1);
    expect(planTechnologyAdd(`React, ${long}`, ["React"]).message).toBe(
      `${ADD_COPY.duplicates(["React"])} ${ADD_COPY.tooLongMany([long])}`,
    );
  });
});
