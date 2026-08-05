# Agent Trust Layer — Security Audit Report

**Program:** `agent_trust_layer` (Anchor 1.1.2 / Solana 3.x Agave) · program id `3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi`
**Date:** 2026-07-31
**Scope:** on-chain program (10 instructions), integration/E2E, CI/CD, repo supply-chain, formal-verification readiness.
**Method:** layered verification — 34 unit tests (LiteSVM), Trident fuzzing, live Surfpool mainnet-fork E2E (49 assertions), two adversarial architecture/CU reviews, three parallel security auditors (program / economic-logic / infrastructure), and qedgen spec-driven formal-verification tooling.

---

## Executive verdict

- **Hackathon submission: SHIP.** No exploitable runtime vulnerability. Fund movement is fully PDA-gated; blast-radius isolation holds under 7,151 fuzzed cross-compartment attacks (0 success). One High config-trust bug (H1) and one Low-Med state bug (M1) were **found and fixed** during this audit; two **Critical secret-exposure** issues in the pre-existing frontend were **remediated** (keys stripped/gitignored) — **rotation of both keys is a required user action.**
- **Mainnet: CONDITIONAL** on: (1) resolving upgrade authority (immutable or multisig), (2) a professional third-party audit for a custodial-fund program, (3) the disclosed reputation-integrity limitation being handled off-chain, (4) the qedgen upgrade-safety hardening (version/reserved/discriminator pins) if the program will be upgraded.

---

## Findings — program (runtime)

| ID | Sev | Title | Status |
|----|-----|-------|--------|
| **H1** | High | `human_cosigner` unconstrained → if `cosigner == agent`, Solana signature dedup makes one agent signature satisfy both `Signer` roles in `approve_spend`; the agent self-approves above-threshold spends, nullifying the human-approval gate. | **FIXED** — `require!(human_cosigner != agent)` in `create_compartment` + `set_policy` (`CosignerCannotBeAgent`). |
| **M1** | Low-Med | Stale `PendingSpend` survives close→recreate (compartment PDA address is deterministic), so an approval staged under old policy could settle against a fresh one; also expired pendings leak rent (doc claimed "closed on expiry" — false). | **FIXED** — `require!(pending.created_at >= compartment.created_at)` in `approve_spend` (`StalePending`); doc corrected. Rent-reclaim (`cancel_expired_pending`) noted as follow-up. |
| L1 | Low | `register_agent` is permissionless (agent is `UncheckedAccount`) → anyone can create another agent's ReputationRecord (griefing only; program writes all fields, squatter controls nothing). | Accept + document (signer requirement would hurt "org registers on behalf" UX). |
| L2 | Info | `set_policy` accepts `period_duration` up to `i64::MAX` → window math can overflow-revert, self-inflicted spend freeze. Org-only, recoverable. | Accept + document (optionally cap period). |
| L3 | Info | `close_compartment` can close a non-canonical compartment-owned token account if org passes the wrong one — operational footgun, org is trusted. | Accept + document. |

### Attested SOLID (verified, not just unexamined)
PDA-gated signing with seeds from validated account-data (never client args) → cross-compartment/treasury forgery impossible · `token::` (vs `associated_token::`) hot-path change is safe (ownership gates movement) · `withdraw_treasury` is org-only and treasury-scoped (cannot reach compartments) · `approve_spend` dual-signer enforced, destination pinned to the pending, replay-proof (nonce+close) · no `init_if_needed`, no revival/double-close · all arithmetic checked + `overflow-checks=true`, no `unwrap`/`expect`/panic in src · CPI targets restricted via `Interface<TokenInterface>` · duplicate-mutable guarded · no cap-bypass TOCTOU (Policy write-lock serializes all cap-mutating txs).

---

## Findings — economic / reputation (disclose honestly in the pitch)

- **M2 — Reputation counters are cheaply gameable.** An org can wash-trade `total_settled` (recycle USDC to an allowlisted own-wallet), farm `spend_count` with 1-unit recycles, and inflate `violations_blocked` at **zero capital** (blocked spends move no funds). An agent can only write **its own** record (self-signed, self-seeded — cannot deflate rivals, confirmed). **Framing:** the on-chain artifact is a **tamper-evident, non-repudiable settlement log**; the *score* is computed **off-chain** over that signed log (which carries destination + compartment→org for self-dealing detection). The MOAT is the verifiable log + data network effect, not an on-chain number.
- **Allowlist is optional** (`allowlist_enabled=false`) → then the layer is a **rate-limit only**, not a destination restriction; a compromised agent can pay any wallet up to the cap. The blast-radius pitch assumes allowlist is set. Disclose.
- **Tumbling (not sliding) window** allows up to ~2× cap across a boundary. `agent_spend` and `approve_spend` share the accumulator, so they are jointly bounded per window. Disclose the exact 2× bound.
- **Human co-signer trust:** an org may legitimately set itself as cosigner (trusted human); H1 now prevents the *agent* being its own cosigner.
- **Mint trust:** program accepts any org-chosen mint; Token-2022 transfer-hook/fee mints run code during spend and would mis-account — out of scope, assumes well-behaved USDC.

---

## Findings — infrastructure / supply-chain

| ID | Sev | Title | Status |
|----|-----|-------|--------|
| **INFRA-01** | **Critical** | Live Helius API key hardcoded as fallback in 6 committable frontend/script files (would enter git history + Vite bundle). | **REMEDIATED** — key stripped from all source, replaced with keyless public devnet RPC; real key lives only in gitignored `.env.local`. **USER MUST ROTATE the key.** |
| **INFRA-02** | **Critical** | `agent1.json` (raw 64-byte keypair) at repo root, not covered by gitignore. | **REMEDIATED** — added to `.gitignore` (`agent1.json`, `*-keypair*.json`, `/*.json`). **USER SHOULD ROTATE the keypair.** |
| INFRA-09 | Low | Broken nested `.git` in `agent_trust_layer/` blocking root `git init`. | **REMEDIATED** — removed. |
| INFRA-03 | High | All GitHub Actions unpinned (tags/branches, not SHAs). | Recommend: pin every `uses:` to a commit SHA. |
| INFRA-04 | High | `cargo install --git …/anchor avm` unpinned (builds HEAD at run time). | Recommend: `--tag`/`--rev` pin. |
| INFRA-05 | High | No top-level `permissions:` in any workflow (`GITHUB_TOKEN` gets default scope). | Recommend: `permissions: contents: read`, elevate per-job. |
| INFRA-06 | Med | `sudo snap install surfpool` unpinned in e2e.yml. | **REMEDIATED** — `e2e.yml` now installs a pinned `surfpool` release binary (v1.5.0) instead of `snap`. |
| INFRA-07 | Med | Transitive npm advisories (`bigint-buffer` HIGH, `uuid` MODERATE) via web3.js 1.x. | Ecosystem-wide, no clean fix; track upstream. |
| INFRA-08 | Info | `cargo audit`: 0 CVEs, 6 unmaintained-advisory warnings in deep Solana deps. | Informational (CI treats as non-gating). |

`.mcp.json` clean (env interpolation, no inline keys); `.env`/`.env.example` empty templates; no PEM/`sk_live_`/`ghp_`/`AKIA` patterns anywhere.

---

## Formal verification (qedgen 2.35.0)

- **`readiness` (mainnet upgrade-safety):** verdict UNSAFE — all findings are *evolvability*, not runtime: missing `version: u8` prefix on all 5 accounts (P001), missing `_reserved` padding on `Policy`/`PendingSpend` (P002), unpinned account/event discriminators (P003/P004). **Action:** apply these before a mainnet program you intend to *upgrade*; moot if deployed immutable.
- **`adapt`:** generated a `.qedspec` scaffold (`formal/agent_trust_layer.qedspec`) covering all 10 handlers + 12 error variants — the program is spec-adaptable.
- **`check --coverage`:** confirms the scaffold's guards/auth/effects must be transcribed from code into the spec to prove semantics.
- **Lean 4 proof generation (`generate`/`verify`):** requires the Leanstral API key (`LEANSTRAL_API_KEY`), not present in this environment. **Completion path:** set the key, fill the spec's requires/effects for the core properties (conservation, cap-safety, blast-radius), then `qedgen generate --prompt-file … && qedgen verify`.

---

## Verification evidence

- **Unit (LiteSVM):** 37/37 green — all instructions, 3 policy-block paths, window reset, co-signed approval, close→recreate, blast-radius, `withdraw_treasury`, and the H1 (`CosignerCannotBeAgent` 6012) + M1 (`StalePending` 6013) guards with exact error-code assertions.
- **Fuzz (Trident 0.12):** 0 invariant breaks / 0 panics across ~100k+ invocations (re-run post-H1/M1 against the final program); `blast_attack` 7,151 attempts / 0 success; conservation covers `withdraw_treasury`.
- **E2E (Surfpool mainnet-fork, real USDC):** 49/49 — happy spend, policy blocks, hard-error above threshold, human co-sign, blast-radius reverts (ConstraintSeeds 2006 / ConstraintTokenOwner 2015), treasury exit, close+sweep.
- **CU (hot path):** `agent_spend` 25,039 → **23,484** after the `token::` optimization.
- **Gates:** `cargo fmt --check`, `cargo clippy --all-targets -D warnings`, `program_autofixer` — all clean.

## Mainnet-readiness checklist
- [ ] **Rotate** the exposed Helius key and `agent1` keypair (user).
- [ ] Set upgrade authority to immutable or a multisig.
- [ ] Pin CI actions to SHAs; add `permissions: contents: read`; pin avm + surfpool.
- [ ] Apply qedgen upgrade-safety pins (version/reserved/discriminator) **if** upgradable.
- [ ] Complete qedgen Lean proofs for core invariants.
- [ ] Independent professional audit before real funds.
- [ ] Off-chain reputation scorer that filters self-dealing.

---

## Addendum — 2026-07-31 (post-audit): campaigns + co-signer marketplace

This audit's scope (above) predates the sponsored-rules campaign feature and the co-signer marketplace, both shipped after this report was written: 4 new accounts (`ProtocolConfig`, `Campaign`, `CouponClip`, `CosignerListing`) and 11 new instructions (`initialize_protocol`, `update_protocol_config`, `create_campaign`, `fund_campaign`, `set_campaign_status`, `close_campaign`, `clip_coupon`, `unclip_coupon`, `agent_spend_sponsored`, `register_cosigner`, `update_cosigner_listing`), bringing the program to 21 instructions, plus 28 new LiteSVM tests (37 pre-existing + 28 new = 65 total, all green). Design and rationale: [`docs/CAMPAIGNS.md`](../../../docs/CAMPAIGNS.md).

New attack-surface considerations, and what's already mitigated by design (not just noted):

- **Agent self-enrollment in a favorable campaign.** Mitigated: `clip_coupon` requires `policy.authority == org_authority`, so only the org — never the agent — can enroll a compartment. An agent cannot expand its own effective allowlist via a clip.
- **Rebate-cap reset via unclip → re-clip.** Mitigated: `unclip_coupon` requires the campaign be `CLOSED` or past `end_time`; a `Campaign` account is deliberately kept alive (not closed) by `close_campaign` specifically so this check has something to verify against. Re-clipping while a campaign is live — which would zero `CouponClip.rebate_claimed` and blow through the lifetime cap — is not reachable.
- **Rebate insolvency blocking a settled spend.** Mitigated: in `agent_spend_sponsored`, the rebate transfer happens strictly after the primary settlement CPI, and its amount is clamped to `min(computed rebate, remaining per-compartment cap, vault balance)`. A paused, expired, or depleted campaign pays a zero rebate rather than failing the instruction — an agent's payment obligation never depends on a sponsor's solvency.
- **Fee bypass via race on campaign creation.** Mitigated: `CreateCampaign` requires the `ProtocolConfig` singleton account in its context (read, not written), which only exists once `initialize_protocol` has run. A campaign cannot be created — and therefore cannot be funded — before the fee configuration exists, closing the window where funding might slip in unfeed.
- **Co-signer fee routed to the wrong destination.** Mitigated: `approve_spend`'s optional trailing accounts are checked with `ListingMismatch` — the listing must belong to the policy's own `human_cosigner`, and the fee ATA's owner must match the listing's authority. A client cannot redirect the fee by supplying a mismatched listing/ATA pair.
- **Co-signer fee blocking an approved settlement.** Mitigated: the fee is paid only if the compartment ATA balance (reloaded post-settlement) still covers it; otherwise it's silently skipped. Same non-blocking principle as the campaign rebate.

Not yet independently re-verified for this feature (carried over as open items, in addition to the pre-existing mainnet-readiness checklist above):

- No dedicated unit-test coverage audit pass on the 28 new tests beyond the fact that they exist and pass — a fresh reviewer should confirm they exercise adversarial paths (wrong-org clip attempts, double-clip, unclip-while-active, mismatched listing) and not only happy paths.
- Trident fuzz invariants (I1–I8) have not been extended to cover campaign/clip/rebate state — fuzzing to date only exercises the pre-campaign surface.
- Surfpool E2E (`agent_trust_layer/integration/`) covers the pre-campaign lifecycle only; no campaign-flow E2E exists yet.
- The `opt-level` change from `3` to `"s"` (see [`docs/ARCHITECTURE.md`](../../../docs/ARCHITECTURE.md#compute-units)) has not been independently reviewed for any behavioral difference beyond CU and binary size — it should be treated as identical logic at a different codegen setting, but that assumption has not been adversarially tested.

**Recommendation: a follow-up audit pass covering the campaign/cosigner surface specifically is required before any mainnet consideration.** This addendum documents what was already designed defensively; it is not a substitute for independent review of the new code.
