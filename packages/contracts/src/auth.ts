import { z } from "zod";

/**
 * The Owner sign-in wire contract (story 7.1; AD-14). The API serves exactly
 * five auth endpoints under `/api/auth`; each request body is a strict object
 * (an unknown member such as `trustDevice`, `rememberMe`, `callbackURL` or
 * `disableSession` is a 422, never ignored) and each success body is a fixed
 * projection that carries no session token, user id, TOTP secret, otpauth URI,
 * backup code, IP address or user agent.
 */
export const AUTH_LIMITS = {
  /** RFC 5321's practical maximum for an address. */
  emailMaxLength: 254,
  /** Long enough for any passphrase a password manager generates. */
  passwordMaxLength: 256,
} as const;

/** `POST /api/auth/sign-in/email`: the first factor. */
export const signInRequestSchema = z.strictObject({
  email: z.string().min(1).max(AUTH_LIMITS.emailMaxLength),
  password: z.string().min(1).max(AUTH_LIMITS.passwordMaxLength),
});

export type SignInRequest = z.infer<typeof signInRequestSchema>;

/** `POST /api/auth/two-factor/verify-totp`: a 6-digit authenticator code. */
export const totpVerifyRequestSchema = z.strictObject({
  code: z.string().regex(/^[0-9]{6}$/),
});

export type TotpVerifyRequest = z.infer<typeof totpVerifyRequestSchema>;

/** `POST /api/auth/two-factor/verify-backup-code`: one `xxxxx-xxxxx` code. */
export const backupCodeVerifyRequestSchema = z.strictObject({
  code: z.string().regex(/^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/),
});

export type BackupCodeVerifyRequest = z.infer<
  typeof backupCodeVerifyRequestSchema
>;

/** Sign-in success: the password was right; a second factor must follow. */
export const signInResponseSchema = z.strictObject({
  twoFactorRequired: z.literal(true),
});

/** Second-factor success: a session cookie was set. */
export const verifyResponseSchema = z.strictObject({
  signedIn: z.literal(true),
});

/** `POST /api/auth/sign-out` success. */
export const signOutResponseSchema = z.strictObject({
  signedOut: z.literal(true),
});

/**
 * `GET /api/auth/get-session`: `null` without a valid session cookie, else
 * the session's expiry (RFC 3339) and the Owner's display name and email.
 */
export const sessionResponseSchema = z
  .strictObject({
    session: z.strictObject({ expiresAt: z.iso.datetime() }),
    user: z.strictObject({ name: z.string(), email: z.string() }),
  })
  .nullable();

export type SessionResponse = z.infer<typeof sessionResponseSchema>;
