// The L1 early locale redirect (AD-19, story 6.6), as SP-F3 tested it
// (evidence/sp-f3-head-scripts.md, without its instrumentation). One inline
// classic script in the <head> of the locale-less document only. It is the
// document's first inline script: Next emits its own tags (metas, font
// preload, stylesheets, async chunks, canonical, title) before it, the order
// SP-F3 tested. What it requires is to run before any <body> content is
// parsed, so `/` has no content to render before a redirect. It:
// - reads `localStorage.locale` inside try/catch; only `en` and `uk` are
//   valid, and an invalid or unavailable value means no redirect;
// - only on the locale-less `/` (or `/index.html`) with a stored `uk`, it
//   replaces the document with `/uk/`, keeping the query and the fragment, so
//   `/` leaves no history entry;
// - never writes, and never reads the browser language, `Accept-Language` or
//   a cookie. Explicit locale URLs carry no script, so they never redirect.
// A constant string with no interpolated value: the CSP hashes its exact text.

/** The `localStorage` key holding the visitor's explicit Locale choice. */
export const LOCALE_STORAGE_KEY = "locale";

export const LOCALE_HEAD_SCRIPT =
  "(function(){try{var s=null;" +
  "try{s=window.localStorage.getItem('locale')}catch(e){}" +
  "var l=s==='en'||s==='uk'?s:null,p=location.pathname;" +
  "if(l==='uk'&&(p==='/'||p==='/index.html')){location.replace('/uk/'+location.search+location.hash)}" +
  "}catch(e){}})();";
