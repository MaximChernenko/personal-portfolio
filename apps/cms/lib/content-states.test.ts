import { CONTENT_STATES } from "@portfolio/contracts";
import { expect, it } from "vitest";
import { CONTENT_STATE_TEXT } from "./content-states";

it("names and explains every Content State, Published with its status (story 9.12)", () => {
  expect(Object.keys(CONTENT_STATE_TEXT).sort()).toEqual(
    [...CONTENT_STATES].sort(),
  );
  expect(CONTENT_STATE_TEXT.published_with_pending_changes.label).toBe(
    "Published with Pending Changes",
  );
  expect(CONTENT_STATE_TEXT.published.explanation).toBe(
    "Your saved version is the published version. The status beside it says whether the public site shows it yet.",
  );
});
