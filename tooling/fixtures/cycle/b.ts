// Fixture for tooling/eslint-boundaries.test.mjs: a.ts and b.ts import each other.
import { a } from "./a";

export const b = (): string => (a.length > 0 ? "b" : "");
