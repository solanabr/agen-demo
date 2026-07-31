#!/usr/bin/env node
// Seeds realistic demo data on devnet: orgs, agents, compartments, campaigns,
// coupon clips, spend bursts (settled / blocked / reverted / rebated), an
// approval round-trip, and co-signer listings — everything the Explorer shows.
//
// Usage:
//   node scripts/seed-devnet-demo.mjs
//
// Idempotent: org/agent/sponsor keys are derived deterministically, init-style
// instructions are skipped when their account already exists, and progress is
// mirrored to scripts/.seed-state.json (gitignored). Campaign/cosigner phases
// auto-activate once the upgraded IDL (with createCampaign etc.) is in
// ../app/src/idl/. Safe to re-run; spends always execute to add fresh activity.
//
// This script resolves imports against ../app/node_modules and the IDL at
// ../app/src/idl/agent_trust_layer.idl.json, so it must remain physically
// inside agent_trust_layer/scripts/.

import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "../app");
const require = createRequire(path.join(appDir, "package.json"));

const anchor = require(require.resolve("@coral-xyz/anchor", { paths: [appDir] }));
const web3 = require(require.resolve("@solana/web3.js", { paths: [appDir] }));
const splToken = require(require.resolve("@solana/spl-token", { paths: [appDir] }));

const { Connection, Keypair, PublicKey, Transaction, SystemProgram, sendAndConfirmTransaction } =
  web3;
const { AnchorProvider, Program, BN, Wallet } = anchor;
const {
  createMint,
  getOrCreateAssociatedTokenAccount,
  getAssociatedTokenAddressSync,
  mintTo,
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} = splToken;

const IDL = JSON.parse(
  fs.readFileSync(path.join(appDir, "src/idl/agent_trust_layer.idl.json"), "utf8")
);

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const RPC_URL = process.env.VITE_RPC_URL || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi");
const DEPLOYER_KEYPAIR_PATH = path.resolve(__dirname, "../keys/deployer.json");
const STATE_PATH = path.join(__dirname, ".seed-state.json");
const SEND_GAP_MS = 500;
const PROTOCOL_FEE_BPS = 250;

const USDC = (n) => new BN(Math.round(n * 1_000_000));
const explorerUrl = (sig) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Agent names are `agent/<orgIdx>/<agentIdx>` derived keys — appending agents
// to an existing org or new orgs at the end keeps all prior PDAs stable.
const ORGS = [
  { name: "Acme Research", agents: ["research-scout", "paper-buyer", "citation-checker"] },
  { name: "Nimbus Ops", agents: ["infra-bot", "oncall-agent", "cost-optimizer"] },
  { name: "Vector Labs", agents: ["data-curator", "eval-runner", "label-buyer"] },
  { name: "Meridian Desk", agents: ["fx-quoter", "settlement-bot", "invoice-payer"] },
  { name: "Halcyon Studio", agents: ["asset-buyer", "render-agent", "license-bot"] },
  { name: "Southbank Collective", agents: ["bounty-payer", "grant-scout", "event-agent"] },
];

// Fictional-but-plausible sponsored-rule campaigns ("coupons for agents").
const CAMPAIGNS = [
  { key: "helius", name: "Helius Infra Credits", rebateBps: 500, maxRebate: 25, fund: 400 },
  { key: "jupiter", name: "Jupiter Swap Rebates", rebateBps: 300, maxRebate: 15, fund: 300 },
  { key: "ironforge", name: "Ironforge Compute Rewards", rebateBps: 750, maxRebate: 30, fund: 250 },
  { key: "triton", name: "Triton RPC Cashback", rebateBps: 400, maxRebate: 20, fund: 350 },
  { key: "shadow", name: "Shadow Storage Credits", rebateBps: 600, maxRebate: 18, fund: 220 },
  { key: "pyth", name: "Pyth Data Rebates", rebateBps: 250, maxRebate: 12, fund: 280 },
];

const COSIGNERS = [
  { key: "guardian-alice", fee: 0.5 },
  { key: "guardian-bob", fee: 1 },
  { key: "guardian-carol", fee: 0.25 },
  { key: "sentinel-dao", fee: 2 },
  { key: "guardian-eve", fee: 0.75 },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function derivedKeypair(label) {
  const seed = createHash("sha256").update(`agen-demo/${label}`).digest();
  return Keypair.fromSeed(Uint8Array.from(seed));
}

function loadKeypair(p) {
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8"))));
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
  } catch {
    return {};
  }
}

function saveState(state) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

const pdas = {
  treasury: (org) =>
    PublicKey.findProgramAddressSync([Buffer.from("treasury"), org.toBuffer()], PROGRAM_ID)[0],
  compartment: (treasury, agent) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from("compartment"), treasury.toBuffer(), agent.toBuffer()],
      PROGRAM_ID
    )[0],
  policy: (compartment) =>
    PublicKey.findProgramAddressSync([Buffer.from("policy"), compartment.toBuffer()], PROGRAM_ID)[0],
  reputation: (agent) =>
    PublicKey.findProgramAddressSync([Buffer.from("reputation"), agent.toBuffer()], PROGRAM_ID)[0],
  pending: (compartment, nonce) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from("pending"), compartment.toBuffer(), new BN(nonce).toArrayLike(Buffer, "le", 8)],
      PROGRAM_ID
    )[0],
  protocol: () => PublicKey.findProgramAddressSync([Buffer.from("protocol")], PROGRAM_ID)[0],
  campaign: (sponsor, id) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from("campaign"), sponsor.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8)],
      PROGRAM_ID
    )[0],
  clip: (campaign, compartment) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from("clip"), campaign.toBuffer(), compartment.toBuffer()],
      PROGRAM_ID
    )[0],
  cosigner: (authority) =>
    PublicKey.findProgramAddressSync([Buffer.from("cosigner"), authority.toBuffer()], PROGRAM_ID)[0],
};

const ata = (owner, mint) => getAssociatedTokenAddressSync(mint, owner, true);

function nameBytes(s) {
  const out = new Array(32).fill(0);
  const bytes = Buffer.from(s, "utf8");
  for (let i = 0; i < Math.min(bytes.length, 32); i++) out[i] = bytes[i];
  return out;
}

async function main() {
  console.log("=".repeat(78));
  console.log("agen :: devnet demo seeder");
  console.log("=".repeat(78));
  console.log(`RPC:        ${RPC_URL}`);
  console.log(`Program:    ${PROGRAM_ID.toBase58()}`);

  const connection = new Connection(RPC_URL, "confirmed");
  const deployer = loadKeypair(DEPLOYER_KEYPAIR_PATH);
  console.log(`Deployer:   ${deployer.publicKey.toBase58()}`);
  const state = loadState();

  const provider = new AnchorProvider(connection, new Wallet(deployer), {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  const program = new Program(IDL, provider);
  const hasCampaigns = typeof program.methods.createCampaign === "function";
  console.log(`Campaign instructions in IDL: ${hasCampaigns ? "yes" : "NO (core-only seed)"}`);

  const exists = async (pubkey) => (await connection.getAccountInfo(pubkey)) !== null;

  let sent = 0;
  async function sendTx(label, ixPromiseOrTx, signers) {
    await sleep(SEND_GAP_MS);
    const tx =
      ixPromiseOrTx instanceof Transaction
        ? ixPromiseOrTx
        : new Transaction().add(await ixPromiseOrTx);
    for (let attempt = 0; ; attempt++) {
      try {
        const sig = await sendAndConfirmTransaction(connection, tx, signers, {
          commitment: "confirmed",
        });
        sent += 1;
        console.log(`  [tx ${String(sent).padStart(3)}] ${label}`);
        console.log(`           ${explorerUrl(sig)}`);
        return sig;
      } catch (e) {
        const msg = e?.message ?? String(e);
        if (attempt === 0 && (msg.includes("429") || msg.includes("Too Many Requests"))) {
          console.log(`  [retry] rate-limited on "${label}", backing off 3s...`);
          await sleep(3_000);
          continue;
        }
        throw e;
      }
    }
  }

  // -------------------------------------------------------------------
  // Phase 1: derive + fund keys
  // -------------------------------------------------------------------
  console.log("\n--- Phase 1: keys & funding ---");
  const orgKeys = ORGS.map((o, i) => derivedKeypair(`org/${i}`));
  const orgAgents = ORGS.map((o, i) => o.agents.map((_, j) => derivedKeypair(`agent/${i}/${j}`)));
  const agentKeys = orgAgents.flat();
  const sponsorKeys = CAMPAIGNS.map((c) => derivedKeypair(`sponsor/${c.key}`));
  const vendorKeys = CAMPAIGNS.map((c) => derivedKeypair(`vendor/${c.key}`));
  const cosignerKeys = COSIGNERS.map((c) => derivedKeypair(`cosigner/${c.key}`));

  const fundTargets = [
    ...orgKeys.map((k) => [k.publicKey, 0.1]),
    ...agentKeys.map((k) => [k.publicKey, 0.03]),
    ...sponsorKeys.map((k) => [k.publicKey, 0.05]),
    ...cosignerKeys.map((k) => [k.publicKey, 0.02]),
  ];
  const fundTx = new Transaction();
  let fundCount = 0;
  for (const [pk, sol] of fundTargets) {
    const bal = await connection.getBalance(pk);
    if (bal < sol * web3.LAMPORTS_PER_SOL * 0.5) {
      fundTx.add(
        SystemProgram.transfer({
          fromPubkey: deployer.publicKey,
          toPubkey: pk,
          lamports: Math.round(sol * web3.LAMPORTS_PER_SOL),
        })
      );
      fundCount += 1;
    }
  }
  if (fundCount > 0) {
    await sendTx(`fund ${fundCount} demo keys from deployer`, fundTx, [deployer]);
  } else {
    console.log("  all demo keys already funded");
  }

  // -------------------------------------------------------------------
  // Phase 2: test mint (deployer is mint authority; paste into the app's
  // "use an existing mint" field in Devnet Setup)
  // -------------------------------------------------------------------
  console.log("\n--- Phase 2: test USDC mint ---");
  let mint;
  if (state.mint && (await exists(new PublicKey(state.mint)))) {
    mint = new PublicKey(state.mint);
    console.log(`  reusing mint ${mint.toBase58()}`);
  } else {
    mint = await createMint(connection, deployer, deployer.publicKey, null, 6);
    state.mint = mint.toBase58();
    saveState(state);
    console.log(`  created mint ${mint.toBase58()}`);
  }
  // getOrCreateAssociatedTokenAccount can throw TokenAccountNotFoundError on
  // devnet when the read-back races the just-confirmed create — retry it.
  async function ensureAta(owner) {
    for (let attempt = 0; ; attempt++) {
      try {
        return (await getOrCreateAssociatedTokenAccount(connection, deployer, mint, owner)).address;
      } catch (e) {
        if (attempt < 3 && String(e?.name ?? e).includes("TokenAccountNotFound")) {
          await sleep(2_000);
          continue;
        }
        throw e;
      }
    }
  }

  const deployerUsdc = await ensureAta(deployer.publicKey);
  await mintTo(connection, deployer, mint, deployerUsdc, deployer, 100_000n * 1_000_000n);
  console.log(`  minted 100,000 tUSDC to deployer ATA ${deployerUsdc.toBase58()}`);

  // -------------------------------------------------------------------
  // Phase 3: protocol config (one-time; deployer is ADMIN_AUTHORITY)
  // -------------------------------------------------------------------
  const protocolPda = pdas.protocol();
  let protocolReady = false;
  if (hasCampaigns) {
    console.log("\n--- Phase 3: protocol config ---");
    if (await exists(protocolPda)) {
      console.log(`  protocol config exists: ${protocolPda.toBase58()}`);
      protocolReady = true;
    } else {
      await sendTx(
        `initialize_protocol (fee ${PROTOCOL_FEE_BPS} bps -> deployer)`,
        program.methods
          .initializeProtocol(PROTOCOL_FEE_BPS, deployer.publicKey)
          .accounts({
            admin: deployer.publicKey,
            protocolConfig: protocolPda,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
        [deployer]
      );
      protocolReady = true;
    }
  }

  // -------------------------------------------------------------------
  // Phase 4: orgs, agents, compartments
  // -------------------------------------------------------------------
  console.log("\n--- Phase 4: orgs / agents / compartments ---");
  const compartments = []; // { org, orgIdx, agent, compartment, policyPda, cfg }
  for (let i = 0; i < ORGS.length; i++) {
    const org = orgKeys[i];
    const treasury = pdas.treasury(org.publicKey);
    const treasuryAta = ata(treasury, mint);

    if (!(await exists(treasury))) {
      await sendTx(
        `initialize_treasury (${ORGS[i].name})`,
        program.methods
          .initializeTreasury()
          .accounts({
            orgAuthority: org.publicKey,
            treasury,
            mint,
            treasuryAta,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
        [deployer, org]
      );
    }

    // Give the org tUSDC and deposit into the treasury.
    const orgUsdc = await ensureAta(org.publicKey);
    await mintTo(connection, deployer, mint, orgUsdc, deployer, 5_000n * 1_000_000n);
    await sendTx(
      `deposit 2,000 tUSDC (${ORGS[i].name})`,
      program.methods
        .deposit(USDC(2_000))
        .accounts({
          depositor: org.publicKey,
          depositorAta: orgUsdc,
          treasury,
          treasuryAta,
          mint,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .instruction(),
      [deployer, org]
    );

    for (let j = 0; j < ORGS[i].agents.length; j++) {
      const agent = orgAgents[i][j];
      const reputation = pdas.reputation(agent.publicKey);
      if (!(await exists(reputation))) {
        await sendTx(
          `register_agent (${ORGS[i].agents[j]})`,
          program.methods
            .registerAgent()
            .accounts({
              payer: deployer.publicKey,
              agentAuthority: agent.publicKey,
              reputation,
              systemProgram: SystemProgram.programId,
            })
            .instruction(),
          [deployer]
        );
      }

      // Varied policies. A few compartments use listed marketplace co-signers
      // (so CosignEvents + listing stats accrue); the rest co-sign with the org.
      const listedCosignerIdx = { "2/0": 0, "3/1": 1, "4/2": 2, "5/0": 3 }[`${i}/${j}`];
      const humanCosigner =
        listedCosignerIdx !== undefined
          ? cosignerKeys[listedCosignerIdx].publicKey
          : org.publicKey;
      const cfg = {
        cap: 500 + i * 200, // per-day cap in tUSDC
        maxPerTx: 40 + j * 30,
        threshold: 120 + i * 40,
        allowlistEnabled: i === 1 && j === 1, // one allowlist-enabled compartment
      };
      const compartment = pdas.compartment(treasury, agent.publicKey);
      const policyPda = pdas.policy(compartment);
      if (!(await exists(compartment))) {
        await sendTx(
          `create_compartment (${ORGS[i].name} / ${ORGS[i].agents[j]}, fund 300 tUSDC)`,
          program.methods
            .createCompartment(
              {
                spendCapPerPeriod: USDC(cfg.cap),
                periodDuration: new BN(86_400),
                maxAmountPerTx: USDC(cfg.maxPerTx),
                approvalThreshold: USDC(cfg.threshold),
                humanCosigner,
                allowlist: [],
                allowlistEnabled: cfg.allowlistEnabled,
              },
              USDC(300)
            )
            .accounts({
              orgAuthority: org.publicKey,
              treasury,
              agentAuthority: agent.publicKey,
              reputation,
              compartment,
              policy: policyPda,
              mint,
              treasuryAta,
              compartmentAta: ata(compartment, mint),
              tokenProgram: TOKEN_PROGRAM_ID,
              associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
              systemProgram: SystemProgram.programId,
            })
            .instruction(),
          [deployer, org]
        );
      }
      compartments.push({ org, orgIdx: i, agentName: ORGS[i].agents[j], agent, treasury, compartment, policyPda, cfg, humanCosigner });
    }
  }

  // -------------------------------------------------------------------
  // Phase 5: campaigns (sponsored rules) + funding
  // -------------------------------------------------------------------
  const campaignPdas = [];
  if (protocolReady) {
    console.log("\n--- Phase 5: campaigns (sponsored rules) ---");
    const protocolFeeAta = deployerUsdc; // fee_destination = deployer
    for (let c = 0; c < CAMPAIGNS.length; c++) {
      const spec = CAMPAIGNS[c];
      const sponsor = sponsorKeys[c];
      const vendor = vendorKeys[c];
      const campaign = pdas.campaign(sponsor.publicKey, 1);
      const campaignVault = ata(campaign, mint);

      // Vendor destination ATA (where agents pay the sponsor's service).
      await ensureAta(vendor.publicKey);

      if (!(await exists(campaign))) {
        await sendTx(
          `create_campaign "${spec.name}" (${spec.rebateBps} bps rebate)`,
          program.methods
            .createCampaign(
              new BN(1),
              nameBytes(spec.name),
              spec.rebateBps,
              USDC(spec.maxRebate),
              new BN(0),
              [vendor.publicKey]
            )
            .accounts({
              sponsor: sponsor.publicKey,
              protocolConfig: protocolPda,
              campaign,
              mint,
              campaignVault,
              tokenProgram: TOKEN_PROGRAM_ID,
              associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
              systemProgram: SystemProgram.programId,
            })
            .instruction(),
          [deployer, sponsor]
        );
      }

      // Sponsor funds its pool from deployer-minted tUSDC.
      const sponsorUsdc = await ensureAta(sponsor.publicKey);
      await mintTo(connection, deployer, mint, sponsorUsdc, deployer, BigInt(spec.fund) * 1_000_000n);
      await sendTx(
        `fund_campaign "${spec.name}" +${spec.fund} tUSDC (protocol skims ${PROTOCOL_FEE_BPS} bps)`,
        program.methods
          .fundCampaign(USDC(spec.fund))
          .accounts({
            funder: sponsor.publicKey,
            funderAta: sponsorUsdc,
            campaign,
            campaignVault,
            protocolConfig: protocolPda,
            protocolFeeAta,
            mint,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
        [deployer, sponsor]
      );
      campaignPdas.push({ spec, sponsor, vendor, campaign, campaignVault });
    }

    // Clip coupons: enroll roughly half the compartments, round-robin campaigns.
    console.log("\n--- Phase 5b: clip coupons ---");
    for (let k = 0; k < compartments.length; k++) {
      if (k % 3 === 2) continue; // two thirds enrolled
      const comp = compartments[k];
      const camp = campaignPdas[k % campaignPdas.length];
      const clip = pdas.clip(camp.campaign, comp.compartment);
      if (await exists(clip)) continue;
      await sendTx(
        `clip_coupon "${camp.spec.name}" -> ${comp.agentName}`,
        program.methods
          .clipCoupon()
          .accounts({
            orgAuthority: comp.org.publicKey,
            compartment: comp.compartment,
            policy: comp.policyPda,
            campaign: camp.campaign,
            clip,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
        [deployer, comp.org]
      );
      comp.clip = { camp, clip };
    }
  }

  // -------------------------------------------------------------------
  // Phase 5c: top up drained compartments. There is deliberately no on-chain
  // "fund existing compartment" instruction (funding flows through
  // create_compartment), so the demo mint authority refills the ATAs directly —
  // note this bypasses treasury.total_allocated accounting; demo-only.
  // -------------------------------------------------------------------
  console.log("\n--- Phase 5c: compartment top-ups ---");
  for (const comp of compartments) {
    const compAta = ata(comp.compartment, mint);
    const bal = Number((await splToken.getAccount(connection, compAta)).amount) / 1_000_000;
    if (bal < 150) {
      await mintTo(connection, deployer, mint, compAta, deployer, 300n * 1_000_000n);
      console.log(`  topped up ${comp.agentName}: ${bal} -> ${bal + 300} tUSDC`);
    }
  }

  // -------------------------------------------------------------------
  // Phase 6: spend bursts (settled / rebated / blocked / reverted)
  // -------------------------------------------------------------------
  console.log("\n--- Phase 6: agent spend bursts ---");
  // Wave counter varies amounts run-over-run so repeated seeding reads as
  // organic activity, not copy-paste.
  const wave = (state.wave ?? 0) + 1;
  state.wave = wave;
  saveState(state);
  console.log(`  wave ${wave}`);
  const genericVendor = derivedKeypair("vendor/generic");
  const genericVendorAta = await ensureAta(genericVendor.publicKey);

  for (const comp of compartments) {
    const spendAccounts = (destinationAta) => ({
      agentAuthority: comp.agent.publicKey,
      compartment: comp.compartment,
      policy: comp.policyPda,
      reputation: pdas.reputation(comp.agent.publicKey),
      compartmentAta: ata(comp.compartment, mint),
      destinationAta,
      mint,
      tokenProgram: TOKEN_PROGRAM_ID,
    });

    if (!comp.cfg.allowlistEnabled) {
      // 3 settled plain spends, amounts varying by wave.
      for (const amt of [8 + comp.orgIdx * 3, 14, 5 + ((wave * 7) % 11)]) {
        await sendTx(
          `agent_spend ${amt} tUSDC (${comp.agentName}, settles)`,
          program.methods.agentSpend(USDC(amt)).accounts(spendAccounts(genericVendorAta)).instruction(),
          [deployer, comp.agent]
        );
      }
    }

    // Sponsored spends for clipped compartments (earn rebates).
    if (comp.clip) {
      const vendorAta = ata(comp.clip.camp.vendor.publicKey, mint);
      for (const amt of [20, 12, 6 + ((wave * 5) % 9)]) {
        await sendTx(
          `agent_spend_sponsored ${amt} tUSDC -> "${comp.clip.camp.spec.name}" (rebate ${comp.clip.camp.spec.rebateBps} bps)`,
          program.methods
            .agentSpendSponsored(USDC(amt))
            .accounts({
              ...spendAccounts(vendorAta),
              campaign: comp.clip.camp.campaign,
              clip: comp.clip.clip,
              campaignVault: comp.clip.camp.campaignVault,
            })
            .instruction(),
          [deployer, comp.agent]
        );
      }
    }

    // 1 blocked spend: over max_per_tx but under threshold (recorded, not reverted).
    const blockedAmt = Math.min(comp.cfg.maxPerTx + 20, comp.cfg.threshold - 5);
    await sendTx(
      `agent_spend ${blockedAmt} tUSDC (${comp.agentName}, BLOCKED > max_per_tx)`,
      program.methods
        .agentSpend(USDC(blockedAmt))
        .accounts(spendAccounts(genericVendorAta))
        .instruction(),
      [deployer, comp.agent]
    );

    // 1 reverted attempt: over the approval threshold (hard error 6003).
    try {
      await sendTx(
        `agent_spend ${comp.cfg.threshold + 40} tUSDC (${comp.agentName}, expect revert 6003)`,
        program.methods
          .agentSpend(USDC(comp.cfg.threshold + 40))
          .accounts(spendAccounts(genericVendorAta))
          .instruction(),
        [deployer, comp.agent]
      );
      console.log("  WARNING: over-threshold spend unexpectedly succeeded");
    } catch (e) {
      const msg = e?.message ?? String(e);
      const ok = msg.includes("6003") || msg.includes("AboveThreshold");
      console.log(`  [ok] over-threshold reverted as expected${ok ? " (6003)" : ""}`);
    }
  }

  // -------------------------------------------------------------------
  // Phase 7: approval round-trip (+ listed co-signer fee when available)
  // -------------------------------------------------------------------
  console.log("\n--- Phase 7: cosigner listings + approval round-trip ---");
  if (hasCampaigns) {
    for (let c = 0; c < COSIGNERS.length; c++) {
      const kp = cosignerKeys[c];
      const listing = pdas.cosigner(kp.publicKey);
      if (await exists(listing)) continue;
      await sendTx(
        `register_cosigner ${COSIGNERS[c].key} (fee ${COSIGNERS[c].fee} tUSDC/approval)`,
        program.methods
          .registerCosigner(USDC(COSIGNERS[c].fee))
          .accounts({
            authority: kp.publicKey,
            listing,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
        [deployer, kp]
      );
    }
  }

  // The compartment whose policy names guardian-alice as cosigner (org 3 / agent 1)
  // runs the marketplace-fee approval; a plain org-cosigned compartment runs one
  // too so both approve_spend shapes appear in the history every wave.
  const marketplaceComps = compartments.filter((c) => !c.humanCosigner.equals(c.org.publicKey));
  const plainComp = compartments.find((c) => c.humanCosigner.equals(c.org.publicKey));
  for (const comp of [...marketplaceComps, plainComp].filter(Boolean)) {
    const nonce = Date.now();
    // Above threshold, but never more than the compartment can actually settle
    // (the spend burst above already drained part of the 300 tUSDC funding).
    const compBalance = Number(
      (await splToken.getAccount(connection, ata(comp.compartment, mint))).amount
    );
    const approveUsdc = Math.min(comp.cfg.threshold + 60, Math.floor(compBalance / 1_000_000) - 3);
    if (approveUsdc <= comp.cfg.threshold) {
      console.log(
        `  [skip] ${comp.agentName}: balance ${compBalance / 1_000_000} tUSDC too low for an above-threshold approval`
      );
      continue;
    }
    const amount = USDC(approveUsdc);
    const pending = pdas.pending(comp.compartment, nonce);
    const cosignerKp = comp.humanCosigner.equals(comp.org.publicKey)
      ? comp.org
      : cosignerKeys.find((k) => k.publicKey.equals(comp.humanCosigner));

    await sendTx(
      `request_human_approval ${approveUsdc} tUSDC (${comp.agentName})`,
      program.methods
        .requestHumanApproval(amount, genericVendor.publicKey, new BN(nonce))
        .accounts({
          payer: deployer.publicKey,
          agentAuthority: comp.agent.publicKey,
          compartment: comp.compartment,
          policy: comp.policyPda,
          pending,
          systemProgram: SystemProgram.programId,
        })
        .instruction(),
      [deployer, comp.agent]
    );

    const approveAccounts = {
      rentDestination: deployer.publicKey,
      humanCosigner: cosignerKp.publicKey,
      agentAuthority: comp.agent.publicKey,
      compartment: comp.compartment,
      policy: comp.policyPda,
      reputation: pdas.reputation(comp.agent.publicKey),
      pending,
      compartmentAta: ata(comp.compartment, mint),
      destinationAta: genericVendorAta,
      mint,
      tokenProgram: TOKEN_PROGRAM_ID,
    };
    if (hasCampaigns && !comp.humanCosigner.equals(comp.org.publicKey)) {
      const feeAta = await ensureAta(cosignerKp.publicKey);
      approveAccounts.listing = pdas.cosigner(cosignerKp.publicKey);
      approveAccounts.cosignerFeeAta = feeAta;
    } else {
      approveAccounts.listing = null;
      approveAccounts.cosignerFeeAta = null;
    }

    try {
      await sendTx(
        `approve_spend (${comp.agentName}, cosigner ${cosignerKp.publicKey.toBase58().slice(0, 8)}...)`,
        program.methods.approveSpend().accounts(approveAccounts).instruction(),
        [deployer, cosignerKp, comp.agent]
      );
    } catch (e) {
      const msg = e?.message ?? String(e);
      if (msg.includes("6010") || msg.includes("SpendCapExceeded")) {
        // The rolling cap binds human approvals too — after several waves in
        // one window this is the program doing its job, and a realistic event.
        console.log(
          `  [ok] approval for ${comp.agentName} blocked by rolling cap (6010) — pending stays until the window rolls`
        );
      } else {
        throw e;
      }
    }
  }

  // -------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------
  state.summary = {
    updatedAt: new Date().toISOString(),
    mint: mint.toBase58(),
    orgs: ORGS.map((o, i) => ({
      name: o.name,
      authority: orgKeys[i].publicKey.toBase58(),
      treasury: pdas.treasury(orgKeys[i].publicKey).toBase58(),
    })),
    agents: compartments.map((c) => ({
      name: c.agentName,
      authority: c.agent.publicKey.toBase58(),
      compartment: c.compartment.toBase58(),
    })),
    campaigns: campaignPdas.map((c) => ({
      name: c.spec.name,
      sponsor: c.sponsor.publicKey.toBase58(),
      campaign: c.campaign.toBase58(),
      vendor: c.vendor.publicKey.toBase58(),
    })),
    cosigners: COSIGNERS.map((c, i) => ({
      name: c.key,
      authority: cosignerKeys[i].publicKey.toBase58(),
    })),
  };
  saveState(state);

  console.log("\n" + "=".repeat(78));
  console.log(`DONE — ${sent} transactions sent`);
  console.log("=".repeat(78));
  console.log(`Test mint (paste into the app's Devnet Setup): ${mint.toBase58()}`);
  console.log(`Program:  https://explorer.solana.com/address/${PROGRAM_ID.toBase58()}?cluster=devnet`);
  for (const o of state.summary.orgs) console.log(`Org ${o.name}: treasury ${o.treasury}`);
  for (const c of state.summary.campaigns) console.log(`Campaign "${c.name}": ${c.campaign}`);
  console.log(`Full address book: scripts/.seed-state.json`);
}

main().catch((e) => {
  console.error("\nFATAL ERROR:", e);
  process.exit(1);
});
