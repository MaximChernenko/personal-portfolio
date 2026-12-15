import type { Metadata } from "next";
import { clsx } from "clsx";
import "@portfolio/public-ui/tokens.css";
import "@portfolio/public-ui/base.css";
import "./globals.css";
import { SkipLink } from "@portfolio/public-ui";
import { SessionProvider } from "@/lib/session";
import { UnsavedChangesProvider } from "@/lib/unsaved-guard";
import { displayFont, monoFont, textFont } from "./brand-fonts";

// The CMS document (story 8.1): English, Dark, the brand faces on <html>
// (tokens.css resolves its font stacks on :root), the skip link first, and
// the session context around every page. Each page is static; nothing in
// the exported HTML depends on the session. One title for every page and
// state (story 8.3, D8; the editor alone marks it while unsaved), and the
// unsaved-changes guard (story 8.3) inside the session.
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
    >
      <body>
        <SkipLink label="Skip to content" />
        <SessionProvider>
          <UnsavedChangesProvider>{children}</UnsavedChangesProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
