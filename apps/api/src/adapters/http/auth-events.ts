// Structured auth events (story 7.4; AD-14, AD-22). One named JSON log line
// per outcome of the sign-in, verification and sign-out routes, through the
// request's logger, so each line also carries the request id (`reqId`) and
// passes the logging contract (logging.ts). The fields are fixed and carry no
// value from the request: no email, password, code, cookie, token, user id
// or IP.
//
//   event    auth.sign_in.password | auth.sign_in.second_factor | auth.sign_out
//            | auth.backup_code.used
//   outcome  success | refused | throttled | locked
//   method   totp | backup_code (second factor only)
//
// A successful backup-code verification logs its `auth.sign_in.second_factor`
// success and, as its own event, `auth.backup_code.used`.
import type { FastifyBaseLogger } from "fastify";

export const AUTH_EVENTS = [
  "auth.sign_in.password",
  "auth.sign_in.second_factor",
  "auth.sign_out",
  "auth.backup_code.used",
] as const;
export type AuthEvent = (typeof AUTH_EVENTS)[number];

export const AUTH_OUTCOMES = [
  "success",
  "refused",
  "throttled",
  "locked",
] as const;
export type AuthOutcome = (typeof AUTH_OUTCOMES)[number];

export type SecondFactorMethod = "totp" | "backup_code";

export interface AuthEventFields {
  readonly event: AuthEvent;
  readonly outcome: AuthOutcome;
  readonly method?: SecondFactorMethod;
}

/** The fields of one event line, in a fixed order; `method` only when given. */
export function authEventFields(
  event: AuthEvent,
  outcome: AuthOutcome,
  method?: SecondFactorMethod,
): AuthEventFields {
  return method === undefined ? { event, outcome } : { event, outcome, method };
}

/** The outcome a response status stands for; 429s are told apart by the caller. */
export function outcomeOfStatus(
  status: number,
  throttle?: "throttled" | "locked",
): AuthOutcome {
  if (status >= 200 && status < 300) return "success";
  if (status === 429) return throttle ?? "throttled";
  return "refused";
}

/** Logs one event line at `info`, with the event name as its message. */
export function logAuthEvent(
  log: FastifyBaseLogger,
  event: AuthEvent,
  outcome: AuthOutcome,
  method?: SecondFactorMethod,
): void {
  log.info(authEventFields(event, outcome, method), event);
}
