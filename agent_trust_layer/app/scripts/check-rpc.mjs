// Standalone sanity check: confirms the Helius RPC + program ID wiring works.
// Not part of the build; run manually with `node scripts/check-rpc.mjs`.
const RPC_URL = process.env.VITE_RPC_URL ??
  "https://api.devnet.solana.com";
const PROGRAM_ID = "3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi";

const res = await fetch(RPC_URL, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "getAccountInfo",
    params: [PROGRAM_ID, { encoding: "base64" }],
  }),
});

const json = await res.json();
const info = json.result?.value;

if (!info) {
  console.error("FAIL: no account info returned for program ID", json);
  process.exit(1);
}

console.log("owner:", info.owner);
console.log("executable:", info.executable);
console.log("lamports:", info.lamports);

if (!info.executable) {
  console.error("FAIL: account is not executable");
  process.exit(1);
}

console.log("OK: program account found on devnet and is executable.");
