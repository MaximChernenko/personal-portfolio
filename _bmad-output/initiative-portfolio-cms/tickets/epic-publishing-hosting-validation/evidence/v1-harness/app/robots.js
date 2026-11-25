export const dynamic = "force-static";

// Staging fixture: nothing is indexable (noindex is also sent as a header).
export default function robots() {
  return { rules: { userAgent: "*", disallow: "/" } };
}
