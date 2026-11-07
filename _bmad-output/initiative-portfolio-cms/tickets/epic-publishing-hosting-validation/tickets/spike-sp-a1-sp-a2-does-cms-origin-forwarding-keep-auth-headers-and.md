---
id: 9
type: spike
title: "V3 (SP-A1 + SP-A2): does CMS-origin forwarding keep auth headers and true client IPs, and what does Argon2id cost on each API host?"
parent: epic-publishing-hosting-validation
covers: [R10]
after: [1, 1.1]
refined: true
hitl: true
risk: high
gate_status: pending
---

# V3 (SP-A1 + SP-A2): does CMS-origin forwarding keep auth headers and true client IPs, and what does Argon2id cost on each API host?

## Description

**Question.** Does CMS-origin forwarding keep auth-relevant headers and the true client IP, and what does Argon2id cost on each candidate API host?

**Hypothesis.** A Next.js CMS forwarding /api/* to the API preserves Cookie, Origin and Sec-Fetch-*, adds no caching, and with trustedProxies set to the exact chain the client IP cannot be spoofed; Argon2id at a safe cost fits the API host's memory and latency.

**Who waits.** The host decision record (2.11, AD-23), epic 4 (4.7 CMS-origin forward), epic 7 (proxy chain and hash parameters). Renamed V3 on 2026-11-07 (Simplification C); timebox reduced from 7 h to 4 h per the Validation Gates.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/sp-a1-a2-proxy-hash.md`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 4 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- The V1 candidate accounts (2.1); only candidates still in V1 are measured.
- Story 1.1's apps/cms and apps/api skeletons deployed as throwaway containers on each candidate API host.

**Experiment:**

1. Send requests through the CMS origin with cookies and cross-site headers; compare what the API receives.
2. Send spoofed X-Forwarded-For and similar headers; record the IP the API derives with trustedProxies set to the measured chain.
3. Confirm no shared cache stores /api responses (headers and repeat requests).
4. Benchmark Argon2id with both candidate libraries (argon2, @node-rs/argon2) at candidate memory/iteration settings on each API host; record p50/p95 latency and memory.

**Rules:**

- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units (a throwaway `spikes/` folder or a scratch repository) and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Verification class: criteria 1–2 are an external real-provider gate (the evidence record names each host, the date and the observations); criterion 3 is a documented manual check (the Owner's dated verdict note).
- Status: `refined: true` means this plan and its criteria are Owner-approved (re-approved 2026-11-07 after the timebox change); it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.
- Progressive elimination: once a host fails an unrecoverable hard gate, stop its remaining experiments and record the failure with evidence; passing V3 alone never selects a host; the final choice needs the Owner's approval.

## Acceptance Criteria

1. **Header preservation, cache absence and spoofing resistance have pass/fail per host**
   Verify: `evidence/sp-a1-a2-proxy-hash.md`
2. **Argon2id parameters are proposed per host with the measurements**
   Verify: same file
3. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14 (topology, throttling, hashing), AD-23; Validation Gates V3 (SP-A1, SP-A2)

## Notes

- On failure: SP-A1 failure reopens AD-14 topology; SP-A2 adjusts parameters or eliminates the host (Validation Gates SP-A1, SP-A2).
- Check beyond the criteria (high risk): Repeat the spoofing test through the host's CDN edge if one sits in front.
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Decision: 2026-11-07, Owner (Simplification C). SP-A1 + SP-A2 kept as V3 (~4 h cap); feeds the host decision record instead of SP-H1.
