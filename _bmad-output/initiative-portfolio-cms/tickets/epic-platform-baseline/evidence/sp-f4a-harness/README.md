# SP-F4a harness (disposable)

Spike code for [`../sp-f4a-rich-text.md`](../sp-f4a-rich-text.md). It is not product code, not part of the pnpm workspace and not run by `pnpm test` or `pnpm test:e2e`. Story 1.6 and SP-F4 may re-run it; nothing should import from it.

Re-run from the repository root (Node per `.nvmrc`):

```sh
cd _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/evidence/sp-f4a-harness
pnpm install --ignore-workspace   # Tiptap 3.33.1 + zod 4.6.7 here only; lockfile is gitignored
cd -
pnpm exec playwright test -c _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/evidence/sp-f4a-harness/playwright.config.ts
```

The run rewrites `results.json`. `@tiptap/pm` 3.33.1 depends on caret ranges (for example `prosemirror-model ^1.25.12`), and the lockfile is not committed, so a re-run may resolve newer ProseMirror versions. Compare the `versions` block in `results.json` before comparing results. Soft expectations that fail are findings, not harness errors. `@playwright/test` and `vite` come from the root `node_modules`.

For a manual paste check, start Vite in this folder (`node ../../../../../../node_modules/vite/bin/vite.js`), paste into the box and read the live JSON and the candidate-schema result under it.

Files: `candidate.ts` (Zod candidate and both converters), `samples.ts` (samples, negatives, paste fixtures), `index.html` + `page.ts` (the editor page), `spike.spec.ts` (the run).
