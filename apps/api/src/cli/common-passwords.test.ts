import { describe, expect, it } from "vitest";
import { isCommonPassword } from "./common-passwords.js";

describe("isCommonPassword (ASVS 5.0 V6.2.4)", () => {
  it.each(["password", "PassWord", "12345678", "qwertyuiop", "iloveyou"])(
    "recognises %s, in any case",
    (password) => {
      expect(isCommonPassword(password)).toBe(true);
    },
  );

  it.each(["", "correct horse battery staple", "xK4!vfq2-Lm9_Zt"])(
    "lets %j pass",
    (password) => {
      expect(isCommonPassword(password)).toBe(false);
    },
  );
});
