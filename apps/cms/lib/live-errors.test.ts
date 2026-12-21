// Dynamic validation (refinement 2026-12-20): what a failed attempt shows,
// and how it follows the Owner's edits until the next attempt.
import type { ProfileSave } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  currentIssues,
  editedSinceFor,
  errorsWithin,
  liveCheckFor,
  validationAttempt,
  type ValidationTier,
} from "./live-errors";
import {
  addEntry,
  entryKey,
  groupProfileIssues,
  idsOf,
  moveEntry,
  PROFILE_FORM_KIND,
  removeEntry,
  toProfileForm,
  validateProfile,
  type ProfileForm,
} from "./profile-form";
import {
  EMPTY_CONTENT,
  groupIssues,
  PROJECT_FORM_KIND,
  toForm,
} from "./project-form";

const profileCheck = liveCheckFor(PROFILE_FORM_KIND);
const profileEdited = editedSinceFor(PROFILE_FORM_KIND);
const projectCheck = liveCheckFor(PROJECT_FORM_KIND);

const STORED: ProfileSave = {
  body: {
    name: { en: "Synthetic Owner" },
    professionalTitle: { en: "Synthetic Engineer" },
    introduction: { en: ["One."] },
  },
  governance: {},
};
const loaded = { content: STORED, form: toProfileForm(STORED) };

/** The errors an editor shows for `form` after `attempt`. */
function shown(
  attempt: ReturnType<typeof validationAttempt<string>>,
  form: ProfileForm,
) {
  const check = groupProfileIssues(
    profileCheck(attempt.tier, form, loaded),
    form,
  );
  return groupProfileIssues(
    currentIssues(attempt, check, profileEdited(attempt, form)),
    form,
  );
}

/** A failed attempt on `form`, as the editor records it. */
function attemptOn(tier: ValidationTier, form: ProfileForm, key = 1) {
  const issues = profileCheck(tier, form, loaded);
  const found = groupProfileIssues(issues, form);
  return validationAttempt(key, tier, found, found, form);
}

describe("a Save attempt", () => {
  it("clears a corrected field at once and keeps the others", () => {
    const form = {
      ...loaded.form,
      email: "not an address",
      githubUrl: "https://example.org/x",
    };
    const attempt = attemptOn("save", form);
    expect([...attempt.found.byField.keys()]).toEqual(["email", "githubUrl"]);
    expect(attempt.summary).toBe(true);

    const fixed = { ...form, email: "owner@example.org" };
    expect([...shown(attempt, fixed).byField.keys()]).toEqual(["githubUrl"]);

    const allFixed = { ...fixed, githubUrl: "https://github.com/synthetic" };
    const none = shown(attempt, allFixed);
    expect(none.byField.size + none.general.length).toBe(0);
  });

  it("shows a still-invalid field's current error, not a stale one", () => {
    const form = { ...loaded.form, "primaryExpertise-en": "x".repeat(161) };
    const attempt = attemptOn("save", form);
    expect(shown(attempt, form).byField.get("primaryExpertise-en")).toMatch(
      /160/u,
    );
    // Still too long: still shown.
    const longer = { ...form, "primaryExpertise-en": "y".repeat(170) };
    expect(shown(attempt, longer).byField.has("primaryExpertise-en")).toBe(
      true,
    );
    // Valid, then invalid again: the error comes back on that field.
    const valid = { ...form, "primaryExpertise-en": "Accessible frontends" };
    expect(shown(attempt, valid).byField.size).toBe(0);
    expect(shown(attempt, longer).byField.size).toBe(1);
  });

  it("shows a new error on a field edited after the attempt, and nothing on fields left alone", () => {
    const form = { ...loaded.form, email: "not an address" };
    const attempt = attemptOn("save", form);
    // GitHub edited into an invalid value after the attempt: shown at once.
    const later = { ...form, githubUrl: "https://example.org/x" };
    expect([...shown(attempt, later).byField.keys()]).toEqual([
      "email",
      "githubUrl",
    ]);
    // Edited back to valid: gone again.
    expect([...shown(attempt, form).byField.keys()]).toEqual(["email"]);
  });

  it("keeps a server-only error until the next attempt, whatever is typed", () => {
    const found = groupProfileIssues([
      { field: "email", message: "Refused by the server." },
      { field: null, message: "Something else." },
    ]);
    // The browser's check finds nothing: the errors are the server's.
    const attempt = validationAttempt(
      1,
      "save",
      found,
      groupProfileIssues([], loaded.form),
    );
    expect(attempt.live.size).toBe(0);
    const typed = { ...loaded.form, email: "owner@example.org" };
    const now = shown(attempt, typed);
    expect(now.byField.get("email")).toBe("Refused by the server.");
    expect(now.general).toEqual(["Something else."]);
  });

  it("opens the summary for more than one problem only", () => {
    const one = attemptOn("save", { ...loaded.form, email: "x" });
    expect(one.summary).toBe(false);
  });
});

describe("a Publish attempt", () => {
  // Experience ids are UUIDs (the save schema checks them).
  const A = "00000000-0000-4000-8000-00000000000a";
  const B = "00000000-0000-4000-8000-00000000000b";
  const NEW = "00000000-0000-4000-8000-0000000000ff";
  const withEntry = (form: ProfileForm, id: string) =>
    addEntry(form, "experience", id);

  it("re-checks the publish tier on the form, entry by entry", () => {
    const form = withEntry(withEntry(loaded.form, A), B);
    const attempt = attemptOn("publish", form);
    expect(attempt.summary).toBe(true);
    const before = shown(attempt, form);
    expect(errorsWithin(before.byField, `experience.${A}.`)).toBeGreaterThan(0);
    expect(errorsWithin(before.byField, `experience.${B}.`)).toBe(
      errorsWithin(before.byField, `experience.${A}.`),
    );
    const titled = {
      ...form,
      [entryKey("experience", A, "roleTitle-en")]: "Synthetic Role",
    };
    const after = shown(attempt, titled);
    expect(after.byField.has(`experience.${A}.roleTitle-en`)).toBe(false);
    expect(after.byField.has(`experience.${B}.roleTitle-en`)).toBe(true);
    expect(errorsWithin(after.byField, `experience.${A}.`)).toBe(
      errorsWithin(before.byField, `experience.${A}.`) - 1,
    );
  });

  it("keeps each error on its entry through a reorder, and drops a removed entry's", () => {
    const form = withEntry(withEntry(loaded.form, A), B);
    const attempt = attemptOn("publish", form);
    const count = errorsWithin(
      shown(attempt, form).byField,
      `experience.${B}.`,
    );

    const moved = moveEntry(form, "experience", 1, 0);
    expect(idsOf(moved, "experience")).toEqual([B, A]);
    const afterMove = shown(attempt, moved);
    expect(errorsWithin(afterMove.byField, `experience.${B}.`)).toBe(count);
    // In the editor's (new) order: b's fields first.
    expect([...afterMove.byField.keys()][0]).toMatch(
      new RegExp(`^experience\\.${B}\\.`, "u"),
    );

    const removed = removeEntry(moved, "experience", B);
    const afterRemove = shown(attempt, removed);
    expect(errorsWithin(afterRemove.byField, `experience.${B}.`)).toBe(0);
    expect(errorsWithin(afterRemove.byField, `experience.${A}.`)).toBe(count);
  });

  it("shows the errors an edit causes in the rules that depend on it", () => {
    const form = withEntry(loaded.form, A);
    const attempt = attemptOn("publish", form);
    const name = entryKey("experience", A, "employerName");
    const descriptor = entryKey("experience", A, "employerDescriptor-en");
    expect(shown(attempt, form).byField.has(name)).toBe(false);
    // Named makes the employer name required: shown before any attempt.
    const named = {
      ...form,
      [entryKey("experience", A, "employerDisclosure")]: "named",
    };
    const afterNamed = shown(attempt, named);
    expect(afterNamed.byField.get(name)).toBe(
      "Enter the employer's name to publish, or choose Anonymized.",
    );
    expect(
      afterNamed.byField.has(entryKey("experience", A, "employerDisclosure")),
    ).toBe(false);
    // Anonymized instead: the descriptor is required, the name is not.
    const anonymized = {
      ...form,
      [entryKey("experience", A, "employerDisclosure")]: "anonymized",
    };
    const afterAnonymized = shown(attempt, anonymized);
    expect(afterAnonymized.byField.has(descriptor)).toBe(true);
    expect(afterAnonymized.byField.has(name)).toBe(false);
    // A period re-checked as a whole when a date changes (the contracts
    // report an end before the start on the start date).
    const ended = {
      ...form,
      [entryKey("experience", A, "periodStart")]: { year: 2024, month: 5 },
      [entryKey("experience", A, "periodEnd")]: { year: 2020, month: 1 },
    };
    expect(
      shown(attempt, ended).byField.get(
        entryKey("experience", A, "periodStart"),
      ),
    ).toBe("The end date is before the start date.");
  });

  it("checks a new entry only once something in it is entered", () => {
    const form = withEntry(loaded.form, A);
    const attempt = attemptOn("publish", form);
    const added = withEntry(form, NEW);
    expect(
      errorsWithin(shown(attempt, added).byField, `experience.${NEW}.`),
    ).toBe(0);
    // Named in the new entry: its employer name is required now; its other
    // empty fields stay quiet.
    const named = {
      ...added,
      [entryKey("experience", NEW, "employerDisclosure")]: "named",
    };
    expect(
      [...shown(attempt, named).byField.keys()].filter((field) =>
        field.startsWith(`experience.${NEW}.`),
      ),
    ).toEqual([entryKey("experience", NEW, "employerName")]);
  });

  it("never flags an entry added after the attempt", () => {
    const form = withEntry(loaded.form, A);
    const attempt = attemptOn("publish", form);
    const added = withEntry(form, NEW);
    expect(
      errorsWithin(shown(attempt, added).byField, `experience.${NEW}.`),
    ).toBe(0);
  });

  it("checks the Save rules too, so a field shows the error that applies now", () => {
    const form = withEntry(loaded.form, A);
    const attempt = attemptOn("publish", form);
    const key = entryKey("experience", A, "roleTitle-en");
    const tooLong = { ...form, [key]: "x".repeat(10_000) };
    expect(
      validateProfile(tooLong, PROFILE_FORM_KIND.toPayload(tooLong, loaded)),
    ).not.toEqual([]);
    expect(shown(attempt, tooLong).byField.get(key)).not.toBe(
      shown(attempt, form).byField.get(key),
    );
  });
});

describe("the Project form", () => {
  it("clears a corrected Save error with the same rules", () => {
    const base = { content: EMPTY_CONTENT, form: toForm(EMPTY_CONTENT) };
    const form = { ...base.form, "title-en": "x".repeat(201) };
    const issues = projectCheck("save", form, base);
    const found = groupIssues(issues, form);
    const attempt = validationAttempt(1, "save", found, found, form);
    expect(found.byField.has("title-en")).toBe(true);
    const fixed = { ...form, "title-en": "Synthetic Project" };
    const now = groupIssues(
      currentIssues(
        attempt,
        groupIssues(projectCheck("save", fixed, base), fixed),
      ),
      fixed,
    );
    expect(now.byField.size + now.general.length).toBe(0);
  });
});
