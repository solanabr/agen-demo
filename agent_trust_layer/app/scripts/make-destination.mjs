// One-time "last setup step": create a destination token account that the
// agent's payments can land in. Uses the deployer as a stand-in vendor/recipient.
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import fs from "fs";

const RPC = process.env.VITE_RPC_URL || "https://api.devnet.solana.com";
const conn = new Connection(RPC, "confirmed");
const MINT = new PublicKey("697bthmuJ4MN6XaHsCqXHyx5P99Yf8cTeD4ZC5rVaAUo");
const payer = Keypair.fromSecretKey(new Uint8Array(JSON.parse(fs.readFileSync("../keys/deployer.json"))));

console.log("recipient (vendor) owner:", payer.publicKey.toString());
const ata = await getOrCreateAssociatedTokenAccount(conn, payer, MINT, payer.publicKey);
console.log("destination ATA:", ata.address.toString());
const bal = await conn.getTokenAccountBalance(ata.address);
console.log("destination balance (base units):", bal.value.amount);
