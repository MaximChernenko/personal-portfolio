import {
  jsonBodyBytes,
  REQUEST_BODY_LIMIT_BYTES,
  type ProjectItem,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import type { ApiResult } from "./api";
import { toForm, type ProjectForm } from "./project-form";
import {
  confirmedFrom,
  NEW_PROJECT,
  runSave,
  type Confirmed,
  type EditorApi,
  type SaveInput,
  type Unknown,
} from "./save-flow";

type Call =
  | { readonly op: "list" }
  | { readonly op: "read"; readonly id: string }
  | { readonly op: "create"; readonly payload: ProjectSave }
  | {
      readonly op: "save";
      readonly id: string;
      readonly ifMatch: string;
      readonly payload: ProjectSave;
    };

/** An API answering each call with the next scripted result for its kind. */
function scripted(answers: {
  list?: ApiResult<readonly string[]>[];
  read?: ApiResult<ProjectItem>[];
  create?: ApiResult<ProjectItem>[];
  save?: ApiResult<ProjectItem>[];
}) {
  const calls: Call[] = [];
  const next = <T>(queue: ApiResult<T>[] | undefined, op: string) => {
    const answer = queue?.shift();
    if (answer === undefined) throw new Error(`unexpected ${op}`);
    return answer;
  };
  const api: EditorApi = {
    list: async () => {
      calls.push({ op: "list" });
      return next(answers.list, "list");
    },
    read: async (id) => {
      calls.push({ op: "read", id });
      return next(answers.read, "read");
    },
    create: async (payload) => {
      calls.push({ op: "create", payload });
      return next(answers.create, "create");
    },
    save: async (id, ifMatch, payload) => {
      calls.push({ op: "save", id, ifMatch, payload });
      return next(answers.save, "save");
    },
    publish: async () => {
      throw new Error("unexpected publish");
    },
    unpublish: async () => {
      throw new Error("unexpected unpublish");
    },
    remove: async () => {
      throw new Error("unexpected remove");
    },
    discard: async () => {
      throw new Error("unexpected discard");
    },
  };
  return { api, calls };
}

const item = (
  id: string,
  content: ProjectSave,
  savedAt = "2026-12-15T10:00:00.000Z",
): ProjectItem => ({
  id,
  contentState: "draft",
  ...content,
  savedAt,
  nda: { review: "none", confirmedAt: null },
  adrNumbers: {},
});

const ok = (data: ProjectItem, etag: string): ApiResult<ProjectItem> => ({
  kind: "ok",
  data,
  etag,
});
const ids = (...values: string[]): ApiResult<readonly string[]> => ({
  kind: "ok",
  data: values,
});
const UNAVAILABLE = { kind: "unavailable" } as const;

const TITLED: ProjectSave = { body: { title: { en: "A" } }, governance: {} };
const EDITED: ProjectSave = { body: { title: { en: "B" } }, governance: {} };

const loaded: Confirmed = confirmedFrom(item("7", TITLED), '"e.1"');
const formOf = (title: string): ProjectForm => ({
  ...loaded.form,
  "title-en": title,
});

const input = (overrides: Partial<SaveInput>): SaveInput => ({
  form: formOf("B"),
  confirmed: loaded,
  unknown: null,
  mode: "save",
  ...overrides,
});

describe("runSave: Save of an existing Project", () => {
  it("sends nothing for a clean form", async () => {
    const { api, calls } = scripted({});
    expect(await runSave(input({ form: loaded.form }), api)).toEqual({
      kind: "clean",
    });
    expect(calls).toEqual([]);
  });

  it("PUTs the whole content with the confirmed ETag and confirms the answer", async () => {
    const { api, calls } = scripted({ save: [ok(item("7", EDITED), '"e.2"')] });
    const outcome = await runSave(input({}), api);
    expect(calls).toEqual([
      { op: "save", id: "7", ifMatch: '"e.1"', payload: EDITED },
    ]);
    expect(outcome).toMatchObject({
      kind: "saved",
      confirmed: { id: "7", etag: '"e.2"', content: EDITED },
      sent: formOf("B"),
    });
  });

  it("refuses an invalid form without a request", async () => {
    const { api, calls } = scripted({});
    const outcome = await runSave(
      input({ form: formOf("x".repeat(201)) }),
      api,
    );
    expect(outcome).toMatchObject({
      kind: "invalid",
      issues: [{ field: "title-en" }],
    });
    expect(calls).toEqual([]);
  });

  it("reports known refusals and keeps the If-Match", async () => {
    const cases: [ApiResult<ProjectItem>, object][] = [
      [{ kind: "unauthenticated" }, { kind: "expired", unknown: null }],
      [
        { kind: "stale", reason: "published", savedAt: null, etag: '"e.9"' },
        { kind: "stale", reason: "published", etag: '"e.9"', unknown: null },
      ],
      [
        {
          kind: "invalid",
          errors: [{ path: ["body", "title", "en"], message: "m" }],
        },
        { kind: "invalid", issues: [{ field: "title-en" }] },
      ],
      [{ kind: "not_found" }, { kind: "not_found" }],
      [
        { kind: "rejected", status: 503, code: "lock_timeout" },
        { kind: "failed", unknown: null },
      ],
      [
        { kind: "rejected", status: 428, code: "precondition_required" },
        { kind: "failed", unknown: null },
      ],
    ];
    for (const [answer, expected] of cases) {
      const { api } = scripted({ save: [answer] });
      expect(await runSave(input({}), api), answer.kind).toMatchObject(
        expected,
      );
    }
  });

  it("an unknown outcome is kept for reconciliation, and a retry reuses its If-Match", async () => {
    const first = scripted({ save: [UNAVAILABLE] });
    const failed = await runSave(input({}), first.api);
    const unknown: Unknown = {
      kind: "put",
      ifMatch: '"e.1"',
      sent: [{ payload: EDITED, form: formOf("B") }],
    };
    expect(failed).toEqual({ kind: "failed", unknown });

    // The retry: 412 saved_elsewhere, and the stored content is our payload.
    const retry = scripted({
      save: [
        {
          kind: "stale",
          reason: "saved_elsewhere",
          savedAt: null,
          etag: '"e.3"',
        },
      ],
      read: [ok(item("7", EDITED), '"e.2"')],
    });
    const outcome = await runSave(
      input({ unknown, form: formOf("C") }),
      retry.api,
    );
    expect(retry.calls[0]).toMatchObject({ op: "save", ifMatch: '"e.1"' });
    expect(outcome).toMatchObject({
      kind: "saved",
      confirmed: { etag: '"e.2"', content: EDITED },
      sent: formOf("B"),
    });
  });

  it("an earlier payload's match is adopted even after a second unknown outcome", async () => {
    const unknown: Unknown = {
      kind: "put",
      ifMatch: '"e.1"',
      sent: [{ payload: EDITED, form: formOf("B") }],
    };
    const again = scripted({ save: [UNAVAILABLE] });
    const second = await runSave(
      input({ unknown, form: formOf("C") }),
      again.api,
    );
    expect(second).toMatchObject({
      kind: "failed",
      unknown: {
        ifMatch: '"e.1"',
        sent: [{ form: formOf("B") }, { form: formOf("C") }],
      },
    });
  });

  it("never adopts content that is not ours: the conflict shows", async () => {
    const unknown: Unknown = {
      kind: "put",
      ifMatch: '"e.1"',
      sent: [{ payload: EDITED, form: formOf("B") }],
    };
    const other = item("7", {
      body: { title: { en: "Elsewhere" } },
      governance: {},
    });
    const cases: {
      save: ApiResult<ProjectItem>[];
      read: ApiResult<ProjectItem>[];
    }[] = [
      {
        save: [
          {
            kind: "stale",
            reason: "saved_elsewhere",
            savedAt: null,
            etag: '"e.3"',
          },
        ],
        read: [ok(other, '"e.2"')],
      },
      {
        save: [
          { kind: "stale", reason: "published", savedAt: null, etag: null },
        ],
        read: [],
      },
    ];
    for (const answers of cases) {
      const { api, calls } = scripted(answers);
      expect(await runSave(input({ unknown }), api)).toMatchObject({
        kind: "stale",
        unknown,
      });
      expect(calls.filter((call) => call.op === "save")).toHaveLength(1);
    }
  });

  it("a failed reconciliation read keeps the outcome unknown", async () => {
    const unknown: Unknown = {
      kind: "put",
      ifMatch: '"e.1"',
      sent: [{ payload: EDITED, form: formOf("B") }],
    };
    const { api } = scripted({
      save: [
        {
          kind: "stale",
          reason: "saved_elsewhere",
          savedAt: null,
          etag: '"e.3"',
        },
      ],
      read: [UNAVAILABLE],
    });
    expect(await runSave(input({ unknown }), api)).toEqual({
      kind: "failed",
      unknown,
    });
  });
});

describe("runSave: the first Save creates the Project", () => {
  const fresh = (title: string): SaveInput => ({
    form: { ...NEW_PROJECT.form, "title-en": title },
    confirmed: NEW_PROJECT,
    unknown: null,
    mode: "save",
  });
  const NEW: ProjectSave = { body: { title: { en: "N" } }, governance: {} };

  it("reads the list, then POSTs once", async () => {
    const { api, calls } = scripted({
      list: [ids("1")],
      create: [ok(item("2", NEW), '"e.1"')],
    });
    expect(await runSave(fresh("N"), api)).toMatchObject({
      kind: "saved",
      confirmed: { id: "2", etag: '"e.1"' },
    });
    expect(calls).toEqual([{ op: "list" }, { op: "create", payload: NEW }]);
  });

  it("sends nothing when the list cannot be read", async () => {
    for (const [answer, kind] of [
      [UNAVAILABLE, "failed"],
      [{ kind: "unauthenticated" }, "expired"],
    ] as const) {
      const { api, calls } = scripted({ list: [answer] });
      expect(await runSave(fresh("N"), api)).toEqual({ kind, unknown: null });
      expect(calls).toEqual([{ op: "list" }]);
    }
  });

  it("an unknown create is reconciled, never repeated", async () => {
    const lost = scripted({ list: [ids("1")], create: [UNAVAILABLE] });
    const failed = await runSave(fresh("N"), lost.api);
    expect(failed).toEqual({
      kind: "failed",
      unknown: {
        kind: "create",
        sent: { payload: NEW, form: fresh("N").form },
        before: ["1"],
      },
    });
    const unknown = (failed as { unknown: Unknown }).unknown;

    // Exactly one new id with our content: adopted.
    const found = scripted({
      list: [ids("1", "2")],
      read: [ok(item("2", NEW), '"e.1"')],
    });
    const adopted = await runSave(
      { ...fresh("N, edited since"), unknown },
      found.api,
    );
    expect(adopted).toMatchObject({
      kind: "saved",
      confirmed: { id: "2", etag: '"e.1"' },
      sent: fresh("N").form,
    });
    expect(found.calls.map((call) => call.op)).toEqual(["list", "read"]);

    // Anything else: unresolved, and still no POST.
    for (const answers of [
      { list: [ids("1")] },
      { list: [ids("1", "2", "3")] },
      { list: [UNAVAILABLE] },
      {
        list: [ids("1", "2")],
        read: [ok(item("2", { body: {}, governance: {} }), '"e.1"')],
      },
      { list: [ids("1", "2")], read: [UNAVAILABLE] },
    ]) {
      const { api, calls } = scripted(answers);
      expect(await runSave({ ...fresh("N"), unknown }, api)).toEqual({
        kind: "unresolved",
        unknown,
      });
      expect(calls.some((call) => call.op === "create")).toBe(false);
    }

    // A 401 meanwhile: the banner, the unknown kept.
    const expired = scripted({ list: [{ kind: "unauthenticated" }] });
    expect(await runSave({ ...fresh("N"), unknown }, expired.api)).toEqual({
      kind: "expired",
      unknown,
    });
  });

  it("only the Owner's explicit create POSTs again, after a fresh snapshot", async () => {
    const unknown: Unknown = {
      kind: "create",
      sent: { payload: NEW, form: fresh("N").form },
      before: ["1"],
    };
    const { api, calls } = scripted({
      list: [ids("1", "5")],
      create: [ok(item("6", NEW), '"e.1"')],
    });
    expect(
      await runSave({ ...fresh("N"), unknown, mode: "create-new" }, api),
    ).toMatchObject({ kind: "saved", confirmed: { id: "6" } });
    expect(calls.map((call) => call.op)).toEqual(["list", "create"]);
  });

  it("an explicit create that sends no POST keeps the unresolved create", async () => {
    const unknown: Unknown = {
      kind: "create",
      sent: { payload: NEW, form: fresh("N").form },
      before: ["1"],
    };
    const invalid = scripted({});
    expect(
      await runSave(
        { ...fresh("x".repeat(201)), unknown, mode: "create-new" },
        invalid.api,
      ),
    ).toMatchObject({ kind: "invalid", unknown });
    expect(invalid.calls).toEqual([]);
    for (const [answer, kind] of [
      [UNAVAILABLE, "failed"],
      [{ kind: "unauthenticated" }, "expired"],
    ] as const) {
      const { api, calls } = scripted({ list: [answer] });
      expect(
        await runSave({ ...fresh("N"), unknown, mode: "create-new" }, api),
      ).toEqual({ kind, unknown });
      expect(calls).toEqual([{ op: "list" }]);
    }
  });

  it("a 201 without an ETag is an unknown outcome", async () => {
    const { api } = scripted({
      list: [ids()],
      create: [{ kind: "ok", data: item("2", NEW) }],
    });
    expect(await runSave(fresh("N"), api)).toMatchObject({
      kind: "failed",
      unknown: { kind: "create", before: [] },
    });
  });

  it("a known refusal of the POST is not an unknown outcome", async () => {
    const { api } = scripted({
      list: [ids()],
      create: [{ kind: "rejected", status: 403, code: "forbidden" }],
    });
    expect(await runSave(fresh("N"), api)).toEqual({
      kind: "failed",
      unknown: null,
    });
  });
});

describe("toForm round trip of a confirmed item", () => {
  it("is the form the editor shows", () => {
    expect(loaded.form).toEqual(toForm(TITLED));
  });
});

describe("runSave: the API's request size limit", () => {
  /** A valid doc whose JSON is over 1 MiB: 600 links of ~2,000 characters. */
  const oversized: RichText = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: Array.from({ length: 600 }, (_, index) => ({
          type: "text" as const,
          text: "x",
          marks: [
            {
              type: "link" as const,
              attrs: {
                href: `https://example.com/${index}/${"a".repeat(1990)}`,
              },
            },
          ],
        })),
      },
    ],
  };
  const tooBig = (): ProjectForm => ({
    ...formOf("B"),
    "summary-en": oversized,
  });

  it("measures the exact body and sends nothing over the limit", async () => {
    const { api, calls } = scripted({});
    const outcome = await runSave(input({ form: tooBig() }), api);
    const bytes = jsonBodyBytes({
      body: { title: { en: "B" }, summary: { en: oversized } },
      governance: {},
    });
    expect(bytes).toBeGreaterThan(REQUEST_BODY_LIMIT_BYTES);
    expect(outcome).toEqual({ kind: "too_large", bytes, unknown: null });
    expect(calls).toEqual([]);
  });

  it("keeps an unknown outcome and never creates over the limit", async () => {
    const pending: Unknown = { kind: "put", ifMatch: '"e.1"', sent: [] };
    const { api, calls } = scripted({});
    expect(
      await runSave(input({ form: tooBig(), unknown: pending }), api),
    ).toMatchObject({ kind: "too_large", unknown: pending });
    const fresh = await runSave(
      input({ form: tooBig(), confirmed: NEW_PROJECT }),
      api,
    );
    expect(fresh.kind).toBe("too_large");
    expect(calls).toEqual([]);
  });

  it("reports the server's 413 as too large, keeping the If-Match", async () => {
    const { api, calls } = scripted({ save: [{ kind: "too_large" }] });
    expect(await runSave(input({}), api)).toEqual({
      kind: "too_large",
      bytes: null,
      unknown: null,
    });
    expect(calls).toEqual([
      { op: "save", id: "7", ifMatch: '"e.1"', payload: EDITED },
    ]);
  });
});
