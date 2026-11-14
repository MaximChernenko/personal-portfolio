import { describe, expect, it } from "vitest";
import {
  AuditError,
  classifyAdvisories,
  parseAuditReport,
  validateAllowlist,
} from "./dependency-audit.mjs";

const TODAY = "2026-11-14";
const GHSA = "GHSA-xvch-5gv4-984h";

// One `pnpm audit --json` advisory; each test changes what it needs.
function advisory({
  ghsa = GHSA,
  name = "example",
  severity = "critical",
  patched = ">=1.2.6",
  dev = false,
} = {}) {
  return {
    findings: [{ version: "1.2.5", paths: [`.>apps/site>${name}`], dev }],
    id: 1,
    title: "Example advisory",
    module_name: name,
    vulnerable_versions: "<1.2.6",
    patched_versions: patched,
    severity,
    github_advisory_id: ghsa,
    url: `https://github.com/advisories/${ghsa}`,
  };
}

function report(...advisories) {
  return JSON.stringify({
    advisories: Object.fromEntries(advisories.map((a, i) => [String(i), a])),
    metadata: { vulnerabilities: {}, totalDependencies: 1 },
  });
}

const parse = (text) => parseAuditReport(text, "pnpm audit");

function entry(overrides = {}) {
  return {
    ghsa: GHSA,
    package: "example",
    reason: "Not reachable from user input; no upstream fix.",
    added: "2026-11-01",
    expires: "2026-12-01",
    ...overrides,
  };
}

/** Classifies one advisory found in the prod graph (and so the full graph). */
function classifyProd(item, allowlist = []) {
  const prod = parse(report(item));
  return classifyAdvisories(prod, prod, allowlist, TODAY);
}

describe("classifyAdvisories", () => {
  it("passes a clean audit", () => {
    const empty = parse(report());
    expect(classifyAdvisories(empty, empty, [], TODAY)).toEqual({
      blocking: [],
      review: [],
    });
  });

  it("blocks a critical, fixable production advisory and names it", () => {
    const { blocking, review } = classifyProd(advisory());
    expect(review).toEqual([]);
    expect(blocking).toHaveLength(1);
    expect(blocking[0]).toMatchObject({
      ghsa: GHSA,
      package: "example",
      production: true,
      fix: ">=1.2.6",
      paths: [".>apps/site>example"],
    });
  });

  it("ignores an allowlist entry when a fix exists", () => {
    const { blocking } = classifyProd(advisory(), [entry()]);
    expect(blocking).toHaveLength(1);
    expect(blocking[0].reason).toMatch(/allowlist entry is ignored/);
  });

  it("blocks a critical production advisory with no fix and no entry", () => {
    const { blocking } = classifyProd(advisory({ patched: "<0.0.0" }));
    expect(blocking).toHaveLength(1);
    expect(blocking[0].fix).toBeNull();
  });

  it("lists an allowlisted critical production advisory with no fix for review", () => {
    const { blocking, review } = classifyProd(advisory({ patched: "<0.0.0" }), [
      entry(),
    ]);
    expect(blocking).toEqual([]);
    expect(review).toHaveLength(1);
    expect(review[0].reason).toMatch(/allowlisted until 2026-12-01/);
  });

  it("keeps an entry valid on its expiry day", () => {
    const { blocking } = classifyProd(advisory({ patched: "<0.0.0" }), [
      entry({ expires: TODAY }),
    ]);
    expect(blocking).toEqual([]);
  });

  it("blocks when the allowlist entry has expired", () => {
    const { blocking, review } = classifyProd(advisory({ patched: "<0.0.0" }), [
      entry({ expires: "2026-11-13" }),
    ]);
    expect(review).toEqual([]);
    expect(blocking).toHaveLength(1);
    expect(blocking[0].reason).toMatch(/expired on 2026-11-13/);
  });

  it("does not apply an entry for another package", () => {
    const { blocking } = classifyProd(advisory({ patched: "<0.0.0" }), [
      entry({ package: "other" }),
    ]);
    expect(blocking).toHaveLength(1);
  });

  it("lists a critical dev-only advisory for review", () => {
    const full = parse(report(advisory({ dev: true })));
    const prod = parse(report());
    const { blocking, review } = classifyAdvisories(prod, full, [], TODAY);
    expect(blocking).toEqual([]);
    expect(review).toHaveLength(1);
    expect(review[0]).toMatchObject({
      production: false,
      severity: "critical",
    });
    expect(review[0].reason).toMatch(/development dependency only/);
  });

  it("lists a high production advisory for review", () => {
    const { blocking, review } = classifyProd(advisory({ severity: "high" }));
    expect(blocking).toEqual([]);
    expect(review).toHaveLength(1);
    expect(review[0].reason).toMatch(/below the blocking severity/);
  });

  it("classifies two packages under the same GHSA separately", () => {
    const fixable = advisory({ name: "a" });
    const allowlisted = advisory({ name: "b", patched: "<0.0.0" });
    const prod = parse(report(fixable, allowlisted));
    const { blocking, review } = classifyAdvisories(
      prod,
      prod,
      [entry({ package: "b" })],
      TODAY,
    );
    expect(blocking.map((f) => [f.ghsa, f.package])).toEqual([[GHSA, "a"]]);
    expect(review.map((f) => [f.ghsa, f.package])).toEqual([[GHSA, "b"]]);
  });

  it("lists the moderate dev-only minimatch finding for review", () => {
    const minimatch = advisory({
      ghsa: "GHSA-g3hv-75wg-m249",
      name: "minimatch",
      severity: "moderate",
      patched: ">=11.0.1",
      dev: true,
    });
    const { blocking, review } = classifyAdvisories(
      parse(report()),
      parse(report(minimatch)),
      [],
      TODAY,
    );
    expect(blocking).toEqual([]);
    expect(review.map((f) => f.ghsa)).toEqual(["GHSA-g3hv-75wg-m249"]);
  });
});

describe("parseAuditReport", () => {
  it("fails on non-JSON output and quotes the error", () => {
    expect(() =>
      parseAuditReport(
        "",
        "pnpm audit --prod",
        "Error: ERR_PNPM_AUDIT_BAD_RESPONSE\n",
      ),
    ).toThrow(
      new AuditError(
        "pnpm audit --prod: output is not JSON: Error: ERR_PNPM_AUDIT_BAD_RESPONSE",
      ),
    );
  });

  it("fails on a registry error body", () => {
    const body = JSON.stringify({
      error: { code: "ENOTFOUND", summary: "request failed" },
    });
    expect(() => parse(body)).toThrow(
      /registry error: ENOTFOUND: request failed/,
    );
  });

  it("fails on a report without advisories", () => {
    expect(() => parse(JSON.stringify({ metadata: {} }))).toThrow(AuditError);
  });

  it("fails on an advisory with an unexpected shape", () => {
    const bad = { ...advisory(), severity: "severe" };
    expect(() => parse(report(bad))).toThrow(/unexpected shape/);
  });
});

describe("validateAllowlist", () => {
  it("accepts an empty list and a complete entry", () => {
    expect(validateAllowlist([])).toEqual([]);
    expect(validateAllowlist([entry()])).toEqual([entry()]);
  });

  it.each([
    ["a non-array", {}],
    ["a missing field", [{ ...entry(), reason: undefined }]],
    ["an unknown field", [{ ...entry(), note: "x" }]],
    ["an empty reason", [entry({ reason: " " })]],
    ["a malformed GHSA", [entry({ ghsa: "CVE-2021-44906" })]],
    ["an invalid date", [entry({ expires: "2026-02-30" })]],
    ["expires before added", [entry({ expires: "2026-10-01" })]],
    ["a duplicate entry", [entry(), entry()]],
  ])("rejects %s", (_name, data) => {
    const cleaned = Array.isArray(data)
      ? data.map((item) =>
          Object.fromEntries(
            Object.entries(item).filter(([, value]) => value !== undefined),
          ),
        )
      : data;
    expect(() => validateAllowlist(cleaned)).toThrow(AuditError);
  });
});
