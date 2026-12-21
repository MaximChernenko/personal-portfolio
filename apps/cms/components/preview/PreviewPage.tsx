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
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  AdrView,
  MAIN_CONTENT_ID,
  ProjectView,
  SiteFooter,
} from "@portfolio/public-ui";
import { siteFooterProps } from "@portfolio/public-ui/site";
import type { Locale } from "@portfolio/contracts";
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
  previewRouteHref,
  type PreviewLoad,
} from "@/lib/preview";
import { editorPath } from "@/lib/projects";
import { useSession } from "@/lib/session";
import styles from "./Preview.module.scss";

export function PreviewRoute() {
  const params = useSearchParams();
  const id = params.get("id");
  const locale = previewLocale(params.get("locale"));
  const adr = previewAdr(params.get("adr"));
  // A new id, Locale or ADR is a new Preview.
  return (
    <PreviewPage
      key={`${id}|${locale}|${adr}`}
      id={id}
      locale={locale}
      adr={adr}
    />
  );
}

interface PreviewPageProps {
  readonly id: string | null;
  readonly locale: Locale;
  /** One ADR's page (story 14.2), `null` for an address that names none. */
  readonly adr: number | null | undefined;
}

function PreviewPage({ id, locale, adr }: PreviewPageProps) {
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
    const view = {
      model,
      profile,
      locale,
      routeHref: previewRouteHref(id, model.slug, preview.publicOrigin),
      opensInNewTab: previewOpensInNewTab(model.slug),
    };
    return (
      <>
        <PreviewBar status={status} back={back} backLabel={backLabel} />
        <div lang={locale} className={styles.view} data-preview-view="">
          {typeof adr === "number" ? (
            <AdrView {...view} number={adr} />
          ) : (
            <ProjectView {...view} />
          )}
          {/* The environment's CMS is this origin: the footer's Admin link. */}
          <SiteFooter
            {...siteFooterProps(profile, locale, `${window.location.origin}/`)}
          />
        </div>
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

interface PreviewBarProps {
  readonly status: string;
  readonly back: string;
  readonly backLabel: string;
}

/** The Preview bar (also Profile Preview's, story 13.1). */
export function PreviewBar({ status, back, backLabel }: PreviewBarProps) {
  return (
    <section aria-label={PREVIEW_COPY.barLabel} className={styles.bar}>
      <p className={styles.status}>{status}</p>
      <Link href={back} className={styles.back}>
        {backLabel}
      </Link>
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
