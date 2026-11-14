// TEMPORARY, DO NOT MERGE: deliberate failure to prove the CI integration job
// turns red (story 1.7, AC1). Lives only on verify/1-7-integration-red.
import { expect, it } from "vitest";

it("injected failure: the integration job must turn red", () => {
  expect(1).toBe(2);
});
