"use client";

// Profile Preview (story 13.1; AD-13, AD-24; EXPERIENCE.md Preview bar and
// UX-H8). The Profile's last saved Working Copy, fetched from the
// Owner-only, no-store API route and rendered client-side as the public
// Homepage renders it: the header, the Homepage and the footer, all from
// that Working Copy, contacts included (Owner, 2026-12-19), through the
// composition the static site uses (`@portfolio/public-ui/site`), under the
// CMS's Preview bar. It never shows unsaved editor content: the editor saves
// first ([Save and preview]).
//
// The Homepage's own links (the Language Switch, the header's identity)
// stay on this protected route; every other link goes to the live public
// site. A model that cannot be built shows only the failure message, never a
// partial page; focus moves to its heading.
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  HomePage,
  MAIN_CONTENT_ID,
  SiteFooter,
  SiteHeader,
} from "@portfolio/public-ui";
import {
  homePageProps,
  otherLocale,
  siteFooterProps,
  siteHeaderProps,
} from "@portfolio/public-ui/site";
import type { Locale } from "@portfolio/contracts";
import { PageLoading } from "@/components/delayed-loading/DelayedLoading";
import { PreviewBar, PreviewMessage } from "@/components/preview/PreviewPage";
import styles from "@/components/preview/Preview.module.scss";
import { clock } from "@/lib/conflict-flow";
import { PREVIEW_COPY, previewLocale } from "@/lib/preview";
import {
  fetchProfilePreview,
  PROFILE_EDITOR_PATH,
  PROFILE_PREVIEW_REASONS,
  profilePreviewOpensInNewTab,
  profilePreviewRouteHref,
  type ProfilePreviewLoad,
} from "@/lib/profile";
import { useSession } from "@/lib/session";

export function ProfilePreviewRoute() {
  const locale = previewLocale(useSearchParams().get("locale"));
  // A new Locale is a new Preview.
  return <ProfilePreview key={locale} locale={locale} />;
}

function ProfilePreview({ locale }: { readonly locale: Locale }) {
  const { signedOut } = useSession();
  const [load, setLoad] = useState<ProfilePreviewLoad>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchProfilePreview().then((next) => {
      if (!active) return;
      if (next === "expired") signedOut("expired");
      else setLoad(next);
    });
    return () => {
      active = false;
    };
  }, [attempt, signedOut]);

  const retry = () => {
    setLoad({ kind: "loading" });
    setAttempt((count) => count + 1);
  };
  const back = PROFILE_EDITOR_PATH;
  const backLabel = PREVIEW_COPY.backToEditor;

  if (load.kind === "loaded" && load.preview.result.status === "ready") {
    const { preview } = load;
    const { model } = preview.result as Extract<
      typeof preview.result,
      { status: "ready" }
    >;
    const routeHref = profilePreviewRouteHref(preview.publicOrigin);
    return (
      <>
        <PreviewBar
          status={PREVIEW_COPY.savedStatus(clock(preview.savedAt))}
          back={back}
          backLabel={backLabel}
        />
        <div lang={locale} className={styles.view} data-preview-view="">
          <SiteHeader
            {...siteHeaderProps(
              model,
              locale,
              { kind: "home", locale: otherLocale(locale) },
              routeHref,
              profilePreviewOpensInNewTab,
            )}
          />
          <HomePage {...homePageProps(model, locale)} />
          {/* The environment's CMS is this origin: the footer's Admin link. */}
          <SiteFooter
            {...siteFooterProps(model, locale, `${window.location.origin}/`)}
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
      ? PROFILE_PREVIEW_REASONS[load.preview.result.reason]
      : PROFILE_PREVIEW_REASONS.unreachable;
  return (
    <>
      <PreviewBar
        status={failed ? PREVIEW_COPY.failedStatus : PREVIEW_COPY.status}
        back={back}
        backLabel={backLabel}
      />
      <PreviewMessage
        key={attempt}
        heading={failed ? PREVIEW_COPY.failed(reason) : PREVIEW_COPY.nothing}
        onRetry={failed ? retry : undefined}
        back={back}
        backLabel={backLabel}
      />
    </>
  );
}
