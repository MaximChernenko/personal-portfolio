"use client";

// The header's Contact disclosure (story 13.2, D6; DESIGN.md and
// EXPERIENCE.md Contact disclosure): the first client leaf of public-ui. It
// takes strings and hrefs only and imports React, clsx, its styles and the
// ExternalLink markup, never contracts or zod (`check:bundle`).
//
// The server and the first client render are the no-JavaScript form, a link
// to the footer's contact group (`#contact`), so hydration markup matches
// and scripts stay optional. Once hydrated, the link becomes a button with
// `aria-expanded` and the panel follows it in DOM order: non-modal, it
// closes on Escape, when focus leaves the trigger and panel, or on a click
// outside them; focus returns to the trigger only when it was inside the
// panel (Close, Escape). Opening keeps focus on the trigger. A change of the
// header's layout closes it too (the compact bar, story 17.2). Closed, it is
// `inert` at once while its last frames fade (motion.scss).
import {
  type FocusEvent,
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { clsx } from "clsx";
import { ExternalLink } from "#components/external-link";
import { useHeaderDisclosure } from "#components/header-layout";
import styles from "./ContactDisclosure.module.scss";

export interface ContactDisclosureRow {
  /** The channel's key, e.g. "Email" (localized by the app). */
  key: string;
  /** `mailto:` or `https:` destination. */
  href: string;
  /** Visible link text, e.g. the address or `github.com/…`. */
  text: string;
}

export interface ContactDisclosureProps {
  /** The trigger's label, e.g. "Contact". */
  label: string;
  /** The no-JavaScript destination: the footer's contact group. */
  fallbackHref: string;
  /** The panel's id, fixed, so the site and CMS Preview render one markup. */
  panelId: string;
  /** The Owner's name and professional title, as text (FR-2). */
  name: string;
  professionalTitle: string;
  /** Their language when it differs from the page's (an English Fallback). */
  lang?: string;
  /** Only the channels the Owner supplied; never empty. */
  rows: readonly ContactDisclosureRow[];
  /** The hidden note of an `https:` link, e.g. "(opens in a new tab)". */
  newTab: string;
  /** The control that closes the panel, e.g. "Close". */
  closeLabel: string;
}

const noSubscription = () => () => undefined;

// Lets a narrow panel wrap an email address before its "@" instead of
// mid-domain (as the Contact plate); overflow-wrap stays the last resort.
function breakBeforeAt(text: string) {
  return text.split(/(?=@)/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/** `false` on the server and while hydrating, `true` once hydrated. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

export function ContactDisclosure({
  label,
  fallbackHref,
  panelId,
  name,
  professionalTitle,
  lang,
  rows,
  newTab,
  closeLabel,
}: ContactDisclosureProps) {
  const hydrated = useHydrated();
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { open, setOpen, moves } = useHeaderDisclosure(panel, trigger);
  // Whether the no-JavaScript link had focus when the button replaced it: a
  // keyboard user who reached Contact before hydration keeps their place.
  const linkHadFocus = useRef(false);
  const fallbackLink = useCallback((node: HTMLAnchorElement | null) => {
    if (node === null) return undefined;
    return () => {
      linkHadFocus.current = document.activeElement === node;
    };
  }, []);

  useLayoutEffect(() => {
    if (hydrated && linkHadFocus.current) {
      linkHadFocus.current = false;
      trigger.current?.focus();
    }
  }, [hydrated]);

  const close = useCallback(
    (returnFocus: boolean) => {
      setOpen(false);
      if (returnFocus) trigger.current?.focus();
    },
    [setOpen],
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const active = document.activeElement;
      close(active !== null && panel.current?.contains(active) === true);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        root.current?.contains(event.target) !== true
      ) {
        close(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, close]);

  // Focus moving to anything outside the trigger and panel closes it; focus
  // leaving the document (no related target) does not.
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (open && next instanceof Node && !event.currentTarget.contains(next)) {
      close(false);
    }
  };

  const triggerContent = (
    <>
      {label}
      <span className={styles.chevron} aria-hidden="true" />
    </>
  );

  if (!hydrated) {
    return (
      <div className={styles.disclosure}>
        <a ref={fallbackLink} className={styles.trigger} href={fallbackHref}>
          {triggerContent}
        </a>
      </div>
    );
  }

  return (
    <div ref={root} className={styles.disclosure} onBlur={onBlur}>
      <button
        ref={trigger}
        type="button"
        className={clsx(styles.trigger, open && styles.expanded)}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        {triggerContent}
      </button>
      <div className={styles.window}>
        <div
          ref={panel}
          id={panelId}
          className={clsx(styles.panel, moves && styles.moves)}
          hidden={!open}
          inert={!open}
        >
          <div className={styles.identity}>
            <p className={styles.name} lang={lang}>
              {name}
            </p>
            <p className={styles.title} lang={lang}>
              {professionalTitle}
            </p>
          </div>
          <dl className={styles.rows}>
            {rows.map((row) => (
              <div key={row.href} className={styles.row}>
                <dt className={styles.key}>{row.key}</dt>
                <dd className={styles.value}>
                  <ExternalLink
                    className={styles.link}
                    href={row.href}
                    newTab={newTab}
                  >
                    {breakBeforeAt(row.text)}
                  </ExternalLink>
                </dd>
              </div>
            ))}
          </dl>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.close}
              onClick={() => close(true)}
            >
              {closeLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
