// The private media bucket (story 15.1; AD-16, Owner decision D1): Google
// Cloud Storage's native JSON API with `fetch`, no SDK and no stored key. The
// access token is the Cloud Run service account's own, from the metadata
// server, and the account may create, read and delete objects in this one
// bucket and nothing else.
//
// Nothing here makes a URL for anyone: no signed URL, no public object. Every
// call is bounded and nothing is retried; repeating the upload is the
// recovery. A failure carries a cause from a closed set and an HTTP status,
// never a token, a header, a key or a response body.
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";

export const STORAGE_ORIGIN = "https://storage.googleapis.com";
export const METADATA_TOKEN_URL =
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";

/** One object's write or whole read: a few MB within one region. */
export const TRANSFER_TIMEOUT_MS = 20_000;
/** A delete, and the token request. */
export const REQUEST_TIMEOUT_MS = 5_000;
/** A token is renewed this long before it expires. */
const TOKEN_MARGIN_MS = 60_000;

/** Cloud Storage's bucket naming rules, without dots (domain names). */
export const BUCKET_PATTERN = /^[a-z0-9][a-z0-9_-]{1,61}[a-z0-9]$/;

/** Why a storage call failed; never upstream text. */
export type StorageCause =
  "timeout" | "network" | "refused" | "server_error" | "invalid_body";

export class MediaStorageError extends Error {
  /** Read by the logging contract as the error's safe code. */
  readonly code: string;
  constructor(
    readonly reason: StorageCause,
    readonly status?: number,
  ) {
    super(`media storage failed: ${reason}`);
    this.name = "MediaStorageError";
    this.code = `media_storage_${reason}${status === undefined ? "" : `_${status}`}`;
  }
}

export interface StoredObject {
  readonly body: Readable;
  /** Bytes, when the store says. */
  readonly size?: number;
}

/** What the application and the routes use. Failures throw `MediaStorageError`. */
export interface MediaStorage {
  /** Writes the whole object, replacing one with the same key. */
  put(key: string, bytes: Buffer): Promise<void>;
  /** The object as a stream, or `undefined` when there is none. */
  get(key: string): Promise<StoredObject | undefined>;
  /** Deletes the object; one that does not exist is already deleted. */
  delete(key: string): Promise<void>;
}

export interface MediaStorageSettings {
  readonly bucket: string;
  /** For tests: the stub Google. */
  readonly fetch?: typeof fetch;
}

function thrownCause(error: unknown): StorageCause {
  return error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
    ? "timeout"
    : "network";
}

async function discard(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}

function refusal(status: number): MediaStorageError {
  return new MediaStorageError(
    status >= 500 ? "server_error" : "refused",
    status,
  );
}

export function createMediaStorage({
  bucket,
  fetch: fetchImpl = fetch,
}: MediaStorageSettings): MediaStorage {
  if (!BUCKET_PATTERN.test(bucket)) throw new Error("invalid bucket name");
  // Shared by the calls of one moment: a clean-up deletes several objects at
  // once and needs one token.
  let current: Promise<{ value: string; until: number }> | undefined;

  async function send(
    url: string,
    init: RequestInit,
    timeoutMs: number,
  ): Promise<Response> {
    try {
      return await fetchImpl(url, {
        ...init,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new MediaStorageError(thrownCause(error));
    }
  }

  async function requestToken(): Promise<{ value: string; until: number }> {
    const response = await send(
      METADATA_TOKEN_URL,
      { headers: { "metadata-flavor": "Google" } },
      REQUEST_TIMEOUT_MS,
    );
    if (response.status !== 200) {
      await discard(response);
      throw refusal(response.status);
    }
    const body = (await response.json().catch(() => undefined)) as
      { access_token?: unknown; expires_in?: unknown } | undefined;
    const value = body?.access_token;
    const seconds = body?.expires_in;
    if (typeof value !== "string" || typeof seconds !== "number") {
      throw new MediaStorageError("invalid_body");
    }
    return { value, until: Date.now() + seconds * 1_000 - TOKEN_MARGIN_MS };
  }

  async function token(): Promise<string> {
    const seen = current;
    const held = await seen?.catch(() => undefined);
    if (held !== undefined && Date.now() < held.until) return held.value;
    // Unless another caller has asked for a new one meanwhile.
    if (current === seen || current === undefined) current = requestToken();
    return (await current).value;
  }

  async function call(
    url: string,
    init: RequestInit,
    timeoutMs: number,
  ): Promise<Response> {
    const authorization = `Bearer ${await token()}`;
    return send(
      url,
      { ...init, headers: { ...init.headers, authorization } },
      timeoutMs,
    );
  }

  const objects = `${STORAGE_ORIGIN}/storage/v1/b/${bucket}/o`;
  const object = (key: string) => `${objects}/${encodeURIComponent(key)}`;

  return {
    async put(key, bytes) {
      const response = await call(
        `${STORAGE_ORIGIN}/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(key)}`,
        {
          method: "POST",
          headers: { "content-type": "image/webp" },
          body: new Uint8Array(bytes),
        },
        TRANSFER_TIMEOUT_MS,
      );
      await discard(response);
      if (response.status !== 200) throw refusal(response.status);
    },

    async get(key) {
      const response = await call(
        `${object(key)}?alt=media`,
        { method: "GET" },
        TRANSFER_TIMEOUT_MS,
      );
      if (response.status === 404) {
        await discard(response);
        return undefined;
      }
      if (response.status !== 200 || response.body === null) {
        await discard(response);
        throw refusal(response.status);
      }
      const size = Number(response.headers.get("content-length"));
      return {
        body: Readable.fromWeb(response.body as ReadableStream),
        ...(Number.isSafeInteger(size) && size > 0 ? { size } : {}),
      };
    },

    async delete(key) {
      const response = await call(
        object(key),
        { method: "DELETE" },
        REQUEST_TIMEOUT_MS,
      );
      await discard(response);
      if (
        response.status !== 404 &&
        (response.status < 200 || response.status > 299)
      ) {
        throw refusal(response.status);
      }
    },
  };
}
