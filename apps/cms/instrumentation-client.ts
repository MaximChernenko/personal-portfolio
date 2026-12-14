// Runs before the CMS's own client code (Next.js client instrumentation,
// story 8.1): turns Zod's JIT off before any contracts schema is built, so
// validation never probes `eval` under the CMS's CSP (no 'unsafe-eval').
import "@portfolio/contracts/jitless";
