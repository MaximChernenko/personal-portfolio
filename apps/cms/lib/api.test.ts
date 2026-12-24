import {
  CSRF_HEADER,
  projectItemSchema,
  sessionResponseSchema,
  signOutResponseSchema,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  apiRequest,
  checkRemoval,
  NO_CONTENT,
  readPublication,
  rebuildSite,
  requestHeaders,
  retryAfterSeconds,
} from "./api";

const problem = (status: number, code: string) =>
  JSON.stringify({ title: "x", status, code });

/** A fake fetch answering once, recording what it was asked. */
function fakeFetch(
  status: number,
  body: string,
  headers: Record<string, string> = {},
) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(status === 204 ? null : body, { status, headers });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe("requestHeaders", () => {
  it("carries the CSRF header on anything but GET, bodyless or not", () => {
    expect(requestHeaders("GET", false)).toEqual({});
    expect(requestHeaders("POST", false)).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
    });
    expect(requestHeaders("POST", true)).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
      "content-type": "application/json",
    });
  });
});

describe("retryAfterSeconds", () => {
  it("reads positive whole seconds only", () => {
    expect(retryAfterSeconds("7")).toBe(7);
    expect(retryAfterSeconds(" 900 ")).toBe(900);
    for (const value of [null, "", "0", "-1", "1.5", "soon", "Wed, 21 Oct"]) {
      expect(retryAfterSeconds(value), String(value)).toBeNull();
    }
  });
});

describe("apiRequest", () => {
  const signOut = {
    method: "POST",
    path: "/api/auth/sign-out",
    schema: signOutResponseSchema,
  } as const;

  it("sends a same-origin, uncached request with the CSRF header and no body", async () => {
    const { impl, calls } = fakeFetch(200, '{"signedOut":true}');
    expect(await apiRequest(signOut, impl)).toEqual({
      kind: "ok",
      data: { signedOut: true },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/auth/sign-out");
    expect(calls[0].init).toMatchObject({ method: "POST", cache: "no-store" });
    expect(calls[0].init.body).toBeUndefined();
    expect(calls[0].init.credentials).toBeUndefined();
    expect(calls[0].init.headers).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
    });
  });

  it("validates a 2xx body: anything else is unavailable", async () => {
    const session = {
      method: "GET",
      path: "/api/auth/get-session",
      schema: sessionResponseSchema,
    } as const;
    expect(await apiRequest(session, fakeFetch(200, "null").impl)).toEqual({
      kind: "ok",
      data: null,
    });
    for (const body of ['{"session":1}', "not json", ""]) {
      expect(
        await apiRequest(session, fakeFetch(200, body).impl),
        body,
      ).toEqual({ kind: "unavailable" });
    }
  });

  it("reports a 401 problem as unauthenticated, never acting on it", async () => {
    for (const code of ["unauthenticated", "session_expired"]) {
      expect(
        await apiRequest(signOut, fakeFetch(401, problem(401, code)).impl),
      ).toEqual({ kind: "unauthenticated" });
    }
  });

  it("reports a 429 with its Retry-After, or none", async () => {
    const limited = problem(429, "rate_limited");
    expect(
      await apiRequest(
        signOut,
        fakeFetch(429, limited, { "retry-after": "42" }).impl,
      ),
    ).toEqual({ kind: "rate_limited", retryAfter: 42 });
    expect(await apiRequest(signOut, fakeFetch(429, limited).impl)).toEqual({
      kind: "rate_limited",
      retryAfter: null,
    });
  });

  it("is unavailable for a failed fetch, a 5xx or a mismatched problem", async () => {
    const rejecting = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    expect(await apiRequest(signOut, rejecting)).toEqual({
      kind: "unavailable",
    });
    for (const [status, body] of [
      [500, problem(500, "internal_error")],
      [502, problem(502, "upstream_unavailable")],
      [503, "<html>"],
      [422, "{}"],
      [401, "not a problem"],
      [401, problem(429, "rate_limited")],
      [429, problem(401, "unauthenticated")],
    ] as const) {
      expect(
        await apiRequest(signOut, fakeFetch(status, body).impl),
        `${status} ${body}`,
      ).toEqual({ kind: "unavailable" });
    }
  });
});

describe("apiRequest for the editor (story 8.3)", () => {
  const item = {
    method: "PUT",
    path: "/api/projects/7",
    schema: projectItemSchema,
    body: { body: {}, governance: {} },
    headers: { "if-match": '"e.3"' },
  } as const;
  const ITEM = {
    id: "7",
    contentState: "draft",
    body: {},
    governance: {},
    savedAt: "2026-12-15T10:00:00.000Z",
    nda: { review: "none", confirmedAt: null },
    adrNumbers: {},
  };

  it("sends PUT with If-Match, the CSRF header and a JSON body, and returns the ETag", async () => {
    const { impl, calls } = fakeFetch(200, JSON.stringify(ITEM), {
      etag: '"e.4"',
    });
    expect(await apiRequest(item, impl)).toEqual({
      kind: "ok",
      data: ITEM,
      etag: '"e.4"',
    });
    expect(calls[0].init).toMatchObject({ method: "PUT", cache: "no-store" });
    expect(calls[0].init.headers).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
      "content-type": "application/json",
      "if-match": '"e.3"',
    });
    expect(calls[0].init.body).toBe('{"body":{},"governance":{}}');
  });

  it("reports a 422 with its field errors, or none when they are not valid", async () => {
    const errors = [{ path: ["body", "title", "en"], message: "Too long." }];
    const body = (extra: object) =>
      JSON.stringify({
        ...JSON.parse(problem(422, "validation_failed")),
        ...extra,
      });
    expect(
      await apiRequest(item, fakeFetch(422, body({ errors })).impl),
    ).toEqual({ kind: "invalid", errors });
    for (const extra of [{}, { errors: "x" }, { errors: [{ path: 1 }] }]) {
      expect(await apiRequest(item, fakeFetch(422, body(extra)).impl)).toEqual({
        kind: "invalid",
        errors: [],
      });
    }
  });

  it("reports a 412 with its reason, time and current ETag", async () => {
    const stale = {
      title: "Precondition Failed",
      status: 412,
      code: "precondition_failed",
      reason: "published",
      savedAt: "2026-12-15T10:00:00.000Z",
      savedFrom: null,
    };
    expect(
      await apiRequest(
        item,
        fakeFetch(412, JSON.stringify(stale), { etag: '"e.9"' }).impl,
      ),
    ).toEqual({
      kind: "stale",
      reason: "published",
      savedAt: "2026-12-15T10:00:00.000Z",
      etag: '"e.9"',
    });
    // Without a time or an ETag: both are null (Keep is then not offered).
    const noTime = { ...stale, savedAt: undefined };
    expect(
      await apiRequest(item, fakeFetch(412, JSON.stringify(noTime)).impl),
    ).toEqual({
      kind: "stale",
      reason: "published",
      savedAt: null,
      etag: null,
    });
  });

  it("reports a 404 problem as not found", async () => {
    expect(
      await apiRequest(item, fakeFetch(404, problem(404, "not_found")).impl),
    ).toEqual({ kind: "not_found" });
  });

  it("reports a 413 as too large, with the API's problem or any other body", async () => {
    expect(
      await apiRequest(
        item,
        fakeFetch(413, problem(413, "payload_too_large")).impl,
      ),
    ).toEqual({ kind: "too_large" });
    // From a proxy in front of the API: not a problem document.
    expect(
      await apiRequest(item, fakeFetch(413, "<html>Too large</html>").impl),
    ).toEqual({ kind: "too_large" });
  });

  it("reports the problems that wrote nothing as rejected", async () => {
    for (const [status, code] of [
      [403, "forbidden"],
      [409, "conflict"],
      [428, "precondition_required"],
      [503, "lock_timeout"],
      [409, "nda_publish_blocked"],
    ] as const) {
      expect(
        await apiRequest(item, fakeFetch(status, problem(status, code)).impl),
        code,
      ).toEqual({ kind: "rejected", status, code });
    }
  });
});

describe("Unpublish and Delete answers (story 12.1)", () => {
  const request = { method: "DELETE", path: "/x", schema: NO_CONTENT } as const;

  it("a 204 is a success without data; any body is not", async () => {
    const { impl, calls } = fakeFetch(204, "");
    expect(await apiRequest(request, impl)).toMatchObject({
      kind: "ok",
      data: null,
    });
    expect(calls[0]?.init.headers).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
    });
    expect(await apiRequest(request, fakeFetch(200, "{}").impl)).toEqual({
      kind: "unavailable",
    });
  });

  it("an item_referenced 409 carries its referrers, and none when they are malformed", async () => {
    const referrer = {
      id: "1",
      type: "profile",
      contentState: "published",
      slots: ["live"],
    };
    const body = (referrers: unknown) =>
      JSON.stringify({
        title: "Conflict",
        status: 409,
        code: "item_referenced",
        referrers,
      });
    const refused = { kind: "rejected", status: 409, code: "item_referenced" };
    expect(
      await apiRequest(request, fakeFetch(409, body([referrer])).impl),
    ).toEqual({ ...refused, referrers: [referrer] });
    expect(await apiRequest(request, fakeFetch(409, body([])).impl)).toEqual(
      refused,
    );
  });
});

describe("the publication calls (story 9.12)", () => {
  const body = JSON.stringify({
    publicOrigin: "https://site.example",
    items: [
      {
        id: "7",
        status: "deploying",
        publishedAt: "2026-12-19T10:00:00.000Z",
        slug: "sample",
      },
    ],
    removals: [],
  });

  it("reads the statuses with a GET", async () => {
    const { impl, calls } = fakeFetch(200, body);
    expect(await readPublication(impl)).toMatchObject({ kind: "ok" });
    expect(calls[0]?.url).toBe("/api/site/publication");
    expect(calls[0]?.init.method).toBe("GET");
  });

  it("rebuilds with one bodyless POST carrying the CSRF header", async () => {
    const { impl, calls } = fakeFetch(200, body);
    expect(await rebuildSite(impl)).toMatchObject({ kind: "ok" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("/api/site/rebuild");
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.body).toBeUndefined();
    expect(calls[0]?.init.headers).toEqual({
      [CSRF_HEADER.name]: CSRF_HEADER.value,
    });
  });

  it("asks for a removal's check with one bodyless POST naming only the item (story 12.1)", async () => {
    const { impl, calls } = fakeFetch(200, body);
    expect(await checkRemoval("7", impl)).toMatchObject({ kind: "ok" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("/api/site/removals/7/check");
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.body).toBeUndefined();
  });

  it("treats a status body that fails validation as unavailable", async () => {
    const { impl } = fakeFetch(
      200,
      JSON.stringify({
        publicOrigin: "https://site.example",
        items: [{ id: "7" }],
      }),
    );
    expect(await readPublication(impl)).toEqual({ kind: "unavailable" });
  });
});
