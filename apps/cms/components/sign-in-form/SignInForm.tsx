"use client";

// The in-place, two-step sign-in (story 8.1; EXPERIENCE.md "Authentication
// surfaces", Owner Decisions D2 and D4). Step one: email and password. Step
// two: one code input, for the authenticator code or, after "Use a backup
// code", a backup code. The email is kept across steps and failures, and a
// hidden `username` field carries it into the code step so password managers
// pair the two. Paste works everywhere; the code is normalized and checked
// for format before anything is sent.
//
// Failures: one generic message that never says which factor failed (D4 a),
// with [Start again] on the code step; the throttled message from the actual
// `Retry-After` (D4 b), without any automatic retry; and a distinct message
// when the CMS cannot be reached. Messages are alerts.
import {
  signInResponseSchema,
  verifyResponseSchema,
} from "@portfolio/contracts";
import { MAIN_CONTENT_ID, ThemeSwitch } from "@portfolio/public-ui";
import { clsx } from "clsx";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import { EyeIcon, EyeOffIcon } from "@/components/icons/Icons";
import { apiRequest, type ApiResult } from "@/lib/api";
import { focusFor } from "@/lib/focus";
import {
  PRODUCT_NAME,
  THEME_SWITCH_NAME,
  UNREACHABLE_MESSAGE,
} from "@/lib/copy";
import {
  CODE_INPUT,
  isWellFormedCode,
  normalizeCode,
  type CodeKind,
} from "@/lib/otp-input";
import { throttledMessage } from "@/lib/retry-time";
import { useSession } from "@/lib/session";
import styles from "./SignInForm.module.scss";

/** EXPERIENCE.md copy (Owner Decision D4 a): the one failure message for any credential. */
export const SIGN_IN_FAILED =
  "Sign-in failed. Check your details and try again.";

/** Draft copy: an empty field at the password step. */
const EMAIL_REQUIRED = "Enter your email";
const PASSWORD_REQUIRED = "Enter your password";

type Step = "password" | "code";
type Field = "email" | "password" | "code";

interface Message {
  readonly text: string;
  /** Changes on every failure, so the same text is announced again. */
  readonly key: number;
}

/** The message a refused, throttled or failed request shows. */
function failureMessage(result: ApiResult<unknown>): string {
  switch (result.kind) {
    case "unauthenticated":
      return SIGN_IN_FAILED;
    case "rate_limited":
      return throttledMessage(result.retryAfter, new Date());
    default:
      return UNREACHABLE_MESSAGE;
  }
}

export interface SignInFormProps {
  /** Move focus to the heading on mount (after a sign-out or a 401). */
  readonly focusHeading: boolean;
}

export function SignInForm({ focusHeading }: SignInFormProps) {
  const { refresh } = useSession();
  const id = useId();
  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [kind, setKind] = useState<CodeKind>("totp");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  // The field the last attempt refused; its error is checked again as the
  // Owner types (the CMS's dynamic validation, lib/live-errors.ts).
  const [failedField, setFailedField] = useState<Field | null>(null);
  const busy = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  // The element to focus after the next render.
  const pendingFocus = useRef<RefObject<HTMLElement | null> | null>(null);

  useEffect(() => {
    if (focusHeading) focusFor(headingRef.current);
  }, [focusHeading]);

  useEffect(() => {
    const target = pendingFocus.current;
    pendingFocus.current = null;
    target?.current?.focus();
  });

  const fail = (text: string) =>
    setMessage((previous) => ({ text, key: (previous?.key ?? 0) + 1 }));

  const fieldFail = (field: Field, ref: RefObject<HTMLElement | null>) => {
    setFailedField(field);
    pendingFocus.current = ref;
  };

  /** A field's error with its current value, or none. */
  function check(field: Field): string | undefined {
    switch (field) {
      case "email":
        return email.trim() === "" ? EMAIL_REQUIRED : undefined;
      case "password":
        return password === "" ? PASSWORD_REQUIRED : undefined;
      case "code":
        return isWellFormedCode(kind, normalizeCode(kind, code))
          ? undefined
          : CODE_INPUT[kind].error;
    }
  }

  async function submitPassword() {
    if (check("email") !== undefined) return fieldFail("email", emailRef);
    if (check("password") !== undefined) {
      return fieldFail("password", passwordRef);
    }
    setFailedField(null);
    const result = await apiRequest({
      method: "POST",
      path: "/api/auth/sign-in/email",
      schema: signInResponseSchema,
      body: { email: email.trim(), password },
    });
    if (result.kind === "ok") {
      setMessage(null);
      setStep("code");
      setKind("totp");
      setCode("");
      pendingFocus.current = codeRef;
      return;
    }
    fail(failureMessage(result));
    if (result.kind === "unauthenticated") {
      setPassword("");
      pendingFocus.current = passwordRef;
    }
  }

  async function submitCode() {
    const normalized = normalizeCode(kind, code);
    if (!isWellFormedCode(kind, normalized)) {
      return fieldFail("code", codeRef);
    }
    setFailedField(null);
    setCode(normalized);
    const result = await apiRequest({
      method: "POST",
      path:
        kind === "totp"
          ? "/api/auth/two-factor/verify-totp"
          : "/api/auth/two-factor/verify-backup-code",
      schema: verifyResponseSchema,
      body: { code: normalized },
    });
    if (result.kind === "ok") {
      // Signed in: the page renders once get-session confirms the session.
      const session = await refresh(true);
      if (session === "signed-in") return;
      fail(session === "signed-out" ? SIGN_IN_FAILED : UNREACHABLE_MESSAGE);
      return;
    }
    fail(failureMessage(result));
    if (result.kind === "unauthenticated") {
      setCode("");
      pendingFocus.current = codeRef;
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // One request at a time; the button itself stays usable.
    if (busy.current) return;
    busy.current = true;
    try {
      await (step === "password" ? submitPassword() : submitCode());
    } finally {
      busy.current = false;
    }
  }

  function toggleKind() {
    setKind(kind === "totp" ? "backup" : "totp");
    setCode("");
    setFailedField(null);
    pendingFocus.current = codeRef;
  }

  function startAgain() {
    setStep("password");
    setKind("totp");
    setCode("");
    setPassword("");
    setFailedField(null);
    setMessage(null);
    pendingFocus.current = passwordRef;
  }

  const errorOf = (field: Field) =>
    failedField === field ? check(field) : undefined;
  const codeInput = CODE_INPUT[kind];

  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.top}>
          <p className={styles.product}>{PRODUCT_NAME}</p>
          <ThemeSwitch
            label={THEME_SWITCH_NAME}
            appearance="tile"
            className={styles.theme}
          />
        </div>
        <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>
          Sign in
        </h1>
        {message !== null && (
          <p key={message.key} role="alert" className={styles.alert}>
            {message.text}
          </p>
        )}
        <form className={styles.form} noValidate onSubmit={onSubmit}>
          {step === "password" ? (
            <>
              <TextField
                id={`${id}-email`}
                label="Email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={setEmail}
                error={errorOf("email")}
                inputRef={emailRef}
              />
              <TextField
                id={`${id}-password`}
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={setPassword}
                error={errorOf("password")}
                inputRef={passwordRef}
              />
              <div className={styles.actions}>
                <button type="submit" className={styles.primary}>
                  Sign in
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Pairs the code step with the saved password (username). */}
              <input
                type="email"
                name="username"
                autoComplete="username"
                value={email}
                readOnly
                hidden
              />
              <p className={styles.account}>
                Signing in as <span className={styles.email}>{email}</span>
              </p>
              <TextField
                id={`${id}-code`}
                label={codeInput.label}
                hint={codeInput.hint}
                type="text"
                autoComplete={codeInput.autoComplete}
                inputMode={codeInput.inputMode}
                value={code}
                onChange={setCode}
                error={errorOf("code")}
                inputRef={codeRef}
                mono
              />
              {/* Primary, then the secondary method switch; Start again is
                  the tertiary action under them. */}
              <div className={styles.actionGroup}>
                <div className={styles.actions}>
                  <button type="submit" className={styles.primary}>
                    Verify code
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={toggleKind}
                  >
                    {kind === "totp"
                      ? "Use a backup code"
                      : "Use an authenticator code"}
                  </button>
                </div>
                <button
                  type="button"
                  className={styles.tertiary}
                  onClick={startAgain}
                >
                  Start again
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </main>
  );
}

interface TextFieldProps {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly type: "email" | "password" | "text";
  readonly autoComplete: string;
  readonly inputMode?: "numeric" | "text";
  readonly value: string;
  onChange(value: string): void;
  readonly error?: string;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  /** The code input: metadata-like, in the mono face. */
  readonly mono?: boolean;
}

/** Draft copy: the password field's visibility toggle. */
export const PASSWORD_TOGGLE = {
  show: "Show password",
  hide: "Hide password",
} as const;

/** One field: label, hint, input, error (DESIGN.md Field). */
function TextField({
  id,
  label,
  hint,
  type,
  autoComplete,
  inputMode,
  value,
  onChange,
  error,
  inputRef,
  mono = false,
}: TextFieldProps) {
  // A password field can be shown as text (maintenance 2026-12-16): hidden
  // by default; the toggle sits inside the field on the right, never
  // submits, keeps the value and its own focus, and names the action it
  // will take. `name` and `autoComplete` stay those of a password field,
  // so autofill and password managers keep working.
  const [shown, setShown] = useState(false);
  const password = type === "password";
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {hint !== undefined && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      <div className={clsx(styles.control, error && styles.invalid)}>
        <input
          ref={inputRef}
          id={id}
          name={type === "text" ? "code" : type}
          type={password && shown ? "text" : type}
          autoComplete={autoComplete}
          inputMode={inputMode}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={clsx(styles.input, mono && styles.mono)}
        />
        {password && (
          <button
            type="button"
            className={styles.reveal}
            aria-label={shown ? PASSWORD_TOGGLE.hide : PASSWORD_TOGGLE.show}
            aria-controls={id}
            onClick={() => setShown((current) => !current)}
          >
            {shown ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </div>
      {error !== undefined && (
        <p id={errorId} className={styles.fieldError}>
          {error}
        </p>
      )}
    </div>
  );
}
