// The pre-paint theme script (AD-17, story 17.1), as SP-F3 tested its order
// (evidence/sp-f3-head-scripts.md). One inline classic script in the <head>
// of every document of both apps, so the page's first paint already has its
// theme. It:
// - reads `localStorage.theme` inside try/catch; only `light` and `dark` are
//   valid, and an invalid or unavailable value means the system preference;
// - sets `data-theme` on <html>, which tokens.css maps to the theme's roles;
// - never writes.
// Without JavaScript nothing sets `data-theme`, so tokens.css follows
// `prefers-color-scheme` and the Theme switch stays hidden.
// A constant string with no interpolated value: the CSP hashes its exact text.

/** The `localStorage` key holding an explicit theme choice, per origin. */
export const THEME_STORAGE_KEY = "theme";

export const THEME_HEAD_SCRIPT =
  "(function(){var t=null;" +
  "try{t=window.localStorage.getItem('theme')}catch(e){}" +
  "if(t!=='light'&&t!=='dark'){t='dark';" +
  "try{if(window.matchMedia('(prefers-color-scheme: light)').matches){t='light'}}catch(e){}}" +
  "document.documentElement.setAttribute('data-theme',t)})();";
