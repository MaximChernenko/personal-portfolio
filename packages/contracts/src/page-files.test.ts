import { expect, it } from "vitest";
import { pageFilePaths } from "./page-files.js";

it("a page is its address and the data files beside it", () => {
  expect(pageFilePaths({ kind: "project", locale: "uk", slug: "x" })).toEqual([
    "/uk/work/x/",
    "/uk/work/x/index.txt",
    "/uk/work/x/__next._full.txt",
    "/uk/work/x/__next._tree.txt",
    "/uk/work/x/__next.$d$locale.work.$d$slug.__PAGE__.txt",
  ]);
  expect(
    pageFilePaths({ kind: "adr", locale: "en", slug: "x", number: 3 }),
  ).toContain(
    "/en/work/x/adr/3/__next.$d$locale.work.$d$slug.adr.$d$number.__PAGE__.txt",
  );
});
