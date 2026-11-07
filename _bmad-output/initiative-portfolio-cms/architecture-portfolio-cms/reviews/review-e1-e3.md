# Review: E1–E3 clarifications in the Portfolio CMS architecture spine

- **Reviewed file:** `architecture-portfolio-cms.md`, 829 lines, `updated: 2026-11-07`. The last four `.memlog.md` entries (E1, E2 and E3 approvals, plus the "E1-E3 closed" event) were used as the record of what the Owner asked for.
- **Scope:** AD-4, AD-5, AD-10, AD-11, AD-12, AD-15, AD-20, AD-22, AD-24, Conventions, Validation Gates, Deferred, Owner Decisions and Open Handoffs, checked against the Owner requirements for E1–E3.
- **Reviewer stance:** independent and adversarial. I did not edit the spine.

## Verdict

**Conditional: E1 is sound, E2 is mostly sound, and E3 needs fixes before any lane or reconciler story is written.**

- **E1:** the Working Copy generation is implemented faithfully. The two tokens are kept separate, DM-7 is preserved, Live clears W only when both captured tokens still match, `working_copy_replaced` is a distinct 412, and the required tests are listed. The remaining problems are edge cases: tokens can repeat after a database restore, and the `base_preserved` flag is underspecified.
- **E2:** the window, the contract-support window, the eligibility checks and the rebuild-only rule all match the Owner's text. The gaps are in what happens around a rollback: how rollbacks are ordered, whether the downgrade projection covers every live page, which tooling verifies the rebuilt release, and a Deferred pointer-flip loophole.
- **E3:** the fencing tokens, compare-and-set transitions, the re-check before the switch and H-FENCE-1 are all present. However:
  - one race can republish withdrawn content (C1);
  - the lane can deadlock in two ways (H1, H3);
  - whether H-FENCE-1 is a hard requirement is stated inconsistently (H2).
- **Overclaims:** no text claims that a validation gate has passed. Lines 43–50 and 711 are correct on this point.

Counts: **1 critical, 3 high, 10 medium, 13 low.**

---

## Critical

### C1. A repair's frozen base goes stale when the reconciler rolls forward after the repair has dequeued. The result can republish withdrawn content.

- **Lines:** 223, 225, 251 (A1, A6, A7), 255, 259.
- **What the spine says:**
  - A repair's base is the DB live set at its own dequeue, frozen from then on (223, 225).
  - The superseded operations are fenced only at the repair's promote-intent (255).
  - The only guard against roll-forward is "a queued repair is cancelled **before dequeue**" (259).
  - A1 revalidates RI-4, NDA, parent-live, lane ownership, `lease_epoch` and rollback eligibility. It does **not** check that the repair's bundle still equals the current DB live set.
- **Failure scenario (Unpublish variant):**
  1. Unpublish U, which withdraws an NDA-sensitive item, reaches `needs_attention`.
  2. The Owner starts repair R. R dequeues, and its base still contains the item because U never reached Live in the DB.
  3. U's late host switch lands. Before R's promote-intent, the reconciler sees marker = U, O2 = U and the removed paths returning 404, so it rolls U forward. The Live transaction removes the item from the DB live set. U's fence is still the current fence, so the compare-and-set succeeds.
  4. R passes A1, promotes, and goes Live once the evidence arrives.
  5. The public site now serves the withdrawn item again, while the DB and CMS say it is Unpublished. No purge or 404 check runs, because R's manifest *adds* paths rather than removing them.
  6. This lasts until the next ordinary publication, which for a bursty Owner may be weeks away.
- **Failure scenario (content variant):** a Publish P is rolled forward the same way. R's release lacks P's revision while the DB records P as Live. The divergence is silent, which is exactly what AD-11 exists to prevent.
- **Suggested fix (either part works; both is best):**
  - (a) At repair **dequeue**, fence the superseded set in the same transaction: bump their `lease_epoch` and advance `promotion_fence`, or mark them superseded. From then on, neither executor events nor reconciler roll-forward may change their state.
  - (b) A1 for a repair revalidates that the repair's frozen live-set digest equals the current DB live set. If it does not, the repair fails before exposure and a fresh repair is started.
  - Also extend line 259 from "cancelled before dequeue" to "roll-forward forbidden once a repair has dequeued". Add the Unpublish variant to SP-8.

---

## High

### H1. The lane can deadlock: a repair stuck in `needs_attention` blocks every exit, which contradicts AD-10's own "Prevents" clause.

- **Lines:** 218 ("a closed lane that nothing can reopen"), 222–223 ("at most one repair is non-terminal"), 229 (`needs_attention` is not absorbing), 251 A7, 258, 274.
- **Failure scenario:**
  1. Repair R promotes.
  2. A superseded deploy job's late switch lands after R's switch. This is the case E3 was written for, and it happens when H-FENCE-1 is missing or broken.
  3. The marker now shows the superseded operation, not R. Line 258 can therefore never be satisfied ("marker shows the repair operation"), so R stays `needs_attention` indefinitely.
  4. Line 257 raises an alert but forbids automatic repair. The Owner's corrective repair is refused, because R is still non-terminal (223).
  5. Ordinary publishing stays blocked (222, A7). No retry or re-promotion path is defined for a repair in `needs_attention`, and A4 "Failed" evidence for R requires O2, which may not exist.
  6. The lane is closed with no defined way to reopen it. In practice the Owner's only option is hand-editing the DB.
- **Suggested fix:**
  - Narrow the uniqueness rule to "at most one repair actively holding work (`dequeued`..`promoted`)".
  - Allow a new **Owner-initiated** repair to supersede a repair that is in `needs_attention`. The old repair becomes `failed superseded_by_repair` with its exposure records kept, the same treatment as any superseded operation.
  - Define an audited, explicit Owner resolution for `late_promotion_not_excluded` once the runbook evidence has been gathered. This satisfies the Owner's "not auto-repaired" while keeping the lane live.
  - Add "late promotion lands after the repair, then the Owner recovers" to SP-8.

### H2. Whether H-FENCE-1 is a hard requirement is stated inconsistently, and automatic repair is not gated on it.

- **Lines:**
  - 274 says a host lacking H-FENCE-1 "fails SP-H1 **or** leaves every affected repair in `needs_attention`".
  - 279 says never weaken H-FENCE-1 because a host lacks APIs; "such a host fails the gate".
  - 735 calls it "H-FENCE-1 pass/fail".
  - 253 says "Automatic repair only with control-plane evidence", with no mention of H-FENCE-1.
- **What the Owner asked:** the adapter *must* give a guarantee or equivalent, and "if the host can't guarantee safe handling of late promotions, the op stays `needs_attention`, **not auto-repaired**".
- **Failure scenario:** in the bake-off, a host has O2 but no conditional promotion.
  - One SP-H1 reviewer fails the host under 279 and 735. Another accepts it under 274.
  - If the host is accepted, line 253 lets the reconciler start repairs **automatically** from O2 evidence. Those repairs then sit in `needs_attention` (and can hit H1).
  - This is the opposite of the Owner's "not auto-repaired". The host-selection outcome depends on which line the reviewer reads.
- **Suggested fix:** choose one rule and state it in AD-12, AD-11 and SP-H1.
  - Recommended: H-FENCE-1 is a hard pass/fail for any host where automatic repair is enabled. A host lacking it either fails SP-H1, or is accepted only with an explicitly recorded degraded mode: repair is Owner-initiated only, and every repair ends in `needs_attention` until the manual evidence is gathered.
  - Amend line 253 to "automatic repair requires control-plane evidence **and** H-FENCE-1 evidenced for the host".

### H3. The set of operations a repair supersedes is undefined, so superseded operations can be stranded and block FIFO after the lane "reopens".

- **Lines:**
  - 223: a repair is started "by the Owner or with control-plane evidence"; no precondition on the state of the lane.
  - 231 and 255: a repair's promote-intent bumps the lease of "every operation it supersedes", but which operations those are is never defined.
  - 259: a repair's Live transaction fails only operations in `needs_attention`.
  - 222: a non-repair operation dequeues only when every earlier operation is terminal.
- **Failure scenario:**
  1. An automatic repair starts on control-plane evidence while operation X is still `promoting` or `promoted`. X has not yet been lazily moved to `needs_attention` (260).
  2. R's promote-intent bumps X's lease. X's executor events are now rejected.
  3. R's Live transaction moves only `needs_attention` operations to failed, so X stays in `promoting`.
  4. The reconciler's later transition for X (to `needs_attention` or failed) is a compare-and-set that includes X's now-stale fence (229), so it is rejected too.
  5. X never becomes terminal, and every later operation is blocked by FIFO even though the lane is supposedly reopened.
- **Suggested fix:**
  - Define the superseded set once: every non-terminal, non-repair operation past dequeue, fixed when the repair dequeues (combine with C1a).
  - Have the repair's Live transaction fail exactly that set.
  - State the start precondition: a repair may be enqueued only while at least one operation is `needs_attention`, or the lane is closed after a restore.
  - Let reconciler transitions on superseded operations bypass the fence check only to reach `failed superseded_by_repair`.

---

## Medium

### M1. How rollbacks interact with the queue is unspecified.

- **Lines:** 227, 342, 485.
- **Gaps and scenarios:**
  - **A queued release undoes the rollback.** The live history is C1, C2, C3, and C3 is broken. The main pipeline has already enqueued C4. The Owner rolls back to C2, and C4 (queued ahead of or after it) goes Live next, putting the broken code back.
  - **The rollback target is pushed out of the window.** C4 is ahead in FIFO, goes Live, and the window shifts. The rollback to C1 fails at dequeue. This fails safe, but the Owner gets no explanation.
  - **Returning to C3 is unclear.**
    - Line 227 says rollback targets an "older" commit, yet after a rollback the window contains a newer ref (C3).
    - `code_release` is "idempotent per environment and commit" (342), so the main workflow cannot re-release C3. The text does not say whether C3 can be reached again.
  - **Window ordering is undefined.** It is not defined how "two previous distinct refs" are ordered after one rollback or several in a row.
- **Fix:**
  - Define the window as distinct refs ordered by their most recent `live_at`.
  - Allow any window member, older or newer, as a rollback target.
  - Specify a rollback hold: queued or new `code_release` operations wait until the Owner releases them after a rollback.
  - Surface the dequeue-time ineligibility reason in the CMS.
  - Test rollback, then a second rollback, then a forward release.

### M2. The downgrade projection is not required to cover every live page.

- **Lines:** 488–489.
- **Gap:** only safety-relevant fields are protected from silent dropping. An older contract may not know a newer type or field, for example a Case Study or Public ADR added by an expand migration (AD-4, line 133).
- **Failure scenario:** the projection omits whole live items. The rollback release drops pages that the DB says are Live. Removed-path purge and 404 handling are not triggered, because removal is computed as an operation's manifest delta. The DB and the public site diverge.
- **Fix:** the projection must be total over the current live set: every live item and path renders with all of its public fields. Otherwise the rollback is ineligible. If partial rollback is ever wanted, treat it as an explicit removal with AD-12 purge and 404 confirmation, and get Owner approval.

### M3. A rollback rebuild uses the old commit's Verify checks, release scan and renderer.

- **Lines:** 489, 271, 493.
- **Gap:** "the AD-24 release scan and AD-12 Verify run on the rebuilt release" does not say whose tooling runs them.
- **Failure scenario:** C1 predates a fix to the JSON-LD escaping helper or an addition to the private-field markers list. A rollback to C1 brings the old escaping bug back and is checked by the weaker scan.
- **Fix:**
  - Verify and the release scan always run from the current, pinned lane tooling, not from the candidate commit.
  - Add a "revoked commit" list (security fixes) that makes a candidate ineligible.
  - Add both to the eligibility list and to SP-8.

### M4. The Deferred "pointer flip" bypasses rebuilding from the current live set.

- **Line:** 747. The only condition given is "only if H-ISO-2 still holds".
- **Failure scenario:** flipping the pointer to a retained release serves that release's old content set, which can include items unpublished or redacted since then. This breaks E2's content-safety and NDA eligibility and the "rebuilt from the current DB live set" rule (227, 489). It also needs a historical deployment kept online for the switch, which runs against the Owner's wording.
- **Fix:** allow a flip only when the retained release's manifest digest equals a fresh build of the current live set at that code ref, and every AD-24 eligibility check passes. Otherwise, remove the option.

### M5. Concurrency tokens can repeat after a DB restore (an ABA collision).

- **Lines:** 143 ("monotonic in storage"), 145, 151, 440.
- **Failure scenario:**
  1. A restore rolls `edit_version` and `working_generation` back to time T.
  2. An editor tab from after T keeps unsaved edits with tokens (ev 8, g3). Under D8 it retries its pending Save after re-authentication with the original `If-Match`.
  3. After the restore, the Owner saves once in another tab, so the server is at (ev 8, g3) again but with different content.
  4. The retry matches and silently overwrites the newer W. This breaks "a stale editor never silently overwrites".
- **Fix:**
  - Add a DB-epoch component to the ETag, bumped by the restore runbook.
  - Alternatively, draw generation values from a non-repeating random source.
  - An epoch mismatch returns 412 `working_copy_replaced` with reason `restored`.
  - Add this case to MV-5.

### M6. `base_preserved` is underspecified and can be true when it should not be.

- **Line:** 146.
- **Gap:** "one transition separates" needs stored metadata that is not specified: the previous generation, the reason, and the `edit_version` at the transition. It is also unclear whether later Saves count.
- **Failure scenario:**
  1. Tab A holds (ev 5, g1) with unsaved edits.
  2. A Live clear moves the item to g2.
  3. Tab B saves, giving (ev 6, g2).
  4. Tab A gets 412. If the server reports `base_preserved = true` because only one generation transition occurred, UX-H9 may present the re-save as safe, and Tab A overwrites Tab B's Save.
- **Fix:**
  - Persist `working_generation_reason`, `previous_generation` and `transition_edit_version`.
  - `base_preserved` is true only if the client's generation is the immediately previous one, its `edit_version` equals `transition_edit_version`, **and** the current `edit_version` is unchanged since the transition. Otherwise it is false.

### M7. The global lock order does not cover `publication_lane` or `publication` rows.

- **Lines:** 148, 232, 251, 259.
- **Gap:** E3 adds a singleton lane-row lock taken by A1, while A1 also locks content items `FOR SHARE`. A repair's Live transaction touches several `publication` rows, `content_reference` rows and NDA rows. AD-5 orders only `content_item` rows.
- **Failure scenario:** a repair's Live transaction and a promote-intent, or a Save racing a promote-intent, take these locks in different orders and deadlock, producing a retryable 503 loop.
- **Fix:** declare one global order: lane row, then `publication` rows by id, then `content_item` rows by ascending id. Add the lane to the "deadlock freedom verified" list.

### M8. The purge job is not fenced.

- **Line:** 276.
- **Gap:** the purge job holds `host-deploy` and deletes "superseded" releases based on DB state computed after Live.
- **Failure scenario:** a late promotion lands, or a rollback happens, between the purge decision and its execution. The purge deletes the deployment that is *currently* live. Public pages go down, which breaks NFR-REL-1.
- **Fix:** the purge job verifies through O2, or the host's current assignment, that the target is not the live deployment, and checks the fence, just as the deploy job does. Add this to SP-8.

### M9. A repair that supersedes a stuck Unpublish re-exposes the withdrawn content, by design and without Owner review.

- **Lines:** 251 A6, 259, compared with 440 (restore requires an Owner diff review).
- **Failure scenario:** an NDA-driven Unpublish reaches `needs_attention`, and the Owner clicks repair. The DB live set still contains the item, so the repair republishes it. The Owner believes it is withdrawn.
- **Fix:** before a repair is enqueued, show the diff between the DB live set and the last known public manifest, including superseded removals, and require explicit confirmation. Alternatively, apply the pending removals of a superseded Unpublish in the repair's base. This also needs an Owner decision.

### M10. No product or UX handoff exists for the new Owner-facing surfaces from E2 and E3.

- **Lines:** 342, 258, 805–829.
- **Gap:** a grep of the PRD and EXPERIENCE.md finds no mention of "rollback". The new surfaces have no PRD or UX handoff:
  - the Owner-initiated code rollback (candidate list, step-up, `rollback_not_eligible` reasons, failure at dequeue);
  - the `late_promotion_not_excluded` repair state and its manual evidence step.
- **Fix:** add proposed handoffs, for example PRD-H10 (rollback as an Owner capability) and UX-H10 (rollback UI, repair held for evidence, extending UX-H5 and UX-H7).

---

## Low

1. **Line 142, escape clause.** "never increment it unless they actually modify W's editable content" can be read as covering Unpublish materialization, which contradicts line 128's "Neither changes `edit_version`". Replace the clause with an explicit list.
2. **Lines 142–143, Delete.** Delete increments or changes tokens on a row that no longer exists. Say instead that stale tabs get 404 with code `item_deleted`.
3. **Lines 224 and 610.** The request-time delta and the sequence diagram mention only `captured_edit_version` or `edit_version`. Add `captured_working_generation`.
4. **Line 255.** "records `promoting` only when no other operation holds the current fence" is always true, because the promote-intent itself advances the fence. Restate it as "no other operation holds a valid, non-superseded promotion".
5. **Line 223.** The "at most one non-terminal repair" rule has no DB backstop. Add a partial unique index, as line 149 does for in-flight publications.
6. **Line 259.** "a queued repair is cancelled", but there is no `cancelled` status in the closed enum (229). Map it to `failed` with reason `cancelled_by_rollforward`.
7. **Lease semantics (341, 231).**
   - "acquires or validates" the lease during the OIDC exchange leaves open whether the deploy job bumps the build job's lease.
   - It is unclear whether a retry of an operation in `promoting` needs a new promote-intent (fence +1).
   - Bind the lease to the workflow run and state that same-operation duplicate promotions are harmless.
8. **SP-H1, serialized-path evidence.** GitHub Actions concurrency groups cancel a pending job when a newer one queues, so the fenced owner's deploy job could be dropped. Include this in the SP-H1 attack list.
9. **Line 807.** UX-H9 has status `proposed`, but the legend defines only `tracked` and `approved`.
10. **Line 803, E3 row.** It omits AD-15 (operation-scoped token) and AD-22 (runbook), which E3 touched.
11. **Line 485, E2 reading.** "Content publications do not count" is an applied reading. AD-12 (line 270) calls every publication a release. Mark it as an interpretation, or confirm it with the Owner in the memlog.
12. **Line 145, Unpublish and the token check.** Unpublish acts on the live revision, yet it requires a matching `edit_version`. A Save in another tab therefore makes Unpublish fail with 412, a false conflict. Consider checking only `working_generation` for Unpublish.
13. **Line 418, Production check.** Make the Production compatibility check explicit. Production's window can lag Staging's, and "same order" is ambiguous. Optionally, also carry `promotion_fence` in the marker (11 and 235) to help detect a late promotion.

---

## What is correct (no action needed)

- **E1:**
  - `edit_version` and `working_generation` are separate (141–144), with DM-7 unchanged.
  - Transitions that touch only publication state change neither token (144).
  - Live clears W only when both captured tokens match, and assigns a new generation when it clears (147, 261).
  - A stale editor gets a distinct 412, the CMS keeps local edits, and a re-save requires an explicit Owner action (145–146).
  - The required tests cover Save during Publishing, successful Live with a clean and with a dirty editor, Unpublish with W absent and present, Discard across tabs, and several tabs (152).
- **E2:**
  - The window is the current ref plus two previous refs, with no "every release ever" (485).
  - Contract support covers the current release, unfinished releases, the window and head, and is enforced by the deploy check (419, 491).
  - Eligibility is checked at enqueue, at dequeue and in A1 (486).
  - A rollback is rebuilt, never served from a historical deployment, and H-ISO-2 is unchanged (276, 490).
  - The window is revisited after real tests (748).
- **E3:**
  - `lease_epoch` and `promotion_fence` behave as described (230–233).
  - Every transition is a compare-and-set, and stale events are recorded and observed but never applied (229, 233).
  - Lease and fence are re-verified before the switch (251 A2).
  - The spine admits that DB fencing cannot stop a deployment that is already running (256).
  - H-FENCE-1 is required (274), with no automatic resolution when evidence is missing (258).
  - The adversarial tests are in SP-8 and SP-H1 (717, 735), and the host mechanism stays conditional (749).
