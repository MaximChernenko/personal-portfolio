import { z } from "zod";

/*
 * No run-time code generation (story 8.1). The contracts validate responses
 * in the CMS, whose CSP allows no 'unsafe-eval' (AD-17). Zod's JIT object
 * parser probes `new Function` when the first object schema is built, and a
 * strict CSP reports even that caught probe as a violation. `jitless` skips
 * the probe and the JIT; parsing results are the same. It must run before
 * any schema is built, so the CMS imports it as `@portfolio/contracts/jitless`
 * from its client instrumentation, before the app's code (apps/cms/
 * instrumentation-client.ts). It is not part of the main entry: a side-effect
 * import there breaks Turbopack's analyzer on apps/site (`pnpm check:bundle`,
 * Next 16.4.5), and the public site never validates in the browser.
 */
z.config({ jitless: true });
