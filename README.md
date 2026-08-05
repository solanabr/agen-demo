<p align="center">
  <img src="brand/agen-logo.svg" width="72" alt="Agen logo">
</p>

<h1 align="center">Agen</h1>
<p align="center"><b>A non-custodial spend-control layer for AI agents on Solana.</b></p>

<p align="center">
  <a href="https://agen-demo-bootcamp.vercel.app"><img alt="live demo" src="https://img.shields.io/badge/demo-live-14b872?style=flat-square"></a>
  <a href="https://explorer.solana.com/address/3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi?cluster=devnet"><img alt="devnet" src="https://img.shields.io/badge/devnet-live-14b872?style=flat-square"></a>
  <img alt="anchor" src="https://img.shields.io/badge/anchor-1.1.2-6f5bd6?style=flat-square">
  <img alt="status" src="https://img.shields.io/badge/status-unaudited%20%E2%80%94%20devnet%20only-e0a800?style=flat-square">
</p>

---

## 30 seconds

AI agents are getting wallets faster than anyone is building governance for them. Today that mostly means one of two bad options: hand an agent a raw private key and hope, or route every payment through a human. Agen is the middle ground — a Solana program that gives each agent its own isolated, funded sub-account with a policy the agent cannot override: a per-transaction cap, a rolling spend cap, an optional destination allowlist, and a human co-signer above a threshold. Every attempt — settled or blocked — is logged on-chain. The org that funds an agent stays fully non-custodial: it can withdraw at any time, no permission needed.

Four ideas do the work:

- **Blast-radius isolation.** Every agent gets its own PDA-owned USDC sub-vault (`AgentCompartment`). A compromised or misbehaving agent can only ever drain its own compartment, never another agent's, never the org treasury.
- **A policy gate, not a policy suggestion.** Per-tx max, rolling-window cap, and allowlist are enforced on-chain, in the same instruction that moves funds. A block is recorded as an audit event, not silently swallowed and not reverted — reputation keeps working even when a spend is denied.
- **Human-in-the-loop for the spends that matter.** Above a configurable threshold, a spend can't settle without a named co-signer's signature. Below it, the agent moves at agent speed.
- **Portable reputation.** An agent's `ReputationRecord` is keyed by its own signing key, not by the org that funded it — it survives a compartment being closed and travels with the agent across orgs, so track record isn't wiped every time relationships change.

## How a spend gets gated

```mermaid
flowchart LR
    A["Agent signs agent_spend"] --> B{"amount > approval_threshold?"}
    B -- yes --> C["Hard error — use request_human_approval instead"]
    B -- no --> D{"Policy check:\nmax_per_tx / rolling cap / allowlist"}
    D -- fails --> E["Recorded, not reverted:\nviolations_blocked++, AuditEvent(blocked=true)"]
    D -- passes --> F["TransferChecked:\ncompartment ATA → destination ATA"]
    F --> G["spent_in_window += amount\nreputation.total_settled += amount\nAuditEvent(blocked=false)"]
```

## How a sponsored rebate flows

```mermaid
flowchart LR
    S["Sponsor: create_campaign"] --> F["fund_campaign\n(protocol fee_bps skimmed to fee ATA)"]
    F --> V["Campaign vault ATA"]
    O["Org: clip_coupon"] --> CL["CouponClip enrollment\n(org-gated allowlist entry)"]
    AG["Agent: agent_spend_sponsored"] --> P{"Same policy gate,\nclip authorizes the sponsored destination"}
    P -- settles --> T["compartment ATA → destination ATA"]
    T --> R{"Campaign active,\nend_time not passed,\nper-compartment cap not hit,\nvault has funds?"}
    R -- yes --> RB["Rebate: campaign vault → compartment ATA\n(best-effort, never blocks the spend)"]
    R -- no --> Z["Rebate = 0 — spend already settled"]
```

Live demo: **[agen-demo-bootcamp.vercel.app](https://agen-demo-bootcamp.vercel.app)** — wallet-less Explore mode, no setup needed.

## Quickstart

```bash
# Program
cd agent_trust_layer
anchor build
cargo test                              # 65 LiteSVM unit tests

# Frontend (needs VITE_RPC_URL — see agent_trust_layer/app/README.md)
cd app
npm install
npm run dev

# Seed devnet with demo orgs, agents, campaigns, and activity (idempotent)
cd ..
node scripts/seed-devnet-demo.mjs
```

## Devnet deployment

| | Address |
|---|---|
| Program | `3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi` |
| Test USDC mint (6 decimals) | `n2TaMtQvEAA6irTSP3FBn2VvkuhisgxVYEDHf7VxXXt` |

| Org (demo) | Treasury |
|---|---|
| Acme Research | `HyTVsc2357cY7kwsgWR49Z4kTd6m7yNY81jX1HMwrkKx` |
| Nimbus Ops | `3cWrVT7XCzXt3VqpybS5nBA3qdnfqJcb1qbM5MRwJpCp` |
| Vector Labs | `AXzHpSEMwTBzGHK1BKAP1UPQxFqnFswBmek2Xt4KinaB` |

| Campaign (demo, fictional sponsor) | Address | Rebate |
|---|---|---|
| Helius Infra Credits | `5MqeRrZPT72AQZgWGm6mzuQxeQ4uLN5rBbGecqWv84ve` | 5% |
| Jupiter Swap Rebates | `7NF8Y4teYRcTjuv8FGQdJU2yNbMtZDaGeTpkgF9E3LSo` | 3% |
| Ironforge Compute Rewards | `Efv1nPo8t57okFJzJyH4ygmzqh47V446AF5sbTueq3DK` | 7.5% |

These campaign names are fictional demo data seeded for the Explorer UI, not real partnerships. Seed script: `agent_trust_layer/scripts/seed-devnet-demo.mjs` (deterministic keys, safe to re-run).

## Monetization: coupons for agents

Agen has two revenue legs, both native to the spend-gate design rather than bolted on:

1. **Sponsored rules ("coupons for agents").** A brand (an infra provider, a marketplace, anyone who wants agent traffic) funds a rebate pool tied to its own destination wallets. Orgs "clip the coupon" for their agents; agents that pay the sponsor's destinations within policy earn a rebate back into their compartment. Agen skims a protocol fee (`fee_bps`, seeded at 250 bps / 2.5% on devnet) at funding time — the one point in the whole system where a fee is taken, so the actual spend and rebate hot paths stay fee-free.
2. **Co-signer marketplace.** Human-in-the-loop approval is a requirement, not a nuisance — so let people get paid for it. Anyone can list as a co-signer with a per-approval fee; a policy names them as its `human_cosigner`, and the fee is paid from the compartment on a successful approval (skipped silently if the compartment can't afford it — a service fee never blocks an approved settlement).

Full design, lifecycle, and anti-farming reasoning: [`docs/CAMPAIGNS.md`](docs/CAMPAIGNS.md).

## Security posture

- **65 LiteSVM unit tests** across 13 files (37 pre-existing + 28 added this release for the protocol/campaign/sponsored-spend/cosigner surface), covering every instruction, all policy-block paths, window resets, co-signed approval, close→recreate, and blast-radius isolation.
- **Trident fuzz harness** (`agent_trust_layer/trident-tests/`) encodes invariants I1–I8 (conservation, cap-safety, blast-radius) and has run clean (0 panics / 0 invariant breaks across 100k+ invocations) against the pre-campaign surface. The campaign/cosigner invariants are not yet fuzzed — tracked as a roadmap item.
- **Surfpool E2E** (`agent_trust_layer/integration/`) runs the full pre-campaign lifecycle against a real mainnet-forked USDC mint: 49/49 assertions passing. Campaign-flow E2E is roadmap.
- **Security audit:** [`agent_trust_layer/docs/audits/SECURITY-AUDIT-2026-07-31.md`](agent_trust_layer/docs/audits/SECURITY-AUDIT-2026-07-31.md) — **predates the campaign/cosigner feature**; see the dated addendum at the bottom of that file for what's new and what a follow-up pass should cover.
- **Devnet only, unaudited for mainnet.** Do not point this at real funds. See the audit's mainnet-readiness checklist before any mainnet deployment.

## Repo map

```
agen-demo/
├── agent_trust_layer/
│   ├── programs/agent_trust_layer/   On-chain program (Rust, Anchor 1.1.2)
│   ├── app/                          Vite + React 19 SPA — Simple / Explore / How we built it / Advanced
│   ├── integration/                  Surfpool E2E demo (real mainnet-forked USDC)
│   ├── trident-tests/                Fuzz harness (Trident)
│   ├── scripts/                      Devnet seed + smoke-test scripts
│   ├── formal/                       qedgen formal-verification spec scaffold
│   └── docs/audits/                  Security audit report
├── brand/                            Logo, brand guide, landing page
├── docs/                             Architecture, campaigns, build journal, Solana 101
└── .github/workflows/                CI: build/fmt/clippy/test, fuzz, E2E
```

## Docs index

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — account model, instruction reference, PDA seeds, policy-gate semantics, events, frontend data flow, CU table.
- [`docs/CAMPAIGNS.md`](docs/CAMPAIGNS.md) — sponsored-rules design: actors, lifecycle, anti-farming decisions, monetization math, co-signer marketplace, roadmap.
- [`docs/BUILD-JOURNAL.md`](docs/BUILD-JOURNAL.md) — how this got built, from market research to a fuzzed and audited program.
- [`docs/SOLANA-101.md`](docs/SOLANA-101.md) — Solana fundamentals taught through this repo's own code, for web2 developers new to the chain.
- [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md) — run-of-show for recording the product demo.
- [`agent_trust_layer/app/README.md`](agent_trust_layer/app/README.md) — frontend setup, modes, test-mint flow.
- [`agent_trust_layer/integration/README.md`](agent_trust_layer/integration/README.md) — Surfpool E2E demo.
- [`agent_trust_layer/docs/audits/SECURITY-AUDIT-2026-07-31.md`](agent_trust_layer/docs/audits/SECURITY-AUDIT-2026-07-31.md) — security audit + addendum.
