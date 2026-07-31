#!/usr/bin/env node
// Fetches the current on-chain ecosystem (all program accounts + newest audit
// events) and bakes it to src/generated/ecosystem-snapshot.json so the Explorer
// paints real, non-zero data instantly on first load, before any RPC resolves.
//
// Usage: npm run snapshot   (or: node scripts/snapshot-ecosystem.mjs)
//
// RPC: process.env.VITE_RPC_URL, else VITE_RPC_URL from app/.env.local, else the
// public devnet endpoint. Output is sorted by pubkey so re-runs diff cleanly.

import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "..");
const require = createRequire(path.join(appDir, "package.json"));
const anchor = require(require.resolve("@coral-xyz/anchor", { paths: [appDir] }));
const web3 = require(require.resolve("@solana/web3.js", { paths: [appDir] }));

const { Connection, PublicKey, Keypair } = web3;
const { AnchorProvider, Program, BorshCoder, EventParser, Wallet, BN } = anchor;

function resolveRpc() {
  if (process.env.VITE_RPC_URL) return process.env.VITE_RPC_URL;
  try {
    const env = fs.readFileSync(path.join(appDir, ".env.local"), "utf8");
    const m = env.match(/^\s*VITE_RPC_URL\s*=\s*(.+)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    /* no .env.local */
  }
  return "https://api.devnet.solana.com";
}

const IDL = JSON.parse(
  fs.readFileSync(path.join(appDir, "src/idl/agent_trust_layer.idl.json"), "utf8"),
);
const PROGRAM_ID = new PublicKey("3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi");
const AUDIT_LIMIT = 25; // newest decoded AuditEvents kept in the snapshot
const SIG_SCAN = 800; // max signatures scanned to find those events
const SCAN_CHUNK = 40; // scanned a chunk at a time, stopping once AUDIT_LIMIT found
const TX_CONCURRENCY = 4; // gentle — a seeder may be sharing the RPC rate limit

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getTxWithRetry(connection, signature, tries = 5) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await connection.getTransaction(signature, {
        maxSupportedTransactionVersion: 0,
        commitment: "confirmed",
      });
    } catch (e) {
      const rateLimited = /429|Too Many Requests/.test(e?.message ?? "");
      if (attempt >= tries || !rateLimited) return null;
      await sleep(400 * (attempt + 1));
    }
  }
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function serialize(v) {
  if (v === null || v === undefined) return v;
  if (typeof v === "object") {
    if (typeof v.toBase58 === "function") return v.toBase58();
    if (BN.isBN(v) || v.constructor?.name === "BN") return v.toString();
    if (Array.isArray(v)) return v.map(serialize);
    const out = {};
    for (const k of Object.keys(v)) out[k] = serialize(v[k]);
    return out;
  }
  return v;
}

const byPubkey = (a, b) => (a.pubkey < b.pubkey ? -1 : a.pubkey > b.pubkey ? 1 : 0);

function decodeAll(list) {
  return list
    .map((a) => ({ pubkey: a.publicKey.toBase58(), account: serialize(a.account) }))
    .sort(byPubkey);
}

async function main() {
  const rpc = resolveRpc();
  console.log(`RPC: ${rpc.replace(/api-key=[^&]+/, "api-key=***")}`);
  const connection = new Connection(rpc, "confirmed");
  const provider = new AnchorProvider(connection, new Wallet(Keypair.generate()), {
    commitment: "confirmed",
  });
  const program = new Program(IDL, provider);
  const hasCampaigns = "campaign" in program.account;

  const [treasuries, compartments, reputations, policies] = await Promise.all([
    program.account.treasury.all(),
    program.account.agentCompartment.all(),
    program.account.reputationRecord.all(),
    program.account.policy.all(),
  ]);

  let campaigns = [];
  let clips = [];
  let cosigners = [];
  if (hasCampaigns) {
    [campaigns, clips, cosigners] = await Promise.all([
      program.account.campaign.all(),
      program.account.couponClip.all(),
      program.account.cosignerListing.all(),
    ]);
  }

  const coder = new BorshCoder(IDL);
  const parser = new EventParser(PROGRAM_ID, coder);
  const sigs = await connection.getSignaturesForAddress(PROGRAM_ID, { limit: SIG_SCAN });
  // head = newest signature scanned, so the app's incremental refresh only pulls
  // signatures newer than the snapshot (see useAuditEvents `until` logic).
  const headSignature = sigs[0]?.signature ?? null;
  const auditEvents = [];
  // Scan a chunk at a time, stopping as soon as we have enough events — cheap
  // when spends are recent, still reaches them when buried behind setup txs.
  for (let off = 0; off < sigs.length && auditEvents.length < AUDIT_LIMIT; off += SCAN_CHUNK) {
    const chunk = sigs.slice(off, off + SCAN_CHUNK);
    const txs = await mapWithConcurrency(chunk, TX_CONCURRENCY, (s) =>
      getTxWithRetry(connection, s.signature),
    );
    chunk.forEach((s, i) => {
      const logs = txs[i]?.meta?.logMessages;
      if (!logs) return;
      for (const evt of parser.parseLogs(logs)) {
        if (evt.name.toLowerCase() !== "auditevent") continue;
        const d = evt.data;
        auditEvents.push({
          sig: s.signature,
          agent: d.agent.toBase58(),
          compartment: d.compartment.toBase58(),
          destination: d.destination.toBase58(),
          amount: d.amount.toString(),
          blocked: d.blocked,
          reason: d.reason,
          timestamp: d.timestamp.toString(),
        });
      }
    });
  }

  const snapshot = {
    generatedAt: new Date().toISOString(),
    campaignsAvailable: hasCampaigns,
    headSignature,
    treasuries: decodeAll(treasuries),
    compartments: decodeAll(compartments),
    reputations: decodeAll(reputations),
    policies: decodeAll(policies),
    campaigns: decodeAll(campaigns),
    clips: decodeAll(clips),
    cosigners: decodeAll(cosigners),
    auditEvents: auditEvents.slice(0, AUDIT_LIMIT),
  };

  const outDir = path.join(appDir, "src/generated");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "ecosystem-snapshot.json");
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2) + "\n");

  console.log(
    `wrote ${path.relative(appDir, outPath)} — ${snapshot.treasuries.length} orgs, ` +
      `${snapshot.compartments.length} agents, ${snapshot.reputations.length} reputations, ` +
      `${snapshot.campaigns.length} campaigns, ${snapshot.cosigners.length} cosigners, ` +
      `${snapshot.auditEvents.length} audit events (campaigns ${hasCampaigns ? "on" : "off"})`,
  );
}

main().catch((e) => {
  console.error("snapshot failed:", e.message);
  process.exit(1);
});
