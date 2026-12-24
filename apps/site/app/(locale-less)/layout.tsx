// The root layout of the locale-less `/` (story 6.6, AD-19, Owner Decision
// 10). `/` is the English Homepage in place, with `/en/` as its canonical
// URL and no redirect, unless a valid stored `uk` preference replaces it with
// `/uk/` from <head>, before any <body> content is parsed
// (./locale-head-script). Only this document carries that script; any other
// locale-less path gets the root English 404.
import { LOCALE_HEAD_SCRIPT } from "@/app/locale-head-script";
import { SiteDocument } from "@/app/site-document";

export default function LocaleLessLayout({ children }: LayoutProps<"/">) {
  return (
    <SiteDocument
      locale="en"
      head={
        <script
          // eslint-disable-next-line react/no-danger -- the SP-F3 locale script must run inline in <head>, before any <body> content; it is one constant string, hashed by the CSP, with no interpolated value.
          dangerouslySetInnerHTML={{ __html: LOCALE_HEAD_SCRIPT }}
        />
      }
    >
      {children}
    </SiteDocument>
  );
}
