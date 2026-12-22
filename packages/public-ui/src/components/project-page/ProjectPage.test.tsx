import type { RichText } from "@portfolio/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProjectPage, type ProjectPageProps } from "./ProjectPage";

const doc = (text: string): RichText => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const props: ProjectPageProps = {
  lang: "en",
  title: "Project",
  summary: doc("Summary."),
  role: doc("Role."),
  keyOutcomes: doc("Outcomes."),
  technologies: [],
  evidenceLabel: {
    prefix: "Evidence label:",
    text: "Personal",
    kind: "personal",
  },
  labels: {
    summary: "Summary",
    role: "Role",
    keyOutcomes: "Key outcomes",
    technologies: "Technologies",
    onThisPage: "On this page",
    newTab: "(opens in a new tab)",
  },
  levelNav: { label: "Breadcrumb", levelKey: "Level", ancestors: [] },
  routeHref: () => "/",
  media: {
    refs: [],
    href: () => "/",
    illustrative: { text: "Illustrative", prefix: "Evidence label:" },
  },
};

const caseStudy: ProjectPageProps["caseStudy"] = {
  labels: {
    problem: "Problem",
    context: "Context",
    constraints: "Constraints",
    architecture: "Architecture",
    keyDecisions: "Key decisions",
    evidence: "Evidence",
    port: { record: "Record", none: "No ADR" },
    board: {
      evidence: "Evidence",
      type: "Type",
      destination: "Destination",
      external: "External",
      externalSite: "(external site)",
      newTab: "(opens in a new tab)",
    },
  },
  problem: doc("Problem."),
};

/** The rail's targets (`null`: no rail) and the sections' ids. */
function navigation(overrides: Partial<ProjectPageProps>) {
  const html = renderToStaticMarkup(<ProjectPage {...props} {...overrides} />);
  const all = (pattern: RegExp) =>
    [...html.matchAll(pattern)].map((match) => match[1]);
  return {
    rail: html.includes("On this page") ? all(/href="#([^"]+)"/g) : null,
    sections: all(/<section id="([^"]+)"/g),
  };
}

// One rule for every Project page (Owner refinement, 2026-12-22): the rail
// lists the sections the page renders, when there are at least three.
describe("ProjectPage section navigation", () => {
  it("lists a plain Project's sections, without an absent optional one", () => {
    const ids = ["project-summary", "project-role", "project-key-outcomes"];
    expect(navigation({})).toEqual({ rail: ids, sections: ids });
    const more = [...ids, "project-technologies"];
    expect(navigation({ technologies: ["TypeScript"] })).toEqual({
      rail: more,
      sections: more,
    });
  });

  it("omits the rail with two sections, whose anchors stay", () => {
    expect(navigation({ caseStudy })).toEqual({
      rail: null,
      sections: ["project-summary", "project-key-outcomes"],
    });
  });

  it("shows it from the third section of a case study", () => {
    const ids = ["project-summary", "project-key-outcomes", "project-context"];
    expect(
      navigation({
        caseStudy: {
          ...caseStudy,
          detail: {
            lang: "en",
            constraints: doc("Constraints."),
            keyDecisions: [],
            evidence: [],
          },
        },
      }),
    ).toEqual({ rail: ids, sections: ids });
  });
});
