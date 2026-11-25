// Throwaway theme and locale head scripts (AD-17, AD-19 stand-ins). Each one
// records when it ran and whether <body> existed yet, so the CSP run can prove
// it executed before first paint. Kept as plain strings: the same source is
// inlined (HEAD_SCRIPTS=inline) or written to /v1-head/*.js (external).
export const themeScript =
  "(function(){var w=window.__v1Head||(window.__v1Head={});var t=null;" +
  "try{t=localStorage.getItem('v1-theme')}catch(e){}" +
  "if(t!=='light'&&t!=='dark'){t=window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}" +
  "document.documentElement.setAttribute('data-theme',t);" +
  "w.theme={ranAt:performance.now(),bodyWasNull:document.body===null,value:t}})();";

// Locale-less "/" only: redirect to /uk/ when a Ukrainian preference was stored.
export const localeScript =
  "(function(){var w=window.__v1Head||(window.__v1Head={});var r=false;" +
  "try{var p=location.pathname;if((p==='/'||p==='/index.html')&&localStorage.getItem('v1-locale')==='uk'){r=true;" +
  "location.replace('/uk/'+location.search+location.hash)}}catch(e){}" +
  "w.locale={ranAt:performance.now(),bodyWasNull:document.body===null,redirect:r}})();";
