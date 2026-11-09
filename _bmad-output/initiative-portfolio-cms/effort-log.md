# Effort log: Portfolio CMS

One row per completed story or spike when the Owner reports hours (optional; definition-of-done.md item 10). A missing row never blocks `done`, and hours are never invented. Hours are honest estimates to the nearest 0.5 h, tracked while working; exact timekeeping is not required. This log feeds the reforecasts in `implementation-plan-estimate.md` §8.

## Columns

| Column | Meaning |
|---|---|
| Ticket | `<epic>.<entry>` (e.g. `5.3`, `2.1`) |
| Planned | The planning range from the estimate (for spikes, the timebox cap) |
| Owner active | Hours of Owner work without the AI driving: design, reading code, manual setup, provider consoles, decisions |
| AI-assisted | Owner hours spent steering Claude Code: prompting, iterating, reviewing and correcting generated changes |
| Learning and review | Teach-back notes, walkthroughs, reading docs to understand a concept, independent review passes |
| Unexpected | Debugging or infrastructure work no criterion anticipated (record what it was in Notes) |
| Total | Owner active + AI-assisted + Learning and review + Unexpected |
| External wait | Calendar days blocked on something outside the Owner's control (provider verification, a decision, a long CI run); **not** added to Total |
| Notes | What drove a large variance; for spikes, the verdict (pass, fail or inconclusive) |

## Log

| Date | Ticket | Planned | Owner active | AI-assisted | Learning and review | Unexpected | Total | External wait | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 2026-11-09 | 1.1 | — (no per-story estimate; epic 1: 33–60 h) | 0.1 | 0.5 | 0.1 | 0 | 0.7 | 0 days | Owner-reported hours, recorded as given (finer than the 0.5 h rounding). Starter run by the Owner; quick review: 3 patches, 0 deferred. |
