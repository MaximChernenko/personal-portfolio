// Story 6.7 I/O matrix "Modified click": only a plain activation of the
// Language Switch records the choice.
import { describe, expect, it } from "vitest";
import { type Activation, isPlainActivation } from "./locale-choice";

const PLAIN: Activation = {
  defaultPrevented: false,
  button: 0,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
};

describe("isPlainActivation", () => {
  it("accepts a primary-button click or keyboard Enter with no modifier", () => {
    expect(isPlainActivation(PLAIN)).toBe(true);
  });

  it.each(["ctrlKey", "metaKey", "shiftKey", "altKey"] as const)(
    "rejects a click with %s held",
    (key) => {
      expect(isPlainActivation({ ...PLAIN, [key]: true })).toBe(false);
    },
  );

  it.each([1, 2, 3, 4])("rejects non-primary button %i", (button) => {
    expect(isPlainActivation({ ...PLAIN, button })).toBe(false);
  });

  it("rejects a click something else already prevented", () => {
    expect(isPlainActivation({ ...PLAIN, defaultPrevented: true })).toBe(false);
  });
});
