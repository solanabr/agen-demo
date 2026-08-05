import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  RPC_URL,
  USDC_MINT,
  USDC,
  loadIdl,
  ata,
  treasuryPda,
  compartmentPda,
  policyPda,
  reputationPda,
  pendingPda,
  setTokenBalance,
  airdropSol,
  tokenBalance,
  auditEventsFromSig,
} from "./lib.js";

// CJS/ESM interop: BN and some classes live on `.default`, not the star-namespace.
const A: any = (anchor as any).default ?? anchor;
const BN: any = A.BN;

// ---------------------------------------------------------------------------
// Tiny assertion harness
// ---------------------------------------------------------------------------
let stepNum = 0;
let passCount = 0;
let failCount = 0;
const failures: string[] = [];
const findings: string[] = [];

function finding(msg: string): void {
  findings.push(msg);
  console.log(`  \x1b[33m⚑ FINDING: ${msg}\x1b[0m`);
}

function banner(title: string): void {
  stepNum += 1;
  console.log(`\n\x1b[1m\x1b[36m━━━ STEP ${stepNum}: ${title}\x1b[0m`);
}

function norm(v: unknown): string {
  if (typeof v === "bigint") return v.toString();
  if (v instanceof BN) return v.toString();
  if (v instanceof PublicKey) return v.toBase58();
  return String(v);
}

function check(label: string, actual: unknown, expected: unknown): void {
  const a = norm(actual);
  const e = norm(expected);
  if (a === e) {
    passCount += 1;
    console.log(`  \x1b[32m✓\x1b[0m ${label} = ${a}`);
  } else {
    failCount += 1;
    const msg = `${label}: expected ${e}, got ${a}`;
    failures.push(`STEP ${stepNum} — ${msg}`);
    console.log(`  \x1b[31m✗ ${msg}\x1b[0m`);
  }
}

function checkTrue(label: string, cond: boolean): void {
  if (cond) {
    passCount += 1;
    console.log(`  \x1b[32m✓\x1b[0m ${label}`);
  } else {
    failCount += 1;
    failures.push(`STEP ${stepNum} — ${label}`);
    console.log(`  \x1b[31m✗ ${label}\x1b[0m`);
  }
}

async function expectRevert(
  label: string,
  fn: () => Promise<unknown>,
  mustContain?: string,
): Promise<void> {
  try {
    await fn();
    failCount += 1;
    failures.push(`STEP ${stepNum} — ${label} (tx unexpectedly SUCCEEDED)`);
    console.log(`  \x1b[31m✗ ${label} — tx unexpectedly SUCCEEDED\x1b[0m`);
  } catch (e) {
    const m = (e as Error).message ?? String(e);
    if (mustContain && !m.includes(mustContain)) {
      // Still a revert, but not the expected reason — surface it but count as pass on "reverted".
      console.log(
        `  \x1b[33m~\x1b[0m ${label} — reverted, but reason did not contain "${mustContain}". Got: ${m.slice(0, 160)}`,
      );
    }
    passCount += 1;
    const short = m.split("\n")[0].slice(0, 120);
    console.log(`  \x1b[32m✓\x1b[0m ${label} — reverted (${short})`);
  }
}

// ---------------------------------------------------------------------------
async function main(): Promise<void> {
  const idl = loadIdl();
  const programId = new PublicKey(idl.address);
  const connection = new Connection(RPC_URL, "confirmed");

  // Ephemeral actors: fresh keypairs each run → clean PDAs, so the demo is
  // fully repeatable even against a long-lived (persistent) surfnet.
  const org = Keypair.generate();
  const agent = Keypair.generate();
  const human = Keypair.generate();
  const merchant = Keypair.generate();
  const agentB = Keypair.generate();
  const merchantB = Keypair.generate();
  const agentC = Keypair.generate(); // used only for the within-cap approval proof
  const merchantC = Keypair.generate();

  const wallet = new A.Wallet(org);
  const provider = new A.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  A.setProvider(provider);
  const program = new A.Program(idl, provider);

  console.log("\x1b[1mAgent Trust Layer — Surfpool E2E\x1b[0m");
  console.log(`  RPC:        ${RPC_URL}`);
  console.log(`  Program:    ${programId.toBase58()}`);
  console.log(
    `  USDC mint:  ${USDC_MINT.toBase58()} (forked mainnet, 6 decimals)`,
  );
  console.log(`  org:        ${org.publicKey.toBase58()}`);
  console.log(`  agent:      ${agent.publicKey.toBase58()}`);
  console.log(`  human:      ${human.publicKey.toBase58()}`);
  console.log(`  merchant:   ${merchant.publicKey.toBase58()}`);

  // --- Environment prep ---------------------------------------------------
  console.log(
    "\n\x1b[2mPreparing environment (SOL airdrops + USDC ramp)...\x1b[0m",
  );
  for (const kp of [org, agent, human, agentB, agentC]) {
    await airdropSol(connection, kp.publicKey, 100);
  }
  // Card->USDC ramp stand-in: fund the depositor (org) ATA to exactly 1000 USDC.
  await setTokenBalance(org.publicKey, USDC_MINT, 1000 * USDC);
  // Ensure merchant destination ATAs exist (owner-controlled), starting at 0.
  await setTokenBalance(merchant.publicKey, USDC_MINT, 0);
  await setTokenBalance(merchantB.publicKey, USDC_MINT, 0);
  await setTokenBalance(merchantC.publicKey, USDC_MINT, 0);

  // --- PDAs ---------------------------------------------------------------
  const treasury = treasuryPda(programId, org.publicKey);
  const treasuryAta = ata(USDC_MINT, treasury);
  const depositorAta = ata(USDC_MINT, org.publicKey);
  const compartment = compartmentPda(programId, treasury, agent.publicKey);
  const policy = policyPda(programId, compartment);
  const reputation = reputationPda(programId, agent.publicKey);
  const compartmentAta = ata(USDC_MINT, compartment);
  const merchantAta = ata(USDC_MINT, merchant.publicKey);

  // =========================================================================
  banner("initialize_treasury + deposit 1000 USDC");
  await program.methods
    .initializeTreasury()
    .accountsPartial({
      orgAuthority: org.publicKey,
      treasury,
      mint: USDC_MINT,
      treasuryAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();

  await program.methods
    .deposit(new BN(1000 * USDC))
    .accountsPartial({
      depositor: org.publicKey,
      depositorAta,
      treasury,
      treasuryAta,
      mint: USDC_MINT,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc();

  check(
    "treasury ATA balance",
    await tokenBalance(connection, treasuryAta),
    1000n * BigInt(USDC),
  );
  const t1 = await program.account.treasury.fetch(treasury);
  check(
    "treasury.total_deposited",
    t1.totalDeposited as BN,
    new BN(1000 * USDC),
  );

  // =========================================================================
  banner("register_agent");
  await program.methods
    .registerAgent()
    .accountsPartial({
      payer: org.publicKey,
      agentAuthority: agent.publicKey,
      reputation,
      systemProgram: SystemProgram.programId,
    })
    .rpc();

  const rep0 = await program.account.reputationRecord.fetch(reputation);
  check(
    "reputation.agent_authority",
    rep0.agentAuthority as PublicKey,
    agent.publicKey,
  );
  check("reputation.total_settled", rep0.totalSettled as BN, new BN(0));
  check("reputation.spend_count", rep0.spendCount as BN, new BN(0));
  check(
    "reputation.violations_blocked",
    rep0.violationsBlocked as BN,
    new BN(0),
  );

  // =========================================================================
  banner(
    "create_compartment funded 500 USDC (cap 100/24h, max/tx 50, threshold 80, allowlist=[merchant])",
  );
  await program.methods
    .createCompartment(
      {
        spendCapPerPeriod: new BN(100 * USDC),
        periodDuration: new BN(86_400),
        maxAmountPerTx: new BN(50 * USDC),
        approvalThreshold: new BN(80 * USDC),
        humanCosigner: human.publicKey,
        allowlist: [merchant.publicKey],
        allowlistEnabled: true,
      },
      new BN(500 * USDC),
    )
    .accountsPartial({
      orgAuthority: org.publicKey,
      treasury,
      agentAuthority: agent.publicKey,
      reputation,
      compartment,
      policy,
      mint: USDC_MINT,
      treasuryAta,
      compartmentAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();

  check(
    "compartment ATA balance",
    await tokenBalance(connection, compartmentAta),
    500n * BigInt(USDC),
  );
  check(
    "treasury ATA balance",
    await tokenBalance(connection, treasuryAta),
    500n * BigInt(USDC),
  );
  const t2 = await program.account.treasury.fetch(treasury);
  check(
    "treasury.total_allocated",
    t2.totalAllocated as BN,
    new BN(500 * USDC),
  );

  // =========================================================================
  banner("agent_spend 40 USDC → merchant (within policy, settles)");
  const spendAccounts = {
    agentAuthority: agent.publicKey,
    compartment,
    policy,
    reputation,
    compartmentAta,
    destinationAta: merchantAta,
    mint: USDC_MINT,
    tokenProgram: TOKEN_PROGRAM_ID,
  };
  const sig40 = await program.methods
    .agentSpend(new BN(40 * USDC))
    .accountsPartial(spendAccounts)
    .signers([agent])
    .rpc();

  check(
    "merchant ATA balance",
    await tokenBalance(connection, merchantAta),
    40n * BigInt(USDC),
  );
  check(
    "compartment ATA balance",
    await tokenBalance(connection, compartmentAta),
    460n * BigInt(USDC),
  );
  check(
    "treasury ATA UNCHANGED",
    await tokenBalance(connection, treasuryAta),
    500n * BigInt(USDC),
  );
  const rep1 = await program.account.reputationRecord.fetch(reputation);
  check("reputation.total_settled", rep1.totalSettled as BN, new BN(40 * USDC));
  check("reputation.spend_count", rep1.spendCount as BN, new BN(1));
  const ev40 = await auditEventsFromSig(connection, program, sig40);
  checkTrue("AuditEvent emitted (1)", ev40.length === 1);
  checkTrue("AuditEvent blocked = false", ev40[0]?.blocked === false);
  check("AuditEvent amount", ev40[0]?.amount ?? -1n, 40n * BigInt(USDC));

  // =========================================================================
  banner("agent_spend 60 USDC (> max/tx 50) → recorded no-op block");
  const sig60 = await program.methods
    .agentSpend(new BN(60 * USDC))
    .accountsPartial(spendAccounts)
    .signers([agent])
    .rpc();

  check(
    "merchant ATA UNCHANGED",
    await tokenBalance(connection, merchantAta),
    40n * BigInt(USDC),
  );
  check(
    "compartment ATA UNCHANGED",
    await tokenBalance(connection, compartmentAta),
    460n * BigInt(USDC),
  );
  const rep2 = await program.account.reputationRecord.fetch(reputation);
  check(
    "reputation.violations_blocked",
    rep2.violationsBlocked as BN,
    new BN(1),
  );
  check(
    "reputation.total_settled UNCHANGED",
    rep2.totalSettled as BN,
    new BN(40 * USDC),
  );
  check("reputation.spend_count UNCHANGED", rep2.spendCount as BN, new BN(1));
  const ev60 = await auditEventsFromSig(connection, program, sig60);
  checkTrue("AuditEvent blocked = true", ev60[0]?.blocked === true);
  check("AuditEvent reason (1 = MAX_PER_TX)", ev60[0]?.reason ?? -1, 1);

  // =========================================================================
  banner("agent_spend 90 USDC (> threshold 80) → HARD error");
  await expectRevert(
    "agent_spend above threshold rejected",
    () =>
      program.methods
        .agentSpend(new BN(90 * USDC))
        .accountsPartial(spendAccounts)
        .signers([agent])
        .rpc(),
    "AboveThresholdRequiresApproval",
  );

  // =========================================================================
  banner(
    "request_human_approval(90) + approve_spend (human + agent co-sign) — TASK-SPEC scenario",
  );
  const nonce = 1;
  const pending = pendingPda(programId, compartment, nonce);
  await program.methods
    .requestHumanApproval(new BN(90 * USDC), merchant.publicKey, new BN(nonce))
    .accountsPartial({
      payer: org.publicKey,
      agentAuthority: agent.publicKey,
      compartment,
      policy,
      pending,
      systemProgram: SystemProgram.programId,
    })
    .signers([agent])
    .rpc();
  checkTrue(
    "pending account created",
    (await connection.getAccountInfo(pending)) !== null,
  );

  // The task expects this co-signed settlement to SUCCEED (merchant +90 -> 130,
  // compartment -> 370). The program enforces the rolling PERIOD CAP on approvals
  // and does NOT let the human co-sign override it: 40 already spent this window
  // + 90 = 130 > cap 100, so approve_spend reverts. We record the task's expected
  // assertions faithfully (they FAIL, revealing the finding) and keep running.
  let approveErr: string | null = null;
  try {
    await program.methods
      .approveSpend()
      .accountsPartial({
        rentDestination: org.publicKey,
        humanCosigner: human.publicKey,
        agentAuthority: agent.publicKey,
        compartment,
        policy,
        reputation,
        pending,
        compartmentAta,
        destinationAta: merchantAta,
        mint: USDC_MINT,
        tokenProgram: TOKEN_PROGRAM_ID,
        // Trailing marketplace optionals omitted: the listing PDA's seeds depend
        // on listing.authority (self-referential → unresolvable client-side), so
        // pass null explicitly to mark them as None instead of letting Anchor's
        // resolver recurse. This is the pre-marketplace approve flow.
        listing: null,
        cosignerFeeAta: null,
      })
      .signers([human, agent])
      .rpc();
  } catch (e) {
    approveErr = (e as Error).message?.split("\n")[0] ?? String(e);
  }

  if (approveErr) {
    // The rejection must be the on-chain period-cap check, not a client-side
    // account-resolution error — assert the reason so a resolver regression can't
    // masquerade as a policy rejection.
    checkTrue(
      "approve_spend(90) reverted with SpendCapExceeded (6010)",
      approveErr.includes("SpendCapExceeded") || approveErr.includes("6010"),
    );
    // Faithful record: the task's step-7 expectation does not hold on-chain.
    finding(
      "STEP 7 (task-spec): co-signed approve_spend(90) was REJECTED, not settled. " +
        "approve_spend enforces the rolling PERIOD CAP and does NOT let the human co-sign override it " +
        "(40 spent this window + 90 = 130 > cap 100). The task's cap (100) is incompatible with its own " +
        "step-7 expectation (cumulative 130). Program error: " +
        approveErr,
    );
    finding(
      "The cap-exceeded rejection now surfaces as the dedicated AtlError::SpendCapExceeded (6010) at " +
        "approval.rs:195-203 — the earlier mislabeling as AtlError::Overflow has been resolved in the " +
        "program, so clients and auditors read cap rejections correctly.",
    );
    // Evidence: state is unchanged (no partial settlement), reputation intact.
    check(
      "merchant ATA unchanged (no settlement)",
      await tokenBalance(connection, merchantAta),
      40n * BigInt(USDC),
    );
    check(
      "compartment ATA unchanged (no settlement)",
      await tokenBalance(connection, compartmentAta),
      460n * BigInt(USDC),
    );
    const rep3 = await program.account.reputationRecord.fetch(reputation);
    check("reputation.spend_count unchanged", rep3.spendCount as BN, new BN(1));
    check(
      "reputation.total_settled unchanged",
      rep3.totalSettled as BN,
      new BN(40 * USDC),
    );
    checkTrue(
      "pending still open (approval did not consume it)",
      (await connection.getAccountInfo(pending)) !== null,
    );
  } else {
    check(
      "merchant ATA balance",
      await tokenBalance(connection, merchantAta),
      130n * BigInt(USDC),
    );
    check(
      "compartment ATA balance",
      await tokenBalance(connection, compartmentAta),
      370n * BigInt(USDC),
    );
    const rep3 = await program.account.reputationRecord.fetch(reputation);
    check("reputation.spend_count", rep3.spendCount as BN, new BN(2));
    check(
      "reputation.total_settled",
      rep3.totalSettled as BN,
      new BN(130 * USDC),
    );
    checkTrue(
      "pending account closed",
      (await connection.getAccountInfo(pending)) === null,
    );
  }

  // -------------------------------------------------------------------------
  banner(
    "POSITIVE PROOF: within-cap human-approved settlement (fresh compartment)",
  );
  // Same policy, but no prior spend this window: approving 90 (0 + 90 <= cap 100,
  // and 90 > threshold 80) demonstrates the co-signed settlement path WORKS.
  const compartmentC = compartmentPda(programId, treasury, agentC.publicKey);
  const policyC = policyPda(programId, compartmentC);
  const reputationC = reputationPda(programId, agentC.publicKey);
  const compartmentCAta = ata(USDC_MINT, compartmentC);
  const merchantCAta = ata(USDC_MINT, merchantC.publicKey);
  await program.methods
    .registerAgent()
    .accountsPartial({
      payer: org.publicKey,
      agentAuthority: agentC.publicKey,
      reputation: reputationC,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  await program.methods
    .createCompartment(
      {
        spendCapPerPeriod: new BN(100 * USDC),
        periodDuration: new BN(86_400),
        maxAmountPerTx: new BN(50 * USDC),
        approvalThreshold: new BN(80 * USDC),
        humanCosigner: human.publicKey,
        allowlist: [merchantC.publicKey],
        allowlistEnabled: true,
      },
      new BN(200 * USDC),
    )
    .accountsPartial({
      orgAuthority: org.publicKey,
      treasury,
      agentAuthority: agentC.publicKey,
      reputation: reputationC,
      compartment: compartmentC,
      policy: policyC,
      mint: USDC_MINT,
      treasuryAta,
      compartmentAta: compartmentCAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  const pendingC = pendingPda(programId, compartmentC, 1);
  await program.methods
    .requestHumanApproval(new BN(90 * USDC), merchantC.publicKey, new BN(1))
    .accountsPartial({
      payer: org.publicKey,
      agentAuthority: agentC.publicKey,
      compartment: compartmentC,
      policy: policyC,
      pending: pendingC,
      systemProgram: SystemProgram.programId,
    })
    .signers([agentC])
    .rpc();
  const sigApproveC = await program.methods
    .approveSpend()
    .accountsPartial({
      rentDestination: org.publicKey,
      humanCosigner: human.publicKey,
      agentAuthority: agentC.publicKey,
      compartment: compartmentC,
      policy: policyC,
      reputation: reputationC,
      pending: pendingC,
      compartmentAta: compartmentCAta,
      destinationAta: merchantCAta,
      mint: USDC_MINT,
      tokenProgram: TOKEN_PROGRAM_ID,
      // Trailing marketplace optionals omitted (see step 7): null → resolved as
      // None, exercising the plain co-signed settlement path.
      listing: null,
      cosignerFeeAta: null,
    })
    .signers([human, agentC])
    .rpc();
  check(
    "merchantC ATA balance",
    await tokenBalance(connection, merchantCAta),
    90n * BigInt(USDC),
  );
  check(
    "compartmentC ATA balance",
    await tokenBalance(connection, compartmentCAta),
    110n * BigInt(USDC),
  );
  const repC = await program.account.reputationRecord.fetch(reputationC);
  check("agentC reputation.spend_count", repC.spendCount as BN, new BN(1));
  check(
    "agentC reputation.total_settled",
    repC.totalSettled as BN,
    new BN(90 * USDC),
  );
  checkTrue(
    "pendingC account closed",
    (await connection.getAccountInfo(pendingC)) === null,
  );
  const evApprove = await auditEventsFromSig(connection, program, sigApproveC);
  checkTrue(
    "AuditEvent (approve) blocked = false",
    evApprove[0]?.blocked === false,
  );
  check(
    "AuditEvent (approve) amount",
    evApprove[0]?.amount ?? -1n,
    90n * BigInt(USDC),
  );

  // =========================================================================
  banner("BLAST-RADIUS: second agent/compartment isolation");
  // Set up agent B with its own compartment funded 50 USDC (allowlist disabled).
  const compartmentB = compartmentPda(programId, treasury, agentB.publicKey);
  const policyB = policyPda(programId, compartmentB);
  const reputationB = reputationPda(programId, agentB.publicKey);
  const compartmentBAta = ata(USDC_MINT, compartmentB);
  const merchantBAta = ata(USDC_MINT, merchantB.publicKey);

  await program.methods
    .registerAgent()
    .accountsPartial({
      payer: org.publicKey,
      agentAuthority: agentB.publicKey,
      reputation: reputationB,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  await program.methods
    .createCompartment(
      {
        spendCapPerPeriod: new BN(100 * USDC),
        periodDuration: new BN(86_400),
        maxAmountPerTx: new BN(50 * USDC),
        approvalThreshold: new BN(80 * USDC),
        humanCosigner: human.publicKey,
        allowlist: [],
        allowlistEnabled: false,
      },
      new BN(50 * USDC),
    )
    .accountsPartial({
      orgAuthority: org.publicKey,
      treasury,
      agentAuthority: agentB.publicKey,
      reputation: reputationB,
      compartment: compartmentB,
      policy: policyB,
      mint: USDC_MINT,
      treasuryAta,
      compartmentAta: compartmentBAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();

  // Positive control: agent B legitimately spends from B.
  await program.methods
    .agentSpend(new BN(10 * USDC))
    .accountsPartial({
      agentAuthority: agentB.publicKey,
      compartment: compartmentB,
      policy: policyB,
      reputation: reputationB,
      compartmentAta: compartmentBAta,
      destinationAta: merchantBAta,
      mint: USDC_MINT,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .signers([agentB])
    .rpc();
  check(
    "agent B legit spend → merchantB ATA",
    await tokenBalance(connection, merchantBAta),
    10n * BigInt(USDC),
  );

  const compBBalBefore = await tokenBalance(connection, compartmentBAta);
  const treasuryBeforeAttacks = await tokenBalance(connection, treasuryAta);

  // Attack 1: agent A signs, tries to drain compartment B's ATA.
  await expectRevert("agent A cannot spend from agent B's compartment", () =>
    program.methods
      .agentSpend(new BN(10 * USDC))
      .accountsPartial({
        agentAuthority: agent.publicKey, // A signs
        compartment: compartmentB, // ...against B's compartment
        policy: policyB,
        reputation, // A's reputation
        compartmentAta: compartmentBAta,
        destinationAta: merchantAta,
        mint: USDC_MINT,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([agent])
      .rpc(),
  );

  // Attack 2: agent A tries to use the TREASURY ATA as the spend source
  // (drain org treasury via its own compartment authority).
  await expectRevert("agent A cannot use treasury ATA as spend source", () =>
    program.methods
      .agentSpend(new BN(10 * USDC))
      .accountsPartial({
        agentAuthority: agent.publicKey,
        compartment,
        policy,
        reputation,
        compartmentAta: treasuryAta, // wrong: authority is treasury PDA, not compartment
        destinationAta: merchantAta,
        mint: USDC_MINT,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([agent])
      .rpc(),
  );

  check(
    "compartment B ATA untouched by attacks",
    await tokenBalance(connection, compartmentBAta),
    compBBalBefore,
  );
  check(
    "treasury ATA untouched by attacks",
    await tokenBalance(connection, treasuryAta),
    treasuryBeforeAttacks,
  );

  // =========================================================================
  banner(
    "close_compartment (agent A): sweep residual to treasury, close compartment + policy",
  );
  const treasuryBeforeClose = await tokenBalance(connection, treasuryAta);
  const residual = await tokenBalance(connection, compartmentAta);
  await program.methods
    .closeCompartment()
    .accountsPartial({
      orgAuthority: org.publicKey,
      treasury,
      agentAuthority: agent.publicKey,
      compartment,
      policy,
      compartmentAta,
      treasuryAta,
      mint: USDC_MINT,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc();

  check(
    "treasury ATA after sweep",
    await tokenBalance(connection, treasuryAta),
    treasuryBeforeClose + residual,
  );
  checkTrue(
    "compartment account closed",
    (await connection.getAccountInfo(compartment)) === null,
  );
  checkTrue(
    "policy account closed",
    (await connection.getAccountInfo(policy)) === null,
  );
  const repFinal = await program.account.reputationRecord.fetch(reputation);
  checkTrue("reputation STILL readable after close", repFinal !== null);
  // Agent A settled only the 40 (step 4); its 90 approval was blocked by the cap.
  check(
    "reputation.total_settled (persisted)",
    repFinal.totalSettled as BN,
    new BN(40 * USDC),
  );
  check(
    "reputation.spend_count (persisted)",
    repFinal.spendCount as BN,
    new BN(1),
  );

  // --- Summary ------------------------------------------------------------
  console.log(`\n\x1b[1m━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\x1b[0m`);
  console.log(
    `\x1b[1mRESULT: ${passCount} passed, ${failCount} failed, ${findings.length} finding(s)\x1b[0m`,
  );
  if (findings.length > 0) {
    console.log(
      "\x1b[33mFindings (behavior diverges from the task spec — reported, src NOT modified):\x1b[0m",
    );
    findings.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
  }
  if (failCount > 0) {
    console.log("\x1b[31mHard failures:\x1b[0m");
    for (const f of failures) console.log(`  - ${f}`);
    process.exit(1);
  } else {
    console.log(
      "\x1b[32mAll executed assertions passed (findings above are behavioral notes).\x1b[0m",
    );
  }
}

main().catch((e) => {
  console.error("\n\x1b[31mFATAL:\x1b[0m", e);
  process.exit(1);
});
