import { Connection, PublicKey, Keypair } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import anchor from "@coral-xyz/anchor";
import fs from "fs";

const { Program, AnchorProvider, Wallet } = anchor;
const idl = JSON.parse(fs.readFileSync(new URL("../src/idl/agent_trust_layer.idl.json", import.meta.url)));
const RPC = process.env.VITE_RPC_URL || "https://api.devnet.solana.com";
const conn = new Connection(RPC, "confirmed");
const provider = new AnchorProvider(conn, new Wallet(Keypair.generate()), { commitment: "confirmed" });
const program = new Program(idl, provider);

const AGENT = new PublicKey("BcFXkm9eWbp6U3tyrsvGFZLgZkdJbuDndp1fc1GrhcCN");
const j = (o) => JSON.stringify(o, (_, v) => (typeof v === "bigint" ? v.toString() : v?.constructor?.name === "BN" ? v.toString() : v?.constructor?.name === "PublicKey" ? v.toString() : v), 2);

async function bal(ata) { try { const b = await conn.getTokenAccountBalance(ata); return b.value.amount; } catch { return "NO ACCOUNT"; } }

for (const name of ["treasury", "agentCompartment", "policy", "reputationRecord", "pendingSpend"]) {
  try {
    const all = await program.account[name].all();
    console.log(`\n===== ${name} (${all.length}) =====`);
    for (const a of all) console.log(a.publicKey.toString(), j(a.account));
  } catch (e) { console.log(name, "ERR", e.message); }
}

// Balances relevant to this agent's compartment
try {
  const comps = await program.account.agentCompartment.all();
  const mine = comps.filter((c) => c.account.agentAuthority.toString() === AGENT.toString());
  console.log(`\n===== BALANCES for agent ${AGENT.toString()} =====`);
  for (const c of mine) {
    const mint = c.account.mint;
    const compAta = getAssociatedTokenAddressSync(mint, c.publicKey, true);
    const treasuryAta = getAssociatedTokenAddressSync(mint, c.account.treasury, true);
    console.log("compartment", c.publicKey.toString());
    console.log("  mint          ", mint.toString());
    console.log("  treasury      ", c.account.treasury.toString());
    console.log("  compartmentATA", compAta.toString(), "balance:", await bal(compAta));
    console.log("  treasuryATA   ", treasuryAta.toString(), "balance:", await bal(treasuryAta));
  }
} catch (e) { console.log("balance step ERR", e.message); }
