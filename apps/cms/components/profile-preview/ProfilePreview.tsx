"use client";

// Profile Preview (story 13.1; AD-13, AD-24; EXPERIENCE.md Preview bar and
// UX-H8). The Profile's last saved Working Copy, fetched from the
// Owner-only, no-store API route and rendered client-side as the public
// site renders it: the header, then the Homepage (`?view=home`, the
// default) or the Profile page (`?view=profile`, story 13.2, R29), and the
// footer, all from that Working Copy, contacts included (Owner,
// 2026-12-19), through the composition the static site uses
// (`@portfolio/public-ui/site`), under the CMS's Preview bar. It never
// shows unsaved editor content: the editor saves first ([Save and
// preview]).
//
// The Profile's own pages (the Language Switch, the header's identity and
// Profile cell, "Full profile →") stay on this protected route; every other
// link goes to the live public site, and the CV to the Owner-only file (story
// 20.3). A model that cannot be built shows
// only the failure message, never a partial page; focus moves to its
// heading.
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ownerCvPath } from "@portfolio/contracts";
import {
  HomePage,
  MAIN_CONTENT_ID,
  ProfilePage,
  SiteFooter,
  SiteHeader,
} from "@portfolio/public-ui";
import {
  currentMonth,
  homePageProps,
  otherLocale,
  profilePageProps,
  siteFooterProps,
  siteHeaderProps,
} from "@portfolio/public-ui/site";
import { PageLoading } from "@/components/delayed-loading/DelayedLoading";
import {
  PreviewBar,
  PreviewedPage,
  PreviewMessage,
  showPreview,
} from "@/components/preview/PreviewPage";
import styles from "@/components/preview/Preview.module.scss";
import { clock } from "@/lib/conflict-flow";
import {
  PREVIEW_COPY,
  previewLocale,
  previewMediaHref,
  previewTheme,
  type PreviewView,
} from "@/lib/preview";
import {
  fetchProfilePreview,
  PROFILE_EDITOR_PATH,
  PROFILE_PREVIEW_REASONS,
  profilePreviewOpensInNewTab,
  profilePreviewPath,
  profilePreviewRouteHref,
  profilePreviewView,
  type ProfilePreviewLoad,
  type ProfilePreviewView,
} from "@/lib/profile";
import { useSession } from "@/lib/session";

export function ProfilePreviewRoute() {
  const params = useSearchParams();
  // The model holds both Locales and both pages: one Preview for all.
  return (
    <ProfilePreview
      shown={{
        locale: previewLocale(params.get("locale")),
        theme: previewTheme(params.get("theme")),
      }}
      view={profilePreviewView(params.get("view"))}
    />
  );
}

function ProfilePreview({
  shown,
  view,
}: {
  /** The Locale and theme, as in Project Preview (story 17.1). */
  readonly shown: PreviewView;
  readonly view: ProfilePreviewView;
}) {
  const { locale, theme } = shown;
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
  const show = (next: PreviewView) =>
    showPreview(profilePreviewPath(next.locale, view, next.theme));
  const options = { view: shown, onChange: show };

  if (load.kind === "loaded" && load.preview.result.status === "ready") {
    const { preview } = load;
    const { model, featured } = preview.result as Extract<
      typeof preview.result,
      { status: "ready" }
    >;
    const routeHref = profilePreviewRouteHref(preview.publicOrigin, theme);
    return (
      <>
        <PreviewBar
          status={PREVIEW_COPY.savedStatus(clock(preview.savedAt))}
          back={back}
          backLabel={backLabel}
          options={options}
        />
        <PreviewedPage {...options}>
          <SiteHeader
            {...siteHeaderProps(
              model,
              locale,
              { kind: view, locale: otherLocale(locale) },
              routeHref,
              profilePreviewOpensInNewTab,
            )}
          />
          {view === "home" ? (
            <HomePage
              {...homePageProps(
                model,
                featured,
                locale,
                routeHref,
                currentMonth(),
                profilePreviewOpensInNewTab,
                ownerCvPath,
              )}
            />
          ) : (
            <ProfilePage
              {...profilePageProps(
                model,
                locale,
                routeHref,
                previewMediaHref,
                profilePreviewOpensInNewTab,
                ownerCvPath,
              )}
            />
          )}
          {/* The environment's CMS is this origin: the footer's Admin link. */}
          <SiteFooter
            {...siteFooterProps(
              model,
              locale,
              `${window.location.origin}/`,
              routeHref,
              profilePreviewOpensInNewTab,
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
