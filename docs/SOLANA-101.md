# Solana 101, taught through this repo

For a developer who knows web2 (or EVM) but is new to Solana. Every concept below points at real code in this repo instead of a toy example — read the referenced file after each section.

## Accounts, not contracts

On Ethereum, a smart contract owns its own storage — a `mapping(address => uint256) balances` lives *inside* the contract. Solana flips this: a program is stateless executable code, and all state lives in separate **accounts** the program merely has permission to write to. `agent_trust_layer` never stores a "database" of orgs — it defines an account *type*, `Treasury`, and every org that calls `initialize_treasury` gets its own separate account of that type.

Look at `agent_trust_layer/programs/agent_trust_layer/src/state.rs`. `Treasury` is a plain Rust struct with a `#[account]` macro on it:

```rust
#[account]
#[derive(InitSpace)]
pub struct Treasury {
    pub authority: Pubkey,
    pub mint: Pubkey,
    pub total_deposited: u64,
    // ...
}
```

Every field is just bytes on-chain. There's no query language — to read it, a client fetches the account by address and deserializes the bytes back into this struct. The nine account types in this program (`Treasury`, `AgentCompartment`, `Policy`, `ReputationRecord`, `PendingSpend`, `ProtocolConfig`, `Campaign`, `CouponClip`, `CosignerListing`) are nine separate kinds of "rows" that can exist anywhere on Solana, each owned by this one program.

## What a PDA is

A normal Solana address has a private key. A **Program Derived Address (PDA)** doesn't — it's computed deterministically from a program ID plus a list of "seeds" (arbitrary bytes), and because it has no private key, only the program that derived it can ever "sign" for it (via `invoke_signed`, using those same seeds as proof). This is how a program can control funds without any human or bot holding a key to them.

Every account type in this program lives at a PDA. The seed map (see [`docs/ARCHITECTURE.md`](ARCHITECTURE.md#pda-seed-map) for the full table):

```
treasury    = ["treasury", org_authority]
compartment = ["compartment", treasury, agent_authority]
policy      = ["policy", compartment]
reputation  = ["reputation", agent_authority]
```

Walk `agent_trust_layer/app/src/lib/pda.ts` — it's the client-side mirror of the exact same derivation the Rust program does:

```typescript
export function treasuryPda(orgAuthority: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [enc("treasury"), orgAuthority.toBuffer()],
    PROGRAM_ID,
  );
}
```

Anyone — the frontend, a script, another program — can compute an org's treasury address just by knowing the org's public key, with zero on-chain lookups. That's the practical payoff of PDAs: addresses are *derivable*, not assigned.

The second return value, `bump`, matters more than it looks. `findProgramAddressSync` tries seed variations until it finds one that produces an address *off* the ed25519 curve (a requirement for PDAs); the `bump` byte is whichever variation worked. This program computes that bump once, at account creation, and stores it in the account (`treasury.bump = ctx.bumps.treasury`) — every later instruction reuses the stored bump instead of re-searching for it, which is both an Anchor rule and a real compute-unit saving (searching costs roughly 1,500 CU; reading a stored byte costs nothing).

## Why Anchor

Anchor is a framework that turns "write out account-ownership and signer checks by hand every time" into declarative annotations. Open `agent_trust_layer/programs/agent_trust_layer/src/instructions/agent_spend.rs` and look at the `AgentSpend` struct:

```rust
#[account(
    has_one = mint,
    seeds = [COMPARTMENT_SEED, compartment.treasury.as_ref(), agent_authority.key().as_ref()],
    bump = compartment.bump,
    constraint = compartment.agent_authority == agent_authority.key() @ AtlError::Unauthorized,
)]
pub compartment: Account<'info, AgentCompartment>,
```

Before the instruction's own logic ever runs, Anchor has already: deserialized this account and checked its discriminator matches `AgentCompartment`, confirmed its address equals the PDA derived from exactly these seeds (rejecting a forged address), confirmed the stored bump matches, confirmed `compartment.mint` equals whatever `mint` account was also passed in, and confirmed the `agent_authority` signer field matches the compartment's own stored agent. Every one of those is a real vulnerability class in raw Solana programs (wrong-owner accounts, PDA substitution, missing signer checks) collapsed into five lines a reviewer can actually read. This is also why the `.claude/rules/anchor.md` house rules in this repo insist on storing bumps and validating every account — Anchor makes it easy to be correct, but only if you use the constraints instead of skipping them.

## Rent and Associated Token Accounts (ATAs)

Every Solana account pays **rent** — actually a one-time deposit that makes the account "rent-exempt" for as long as it exists, refunded when the account is closed. This is why `close_compartment` (`agent_trust_layer/programs/agent_trust_layer/src/instructions/close_compartment.rs`) matters beyond bookkeeping: it sweeps residual USDC back to the treasury, then closes the compartment's token account and the `AgentCompartment`/`Policy` accounts themselves, and the SOL that was locked as rent flows back to the org. Nothing in Solana auto-garbage-collects; closing is an explicit instruction.

USDC (or any SPL token) balances don't live inside `Treasury` or `AgentCompartment` — a wallet or PDA's token balance lives in a separate **token account**, and the standard, deterministic address for "this owner's account for this specific mint" is called an **Associated Token Account (ATA)**. `create_compartment` creates the compartment's ATA with `associated_token::mint = mint, associated_token::authority = compartment` — meaning the compartment *PDA* is the owner of that token account, and only this program (by signing with the compartment's seeds) can move funds out of it. That's the entire mechanism behind blast-radius isolation: an agent's compartment ATA is a distinct token account from every other agent's, and no key on Earth other than this program's signed PDA authority can touch it.

## Events as logs

Solana programs don't write to a database — they emit **events**, which are really just structured data written into the transaction's log messages (`msg!` output, base64-encoded). There's no built-in event index; anyone who wants a queryable history has to read transaction logs and decode them.

`agent_trust_layer/programs/agent_trust_layer/src/events.rs` defines `AuditEvent` and four others with the `#[event]` macro. `agent_trust_layer/app/src/hooks/useAuditEvents.ts` shows the two ways a client consumes them: a backfill pass over `connection.getSignaturesForAddress(PROGRAM_ID)` that fetches each transaction and decodes its logs with an `EventParser`, and a live subscription via `program.addEventListener("auditEvent", ...)` for anything that happens after the page loads. There is no backend service in this repo doing that decoding server-side — the browser does it directly against the RPC, which is normal for a Solana dApp at this scale and part of why "no indexer" is a legitimate architecture, not a shortcut.

## Devnet vs. mainnet

Solana runs several networks with the same code but separate ledgers: **mainnet-beta** (real money, real consequences), **devnet** (a public test network with a faucet, used for exactly this kind of development and demo), and **localnet** (a validator on your own machine). This entire program is deployed only on devnet, at `3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi`, using a devnet-only test USDC mint minted by the project's own deployer key — it is not connected to real USDC or real value in any way, and the root README says so explicitly. Moving something like this to mainnet is not a config change; see the mainnet-readiness checklist at the bottom of [`agent_trust_layer/docs/audits/SECURITY-AUDIT-2026-07-31.md`](../agent_trust_layer/docs/audits/SECURITY-AUDIT-2026-07-31.md) for what actually has to happen first (upgrade authority, independent audit, formal-verification hardening, and more).

## Going from zero

1. **Install the toolchain.** Rust (`rustup`, pinned to `1.89.0` here via `agent_trust_layer/rust-toolchain.toml`), the Solana CLI / Agave, and Anchor 1.1.2 (`avm install 1.1.2`).
2. **Clone and build.** `cd agent_trust_layer && anchor build` — this compiles the program and regenerates the IDL. `cargo test` runs the 65 LiteSVM unit tests without touching any network — a good first signal that your toolchain matches what this program expects.
3. **Run the frontend against devnet.** `cd app && npm install && npm run dev`, with `VITE_RPC_URL` set per [`agent_trust_layer/app/README.md`](../agent_trust_layer/app/README.md). Connect a devnet wallet, use the Devnet Setup panel to mint yourself test tokens (or paste the seeded test mint), and click through Simple mode — it's the fastest way to see PDAs, ATAs, and events stop being abstract.
4. **Read the tests as documentation.** `agent_trust_layer/programs/agent_trust_layer/tests/` is executable spec: `test_blast_radius.rs` shows exactly what a cross-compartment attack attempt looks like and why it fails; `test_approval.rs` shows the full human co-sign round trip; `test_cu.rs` shows how to measure compute units instruction-by-instruction. Reading a test that asserts a specific error code (`AtlError::CosignerCannotBeAgent`, error 6012) is often a faster way to understand a security constraint than reading the constraint itself.
5. **Trace one full instruction, start to finish.** Pick `agent_spend` — the account struct in `instructions/agent_spend.rs`, the seed map in [`docs/ARCHITECTURE.md`](ARCHITECTURE.md), the client-side PDA derivation in `app/src/lib/pda.ts`, the actual call site in `app/src/lib/actions.ts`, and the resulting `AuditEvent` in `app/src/hooks/useAuditEvents.ts`. Once one instruction is traceable end to end, the rest of the program reads as variations on the same pattern.
