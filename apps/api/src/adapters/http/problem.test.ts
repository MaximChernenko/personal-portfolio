// problem+json (story 5.1, AC3): every error row of the plan's matrix answers
// with its code and no internal detail, and the onSend backstop passes valid
// problems through byte-identical while normalizing everything else.
import {
  fieldErrorSchema,
  PRECONDITION_REASONS,
  problemDocumentSchema,
  staleWriteProblemSchema,
  type ProblemCode,
} from "@portfolio/contracts";
import type { InjectOptions, LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import {
  buildTestApp,
  INVALID_PROBLEMS,
  THROWN_SENTINEL,
  VALID_PROBLEMS,
  type InvalidProblemKind,
  type ValidProblemKind,
} from "#api/testing/test-app.js";
import {
  codeForStatus,
  isValidProblem,
  MAX_CHECKED_BODY,
  PROBLEM_CONTENT_TYPE,
  problemBody,
  staleWriteProblemBody,
  toProblemCode,
  validationProblemBody,
} from "./problem.js";

const QUERY_SENTINEL = "query-sentinel-7d1c";

let database: Database;
let app: Awaited<ReturnType<typeof buildTestApp>>;
const lines: string[] = [];

beforeAll(async () => {
  database = createDatabase("postgres://probe@127.0.0.1:9/probe");
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: (line) => void lines.push(line) },
  });
});

/** The log lines written while `run` executes. */
async function logged(run: () => Promise<unknown>): Promise<string[]> {
  const start = lines.length;
  await run();
  return lines.slice(start);
}

afterAll(async () => {
  await app.close();
});

function expectProblem(
  response: LightMyRequestResponse,
  code: ProblemCode,
  status: number,
) {
  expect(response.statusCode).toBe(status);
  expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
  const body: unknown = response.json();
  expect(problemDocumentSchema.safeParse(body).success).toBe(true);
  expect(Object.keys(body as object).sort()).toEqual([
    "code",
    "status",
    "title",
  ]);
  expect(body).toMatchObject({ code, status });
  expect(response.body).toBe(problemBody(code));
  for (const leak of [
    THROWN_SENTINEL,
    QUERY_SENTINEL,
    "FST_",
    " at ",
    "Error:",
    "boom",
  ]) {
    expect(response.body).not.toContain(leak);
  }
}

const JSON_HEADERS = { "content-type": "application/json" };

const ROWS: {
  name: string;
  request: InjectOptions;
  code: ProblemCode;
  status: number;
}[] = [
  {
    name: "unknown path",
    request: { url: "/api/nope" },
    code: "not_found",
    status: 404,
  },
  {
    name: "unknown method",
    request: { method: "DELETE", url: "/api/health" },
    code: "not_found",
    status: 404,
  },
  {
    name: "unknown path with a query token",
    request: { url: `/api/nope?token=${QUERY_SENTINEL}` },
    code: "not_found",
    status: 404,
  },
  {
    name: "undecodable URL",
    request: { url: "/%zz" },
    code: "not_found",
    status: 404,
  },
  {
    name: "undecodable URL with a query token",
    request: { url: `/%zz?token=${QUERY_SENTINEL}` },
    code: "not_found",
    status: 404,
  },
  {
    name: "undecodable URL on a protected probe",
    request: { url: "/__test/owner/items/%zz" },
    code: "not_found",
    status: 404,
  },
  {
    name: "schema violation",
    request: {
      method: "POST",
      url: "/__test/public/validate",
      headers: JSON_HEADERS,
      payload: JSON.stringify({ name: "missing label" }),
    },
    code: "validation_failed",
    status: 422,
  },
  {
    name: "invalid params",
    request: { url: "/__test/public/items/not-a-number" },
    code: "validation_failed",
    status: 422,
  },
  {
    name: "malformed JSON",
    request: {
      method: "POST",
      url: "/__test/public/validate",
      headers: JSON_HEADERS,
      payload: '{"label":',
    },
    code: "validation_failed",
    status: 422,
  },
  {
    name: "empty JSON body",
    request: {
      method: "POST",
      url: "/__test/public/validate",
      headers: JSON_HEADERS,
      payload: "",
    },
    code: "validation_failed",
    status: 422,
  },
  {
    name: "unsupported media type",
    request: {
      method: "POST",
      url: "/__test/public/validate",
      headers: { "content-type": "text/csv" },
      payload: "label\nx",
    },
    code: "unsupported_media_type",
    status: 415,
  },
  {
    name: "body over the limit",
    request: {
      method: "POST",
      url: "/__test/public/validate",
      headers: JSON_HEADERS,
      payload: JSON.stringify({ label: "x".repeat(4096) }),
    },
    code: "payload_too_large",
    status: 413,
  },
  {
    name: "thrown exception",
    request: { url: `/__test/public/throw?token=${QUERY_SENTINEL}` },
    code: "internal_error",
    status: 500,
  },
  {
    name: "database unreachable",
    request: { url: "/__test/public/items/1" },
    code: "internal_error",
    status: 500,
  },
  {
    name: "route parameter over the length limit, owner probe",
    request: { url: `/__test/owner/items/${"1".repeat(101)}` },
    code: "not_found",
    status: 404,
  },
  {
    name: "route parameter over the length limit, public probe",
    request: { url: `/__test/public/items/${"1".repeat(101)}` },
    code: "not_found",
    status: 404,
  },
  {
    name: "unknown path with malformed JSON (404 before parsing)",
    request: {
      method: "POST",
      url: "/api/nope",
      headers: JSON_HEADERS,
      payload: '{"label":',
    },
    code: "not_found",
    status: 404,
  },
  {
    name: "web Response with an error status",
    request: { url: "/__test/public/web-response" },
    code: "internal_error",
    status: 500,
  },
];

describe("error rows (AC3)", () => {
  for (const row of ROWS) {
    it(row.name, async () => {
      expectProblem(await app.inject(row.request), row.code, row.status);
    });
  }
});

describe("an onSend hook failing after the backstop", () => {
  for (const url of ["/__test/failing-send/ok", "/__test/failing-send/throw"]) {
    it(`${url}: exactly the 500 problem, no sentinel in body or log`, async () => {
      let response: LightMyRequestResponse | undefined;
      const written = await logged(async () => {
        response = await app.inject(url);
      });
      expect(response?.statusCode).toBe(500);
      expect(response?.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
      expect(response?.body).toBe(problemBody("internal_error"));
      expect(written.join("")).not.toContain(THROWN_SENTINEL);
      expect(written.join("")).toContain('"msg":"response hook failed"');
    });
  }
});

describe("toProblemCode", () => {
  it.each([
    [{ code: "FST_ERR_VALIDATION", statusCode: 400 }, "validation_failed"],
    [
      { code: "FST_ERR_CTP_INVALID_JSON_BODY", statusCode: 400 },
      "validation_failed",
    ],
    [
      { code: "FST_ERR_CTP_BODY_TOO_LARGE", statusCode: 413 },
      "payload_too_large",
    ],
    [
      { code: "FST_ERR_CTP_INVALID_MEDIA_TYPE", statusCode: 415 },
      "unsupported_media_type",
    ],
    [{ code: "55P03" }, "lock_timeout"],
    [{ code: "40P01" }, "lock_timeout"],
    [{ code: "55P03", statusCode: 500 }, "lock_timeout"],
    [{ code: "55000" }, "internal_error"],
    [{ code: "40001" }, "internal_error"],
    [{ code: "23514" }, "internal_error"],
    [{ code: "OTHER", statusCode: 400 }, "internal_error"],
    [{ statusCode: 404 }, "internal_error"],
    [new Error("x"), "internal_error"],
    ["a thrown string", "internal_error"],
    [null, "internal_error"],
  ])("%j -> %s", (error, code) => {
    expect(toProblemCode(error)).toBe(code);
  });
});

describe("onSend backstop", () => {
  const VALID: [ValidProblemKind, number][] = [
    ["unauthenticated", 401],
    ["forbidden", 403],
    ["validation_failed", 422],
    ["precondition_failed", 412],
  ];

  for (const [kind, status] of VALID) {
    it(`passes a valid ${status} ${kind} problem through byte-identical`, async () => {
      const response = await app.inject(`/__test/public/problems/${kind}`);
      expect(response.statusCode).toBe(status);
      expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
      expect(response.headers["x-probe"]).toBe("valid-problem");
      expect(response.body).toBe(VALID_PROBLEMS[kind]);
    });
  }

  const PLAIN: [number, ProblemCode, number][] = [
    [401, "unauthenticated", 401],
    [403, "forbidden", 403],
    [404, "not_found", 404],
    [409, "conflict", 409],
    [412, "internal_error", 500],
    [413, "payload_too_large", 413],
    [415, "unsupported_media_type", 415],
    [418, "internal_error", 500],
    [422, "validation_failed", 422],
    [428, "precondition_required", 428],
    [429, "rate_limited", 429],
    [500, "internal_error", 500],
    [503, "internal_error", 500],
  ];

  for (const [sent, code, status] of PLAIN) {
    it(`normalizes a child plugin's plain JSON ${sent} to ${status} ${code}`, async () => {
      expectProblem(
        await app.inject(`/__test/child/plain/${sent}`),
        code,
        status,
      );
    });
  }

  const INVALID: [InvalidProblemKind, ProblemCode, number][] = [
    ["unknown-code", "forbidden", 403],
    ["missing-reason", "internal_error", 500],
    ["status-mismatch", "forbidden", 403],
  ];

  for (const [kind, code, status] of INVALID) {
    it(`normalizes problem+json with ${kind} (sent as ${INVALID_PROBLEMS[kind].status}) to ${status} ${code}`, async () => {
      expectProblem(
        await app.inject(`/__test/child/problem/${kind}`),
        code,
        status,
      );
    });
  }

  it("logs one constant line with method and route pattern for a normalized response", async () => {
    const written = await logged(() =>
      app.inject(`/__test/child/plain/403?token=${QUERY_SENTINEL}`),
    );
    const replaced = written
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter(
        (line) => line.msg === "error response replaced by a problem document",
      );
    expect(replaced).toHaveLength(1);
    expect(replaced[0]).toMatchObject({
      method: "GET",
      route: "/__test/child/plain/:status",
    });
    expect(written.join("")).not.toContain(THROWN_SENTINEL);
    expect(written.join("")).not.toContain(QUERY_SENTINEL);
  });

  it("maps every generic status to its one code, and others to internal_error", () => {
    expect(codeForStatus(401)).toBe("unauthenticated");
    expect(codeForStatus(412)).toBe("internal_error");
    expect(codeForStatus(400)).toBe("internal_error");
    expect(codeForStatus(502)).toBe("internal_error");
  });
});

describe("validation problem (story 5.2)", () => {
  function parse(body: string) {
    const document = problemDocumentSchema.parse(JSON.parse(body));
    return {
      document,
      errors: fieldErrorSchema.array().parse(document.errors),
    };
  }

  it("is a 422 validation_failed problem listing each issue's path and message", () => {
    const body = validationProblemBody([
      { path: ["body", "technologies", 2], message: "Duplicate." },
      { path: [], message: "Invalid input." },
    ]);
    const { document, errors } = parse(body);
    expect(document).toMatchObject({
      title: "Unprocessable Entity",
      status: 422,
      code: "validation_failed",
    });
    expect(errors).toEqual([
      { path: ["body", "technologies", 2], message: "Duplicate." },
      { path: [], message: "Invalid input." },
    ]);
    expect(isValidProblem(PROBLEM_CONTENT_TYPE, body, 422)).toBe(true);
  });

  it("names a symbol key by its description and never sends an empty message", () => {
    const { errors } = parse(
      validationProblemBody([{ path: [Symbol("key")], message: "" }]),
    );
    expect(errors).toEqual([{ path: ["key"], message: "Invalid value." }]);
  });

  it("cuts the errors to fit what the backstop checks, so it passes as sent", () => {
    const issues = Array.from({ length: 500 }, (_, index) => ({
      path: ["body", `field-${index}`],
      message: "x".repeat(100),
    }));
    const body = validationProblemBody(issues);
    expect(body.length).toBeLessThanOrEqual(MAX_CHECKED_BODY);
    expect(isValidProblem(PROBLEM_CONTENT_TYPE, body, 422)).toBe(true);
    const { errors } = parse(body);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.length).toBeLessThan(issues.length);
    expect(errors[0]).toEqual(issues[0]);

    const huge = validationProblemBody([
      { path: ["k".repeat(MAX_CHECKED_BODY)], message: "Unknown key." },
    ]);
    expect(isValidProblem(PROBLEM_CONTENT_TYPE, huge, 422)).toBe(true);
    expect(parse(huge).errors).toEqual([
      { path: [`${"k".repeat(63)}…`], message: "Unknown key." },
    ]);
  });

  it("keeps at least one bounded error for any oversized issue", () => {
    // Worst case: every character needs a six-character JSON escape.
    const escaped = "\u0001";
    const worst = {
      path: [
        "body",
        ...Array.from({ length: 1000 }, (_, index) =>
          index % 2 ? index : escaped.repeat(10_000),
        ),
      ],
      message: escaped.repeat(100_000),
    };
    for (const issues of [[worst], Array.from({ length: 50 }, () => worst)]) {
      const body = validationProblemBody(issues);
      expect(body.length).toBeLessThanOrEqual(MAX_CHECKED_BODY);
      expect(isValidProblem(PROBLEM_CONTENT_TYPE, body, 422)).toBe(true);
      const { errors } = parse(body);
      expect(errors.length).toBeGreaterThanOrEqual(1);
      const [first] = errors;
      expect(first.path).toHaveLength(32);
      expect(first.path[0]).toBe("body");
      expect(first.path[1]).toBe(`${escaped.repeat(63)}…`);
      expect(first.path[2]).toBe(1);
      expect(first.message).toBe(`${escaped.repeat(255)}…`);
    }
  });

  it("cuts by code point, never splitting a surrogate pair", () => {
    const { errors } = parse(
      validationProblemBody([{ path: ["😀".repeat(100)], message: "x" }]),
    );
    expect(errors[0].path[0]).toBe(`${"😀".repeat(63)}…`);
  });
});

describe("stale-write problem (story 5.3)", () => {
  it.each(PRECONDITION_REASONS)(
    "is a valid 412 for reason %s, with savedAt and a null savedFrom",
    (reason) => {
      const body = staleWriteProblemBody(reason, "2026-11-19T10:15:30.123Z");
      expect(JSON.parse(body)).toEqual({
        title: "Precondition Failed",
        status: 412,
        code: "precondition_failed",
        reason,
        savedAt: "2026-11-19T10:15:30.123Z",
        savedFrom: null,
      });
      expect(staleWriteProblemSchema.safeParse(JSON.parse(body)).success).toBe(
        true,
      );
      // The onSend backstop passes it through as sent.
      expect(isValidProblem(PROBLEM_CONTENT_TYPE, body, 412)).toBe(true);
    },
  );
});
