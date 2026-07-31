# Build journal

How Agen went from a market-research question to a fuzzed, audited, devnet-deployed program with a real frontend. Written for hackathon builders who want to see the actual sequence — including the parts that didn't work the first time.

## Market research first, code second

The starting question was narrow: is there a real, unaddressed gap in "agentic payments" on Solana? A pass through 5,400+ Solana hackathon projects (via Colosseum Copilot) found a crowded cluster — "Solana AI Agent Infrastructure" contained 325 projects with roughly a 4.3% win rate, and the field overindexed on stablecoin-payment rails and DePIN/oracle plumbing. Gap analysis pointed at something specific and empty: a **control plane** layer sitting above the payment rails — policy, budgets, approval, audit — rather than another rail itself.

The first thesis: a policy vault per organization plus a B2B dashboard for budgets, batch approval, and an audit log, layered over existing agentic-payment rails (x402, AP2). It matched a confirmed winner pattern, attacked a real-looking gap, and was a product/UX play rather than new cryptography — complementary to payment-rail projects, not competing with them.

## The gap wasn't empty — the moat had to change

A second research pass, this time asking who's already operating in production rather than who won a hackathon, found **Mercantill**: a company that had already built almost exactly the control-plane thesis — spend control and audit trails for AI agents, built on Squads Grid — and placed 4th in the Stablecoins category ($10k) at a prior Cypherpunk hackathon. The premise of a blue ocean collapsed on contact; spend-control-for-agents is a red ocean contested by funded incumbents (Payman, Lithic, Visa, Mastercard, Stripe all have some version of this).

That forced the real question: not "is there a dashboard gap" but "what would make this defensible if ten teams built the same dashboard." Two answers held up:

1. **Non-custodial, protocol-neutral policy enforcement.** Most competitors are custodial middleware sitting in front of a payment rail. A policy vault that's non-custodial and works above *any* rail is structurally different, not just better-designed.
2. **Portable, on-chain reputation.** An agent's track record shouldn't live inside one vendor's database and vanish when the org relationship ends. Keying reputation to the agent's own signing key, independent of any org, is a data-network-effect moat competitors' architectures don't have by default.

Market sizing backed the bet regardless of who else was building: agentic commerce projected from ~$7.7B (2026) toward $65.5B by 2033, with some models running to $1.5T in agentic payments by 2030, against a stablecoin ecosystem that already moved $33T in 2025.

## Architecture: four accounts, then the build

With the thesis settled, a design pass locked the account model that everything else builds on: `Treasury` (org), `AgentCompartment` (per-agent isolated sub-vault), `Policy` (spend rules, one per compartment), `ReputationRecord` (global, portable, keyed to the agent). The isolation comes from PDA seed derivation and Anchor's signer constraints, not from application logic — a compromised agent's blast radius is structurally bounded to its own compartment.

Toolchain: Anchor 1.1.2, Solana 3.1.10 (Agave), Surfpool 1.2.1. Nine instruction handlers went in against a LiteSVM test template. The build was clean on the first pass — `.so` at 382 KB, IDL with 9 instructions and 5 accounts, `cargo fmt` and `cargo clippy -D warnings` both clean, and the `program_autofixer` tool returned zero issues on the core program.

## Phase A: the stack-overflow that wasn't obvious

Unit tests and a Trident fuzz harness went in parallel. Fuzzing found nothing wrong immediately — the first real bug came from live devnet use: `create_compartment` deterministically aborted at runtime with a stack-offset failure. The initial read was that the warning was cosmetic; it wasn't. Root cause: `CreateCompartment`'s account context held too many heavy typed accounts inline — `Policy` alone is 320 bytes — and stacked past the 4 KB BPF stack limit once Anchor's account-validation machinery was on the stack alongside them.

The fix was the standard Anchor remedy: wrap the oversized contexts (`CreateCompartment`, `ApproveSpend`, `CloseCompartment`) in `Box<Account<'info, T>>` to move them to the heap. That single change took a previously-aborting instruction to a clean success and unblocked every downstream test that depended on a compartment existing. One test failure remained after the fix — not a program bug, but a test fixture that had been manually minting the compartment ATA instead of exercising the real funding CPI, which the stack fix exposed by finally letting that code path run.

With the fix live, fuzzing came back clean: `blast_attack` (deliberately trying cross-compartment fund movement) ran 7,151 times with zero successes: isolation held. `create_compartment` succeeded 6,000/6,000 times with zero panics, confirming the `Box<>` fix under load, not just under the unit tests.

The fixed binary was hot-upgraded onto the already-deployed devnet program ID (`3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi`) — no redeploy, no address change, same IDL (boxing doesn't change the interface).

## Phase B–C: E2E, then two adversaries

A Surfpool integration demo (mainnet-forked real USDC, not a mock) exercised the full lifecycle end-to-end: happy-path spend, a policy block, a hard-error above-threshold attempt, co-signed approval, blast-radius attack attempts, treasury exit, and compartment close with sweep — 49 assertions, all passing, and it surfaced two findings that fed into the next phase.

Rather than one more general review, two adversarial passes ran in parallel with distinct mandates: one on architecture soundness (does the reputation system resist gaming, are there missing lifecycle features like key rotation, is the policy surface doing more than it needs to), one on compute-unit optimization of the hot path. Both were told explicitly to bias against scope creep — a hackathon submission benefits from being minimal and defensible, not maximal.

Two real findings came out of that combined with the E2E pass, and both got fixed:

- **H1 (High):** `human_cosigner` was unconstrained. If an org set the cosigner equal to the agent's own key, Solana's signature deduplication meant one agent signature could satisfy both `Signer` roles in `approve_spend` — the agent silently self-approving its own above-threshold spends, nullifying the entire human-approval gate. Fixed with `require!(human_cosigner != agent)` in both `create_compartment` and `set_policy`, surfaced as error code 6012 (`CosignerCannotBeAgent`).
- **M1 (Low-Medium):** a compartment's PDA address is deterministic from `(treasury, agent)`, so closing and recreating a compartment reuses the same address. A `PendingSpend` staged under the old compartment's policy could still be approved against the freshly recreated one. Fixed by requiring `pending.created_at >= compartment.created_at` in `approve_spend`, surfaced as error code 6013 (`StalePending`).

Both guards got explicit unit tests asserting the exact error codes, and a full fuzz re-run against the patched binary — plus targeted fuzzing of `withdraw_treasury` (7,299 invocations) and `close_compartment` (3,032 invocations) — came back at zero crashes.

## Phase D: formal tooling and the audit

`qedgen` (a formal-verification spec tool) ran a mainnet-upgrade-safety `readiness` check and returned UNSAFE — not because of any runtime vulnerability, but because of upgrade-evolvability gaps: no version-prefix byte on any account struct, missing `_reserved` padding on two of them, unpinned account/event discriminators. These are exactly the kind of thing that only matters if the program is upgraded later, which it was (twice, in fact, across this build). `qedgen adapt` generated a `.qedspec` scaffold covering every handler and error variant; full Lean 4 proof generation needs an API key that wasn't available in this environment, so that step is documented as remaining work rather than skipped silently.

Three security auditors ran in parallel — program-level, economic/reputation-logic, and infrastructure/supply-chain — and their findings were consolidated into a single report (`agent_trust_layer/docs/audits/SECURITY-AUDIT-2026-07-31.md`). The infrastructure pass caught two real Critical issues unrelated to the program itself: a live Helius API key hardcoded as a fallback across several frontend/script files, and an unprotected raw keypair file at the repo root. Both were remediated in the repo (key stripped from source, keypair gitignored) — but both required the human user to actually rotate the exposed credentials, which the audit calls out explicitly as a required follow-up action, not something a repo fix can complete on its own.

## This release: campaigns, explorer, and the honest trade-off

The feature that shipped in this release — sponsored-rules campaigns and a co-signer marketplace ("coupons for agents," detailed in [`docs/CAMPAIGNS.md`](CAMPAIGNS.md)) — is what turns the control-plane thesis into something with a monetization story instead of just a safety story. It added four new accounts (`ProtocolConfig`, `Campaign`, `CouponClip`, `CosignerListing`), four new instruction files, and 28 new tests across four new test files plus one added case, without touching the shared policy-evaluation function that every spend path depends on — a deliberate choice to avoid the two paths (`agent_spend` and `agent_spend_sponsored`) ever drifting apart.

It also grew the compiled program past its original on-chain allocation budget. Rather than requesting a new allocation mid-release, the release profile moved from `opt-level = 3` to `opt-level = "s"` to fit the existing budget — a real trade-off, disclosed rather than hidden: the hot-path spend instruction's CU cost rose from roughly 23,500 to roughly 27,800. That's the kind of decision this journal exists to be honest about; see [`docs/ARCHITECTURE.md`](ARCHITECTURE.md#compute-units) for the full CU table and the reasoning for not just reverting it.

The frontend grew an Explore mode alongside the existing Simple/Advanced split — a wallet-less, program-wide view (ecosystem stats, campaign directory, agent leaderboard, co-signer directory) that feature-detects whether the connected RPC's IDL carries the new campaign accounts yet, so it degrades to a placeholder instead of erroring against a program that hasn't been upgraded on that endpoint.

What's explicitly not done yet, tracked rather than glossed over: campaign/cosigner invariants aren't in the Trident fuzz harness, campaign flows aren't in the Surfpool E2E suite, and the security audit predates this feature entirely (see the dated addendum at the bottom of the audit report). None of that blocks a hackathon submission; all of it blocks a mainnet one.
