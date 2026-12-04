// Timestamps an Owner action (removal step 5): run it at the moment the
// Access path rule is saved, and again when it is lifted.
//
//   node scripts/mark.mjs access-save | access-lift | <label>
//   → appends { label, atMs, at } to .state/marks.jsonl and prints it
import path from "node:path";
import { STATE_DIR, appendJsonl } from "../lib/common.mjs";

const label = process.argv[2];
if (!label || !/^[\w.-]+$/.test(label)) throw new Error("usage: mark.mjs <label> ([A-Za-z0-9_.-])");
const atMs = Date.now();
const mark = { label, atMs, at: new Date(atMs).toISOString() };
appendJsonl(path.join(STATE_DIR, "marks.jsonl"), mark);
console.log(JSON.stringify(mark));
