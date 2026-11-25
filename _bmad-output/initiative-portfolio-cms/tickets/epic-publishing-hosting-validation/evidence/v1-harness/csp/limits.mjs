// Documented host limits relevant to CSP header delivery (DOC, read 2026-11-24).
// Only VERIFIED rows from a real deployment can pass a V1 requirement.
export const READ_DATE = "2026-11-24";

export const hostLimits = {
  "cloudflare-pages": {
    maxHeaderRules: 100,
    maxHeaderLineChars: 2000,
    merge: "all matching rules apply; a header applied twice is joined with a comma",
    sources: [
      "https://developers.cloudflare.com/pages/configuration/headers/",
      "https://developers.cloudflare.com/pages/platform/limits/",
    ],
  },
  netlify: {
    maxHeaderRules: null,
    maxHeaderLineChars: null,
    merge:
      "not documented for several matching rules; repeated names within a rule are concatenated into one header",
    sources: ["https://docs.netlify.com/manage/routing/headers/"],
  },
};
