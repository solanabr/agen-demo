import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as anchor from "@coral-xyz/anchor";
// CJS/ESM interop: some exports (BN, EventParser) live on `.default`, not the
// lifted star-namespace. Resolve a single runtime namespace object.
const A: any = (anchor as any).default ?? anchor;
const BN: any = A.BN;
import {
  Connection,
  Keypair,
  PublicKey,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, "..", "..");
export const INTEGRATION_ROOT = path.resolve(__dirname, "..");

export const RPC_URL = process.env.ATL_RPC_URL ?? "http://127.0.0.1:8899";
export const USDC_MINT = new PublicKey(
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
);
export const USDC = 1_000_000; // 6 decimals -> base units per 1 USDC

// --- Seeds (mirror programs/agent_trust_layer/src/constants.rs) ---
const TREASURY_SEED = Buffer.from("treasury");
const COMPARTMENT_SEED = Buffer.from("compartment");
const POLICY_SEED = Buffer.from("policy");
const REPUTATION_SEED = Buffer.from("reputation");
const PENDING_SEED = Buffer.from("pending");

export function loadIdl(): anchor.Idl {
  const idlPath = path.join(
    PROJECT_ROOT,
    "target",
    "idl",
    "agent_trust_layer.json",
  );
  return JSON.parse(fs.readFileSync(idlPath, "utf8"));
}

export function loadKeypair(name: string): Keypair {
  const p = path.join(INTEGRATION_ROOT, "keys", `${name}.json`);
  const bytes = Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8")));
  return Keypair.fromSecretKey(bytes);
}

export function ata(mint: PublicKey, owner: PublicKey): PublicKey {
  // allowOwnerOffCurve = true because treasury/compartment owners are PDAs.
  return getAssociatedTokenAddressSync(mint, owner, true, TOKEN_PROGRAM_ID);
}

export function treasuryPda(programId: PublicKey, org: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [TREASURY_SEED, org.toBuffer()],
    programId,
  )[0];
}

export function compartmentPda(
  programId: PublicKey,
  treasury: PublicKey,
  agent: PublicKey,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [COMPARTMENT_SEED, treasury.toBuffer(), agent.toBuffer()],
    programId,
  )[0];
}

export function policyPda(
  programId: PublicKey,
  compartment: PublicKey,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [POLICY_SEED, compartment.toBuffer()],
    programId,
  )[0];
}

export function reputationPda(
  programId: PublicKey,
  agent: PublicKey,
): PublicKey {
  return PublicKey.findProgramAddressSync(
    [REPUTATION_SEED, agent.toBuffer()],
    programId,
  )[0];
}

export function pendingPda(
  programId: PublicKey,
  compartment: PublicKey,
  nonce: number | bigint,
): PublicKey {
  const nonceLe = new BN(nonce.toString()).toArrayLike(Buffer, "le", 8);
  return PublicKey.findProgramAddressSync(
    [PENDING_SEED, compartment.toBuffer(), nonceLe],
    programId,
  )[0];
}

// --- Surfpool cheatcodes (raw JSON-RPC) ---
async function rawRpc(method: string, params: unknown[]): Promise<unknown> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const json = (await res.json()) as { result?: unknown; error?: unknown };
  if (json.error) {
    throw new Error(`RPC ${method} failed: ${JSON.stringify(json.error)}`);
  }
  return json.result;
}

/** Set an owner's SPL token balance to an absolute amount (base units). Creates the ATA if needed. */
export async function setTokenBalance(
  owner: PublicKey,
  mint: PublicKey,
  amountBaseUnits: number,
): Promise<void> {
  await rawRpc("surfnet_setTokenAccount", [
    owner.toBase58(),
    mint.toBase58(),
    { amount: amountBaseUnits },
  ]);
}

export async function airdropSol(
  connection: Connection,
  pubkey: PublicKey,
  sol: number,
): Promise<void> {
  const sig = await connection.requestAirdrop(pubkey, sol * LAMPORTS_PER_SOL);
  await connection.confirmTransaction(sig, "confirmed");
}

// --- Reads ---
export async function tokenBalance(
  connection: Connection,
  tokenAccount: PublicKey,
): Promise<bigint> {
  const info = await connection.getTokenAccountBalance(
    tokenAccount,
    "confirmed",
  );
  return BigInt(info.value.amount);
}

export interface AuditEvent {
  agent: PublicKey;
  compartment: PublicKey;
  destination: PublicKey;
  amount: bigint;
  blocked: boolean;
  reason: number;
  timestamp: bigint;
}

/** Fetch a confirmed tx and decode any AuditEvent emitted via `emit!`. */
export async function auditEventsFromSig(
  connection: Connection,
  program: anchor.Program,
  sig: string,
): Promise<AuditEvent[]> {
  const tx = await connection.getTransaction(sig, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });
  const logs = tx?.meta?.logMessages ?? [];
  const parser = new A.EventParser(program.programId, program.coder);
  const out: AuditEvent[] = [];
  for (const ev of parser.parseLogs(logs)) {
    if (ev.name === "auditEvent" || ev.name === "AuditEvent") {
      const d = ev.data as Record<string, unknown>;
      out.push({
        agent: d.agent as PublicKey,
        compartment: d.compartment as PublicKey,
        destination: d.destination as PublicKey,
        amount: BigInt((d.amount as anchor.BN).toString()),
        blocked: d.blocked as boolean,
        reason: Number(d.reason),
        timestamp: BigInt((d.timestamp as anchor.BN).toString()),
      });
    }
  }
  return out;
}
