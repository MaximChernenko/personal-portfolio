// Runs one Verify gate (AD-12): times it from process start (so module
// loading and setup count), prints its own result and duration, appends
// { gate, ok, ms, findings } to --timings <file> when given, and exits 1 on
// any finding or error.
import { performance } from "node:perf_hooks";
import { parseArgs } from "node:util";
import { appendJsonl } from "./common.mjs";

export function gateArgs(extra = {}) {
  return parseArgs({
    options: { out: { type: "string" }, work: { type: "string" }, timings: { type: "string" }, ...extra },
    allowPositionals: false,
  }).values;
}

export async function runGate(name, args, fn) {
  let findings;
  let error = null;
  try {
    findings = await fn();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    findings = [error];
  }
  // performance.now() counts from process start: setup and module loading included.
  const ms = Math.round(performance.now());
  const ok = findings.length === 0;
  for (const f of findings.slice(0, 50)) console.error(`  ${name}: ${f}`);
  if (findings.length > 50) console.error(`  ${name}: … ${findings.length - 50} more`);
  console.log(`gate ${name}: ${ok ? "PASS" : "FAIL"} in ${ms} ms${ok ? "" : ` (${findings.length} finding(s))`}`);
  if (args.timings) appendJsonl(args.timings, { gate: name, ok, ms, findings: findings.length, at: Date.now() });
  if (!ok) process.exitCode = 1;
  return ok;
}
