"use client";

// Project Preview (story 8.8; AD-13, AD-24; EXPERIENCE.md Preview bar and
// UX-H8). The last saved Working Copy, fetched from the Owner-only, no-store
// API route and rendered client-side through the public composition the
// static site renders (`ProjectView` and the footer from
// `@portfolio/public-ui/site`), under the CMS's Preview bar. The header and
// footer show the live Profile the API sends with it (story 13.1), never
// the Profile's unpublished Working Copy. It never shows
// unsaved editor content: the editor saves first ([Save and preview]).
//
// The previewed item's own links (the Language Switch, its ADRs' pages under
// `?adr=`, story 14.2, and the way back from them) stay on this protected
// route; every other link goes to the live public site. A model
// that cannot be built shows only the failure message, never a partial page;
// focus moves to its heading. The document title stays "Portfolio CMS"
// (story 8.3 D8, kept by 8.8 D3).
//
// The previewed theme (story 17.1) is the `theme` parameter, Dark without
// one. An editor opens Preview in the CMS's theme at that moment (story
// 14.2); from there it changes on its own, set by the bar or by the previewed header's own Theme switch. It
// applies to the previewed page only; the CMS's own theme, which loading and
// failure messages follow, is never read or written here.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import {
  AdrView,
  MAIN_CONTENT_ID,
  ProjectView,
  SiteFooter,
} from "@portfolio/public-ui";
import { siteFooterProps } from "@portfolio/public-ui/site";
import { ThemeProvider } from "@portfolio/public-ui/theme";
import { PageLoading } from "@/components/delayed-loading/DelayedLoading";
import { clock } from "@/lib/conflict-flow";
import { focusFor } from "@/lib/focus";
import {
  fetchPreview,
  PREVIEW_COPY,
  PREVIEW_REASONS,
  previewAdr,
  previewLocale,
  previewOpensInNewTab,
  previewPath,
  previewMediaHref,
  previewRouteHref,
  previewTheme,
  type PreviewLoad,
  type PreviewView,
} from "@/lib/preview";
import { editorPath } from "@/lib/projects";
import { useSession } from "@/lib/session";
import { useMediaQuery } from "@/lib/use-media-query";
import { PreviewOptions, type PreviewOptionsProps } from "./PreviewOptions";
import styles from "./Preview.module.scss";

export function PreviewRoute() {
  const params = useSearchParams();
  const id = params.get("id");
  const view: PreviewView = {
    locale: previewLocale(params.get("locale")),
    theme: previewTheme(params.get("theme")),
  };
  // A new id is a new Preview; the model holds both Locales and every ADR.
  return (
    <PreviewPage
      key={id}
      id={id}
      view={view}
      adr={previewAdr(params.get("adr"))}
    />
  );
}

interface PreviewPageProps {
  readonly id: string | null;
  readonly view: PreviewView;
  /** One ADR's page (story 14.2), `null` for an address that names none. */
  readonly adr: number | null | undefined;
}

/** Changes the address in place: no navigation, no new request. */
export function showPreview(path: string): void {
  window.history.replaceState(null, "", path);
}

function PreviewPage({ id, view, adr }: PreviewPageProps) {
  const { locale, theme } = view;
  const { signedOut } = useSession();
  const [load, setLoad] = useState<PreviewLoad>(
    id === null ? { kind: "not_found" } : { kind: "loading" },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (id === null) return;
    let active = true;
    void fetchPreview(id).then((next) => {
      if (!active) return;
      if (next === "expired") signedOut("expired");
      else setLoad(next);
    });
    return () => {
      active = false;
    };
  }, [id, attempt, signedOut]);

  const retry = () => {
    setLoad({ kind: "loading" });
    setAttempt((count) => count + 1);
  };

  const back = id === null ? "/projects/" : editorPath(id);
  const backLabel =
    id === null ? PREVIEW_COPY.backToProjects : PREVIEW_COPY.backToEditor;
  const show = (next: PreviewView) => {
    // The same page, an ADR's too, in the new view.
    if (id !== null) {
      showPreview(previewPath({ id, adr: adr ?? undefined, ...next }));
    }
  };
  const options = { view, onChange: show };

  if (load.kind === "loaded" && load.preview.result.status === "ready" && id) {
    const { preview } = load;
    const { model, profile } = preview.result as Extract<
      typeof preview.result,
      { status: "ready" }
    >;
    const status = PREVIEW_COPY.savedStatus(clock(preview.savedAt));
    if (
      adr !== undefined &&
      !model.locales[locale].adrs.some(({ number }) => number === adr)
    ) {
      return (
        <>
          <PreviewBar status={status} back={back} backLabel={backLabel} />
          <PreviewMessage
            heading={PREVIEW_COPY.adrNotFound}
            back={back}
            backLabel={backLabel}
          />
        </>
      );
    }
    const composition = {
      model,
      profile,
      locale,
      routeHref: previewRouteHref(id, model.slug, preview.publicOrigin, theme),
      mediaHref: previewMediaHref,
      opensInNewTab: previewOpensInNewTab(model.slug),
    };
    return (
      <>
        <PreviewBar
          status={status}
          back={back}
          backLabel={backLabel}
          options={options}
        />
        <PreviewedPage {...options}>
          {typeof adr === "number" ? (
            <AdrView {...composition} number={adr} />
          ) : (
            <ProjectView {...composition} siteOrigin={preview.publicOrigin} />
          )}
          {/* The environment's CMS is this origin: the footer's Admin link. */}
          <SiteFooter
            {...siteFooterProps(
              profile,
              locale,
              `${window.location.origin}/`,
              composition.routeHref,
              composition.opensInNewTab,
            )}
          />
        </PreviewedPage>
      </>
    );
  }

  if (load.kind === "loading") {
    return (
      <>
        <PreviewBar
          status={PREVIEW_COPY.status}
          back={back}
          backLabel={backLabel}
          options={options}
        />
        <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.message}>
          <PageLoading label={PREVIEW_COPY.loading} />
        </main>
      </>
    );
  }

  const failed = load.kind === "loaded" || load.kind === "failed";
  const reason =
    load.kind === "loaded" && load.preview.result.status === "unavailable"
      ? PREVIEW_REASONS[load.preview.result.reason]
      : PREVIEW_REASONS.unreachable;
  return (
    <>
      <PreviewBar
        status={failed ? PREVIEW_COPY.failedStatus : PREVIEW_COPY.status}
        back={back}
        backLabel={backLabel}
      />
      <PreviewMessage
        key={attempt}
        heading={
          failed
            ? PREVIEW_COPY.failed(reason)
            : load.kind === "nothing"
              ? PREVIEW_COPY.nothing
              : PREVIEW_COPY.notFoundHeading
        }
        onRetry={failed ? retry : undefined}
        back={back}
        backLabel={backLabel}
      />
    </>
  );
}

interface PreviewedPageProps extends PreviewOptionsProps {
  readonly children: ReactNode;
}

/** The previewed page, in its own Locale and theme (both Previews). */
export function PreviewedPage({
  view,
  onChange,
  children,
}: PreviewedPageProps) {
  return (
    <ThemeProvider
      theme={view.theme}
      setTheme={(theme) => onChange({ ...view, theme })}
    >
      <div
        lang={view.locale}
        data-theme={view.theme}
        className={styles.view}
        data-preview-view=""
      >
        {children}
      </div>
    </ThemeProvider>
  );
}

/** Where the bar's options fit beside its status: `bp-medium` (tokens). */
const WIDE_QUERY = "(min-width: 720px)";

interface PreviewBarProps {
  readonly status: string;
  readonly back: string;
  readonly backLabel: string;
  /** Theme and Language; absent where no page can be shown. */
  readonly options?: PreviewOptionsProps;
}

/**
 * The Preview bar (also Profile Preview's, story 13.1), always Dark. From
 * bp-medium: the status, the options, then the way back. Below it: the
 * status, a row with the way back and [View options], and under them the
 * options that button shows. They are in the flow and cover nothing, so only
 * the button and Escape close them.
 */
export function PreviewBar({
  status,
  back,
  backLabel,
  options,
}: PreviewBarProps) {
  const wide = useMediaQuery(WIDE_QUERY);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const disclosed = open && !wide;

  useEffect(() => {
    if (!disclosed) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const inside = panel.current?.contains(document.activeElement) === true;
      setOpen(false);
      if (inside) trigger.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [disclosed]);

  const backLink = (
    <Link href={back} className={styles.back}>
      {backLabel}
    </Link>
  );
  return (
    <section
      aria-label={PREVIEW_COPY.barLabel}
      className={styles.bar}
      data-theme="dark"
    >
      <p className={styles.status}>{status}</p>
      {options === undefined ? (
        backLink
      ) : wide ? (
        <>
          <PreviewOptions {...options} />
          {backLink}
        </>
      ) : (
        <>
          <div className={styles.controls}>
            {backLink}
            <button
              ref={trigger}
              type="button"
              className={styles.option}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen((value) => !value)}
            >
              {PREVIEW_COPY.viewOptions}
            </button>
          </div>
          <div
            ref={panel}
            id={panelId}
            className={styles.options}
            hidden={!open}
          >
            <PreviewOptions {...options} />
          </div>
        </>
      )}
    </section>
  );
}

interface PreviewMessageProps {
  /** The whole message (EXPERIENCE.md's sentence), as the page's heading. */
  readonly heading: string;
  readonly onRetry?: () => void;
  readonly back: string;
  readonly backLabel: string;
}

/** A Preview that shows no page: focus moves to its heading (UX-H8). */
export function PreviewMessage({
  heading,
  onRetry,
  back,
  backLabel,
}: PreviewMessageProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    focusFor(ref.current);
  }, []);
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.message}>
      <h1 ref={ref} tabIndex={-1} className={styles.heading}>
        {heading}
      </h1>
      <div className={styles.actions}>
        {onRetry !== undefined && (
          <button type="button" className={styles.secondary} onClick={onRetry}>
            {PREVIEW_COPY.tryAgain}
          </button>
        )}
        <Link href={back} className={styles.secondary}>
          {backLabel}
        </Link>
      </div>
    </main>
  );
}
