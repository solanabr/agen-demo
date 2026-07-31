import { Keypair } from "@solana/web3.js";

// Studio-only convenience: each "agent" created in the friendly UI needs its own
// on-chain keypair (agent_authority signs agent_spend / request_human_approval /
// approve_spend). For this single-wallet devnet demo we generate and keep the
// secret key in localStorage rather than requiring a second wallet connection.
// This never touches the program's account model — purely a client-side signer cache.

const STORAGE_KEY = "agen.studio.agents";

export interface StudioAgentRecord {
  pubkey: string;
  name: string;
  secretKey: number[];
  createdAt: number;
}

function readAll(): StudioAgentRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StudioAgentRecord[]) : [];
  } catch {
    return [];
  }
}

function writeAll(records: StudioAgentRecord[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

export function listStudioAgents(): StudioAgentRecord[] {
  return readAll();
}

export function getStudioAgent(pubkey: string): StudioAgentRecord | null {
  return readAll().find((a) => a.pubkey === pubkey) ?? null;
}

export function getAgentKeypair(pubkey: string): Keypair | null {
  const record = getStudioAgent(pubkey);
  if (!record) return null;
  return Keypair.fromSecretKey(Uint8Array.from(record.secretKey));
}

export function createStudioAgent(name: string): StudioAgentRecord {
  const keypair = Keypair.generate();
  const record: StudioAgentRecord = {
    pubkey: keypair.publicKey.toBase58(),
    name,
    secretKey: Array.from(keypair.secretKey),
    createdAt: Date.now(),
  };
  writeAll([...readAll(), record]);
  return record;
}

export function nameForAgentPubkey(pubkey: string): string | null {
  return getStudioAgent(pubkey)?.name ?? null;
}
