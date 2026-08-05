# agent_trust_layer — Surfpool E2E integration

End-to-end integration demo of the `agent_trust_layer` Anchor 1.0 program, run against
**Surfpool** (a local mainnet-fork validator) using the **real mainnet USDC mint**
(`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`, 6 decimals). Every step is executed
on-chain and asserted against fetched account state and decoded `AuditEvent`s.

Everything here is self-contained under `integration/`. It does not touch
`programs/`, `trident-tests/`, or the frontend `app/`.

## Run it

```bash
cd integration
npm install
npm run demo
```

`npm run demo` (→ `scripts/run-demo.sh`) is fully self-contained:

1. Reuses a surfnet on `:8899` if one is already up; otherwise boots one
   (`surfpool start --no-tui --no-deploy`, mainnet fork), airdropping the deployer.
2. Deploys `../target/deploy/agent_trust_layer.so` at program id
   `3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi`.
3. Runs `src/demo.ts` (all 10 steps + assertions).
4. Tears down the surfnet it started.

To run just the assertions against an already-running surfnet:

```bash
ATL_RPC_URL=http://127.0.0.1:8899 npx tsx src/demo.ts
```

Actors (org, agent, human, merchant, agent B/C, merchants) are **freshly generated
each run**, so PDAs are always clean and the demo is repeatable even against a
long-lived surfnet. USDC is provisioned via the surfpool cheatcode
`surfnet_setTokenAccount` (the off-chain card→USDC ramp stand-in); SOL via
`requestAirdrop`.

## Environment expectations

- `surfpool`, `solana` CLI, `node`/`npm` on PATH.
- Deployer keypair at `../keys/deployer.json` (airdropped SOL on the surfnet).
- Outbound RPC so surfpool can lazily fork mainnet accounts (the USDC mint).

## Client choice: Anchor TS client (documented deviation)

The repo's TS rules prefer a **kit-native Codama** client on `@solana/kit`. This demo
instead uses **`@coral-xyz/anchor@0.31.1` + `@solana/web3.js@1.x` + `@solana/spl-token`**,
the acceptable documented fallback, because:

- It is a **headless multi-signer script**, not a browser app. `approve_spend` needs
  three co-signers (rent payer + human cosigner + agent); Anchor's `.signers([...])`
  handles this directly, and its `BorshCoder`/`EventParser` decode `AuditEvent`s from
  tx logs with no extra plumbing.
- `@coral-xyz/anchor@0.31.1` is already proven to install and run in this environment
  (the frontend `app/` uses the same pin), removing the kit v6/v7 + `@solana-program/*`
  peer-dependency risk for a one-shot E2E.

The Anchor 0.31 client reads the new-format IDL (`address` + `discriminator` arrays)
emitted by anchor-cli 1.1.2 directly from `../target/idl/agent_trust_layer.json`.

CJS/ESM note: under ESM, `BN`/`EventParser` are only on the module's `.default`, not the
star-namespace — `src/lib.ts` and `src/demo.ts` resolve a runtime namespace accordingly.

## What the run asserts (captured, real output)

| Step | Action | Key assertions (all ✓) |
|------|--------|------------------------|
| 1 | initialize_treasury + deposit 1000 | treasury ATA = 1000, `total_deposited` = 1000 |
| 2 | register_agent | reputation created, counters 0 |
| 3 | create_compartment (fund 500; cap 100/24h, max/tx 50, threshold 80, allowlist=[merchant]) | compartment ATA 500, treasury ATA 500, `total_allocated` 500 |
| 4 | agent_spend 40 | merchant +40, compartment 460, treasury **unchanged** 500, `total_settled` 40, `spend_count` 1, AuditEvent `blocked:false` |
| 5 | agent_spend 60 (> max/tx 50) | no-op block: balances unchanged, `violations_blocked` 1, AuditEvent `blocked:true reason:1` |
| 6 | agent_spend 90 (> threshold 80) | **hard error** `AboveThresholdRequiresApproval` |
| 7 | request_human_approval(90) + approve_spend | **FINDING** (see below): co-sign **reverts** `SpendCapExceeded` (6010); state unchanged, pending stays open |
| 8 | within-cap co-signed approval (fresh compartment) | merchantC +90, compartmentC 110, `spend_count` 1, pending closed, AuditEvent `blocked:false` — **approval path proven working** |
| 9 | blast radius (2nd agent/compartment) | agent B legit spend ok; agent A → B's compartment **reverts** (`ConstraintSeeds` 2006); agent A → treasury ATA as source **reverts** (`ConstraintTokenOwner` 2015); B + treasury untouched |
| 10 | close_compartment | residual swept to treasury; compartment + policy closed; **reputation still readable** and persisted |

Result: **50 passed, 0 failed, 2 findings.**

## Findings (behavior diverges from the task spec — reported, `src/` NOT modified)

1. **`approve_spend` enforces the rolling period cap and the human co-sign does not
   override it.** With the task's parameters — cap 100/24h, 40 already spent in step 4,
   then approving 90 — the cumulative 130 > 100, so `approve_spend` reverts at
   `programs/agent_trust_layer/src/instructions/approval.rs:164`. This is consistent with
   the handler's own comment ("Human co-sign overrides per-tx max and the threshold, but
   NOT the period cap or allowlist"), so the **task's step-7 expectation (a successful 90
   settlement) is incompatible with its own cap of 100**. Open question for the program
   owners: is the cap *meant* to bind human-approved, above-threshold spends? If so, note
   that whenever `remaining_cap < approval_threshold`, the human-approval path becomes
   unusable (any allowed above-threshold amount necessarily exceeds the remaining cap) —
   which undercuts the feature's purpose. Step 8 demonstrates the path working when the
   window has room (0 spent + 90 ≤ 100).

2. **(Resolved) The cap-exceeded rejection now uses a dedicated `SpendCapExceeded`
   variant.** Earlier the `require!(... <= spend_cap_per_period, ...)` reported the
   policy-limit violation as `AtlError::Overflow` ("Arithmetic overflow"), which clients
   and auditors would misread as an arithmetic bug. The program now throws
   `AtlError::SpendCapExceeded` (6010, "Spend would exceed the rolling period cap") at
   `approval.rs:195-203`, so cap rejections read correctly. The demo asserts this exact
   error in step 7.

Finding 1 is a design question for the program owners; finding 2 has been resolved in
`programs/**`.
