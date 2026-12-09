// The workflows hard-code values config.json also holds (cron, versions,
// cache key); a drift would silently corrupt the dropped-trigger and delay
// analysis or the pinned workload. Plain text matching, no YAML dependency.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const harness = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(fs.readFileSync(path.join(harness, "config.json"), "utf8"));
// Product repo: v2-harness/workflows/; scratch snapshot: .github/workflows/ at the root (no v2-catchup.yml).
const workflowDir = fs.existsSync(path.join(harness, "workflows")) ? path.join(harness, "workflows") : path.join(harness, "..", ".github", "workflows");
const workflow = (name) => fs.readFileSync(path.join(workflowDir, name), "utf8");
const all = (text, re) => [...text.matchAll(re)].map((m) => m[1]);

test("v2-scheduler.yml cron equals schedule.cron", () => {
  assert.deepEqual(all(workflow("v2-scheduler.yml"), /^\s*- cron: "([^"]+)"/gm), [cfg.schedule.cron]);
});

test("v2-catchup.yml cron equals schedule.catchupCron", { skip: !fs.existsSync(path.join(workflowDir, "v2-catchup.yml")) && "not in the scratch snapshot" }, () => {
  assert.deepEqual(all(workflow("v2-catchup.yml"), /^\s*- cron: "([^"]+)"/gm), [cfg.schedule.catchupCron]);
});

test("v2-sync.yml WRANGLER_VERSION and PNPM_VERSION equal the pinned versions", () => {
  const sync = workflow("v2-sync.yml");
  assert.deepEqual(all(sync, /^\s*WRANGLER_VERSION: "([^"]+)"/gm), [cfg.versions.wrangler]);
  assert.deepEqual(all(sync, /^\s*PNPM_VERSION: "([^"]+)"/gm), [cfg.versions.pnpm]);
});

test("v2-sync.yml dependency cache key equals dependencyCacheKey (restore and save)", () => {
  const sync = workflow("v2-sync.yml");
  for (const step of ["Restore the dependency cache", "Save the dependency cache"]) {
    const block = sync.slice(sync.indexOf(`- name: ${step}`)).split(/\n\s*- name: /)[0];
    assert.ok(block.length > 0 && sync.includes(`- name: ${step}`), step);
    assert.deepEqual(all(block, /^\s*key: (\S+)\s*$/gm), [cfg.dependencyCacheKey], step);
  }
});

test("v2-scheduler.yml tick is skipped on schedule until armed (G3), manual tick allowed", () => {
  assert.match(workflow("v2-scheduler.yml"), /^\s*if: github\.event_name == 'workflow_dispatch' \|\| vars\.V2_SCHEDULE_ARMED == 'true'$/m);
});
