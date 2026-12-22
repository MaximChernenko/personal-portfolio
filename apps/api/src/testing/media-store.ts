// The media bucket in memory (story 15.1), for tests and the browser tests'
// server. Test-only, like everything under src/testing/. It keeps every
// object with its key, and a test may make the next calls fail or wait.
import { Readable } from "node:stream";
import {
  MediaStorageError,
  type MediaStorage,
} from "#api/adapters/media-storage.js";

/** Runs before a call takes effect: throw to fail it, wait to hold it. */
export type StoreGate = (
  call: "put" | "get" | "delete",
  key: string,
) => Promise<void> | void;

export class MemoryMediaStore implements MediaStorage {
  readonly objects = new Map<string, Buffer>();
  /** Every call that took effect, in order. */
  readonly calls: string[] = [];
  gate: StoreGate = () => undefined;

  /** The gate that fails every call of this kind. */
  static failing(kind: "put" | "get" | "delete", after = 0): StoreGate {
    let seen = 0;
    return (call) => {
      if (call !== kind) return;
      seen += 1;
      if (seen > after) throw new MediaStorageError("server_error", 503);
    };
  }

  async put(key: string, bytes: Buffer): Promise<void> {
    await this.gate("put", key);
    this.calls.push(`put ${key}`);
    this.objects.set(key, Buffer.from(bytes));
  }

  async get(key: string) {
    await this.gate("get", key);
    this.calls.push(`get ${key}`);
    const bytes = this.objects.get(key);
    return bytes === undefined
      ? undefined
      : { body: Readable.from([bytes]), size: bytes.length };
  }

  async delete(key: string): Promise<void> {
    await this.gate("delete", key);
    this.calls.push(`delete ${key}`);
    this.objects.delete(key);
  }
}
