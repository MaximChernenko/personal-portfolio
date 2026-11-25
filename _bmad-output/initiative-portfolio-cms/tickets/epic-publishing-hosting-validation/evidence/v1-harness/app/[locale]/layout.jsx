import { LOCALES } from "../../lib/release.mjs";

export const dynamicParams = false;

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleLayout({ children, params }) {
  const { locale } = await params;
  return <div lang={locale}>{children}</div>;
}
