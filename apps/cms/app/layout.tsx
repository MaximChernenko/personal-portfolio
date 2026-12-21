import type { Metadata } from "next";
import { clsx } from "clsx";
import "@portfolio/public-ui/tokens.css";
import "@portfolio/public-ui/base.css";
import "./globals.css";
import { SkipLink } from "@portfolio/public-ui";
import { THEME_HEAD_SCRIPT, ThemeSync } from "@portfolio/public-ui/theme";
import { SessionProvider } from "@/lib/session";
import { UnsavedChangesProvider } from "@/lib/unsaved-guard";
import { displayFont, monoFont, textFont } from "./brand-fonts";

// The CMS document (story 8.1): English, the brand faces on <html>
// (tokens.css resolves its font stacks on :root), the skip link first, and
// the session context around every page. Each page is static; nothing in
// the exported HTML depends on the session. One title for every page and
// state (story 8.3, D8; the editor alone marks it while unsaved), and the
// unsaved-changes guard (story 8.3) inside the session. Dark or Light since
// story 17.1: the public site's own theme script, on every page, sign-in
// included; this origin remembers its own choice.
export const metadata: Metadata = { title: "Portfolio CMS" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={clsx(
        textFont.variable,
        displayFont.variable,
        monoFont.variable,
      )}
      suppressHydrationWarning
    >
      <head>
        <script
          // One constant string; the API hashes it for the CSP at load.
          dangerouslySetInnerHTML={{ __html: THEME_HEAD_SCRIPT }}
        />
      </head>
      <body>
        <ThemeSync />
        <SkipLink label="Skip to content" />
        <SessionProvider>
          <UnsavedChangesProvider>{children}</UnsavedChangesProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
