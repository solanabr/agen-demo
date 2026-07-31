#!/usr/bin/env node
// Proves the agent_trust_layer program enforces its per-payment spending cap on devnet.
//
// Usage:
//   node scripts/test-spending-cap.mjs [path/to/agent-keypair.json]
//
// Defaults to /Users/azrael/Developer/GigaClaude/demo-thu/agent1.json
//
// This script resolves imports against ../app/node_modules and the IDL at
// ../app/src/idl/agent_trust_layer.idl.json, so it must remain physically inside
// agent_trust_layer/scripts/ (sibling of agent_trust_layer/app/).

import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "../app");
const require = createRequire(path.join(appDir, "package.json"));

// Resolve @coral-xyz/anchor, @solana/web3.js, @solana/spl-token from the app's node_modules.
const anchor = require(require.resolve("@coral-xyz/anchor", { paths: [appDir] }));
const web3 = require(require.resolve("@solana/web3.js", { paths: [appDir] }));
const splToken = require(require.resolve("@solana/spl-token", { paths: [appDir] }));

const {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  SystemProgram,
  sendAndConfirmTransaction,
} = web3;
const { getAccount } = splToken;
const { AnchorProvider, Program, BN, EventParser, BorshCoder, Wallet } = anchor;

const IDL = JSON.parse(
  fs.readFileSync(path.join(appDir, "src/idl/agent_trust_layer.idl.json"), "utf8")
);

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const RPC_URL =
  "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi");

const COMPARTMENT = new PublicKey("7yQDUAWAbUWqTohBerBLZuPUAyyi1noSW4dcf3vgf8zC");
const POLICY = new PublicKey("FVwBs3FgFugz2FHFGLZTCG4vftSe7DYArXDbTyR2bhLY");
const REPUTATION = new PublicKey("6p4NtmNktTZFVbubAPHFAToXm9LiN65Qio8cFRDsdwiU");
const COMPARTMENT_ATA = new PublicKey("7QdXY5kGXmzKoYjB1cFKfeB5BeYUBg9Nmd5srvYHSaee");
const DESTINATION_ATA = new PublicKey("HYJurrSVaVrieGmFcaScE8rDFU6HHBGN9Xyv22sPa136");
const MINT = new PublicKey("697bthmuJ4MN6XaHsCqXHyx5P99Yf8cTeD4ZC5rVaAUo");

const DEPLOYER_KEYPAIR_PATH = path.resolve(
  __dirname,
  "../keys/deployer.json"
);
const DEFAULT_AGENT_KEYPAIR_PATH =
  "/Users/azrael/Developer/GigaClaude/demo-thu/agent1.json";

const USDC = (n) => new BN(n).mul(new BN(1_000_000)); // 6 decimals

function explorerUrl(sig) {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

function loadKeypair(p) {
  const raw = JSON.parse(fs.readFileSync(p, "utf8"));
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

async function decodeAccount(program, accountName, pubkey) {
  const info = await program.provider.connection.getAccountInfo(pubkey);
  if (!info) return null;
  return program.coder.accounts.decode(accountName, info.data);
}

async function getTokenBalance(connection, ata) {
  try {
    const acc = await getAccount(connection, ata);
    return acc.amount; // bigint
  } catch (e) {
    return null;
  }
}

async function main() {
  const agentKeypairPath = process.argv[2] || DEFAULT_AGENT_KEYPAIR_PATH;

  console.log("=".repeat(78));
  console.log("agent_trust_layer :: spending-cap enforcement proof (LIVE DEVNET)");
  console.log("=".repeat(78));
  console.log(`RPC:              ${RPC_URL}`);
  console.log(`Program ID:       ${PROGRAM_ID.toBase58()}`);
  console.log(`Agent keypair:    ${agentKeypairPath}`);

  const connection = new Connection(RPC_URL, "confirmed");
  const agentKeypair = loadKeypair(agentKeypairPath);
  console.log(`Agent authority:  ${agentKeypair.publicKey.toBase58()}`);

  const adjustments = [];

  // -------------------------------------------------------------------
  // Ensure agent has fee SOL
  // -------------------------------------------------------------------
  const balLamports = await connection.getBalance(agentKeypair.publicKey);
  const balSol = balLamports / web3.LAMPORTS_PER_SOL;
  console.log(`Agent SOL balance: ${balSol}`);

  if (balSol < 0.02) {
    console.log(
      `Agent SOL balance below 0.02 — funding ~0.05 SOL from deployer keypair...`
    );
    const deployer = loadKeypair(DEPLOYER_KEYPAIR_PATH);
    const deployerBal = await connection.getBalance(deployer.publicKey);
    console.log(
      `Deployer (${deployer.publicKey.toBase58()}) balance: ${
        deployerBal / web3.LAMPORTS_PER_SOL
      } SOL`
    );

    const transferIx = SystemProgram.transfer({
      fromPubkey: deployer.publicKey,
      toPubkey: agentKeypair.publicKey,
      lamports: 0.05 * web3.LAMPORTS_PER_SOL,
    });
    const tx = new Transaction().add(transferIx);
    const fundSig = await sendAndConfirmTransaction(connection, tx, [deployer], {
      commitment: "confirmed",
    });
    console.log(`Funded agent with 0.05 SOL. sig=${fundSig}`);
    console.log(`  ${explorerUrl(fundSig)}`);
    adjustments.push(
      `Funded agent1 (${agentKeypair.publicKey.toBase58()}) with 0.05 SOL from deployer.json (tx ${fundSig}) because its balance was below 0.02 SOL.`
    );
  }

  // -------------------------------------------------------------------
  // Resolve token program from mint owner (do not assume)
  // -------------------------------------------------------------------
  const mintInfo = await connection.getAccountInfo(MINT);
  if (!mintInfo) throw new Error(`Mint account ${MINT.toBase58()} not found`);
  const TOKEN_PROGRAM_ID = mintInfo.owner;
  console.log(`Mint owner (token program): ${TOKEN_PROGRAM_ID.toBase58()}`);
  const expectedClassic = new PublicKey(
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
  );
  if (!TOKEN_PROGRAM_ID.equals(expectedClassic)) {
    adjustments.push(
      `Mint token program was NOT the classic SPL Token program; used ${TOKEN_PROGRAM_ID.toBase58()} instead.`
    );
  }

  // -------------------------------------------------------------------
  // Build Anchor program (explicit accounts, no auto-PDA resolution)
  // -------------------------------------------------------------------
  const wallet = new Wallet(agentKeypair);
  const provider = new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  const program = new Program(IDL, provider);
  const eventParser = new EventParser(PROGRAM_ID, new BorshCoder(IDL));

  function buildAgentSpendIx(amountBN) {
    return program.methods
      .agentSpend(amountBN)
      .accounts({
        agentAuthority: agentKeypair.publicKey,
        compartment: COMPARTMENT,
        policy: POLICY,
        reputation: REPUTATION,
        compartmentAta: COMPARTMENT_ATA,
        destinationAta: DESTINATION_ATA,
        mint: MINT,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();
  }

  async function sendAgentSpend(amountBN, label) {
    const ix = await buildAgentSpendIx(amountBN);
    const tx = new Transaction().add(ix);
    const sig = await sendAndConfirmTransaction(connection, tx, [agentKeypair], {
      commitment: "confirmed",
    });
    console.log(`\n[${label}] tx signature: ${sig}`);
    console.log(`  ${explorerUrl(sig)}`);
    return sig;
  }

  async function decodeAuditEvent(sig) {
    const tx = await connection.getTransaction(sig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    const logs = tx?.meta?.logMessages ?? [];
    const events = [];
    for (const evt of eventParser.parseLogs(logs)) {
      events.push(evt);
    }
    return events.find((e) => e.name === "AuditEvent") ?? null;
  }

  async function snapshotState(label) {
    const [compartmentBal, destBal, reputation, policy] = await Promise.all([
      getTokenBalance(connection, COMPARTMENT_ATA),
      getTokenBalance(connection, DESTINATION_ATA),
      decodeAccount(program, "reputationRecord", REPUTATION),
      decodeAccount(program, "policy", POLICY),
    ]);
    console.log(`\n--- ${label} ---`);
    console.log(`compartment_ata balance: ${compartmentBal}`);
    console.log(`destination_ata balance: ${destBal}`);
    console.log(
      `reputation: spend_count=${reputation?.spendCount} violations_blocked=${reputation?.violationsBlocked} total_settled=${reputation?.totalSettled}`
    );
    console.log(`policy.spent_in_window: ${policy?.spentInWindow}`);
    return { compartmentBal, destBal, reputation, policy };
  }

  // -------------------------------------------------------------------
  // BEFORE state
  // -------------------------------------------------------------------
  const before = await snapshotState("BEFORE");

  // -------------------------------------------------------------------
  // Step 2: within-limits payment (80 USDC)
  // -------------------------------------------------------------------
  const settledSig = await sendAgentSpend(USDC(80), "SETTLED (80 USDC, within limits)");
  const settledEvent = await decodeAuditEvent(settledSig);
  console.log(
    `  AuditEvent: blocked=${settledEvent?.data.blocked} reason=${settledEvent?.data.reason} amount=${settledEvent?.data.amount}`
  );

  // -------------------------------------------------------------------
  // Step 3: over per-tx cap, under threshold (150 USDC) -> recorded BLOCK, tx succeeds
  // -------------------------------------------------------------------
  const blockedSig = await sendAgentSpend(
    USDC(150),
    "BLOCKED (150 USDC, over per-tx max, recorded not reverted)"
  );
  const blockedEvent = await decodeAuditEvent(blockedSig);
  console.log(
    `  AuditEvent: blocked=${blockedEvent?.data.blocked} reason=${blockedEvent?.data.reason} amount=${blockedEvent?.data.amount}`
  );

  // -------------------------------------------------------------------
  // Step 4 (optional): over approval threshold (300 USDC) -> should REVERT
  // -------------------------------------------------------------------
  let revertedSig = null;
  let revertedErrorMsg = null;
  try {
    revertedSig = await sendAgentSpend(
      USDC(300),
      "ATTEMPT (300 USDC, over approval threshold, expect revert)"
    );
    console.log("  WARNING: expected this tx to revert with 6003, but it succeeded!");
  } catch (e) {
    revertedErrorMsg = e?.message ?? String(e);
    console.log(`\n[REVERTED as expected] 300 USDC over-threshold spend rejected.`);
    console.log(`  Error: ${revertedErrorMsg}`);
    const hasExpectedCode =
      revertedErrorMsg.includes("6003") ||
      revertedErrorMsg.includes("AboveThresholdRequiresApproval");
    if (!hasExpectedCode) {
      console.log(
        "  NOTE: error did not clearly reference 6003/AboveThresholdRequiresApproval; inspect manually."
      );
    }
  }

  // -------------------------------------------------------------------
  // AFTER state
  // -------------------------------------------------------------------
  const after = await snapshotState("AFTER");

  // -------------------------------------------------------------------
  // Assertions / PASS-FAIL summary
  // -------------------------------------------------------------------
  console.log("\n" + "=".repeat(78));
  console.log("ASSERTIONS");
  console.log("=".repeat(78));

  const failures = [];

  const destDelta =
    after.destBal !== null && before.destBal !== null
      ? after.destBal - before.destBal
      : null;
  const expectedDestDelta = 80_000000n;
  const destOk = destDelta === expectedDestDelta;
  console.log(
    `destination_ata moved by ${destDelta} (expected ${expectedDestDelta}) -> ${
      destOk ? "PASS" : "FAIL"
    }`
  );
  if (!destOk) failures.push("destination_ata balance delta mismatch");

  const compDelta =
    after.compartmentBal !== null && before.compartmentBal !== null
      ? before.compartmentBal - after.compartmentBal
      : null;
  const compOk = compDelta === expectedDestDelta;
  console.log(
    `compartment_ata decreased by ${compDelta} (expected ${expectedDestDelta}) -> ${
      compOk ? "PASS" : "FAIL"
    }`
  );
  if (!compOk) failures.push("compartment_ata balance delta mismatch");

  const violationsDelta =
    Number(after.reputation?.violationsBlocked ?? 0) -
    Number(before.reputation?.violationsBlocked ?? 0);
  const violationsOk = violationsDelta === 1;
  console.log(
    `reputation.violations_blocked increased by ${violationsDelta} (expected 1) -> ${
      violationsOk ? "PASS" : "FAIL"
    }`
  );
  if (!violationsOk) failures.push("violations_blocked delta mismatch");

  const spendCountDelta =
    Number(after.reputation?.spendCount ?? 0) -
    Number(before.reputation?.spendCount ?? 0);
  const spendCountOk = spendCountDelta === 1;
  console.log(
    `reputation.spend_count increased by ${spendCountDelta} (expected 1) -> ${
      spendCountOk ? "PASS" : "FAIL"
    }`
  );
  if (!spendCountOk) failures.push("spend_count delta mismatch");

  const blockedEventOk =
    blockedEvent?.data.blocked === true && Number(blockedEvent?.data.reason) === 1;
  console.log(
    `blocked tx AuditEvent: blocked=${blockedEvent?.data.blocked} reason=${blockedEvent?.data.reason} (expected blocked=true reason=1) -> ${
      blockedEventOk ? "PASS" : "FAIL"
    }`
  );
  if (!blockedEventOk) failures.push("blocked AuditEvent mismatch");

  const settledEventOk =
    settledEvent?.data.blocked === false && Number(settledEvent?.data.reason) === 0;
  console.log(
    `settled tx AuditEvent: blocked=${settledEvent?.data.blocked} reason=${settledEvent?.data.reason} (expected blocked=false reason=0) -> ${
      settledEventOk ? "PASS" : "FAIL"
    }`
  );
  if (!settledEventOk) failures.push("settled AuditEvent mismatch");

  console.log("\n" + "=".repeat(78));
  console.log("SIGNATURES");
  console.log("=".repeat(78));
  console.log(`SETTLED (80 USDC):  ${settledSig}`);
  console.log(`  ${explorerUrl(settledSig)}`);
  console.log(`BLOCKED (150 USDC): ${blockedSig}`);
  console.log(`  ${explorerUrl(blockedSig)}`);
  if (revertedSig) {
    console.log(`REVERTED-BUT-SUCCEEDED (300 USDC, unexpected): ${revertedSig}`);
    console.log(`  ${explorerUrl(revertedSig)}`);
  } else if (revertedErrorMsg) {
    console.log(`REVERTED (300 USDC): tx never confirmed, error: ${revertedErrorMsg}`);
  }

  if (adjustments.length) {
    console.log("\n" + "=".repeat(78));
    console.log("ADJUSTMENTS MADE");
    console.log("=".repeat(78));
    for (const a of adjustments) console.log(`- ${a}`);
  }

  console.log("\n" + "=".repeat(78));
  if (failures.length === 0) {
    console.log("RESULT: PASS — spending cap enforcement verified on live devnet.");
    console.log("=".repeat(78));
    process.exit(0);
  } else {
    console.log(`RESULT: FAIL — ${failures.length} assertion(s) failed:`);
    for (const f of failures) console.log(`  - ${f}`);
    console.log("=".repeat(78));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error("\nFATAL ERROR:", e);
  process.exit(1);
});
