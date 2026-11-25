// Clears the previous run's per-engine rows before the CSP run.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export default function setup() {
  for (const engine of ["chromium", "firefox", "webkit"]) {
    fs.rmSync(path.join(here, "results", engine), { recursive: true, force: true });
  }
}
