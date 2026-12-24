// The Translation Status (story 18.2): the gaps of both forms as the inputs
// they name, before and after an edit; which version each status names; the
// Projects list's words.
import type { ProfileSave, ProjectSave, RichText } from "@portfolio/contracts";
import {
  profileMissingTier1,
  profilePublishSchema,
  projectMissingTier1,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { addSkill, skillKey, toProfileForm } from "./profile-form";
import { toForm } from "./project-form";
import {
  describedVersion,
  FALLBACK_COPY,
  gapFields,
  listTranslation,
  profileGaps,
  projectGaps,
} from "./translation-status";

const doc = (text: string): RichText => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const both = (text: string) => ({ en: doc(text), uk: doc(text) });
const pair = (text: string) => ({ en: text, uk: text });

const COMPLETE: ProjectSave["body"] = {
  title: pair("A"),
  summary: both("S"),
  role: both("R"),
  keyOutcomes: both("K"),
};

const project = (body: ProjectSave["body"]) => {
  const content: ProjectSave = { body, governance: {} };
  return { content, form: toForm(content) };
};

describe("projectGaps", () => {
  const names = (loaded: ReturnType<typeof project>) =>
    projectGaps(loaded.form, loaded).map(({ name }) => name);

  it("names nothing for a complete Project, Tier-2 gaps included", () => {
    expect(
      names(
        project({
          ...COMPLETE,
          problem: both("P"),
          constraints: { en: doc("C") },
          adrs: [
            {
              id: "00000000-0000-4000-8000-000000000001",
              title: { en: "ADR" },
            },
          ],
        }),
      ),
    ).toEqual([]);
  });

  it("points each gap at its Ukrainian input, in the editor's order", () => {
    const loaded = project({
      ...COMPLETE,
      role: { en: doc("R") },
      summary: { en: doc("S"), uk: doc(" ") },
      problem: { en: doc("P") },
      commercialStatement: { en: "X" },
    });
    expect(projectGaps(loaded.form, loaded)).toEqual([
      { field: "summary-uk", name: "Summary" },
      { field: "role-uk", name: "Role" },
      { field: "problem-uk", name: "Problem" },
      { field: "commercialStatement-uk", name: "Commercial statement" },
    ]);
  });

  it("follows unsaved edits, blank ones included", () => {
    const loaded = project({ ...COMPLETE, role: { en: doc("R") } });
    const filled = { ...loaded.form, "role-uk": doc("Роль") };
    expect(projectGaps(filled, loaded)).toEqual([]);
    const cleared = { ...filled, "title-uk": "  " };
    expect([...gapFields(projectGaps(cleared, loaded))]).toEqual(["title-uk"]);
    // The first case-study text makes the problem count.
    const study = { ...filled, "problem-en": doc("P") };
    expect([...gapFields(projectGaps(study, loaded))]).toEqual(["problem-uk"]);
  });
});

const NAMED = "00000000-0000-4000-8000-00000000000a";
const HIDDEN = "00000000-0000-4000-8000-00000000000b";

const PROFILE: ProfileSave = {
  body: {
    name: pair("N"),
    professionalTitle: pair("T"),
    introduction: { en: ["One."] },
    primaryExpertise: { en: "X" },
    experience: [
      {
        id: NAMED,
        roleTitle: { en: "Lead" },
        summary: both("S"),
        employerDisclosure: "named",
        employerName: "Example",
      },
      {
        id: HIDDEN,
        roleTitle: { en: "Engineer at Quillfeather" },
        summary: { en: doc("S") },
        employerDisclosure: "anonymized",
        employerName: "Quillfeather",
        employerDescriptor: { en: "A bank" },
      },
    ],
    skills: [
      { name: { en: "Languages" }, skills: [pair("Go"), { en: "SQL" }] },
    ],
    education: [{ institution: { en: "KPI" }, qualification: pair("BSc") }],
  },
  governance: {
    experience: {
      [NAMED]: { ndaSensitive: false },
      [HIDDEN]: { ndaSensitive: true },
    },
  },
};

describe("profileGaps", () => {
  const loaded = { content: PROFILE, form: toProfileForm(PROFILE) };

  it("names every gap in the form's order, never an Anonymized employer", () => {
    const gaps = profileGaps(loaded.form, loaded);
    expect(gaps).toEqual([
      { field: "primaryExpertise-uk", name: "Primary expertise" },
      { field: "introduction-uk", name: "Introduction" },
      {
        field: `experience.${NAMED}.roleTitle-uk`,
        name: "Experience 1 (Lead): Role title",
      },
      {
        field: `experience.${HIDDEN}.roleTitle-uk`,
        name: "Experience 2: Role title",
      },
      {
        field: `experience.${HIDDEN}.employerDescriptor-uk`,
        name: "Experience 2: Neutral descriptor",
      },
      {
        field: `experience.${HIDDEN}.summary-uk`,
        name: "Experience 2: Summary",
      },
      {
        field: "skills.g0.name-uk",
        name: "Skills group 1 (Languages): Group name",
      },
      {
        field: "skills.g0.skill.s1-uk",
        name: "Skills group 1 (Languages): Skill 2",
      },
      {
        field: "education.e0.institution-uk",
        name: "Education 1 (KPI): Institution",
      },
    ]);
    expect(JSON.stringify(gaps)).not.toContain("Quillfeather");
    // None is lost between the rule's paths and the form's inputs.
    expect(gaps).toHaveLength(profileMissingTier1(PROFILE.body, "uk").length);
    for (const { field } of gaps) expect(field in loaded.form).toBe(true);
  });

  it("counts a new skill once it has English text only", () => {
    const at = (locale: "en" | "uk") => skillKey("g0", "new", locale);
    const added = addSkill(loaded.form, "g0", "new");
    expect(gapFields(profileGaps(added, loaded)).has(at("uk"))).toBe(false);
    const english = { ...added, [at("en")]: "Rust" };
    expect(gapFields(profileGaps(english, loaded)).has(at("uk"))).toBe(true);
    const whole = { ...english, [at("uk")]: "Rust" };
    expect(gapFields(profileGaps(whole, loaded)).has(at("uk"))).toBe(false);
  });
});

describe("describedVersion", () => {
  it.each([
    ["draft", "Saved version"],
    ["unpublished", "Saved version"],
    ["published", "Published version"],
    ["published_with_pending_changes", "Pending Changes"],
  ] as const)("%s is described as %s", (contentState, name) => {
    expect(describedVersion({ contentState, saved: true, dirty: false })).toBe(
      name,
    );
    expect(describedVersion({ contentState, saved: true, dirty: true })).toBe(
      "Unsaved edits",
    );
  });

  it("is an unsaved draft until the first Save, edited or not", () => {
    for (const dirty of [false, true]) {
      expect(
        describedVersion({ contentState: "draft", saved: false, dirty }),
      ).toBe("Unsaved draft");
    }
  });
});

describe("listTranslation", () => {
  it("says Complete, or how many fields are missing and which", () => {
    expect(
      listTranslation({ contentState: "published", missingUkrainian: [] }),
    ).toEqual({ status: "Complete", names: "" });
    expect(
      listTranslation({
        contentState: "draft",
        missingUkrainian: ["summary", "keyOutcomes"],
      }),
    ).toEqual({ status: "2 missing", names: "Summary, Key outcomes" });
  });

  it("names Pending Changes on their row", () => {
    const contentState = "published_with_pending_changes";
    expect(listTranslation({ contentState, missingUkrainian: [] }).status).toBe(
      "Pending Changes: Complete",
    );
    expect(
      listTranslation({ contentState, missingUkrainian: ["role"] }).status,
    ).toBe("Pending Changes: 1 missing");
  });
});

describe("the warning", () => {
  it("counts the fields", () => {
    expect(FALLBACK_COPY.warning.project(1)).toMatch(
      /^This version has no Ukrainian in 1 field\. /u,
    );
    expect(FALLBACK_COPY.warning.profile(3)).toMatch(
      /^This version has no Ukrainian in 3 fields\. /u,
    );
  });

  it("concerns content Publish accepts: missing Ukrainian never fails it", () => {
    const parsed = profilePublishSchema.safeParse(PROFILE);
    const paths = parsed.error?.issues.map(({ path }) => path.join(".")) ?? [];
    expect(paths.filter((path) => path.endsWith(".uk"))).toEqual([]);
    expect(projectMissingTier1(COMPLETE, "uk")).toEqual([]);
  });
});
