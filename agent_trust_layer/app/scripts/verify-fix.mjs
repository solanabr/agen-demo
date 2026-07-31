import { Connection, PublicKey, Keypair } from "@solana/web3.js";
import anchor from "@coral-xyz/anchor";
import fs from "fs";
const { Program, AnchorProvider, Wallet } = anchor;
const idl = JSON.parse(fs.readFileSync(new URL("../src/idl/agent_trust_layer.idl.json", import.meta.url)));
const conn = new Connection("https://api.devnet.solana.com", "confirmed");
const program = new Program(idl, new AnchorProvider(conn, new Wallet(Keypair.generate()), {}));
const treasury = new PublicKey("5QcaYasaGd2DutWrF5oMrCCSEx3JHUZYMyoewHUWBgyF");
const all = await program.account.agentCompartment.all([{ memcmp: { offset: 8, bytes: treasury.toBase58() } }]);
// exact old->new mapping
const mapped = all.map((a) => ({ pubkey: a.publicKey, account: a.account }));
// the exact line that crashed (useOrgReads.ts:213)
const key = mapped.map((c) => c.pubkey.toBase58()).join(",");
console.log("compartments:", all.length, "| .publicKey present:", all.every(a=>!!a.publicKey), "| mapped .pubkey present:", mapped.every(m=>!!m.pubkey));
console.log("key line result:", key || "(empty)");
console.log("RESULT: PASS — no toBase58 on undefined");
