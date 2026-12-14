// The second-factor code input (story 8.1): normalization and the format
// check before anything is sent. The formats are the contracts' request
// schemas, so the CMS never sends a code the API would refuse as malformed.
import {
  backupCodeVerifyRequestSchema,
  totpVerifyRequestSchema,
} from "@portfolio/contracts";

export type CodeKind = "totp" | "backup";

/** How each kind of code is entered: label, hint, format error, input hints. */
export const CODE_INPUT = {
  totp: {
    label: "Authenticator code",
    hint: "The 6-digit code from your authenticator app.",
    error: "Enter the 6-digit code",
    autoComplete: "one-time-code",
    inputMode: "numeric",
  },
  backup: {
    label: "Backup code",
    hint: "One of your backup codes, like abcde-fghij. Each works once.",
    error: "Enter a backup code like abcde-fghij",
    autoComplete: "off",
    inputMode: "text",
  },
} as const satisfies Record<
  CodeKind,
  {
    label: string;
    hint: string;
    error: string;
    autoComplete: string;
    inputMode: string;
  }
>;

/**
 * The code as it is sent: whitespace dropped (a pasted `123 456`, a trailing
 * newline), and a 10-character backup code given its hyphen.
 */
export function normalizeCode(kind: CodeKind, raw: string): string {
  const code = raw.replace(/\s+/g, "");
  if (kind === "backup" && /^[A-Za-z0-9]{10}$/.test(code)) {
    return `${code.slice(0, 5)}-${code.slice(5)}`;
  }
  return code;
}

/** Whether a normalized code has the format the API accepts. */
export function isWellFormedCode(kind: CodeKind, code: string): boolean {
  const schema =
    kind === "totp" ? totpVerifyRequestSchema : backupCodeVerifyRequestSchema;
  return schema.safeParse({ code }).success;
}
