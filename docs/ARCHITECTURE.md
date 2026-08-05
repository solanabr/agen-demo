# Architecture

Program: `agent_trust_layer`, Anchor 1.1.2, targeting Solana 3.x / Agave. Deployed on devnet at `3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi`. Source: `agent_trust_layer/programs/agent_trust_layer/src/`.

## Account model

Nine account types. `Treasury` is the org's single custodial/fiat surface — the one place fiat-ramp funds land — and is never touched on the agent-spend hot path.

| Account | Seeds | Key fields | Purpose |
|---|---|---|---|
| `Treasury` | `["treasury", org_authority]` | `authority`, `mint`, `total_deposited`, `total_allocated`, `compartment_count`, `bump` | One per org. Holds USDC in a PDA-owned ATA. |
| `AgentCompartment` | `["compartment", treasury, agent_authority]` | `treasury`, `agent_authority`, `mint`, `total_funded`, `created_at`, `bump` | One per agent under a treasury — an isolated, funded sub-vault. Live balance is the ATA `amount`, never shadowed here. |
| `Policy` | `["policy", compartment]` | `authority`, `human_cosigner`, `spend_cap_per_period`, `period_duration`, `window_start`, `spent_in_window`, `max_amount_per_tx`, `approval_threshold`, `allowlist` (max 10), `allowlist_enabled`, `bump` | 1:1 with a compartment. The only account written on every spend. Allowlist is pre-allocated to `MAX_ALLOWLIST` (10) so `set_policy` never reallocs. |
| `ReputationRecord` | `["reputation", agent_authority]` | `agent_authority`, `total_settled`, `spend_count`, `violations_blocked`, `first_seen`, `last_activity`, `schema_version`, `bump` | Global per agent, **not** scoped to an org — this is what makes reputation portable across orgs. |
| `PendingSpend` | `["pending", compartment, nonce_le]` | `compartment`, `agent_authority`, `destination_owner`, `amount`, `nonce`, `created_at`, `expires_at`, `bump` | Ephemeral. Created for an above-threshold spend, closed on `approve_spend`. TTL 1 hour (`APPROVAL_TTL_SECONDS`). Expired pendings are inert but not rent-reclaimed (documented follow-up). |
| `ProtocolConfig` | `["protocol"]` | `admin`, `fee_destination`, `fee_bps`, `bump` | Singleton. Gates the fee skim on campaign funding — the protocol's single revenue point. Creatable only by the hardcoded `ADMIN_AUTHORITY`. |
| `Campaign` | `["campaign", sponsor_authority, campaign_id_le]` | `sponsor_authority`, `mint`, `campaign_id`, `name` (32 bytes, zero-padded utf8), `sponsored_destinations` (max 5), `rebate_bps`, `max_rebate_per_compartment`, `end_time`, `status`, `total_funded`, `total_rebated`, `clip_count`, `bump` | A "sponsored rule": a brand-funded USDC rebate pool tied to its payment destinations. Vault is `ATA(campaign, mint)`. CLOSED campaigns keep the account alive (vault drained) so clips can prove the campaign ended. |
| `CouponClip` | `["clip", campaign, compartment]` | `campaign`, `compartment`, `rebate_claimed`, `spend_volume`, `enrolled_at`, `bump` | Per (campaign, compartment) enrollment. Org-created; acts as an auxiliary allowlist entry and carries per-compartment rebate accounting. |
| `CosignerListing` | `["cosigner", authority]` | `authority`, `fee_per_approval`, `active`, `approvals_count`, `total_volume_cosigned`, `registered_at`, `bump` | Public directory entry for a professional human co-signer. Optional — plain (unlisted) cosigners keep working; a listing adds fee routing + stats. |

Account status flow: `Treasury` → `AgentCompartment` → `Policy` (created together) → spends accumulate against `Policy` and `ReputationRecord` → `PendingSpend` created/closed per above-threshold approval → `Campaign`/`CouponClip` layered on top for the sponsored-rebate path.

## Instructions (21)

| # | Instruction | Signer(s) | Effect |
|---|---|---|---|
| 1 | `initialize_treasury` | org | Create the org treasury + ATA. |
| 2 | `deposit` | depositor | Fund the treasury (card→USDC ramp seam, or direct deposit). |
| 3 | `withdraw_treasury` | org | Non-custodial exit: move USDC out of the treasury to an org-controlled destination. |
| 4 | `register_agent` | payer | Create an agent's global, portable `ReputationRecord`. Permissionless by design (see below). |
| 5 | `create_compartment` | org | Create an isolated compartment + policy for an already-registered agent, optionally funded from the treasury. |
| 6 | `set_policy` | org | Update an existing compartment's policy. |
| 7 | `agent_spend` | agent | Spend from the compartment within policy. Blocks are recorded, not reverted. |
| 8 | `request_human_approval` | payer, agent | Stage an above-threshold spend awaiting a human co-signature. TTL 1h. |
| 9 | `approve_spend` | rent_destination, human_cosigner, agent | Co-signed settlement of a pending spend. Optional trailing accounts route a marketplace listing's fee. |
| 10 | `close_compartment` | org | Sweep residual USDC to the treasury, close the compartment + policy. Reputation is **not** closed. |
| 11 | `initialize_protocol` | deployer (`ADMIN_AUTHORITY`) | One-time bootstrap of the fee-config singleton. |
| 12 | `update_protocol_config` | admin | Update `fee_bps` / `fee_destination`. |
| 13 | `create_campaign` | sponsor | Publish a sponsored rule: rebate bps, per-compartment lifetime cap, up to 5 sponsored destinations, optional end time. |
| 14 | `fund_campaign` | anyone | Fund the campaign vault; protocol fee skimmed here (the only fee point in the system). |
| 15 | `set_campaign_status` | sponsor | Pause/resume a campaign. |
| 16 | `close_campaign` | sponsor | Drain the vault to the sponsor, mark the campaign `CLOSED` (terminal; account stays alive). |
| 17 | `clip_coupon` | org | Enroll a compartment in a campaign ("clip the coupon"). Org-gated — agents cannot self-enroll. |
| 18 | `unclip_coupon` | org | Release a clip and reclaim its rent, only after the campaign has ended. |
| 19 | `agent_spend_sponsored` | agent | `agent_spend` routed through a clip: same policy gate, clip authorizes the sponsored destination, pays a best-effort rebate after settling. |
| 20 | `register_cosigner` | authority | List yourself in the public co-signer marketplace directory. |
| 21 | `update_cosigner_listing` | authority | Update your listing's fee / active flag. |

## PDA seed map

```
treasury    = ["treasury", org_authority]
compartment = ["compartment", treasury, agent_authority]
policy      = ["policy", compartment]
reputation  = ["reputation", agent_authority]
pending     = ["pending", compartment, nonce_le]
protocol    = ["protocol"]
campaign    = ["campaign", sponsor_authority, campaign_id_le]
clip        = ["clip", campaign, compartment]
cosigner    = ["cosigner", authority]
```

Every constraint that reads or signs a PDA re-derives from the account's own stored fields (`compartment.treasury`, `campaign.sponsor_authority`, etc.), never from client-supplied arguments — see the seed usage throughout `programs/agent_trust_layer/src/instructions/`. Canonical bumps are stored at creation and reused, never recalculated (`ctx.bumps.*` at init, `*.bump` field on every subsequent access).

## Policy-gate semantics

The core evaluation (`roll_window_and_evaluate` in `instructions/agent_spend.rs`) is shared by `agent_spend` and `agent_spend_sponsored` so the two paths can't drift:

1. **Rolling window reset.** If `now >= window_start + period_duration`, the window rolls: `window_start = now`, `spent_in_window = 0`. This is a *tumbling* window, not a sliding one — up to ~2x the cap can clear across a window boundary (disclosed in the audit).
2. **Above-threshold spends hard-error.** `amount > approval_threshold` returns `AboveThresholdRequiresApproval` and reverts — the client must use `request_human_approval` + `approve_spend` instead. This is the one gate that reverts rather than recording a block, because it's a client routing mistake, not a policy violation.
3. **Blockable checks are recorded, not reverted.** Over `max_amount_per_tx`, over the rolling `spend_cap_per_period`, or (with an allowlist enabled and no authorizing clip) a non-allowlisted destination — each produces a `REASON_*` code. On any of these, the instruction still returns `Ok(())`: it increments `reputation.violations_blocked`, emits `AuditEvent { blocked: true, reason, .. }`, and moves no funds. Reverting here would have discarded the audit trail along with the transaction.
4. **`approve_spend` re-checks the cap and allowlist, not the per-tx max or threshold.** A human co-signature overrides the per-tx max and the threshold gate (that's the point of the approval flow), but the rolling cap still binds — it's the compartment's blast-radius ceiling, and an org that needs it raised does so via `set_policy` (auditable), not by co-signing around it. If the cap blocks an approval, the instruction reverts (`SpendCapExceeded`) but leaves the `PendingSpend` intact, so it can be retried once the window rolls.
5. **A valid coupon clip authorizes its sponsored destinations even under an enabled allowlist**, without the org having to add every sponsor destination to the compartment's own allowlist — this is `clip_authorizes_dest` in the shared evaluator.

## Events + indexing

Five Anchor events, all consumed as the off-chain audit/indexing surface (there is no separate log account):

| Event | Emitted by | Carries |
|---|---|---|
| `AuditEvent` | `agent_spend`, `agent_spend_sponsored`, `approve_spend` | agent, compartment, destination, amount, `blocked`, `reason`, timestamp. The canonical settled-or-blocked record. |
| `CampaignEvent` | `create_campaign`, `fund_campaign`, `set_campaign_status`, `close_campaign` | campaign, sponsor, `action` code, amount, timestamp. |
| `ClipEvent` | `clip_coupon`, `unclip_coupon` | campaign, compartment, org, `clipped` bool, timestamp. |
| `RebateEvent` | `agent_spend_sponsored` | campaign, compartment, agent, destination, spend amount, rebate amount (emitted even when the rebate is zero), timestamp. |
| `CosignEvent` | `approve_spend` (only when a marketplace listing is present) | cosigner, compartment, amount, fee_paid, timestamp. |

The frontend decodes these directly from transaction logs — no indexer service. `app/src/hooks/useAuditEvents.ts` backfills recent history via `connection.getSignaturesForAddress(PROGRAM_ID)` + `EventParser`/`BorshCoder` from the bundled IDL, then live-subscribes via `program.addEventListener("auditEvent", ...)`, deduping by signature.

## Frontend data flow

```
useProgram.ts (wallet-scoped Anchor Program + a wallet-less read-only variant)
       │
       ├── useOrgReads.ts ──────► Studio (Simple mode): treasury/compartments/pending
       │                          scoped to the connected wallet's org PDA
       │
       ├── useExplorerReads.ts ─► Explore mode: useEcosystem() polls program.account.*.all()
       │   (lib/campaigns.ts)     every 30s, wallet-less — treasuries, compartments,
       │                          reputations, policies, and (if hasCampaigns()) campaigns/
       │                          clips/cosigners. Feeds EcosystemStats, CampaignList/Detail,
       │                          Leaderboard, CosignerDirectory.
       │
       └── useAuditEvents.ts ───► AuditFeed / ActivityFeed: backfill + live AuditEvent stream,
                                   optionally filtered to one agent
```

`useEcosystem` is the single ecosystem-wide read: it feature-detects the campaign account namespaces on the connected program's IDL (`hasCampaigns()`) and returns an empty campaign/clip/cosigner set rather than throwing when the RPC's IDL predates the campaign feature — so Explore mode degrades gracefully instead of erroring.

Explore is the landing view: `useExplorerReads.ts` and `useAuditEvents.ts` pre-seed from a baked snapshot (`src/generated/ecosystem-snapshot.json`, refreshed via `npm run snapshot`) so first paint shows real devnet numbers in well under a second, before any RPC call resolves, then hydrates live over it. The UI itself ships in English, Brazilian Portuguese, and Spanish (`src/i18n/`), with a header language switcher persisting the choice in `localStorage`; on-chain identifiers and addresses stay in English in every locale.

## Compute units

Measured with LiteSVM's `compute_units_consumed` (`programs/agent_trust_layer/tests/test_cu.rs`) against the current release build (`opt-level = "s"`):

| Instruction | CU |
|---|---|
| `agent_spend` (settled) | 27,808 |
| `agent_spend` (blocked, no-op) | 19,108 |
| `agent_spend_sponsored` (settled + rebate) | 47,624 |
| `approve_spend` | 32,402 |
| `create_compartment` | 66,003 |

**The `opt-level` trade-off, disclosed:** the release profile (`agent_trust_layer/Cargo.toml`) moved from `opt-level = 3` to `opt-level = "s"` this release because the campaign feature grew the `.so` past the on-chain `ProgramData` allocation budget from the original deploy. `"s"` optimizes for size over speed; the hot-path (`agent_spend`, settled) rose from ~23.5k CU to ~27.8k CU as a result. The binary is 515,960 bytes. If CU headroom becomes the binding constraint again, the fix is a fresh `ProgramData` allocation sized for growth (or a program split), not reverting the opt-level — shrinking the binary back down would just reintroduce the original allocation problem.
