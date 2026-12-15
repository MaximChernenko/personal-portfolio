/*
 * The API's request body limit (story 8.3). Fastify's default, set
 * explicitly on the server so clients can check against the same number
 * before they send. The auth routes keep their own smaller limit.
 */

/** Bytes of the UTF-8 request body the API accepts on content routes. */
export const REQUEST_BODY_LIMIT_BYTES = 1_048_576;

/**
 * The UTF-8 byte length of `body` as a JSON request body, exactly as
 * `fetch(…, { body: JSON.stringify(body) })` sends it. `JSON.stringify`
 * escapes lone surrogates, so the string it returns is well-formed.
 */
export function jsonBodyBytes(body: unknown): number {
  const json = JSON.stringify(body) ?? "";
  let bytes = 0;
  for (const character of json) {
    const codePoint = character.codePointAt(0)!;
    bytes +=
      codePoint < 0x80
        ? 1
        : codePoint < 0x800
          ? 2
          : codePoint < 0x10000
            ? 3
            : 4;
  }
  return bytes;
}
