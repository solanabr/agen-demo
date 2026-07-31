# Campaigns: sponsored rules for agent spend

"Coupons for agents." A brand funds a rebate pool tied to its own payment destinations; agents that pay those destinations within their policy earn a rebate back into their compartment. This is Agen's monetization layer, and it's built directly on top of the spend gate rather than as a separate system — the same policy evaluation, the same audit trail, the same blast-radius isolation.

## Actors

| Actor | Role |
|---|---|
| **Sponsor** | Publishes and funds a `Campaign`. Any signer — typically an infra provider, marketplace, or protocol that wants agent traffic. |
| **Org** | Enrolls its agents' compartments in a campaign ("clips the coupon"). Only the org (`policy.authority`) can clip — not the agent. |
| **Agent** | Spends through `agent_spend_sponsored` to a sponsored destination and earns the rebate, subject to the same per-tx/cap/allowlist gate as a normal spend. |
| **Protocol** | Skims `fee_bps` (seeded at 250 bps / 2.5% on devnet) at `fund_campaign` time. The only fee point in the system. |

## Lifecycle

```mermaid
sequenceDiagram
    participant Sponsor
    participant Protocol
    participant Org
    participant Agent
    Sponsor->>Protocol: create_campaign (rebate_bps, destinations, cap, end_time)
    Sponsor->>Protocol: fund_campaign (fee_bps skimmed to protocol fee ATA)
    Org->>Sponsor: clip_coupon (compartment enrolls)
    Agent->>Sponsor: agent_spend_sponsored (settles + best-effort rebate)
    Sponsor->>Sponsor: close_campaign (vault drained to sponsor, status = CLOSED)
    Org->>Sponsor: unclip_coupon (only after CLOSED or end_time — rent reclaimed)
```

1. **Create.** Sponsor calls `create_campaign` with a rebate in bps, up to 5 sponsored destination *owner* wallets, a per-compartment lifetime rebate cap (`max_rebate_per_compartment`), and an optional `end_time` (0 = no expiry). Requires `ProtocolConfig` to already exist — referencing the singleton in the account context forces `initialize_protocol` to run first, so the fee skim below can never be bypassed by racing campaign creation.
2. **Fund.** Anyone calls `fund_campaign` (sponsor, community, a matching program). The protocol fee is taken here, once, at funding time — net of fee lands in the campaign vault. This is deliberate: it keeps the rebate hot path (`agent_spend_sponsored`) completely fee-free, so agents never pay a protocol tax on a spend.
3. **Clip.** The org calls `clip_coupon` to enroll one of its compartments. This creates a `CouponClip` PDA and acts as an auxiliary allowlist entry: a clipped compartment can pay the campaign's sponsored destinations even with its own allowlist enabled, without the org having to duplicate every sponsor destination into the compartment's allowlist.
4. **Sponsored spend.** The agent calls `agent_spend_sponsored` instead of `agent_spend`. Policy evaluation is byte-for-byte identical (shared `roll_window_and_evaluate` helper — see [`docs/ARCHITECTURE.md`](ARCHITECTURE.md#policy-gate-semantics)) except the clip authorizes the destination. After the spend settles, the campaign vault pays a rebate: `rebate = amount * rebate_bps / 10000`, clamped to whatever's left of the compartment's lifetime cap and to the vault's actual balance. **The rebate is best-effort and never blocks or reverts the settled spend** — a paused/expired/depleted campaign, or a compartment that already hit its cap, just pays a zero rebate. `RebateEvent` is emitted either way, including the zero case, so off-chain tooling can distinguish "no rebate configured" from "rebate paid."
5. **Close.** Sponsor calls `close_campaign`: the vault is drained back to the sponsor and the campaign is marked `CLOSED` (terminal — no un-closing). The `Campaign` account itself is **not** closed.
6. **Unclip.** The org calls `unclip_coupon` to release a clip and reclaim its rent, but only once the campaign is `CLOSED` or past `end_time`.

## Anti-farming design decisions

Every one of these exists to close a specific self-dealing path, not as generic hardening:

- **Org-gated clipping.** Only `policy.authority` (the org) can call `clip_coupon`. If agents could self-enroll, an agent could clip a favorable campaign to unlock destinations its own org never approved — quietly expanding its effective allowlist without an audit trail the org controls.
- **Per-compartment lifetime rebate cap.** `Campaign.max_rebate_per_compartment` bounds total rebate a single clip can ever earn, tracked in `CouponClip.rebate_claimed`. Without it, a sponsor's whole pool could be drained by one compartment recycling small spends to itself.
- **Unclip only after the campaign ends.** The `Campaign` account is kept alive (not closed) after `close_campaign` specifically so an unclip can prove the campaign is over before releasing. If unclip were allowed mid-campaign, an org could unclip and immediately re-clip to reset `rebate_claimed` to zero and blow through the lifetime cap.
- **Campaign account survives `close_campaign`.** Same reasoning from the other direction: closing the account entirely (Anchor's usual `close =` pattern) would let a re-created campaign at the same seeds start a fresh `rebate_claimed` history for old clips — except the PDA seeds include `campaign_id`, so a sponsor would need to reuse an ID; keeping the account alive removes the ambiguity entirely rather than relying on ID hygiene.
- **Rebate never blocks the spend.** The rebate transfer runs strictly after the primary settlement CPI and its own accounting; any reason it can't pay (paused, expired, depleted, capped) just zeroes the rebate rather than failing the instruction. An agent's actual payment obligation should never depend on a sponsor's solvency.
- **Fee skim happens once, at funding.** Taking the protocol fee at `fund_campaign` rather than per-spend keeps `agent_spend_sponsored`'s CU and complexity close to a plain `agent_spend` (see the CU table in [`docs/ARCHITECTURE.md`](ARCHITECTURE.md#compute-units)) and means the fee is visible once per funding transaction instead of nickel-and-diming every rebate.

## Monetization math (worked example)

Helius Infra Credits (seeded devnet campaign): 5% rebate (`rebate_bps = 500`), funded with 400 tUSDC.

1. Sponsor funds 400 tUSDC via `fund_campaign`. Protocol fee at 250 bps: `400 * 250 / 10000 = 10` tUSDC to the protocol fee ATA. Net `390` tUSDC lands in the campaign vault.
2. An enrolled agent spends 20 tUSDC to the sponsored destination via `agent_spend_sponsored`. Rebate: `20 * 500 / 10000 = 1` tUSDC, paid from the vault back into the agent's compartment — clamped to whatever remains of that compartment's `max_rebate_per_compartment` (seeded at 25 tUSDC) and the vault balance (both satisfied here).
3. Net effect per spend: the agent pays 20, receives 1 back, so the destination nets 20 and the agent's true cost is 19 — a 5% discount for paying a sponsor's preferred rail, funded by the sponsor, with the protocol taking its cut once up front rather than on every transaction.

## Co-signer marketplace v1

Human-in-the-loop approval is a hard requirement above a policy's threshold — so `agent_trust_layer` turns it into a paid role instead of an unpaid chore:

- `register_cosigner(fee_per_approval)` creates a public `CosignerListing` — a directory entry, not a grant of authority. Listing yourself does nothing on its own; a `Policy.human_cosigner` still has to name that key.
- `update_cosigner_listing(fee_per_approval, active)` lets a listed cosigner change their fee or take themselves off active rotation.
- `approve_spend` accepts two **optional trailing accounts** (`listing`, `cosigner_fee_ata`). Pre-listing clients simply omit them — Anchor resolves exhausted trailing accounts to `None`, so the original unlisted-cosigner flow is completely untouched. When present: the listing's `approvals_count` and `total_volume_cosigned` stats update, and the fee is paid from the compartment ATA — but only if the compartment can actually afford it after the settlement CPI (checked via a fresh balance `.reload()`). **A service fee never blocks an approved settlement**; it's just skipped if unaffordable.
- `ListingMismatch` guards the listing actually belongs to the policy's named `human_cosigner` and that the fee ATA belongs to the listing's authority — a client can't route the fee to an arbitrary address by passing a mismatched listing.

## Roadmap

Not built yet, listed honestly:

- **Bonds / disputes / slashing** for co-signers — right now a listed cosigner can approve badly with no on-chain consequence beyond reputation (which lives off-chain anyway; see the audit's M2 finding).
- **Per-period rebate caps** in addition to the lifetime `max_rebate_per_compartment`, so a sponsor can shape spend velocity, not just total spend.
- **Off-chain reputation scorer** that consumes the `AuditEvent`/`RebateEvent` log and filters self-dealing patterns (wash-trading, recycled micro-spends) before surfacing a trust score — the audit is explicit that the on-chain counters are a tamper-evident settlement log, not a pre-filtered score.
- **Campaign fuzz coverage.** The Trident harness (`agent_trust_layer/trident-tests/`) covers the pre-campaign invariants; extending it to campaign/clip/rebate invariants is tracked but not yet done.
- **Campaign E2E.** The Surfpool integration demo (`agent_trust_layer/integration/`) covers the pre-campaign lifecycle end-to-end against a mainnet-forked USDC mint; a campaign-flow equivalent is not yet written.
