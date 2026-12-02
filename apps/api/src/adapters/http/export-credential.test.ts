// The export credential (story 9.6, criteria 1 and 2): the digest's parsing,
// the header rules on Node's raw header list, and the SHA-256 comparison.
// Every header row of the plan's matrix: exactly one `Authorization` header
// whose whole value is `Bearer <64 lowercase hex>`, nothing else.
import { createHash, randomBytes } from "node:crypto";
import * as crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DIGEST_BYTES,
  matches,
  parseDigest,
  presentedCredential,
} from "./export-credential.js";

vi.mock("node:crypto", { spy: true });

const CREDENTIAL = randomBytes(32).toString("hex");
const DIGEST_HEX = createHash("sha256").update(CREDENTIAL).digest("hex");
const DIGEST = Buffer.from(DIGEST_HEX, "hex");

afterEach(() => {
  vi.clearAllMocks();
});

describe("parseDigest", () => {
  it("accepts 64 lowercase hexadecimal characters as 32 bytes", () => {
    const digest = parseDigest(DIGEST_HEX);
    expect(digest).toBeInstanceOf(Buffer);
    expect(digest?.length).toBe(DIGEST_BYTES);
    expect(digest?.equals(DIGEST)).toBe(true);
  });

  it.each([
    ["upper case", DIGEST_HEX.toUpperCase()],
    ["one upper-case letter", `A${DIGEST_HEX.slice(1)}`],
    ["63 characters", DIGEST_HEX.slice(1)],
    ["65 characters", `${DIGEST_HEX}0`],
    ["a non-hex character", `${DIGEST_HEX.slice(1)}g`],
    ["surrounding whitespace", ` ${DIGEST_HEX}`],
    ["a trailing newline", `${DIGEST_HEX}\n`],
    ["base64", DIGEST.toString("base64")],
    ["empty", ""],
    ["not a string", 42],
    ["undefined", undefined],
  ])("refuses %s", (_name, value) => {
    expect(parseDigest(value)).toBeUndefined();
  });
});

describe("presentedCredential", () => {
  const valid = `Bearer ${CREDENTIAL}`;

  it("returns the credential of the only Authorization header", () => {
    expect(presentedCredential(["Authorization", valid])).toBe(CREDENTIAL);
    expect(
      presentedCredential([
        "Host",
        "x",
        "authorization",
        valid,
        "Accept",
        "*/*",
      ]),
    ).toBe(CREDENTIAL);
    // Header names are case-insensitive.
    expect(presentedCredential(["AUTHORIZATION", valid])).toBe(CREDENTIAL);
  });

  it.each([
    ["no header", []],
    ["only other headers", ["Host", "x"]],
    [
      "two headers, the valid one first",
      ["Authorization", valid, "authorization", "Bearer x"],
    ],
    [
      "two headers, the valid one last",
      ["authorization", "Bearer x", "Authorization", valid],
    ],
    [
      "two identical valid headers",
      ["Authorization", valid, "Authorization", valid],
    ],
    ["two headers, one empty", ["Authorization", valid, "Authorization", ""]],
  ])("refuses %s", (_name, raw) => {
    expect(presentedCredential(raw)).toBeUndefined();
  });

  it.each([
    ["an empty value", ""],
    ["the scheme only", "Bearer"],
    ["the scheme and a space", "Bearer "],
    ["the credential without a scheme", CREDENTIAL],
    ["another scheme", `Basic ${CREDENTIAL}`],
    ["a token scheme", `Token ${CREDENTIAL}`],
    ["lower-case scheme", `bearer ${CREDENTIAL}`],
    ["upper-case scheme", `BEARER ${CREDENTIAL}`],
    ["an inner double space", `Bearer  ${CREDENTIAL}`],
    ["an inner tab", `Bearer\t${CREDENTIAL}`],
    ["no space", `Bearer${CREDENTIAL}`],
    ["a leading space", ` ${valid}`],
    ["a trailing space", `${valid} `],
    ["a trailing tab", `${valid}\t`],
    ["a trailing newline", `${valid}\n`],
    ["upper-case hex", `Bearer ${CREDENTIAL.toUpperCase()}`],
    ["one upper-case hex letter", `Bearer A${CREDENTIAL.slice(1)}`],
    ["63 characters", `Bearer ${CREDENTIAL.slice(1)}`],
    ["65 characters", `Bearer ${CREDENTIAL}0`],
    ["a non-hex character", `Bearer ${CREDENTIAL.slice(1)}g`],
    ["base64", `Bearer ${Buffer.from(CREDENTIAL, "hex").toString("base64")}`],
    ["a comma list", `${valid}, ${valid}`],
    ["a comma list without space", `${valid},${valid}`],
    ["two credentials", `Bearer ${CREDENTIAL} ${CREDENTIAL}`],
    ["a scheme list", `Basic x, ${valid}`],
    ["a quoted credential", `Bearer "${CREDENTIAL}"`],
    ["a parameter", `Bearer ${CREDENTIAL};x=1`],
  ])("refuses %s", (_name, value) => {
    expect(presentedCredential(["Authorization", value])).toBeUndefined();
  });

  it("ignores the credential in a cookie, a query-like header or another header", () => {
    for (const raw of [
      ["Cookie", `authorization=${valid}`],
      ["Cookie", `export=${CREDENTIAL}`],
      ["X-Export-Credential", CREDENTIAL],
      ["Proxy-Authorization", valid],
      ["X-Authorization", valid],
      [":path", `/api/export?authorization=${encodeURIComponent(valid)}`],
    ]) {
      expect(presentedCredential(raw)).toBeUndefined();
    }
  });
});

describe("matches", () => {
  it("is true for the credential whose SHA-256 digest is configured", () => {
    expect(matches(CREDENTIAL, DIGEST)).toBe(true);
  });

  it("is false for any other credential", () => {
    expect(matches(randomBytes(32).toString("hex"), DIGEST)).toBe(false);
    // One character off.
    const last = CREDENTIAL.at(-1) === "0" ? "1" : "0";
    expect(matches(`${CREDENTIAL.slice(0, -1)}${last}`, DIGEST)).toBe(false);
    // The digest presented as if it were the credential.
    expect(matches(DIGEST_HEX, DIGEST)).toBe(false);
  });

  it("hashes the 64-character text, not the 32 bytes it encodes", () => {
    const ofBytes = createHash("sha256")
      .update(Buffer.from(CREDENTIAL, "hex"))
      .digest();
    expect(matches(CREDENTIAL, ofBytes)).toBe(false);
  });

  it("compares the two 32-byte digests with timingSafeEqual", () => {
    expect(matches(CREDENTIAL, DIGEST)).toBe(true);
    expect(crypto.timingSafeEqual).toHaveBeenCalledTimes(1);
    const [presented, configured] = vi.mocked(crypto.timingSafeEqual).mock
      .calls[0] as [Buffer, Buffer];
    expect(presented.length).toBe(DIGEST_BYTES);
    expect(configured.length).toBe(DIGEST_BYTES);
  });

  it("never matches a digest of another length", () => {
    expect(matches(CREDENTIAL, DIGEST.subarray(0, 31))).toBe(false);
    expect(matches(CREDENTIAL, Buffer.concat([DIGEST, Buffer.alloc(1)]))).toBe(
      false,
    );
    expect(crypto.timingSafeEqual).not.toHaveBeenCalled();
  });
});
