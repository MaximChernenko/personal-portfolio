import { expect, it } from "vitest";
import { z } from "zod";

it("the jitless entry turns off Zod's JIT, so no eval is probed (story 8.1)", async () => {
  await import("./zod-config.js");
  expect(z.config().jitless).toBe(true);
  const { signInResponseSchema } = await import("./index.js");
  expect(
    signInResponseSchema.safeParse({ twoFactorRequired: true }).success,
  ).toBe(true);
});
