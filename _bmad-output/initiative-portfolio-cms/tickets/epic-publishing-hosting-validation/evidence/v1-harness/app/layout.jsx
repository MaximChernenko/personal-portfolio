import "./globals.css";
import { HydrationMarker } from "./hydration-marker";
import { localeScript, themeScript } from "../lib/head-scripts.mjs";
import { buildId, headScripts, release, siteOrigin } from "../lib/release.mjs";

export const metadata = {
  metadataBase: new URL(siteOrigin()),
  title: "V1 fixture",
  description: "Disposable V1 host-capability fixture",
};

// Single root layout: <html lang> stays "en" and each locale layout sets lang
// on its wrapper. Fixture simplification, not the product's AD-19 shape.
export default function RootLayout({ children }) {
  const external = headScripts() === "external";
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {external ? (
          <>
            <script id="v1-theme" src="/v1-head/theme.js" />
            <script id="v1-locale" src="/v1-head/locale.js" />
          </>
        ) : (
          <>
            <script id="v1-theme" dangerouslySetInnerHTML={{ __html: themeScript }} />
            <script id="v1-locale" dangerouslySetInnerHTML={{ __html: localeScript }} />
          </>
        )}
      </head>
      <body data-release={release()} data-build-id={buildId()}>
        <HydrationMarker />
        {children}
      </body>
    </html>
  );
}
