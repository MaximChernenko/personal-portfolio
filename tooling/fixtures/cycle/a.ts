// Fixture for tooling/eslint-boundaries.test.mjs: a.ts and b.ts import each other.
import { b } from "./b";

export const a = (): string => `a${b()}`;
