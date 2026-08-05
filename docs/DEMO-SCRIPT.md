# Demo recording — run of show

Target: 3–4 minutes. One take per section is fine; cut between sections. Record at 1080p+, dark theme everywhere, close bookmarks/tabs you don't need.

## Prep (before hitting record)

- [ ] Open the live demo (`https://agen-demo-bootcamp.vercel.app`) or `npm run dev` in a clean browser profile. **Explore** is the landing view and paints a baked snapshot instantly — no warm-up needed — but load it once beforehand to confirm the live hydration comes in cleanly on your network.
- [ ] Open two spare tabs: the program on Solana Explorer (`3N9bnMAZhvZDHSzfNM6NR7mhzXsjsSJ3Rdgv8WQXQ9Xi`, devnet) and one seeded transaction (grab any `agent_spend_sponsored` signature from a campaign's recent activity).
- [ ] Do one full Studio dry-run with your own wallet BEFORE recording: Devnet Setup → paste the seeded test mint `n2TaMtQvEAA6irTSP3FBn2VvkuhisgxVYEDHf7VxXXt` → initialize treasury → deposit → create one agent with a small allowance (e.g. cap 100 / per-tx 25 / threshold 50). This warms every account so nothing stalls on camera.
- [ ] Know your three demo numbers in advance: a spend that settles (e.g. 10), one that gets blocked (e.g. 40 > per-tx 25), one that needs approval (e.g. 60 > threshold 50).
- [ ] Fresh SOL in the recording wallet; devnet faucet is moody — top up beforehand.

## Run of show

1. **Cold open — the one-liner (15s).** README hero or the landing page. Say it plainly: "AI agents are getting wallets faster than anyone is building governance for them. Agen is a non-custodial spend-control layer on Solana: give an agent money without giving it the keys."

2. **The problem (20s).** Two bad defaults today: hand the agent a raw private key and hope, or route every payment through a human. Agen is the middle: on-chain policy the agent cannot override, human co-sign only where it matters.

3. **Explore mode, no wallet (45s).** Open the app — do NOT connect a wallet. Walk the tabs:
   - Overview: live ecosystem totals and violations blocked — "this is real devnet state, not a mock."
   - Campaigns: the monetization story — "sponsored rules: brands fund rebate pools tied to their own destinations; agents earn cash-back for staying inside policy; the protocol takes basis points at funding time." Point at a live pool balance that's visibly below its funded amount — rebates already paid.
   - Leaderboard: portable reputation — settled volume AND violations, keyed to the agent, not the org.
   - Co-signers: "human-in-the-loop as a service — approvers get paid per approval, on-chain."

4. **Studio flow with your wallet (60–75s).** Connect. Show your org: agents as cards with allowances. Then the three-beat spend demo:
   - Settle a small spend → it lands instantly.
   - Try the over-per-tx spend → **blocked but recorded** — show the activity feed entry and say why that matters ("violations persist on the agent's record; a revert would erase the evidence").
   - Try the over-threshold spend → approval required → Approvals inbox → co-sign → settles.

5. **Proof it's real (15s).** Flip to the Solana Explorer tab with the seeded `agent_spend_sponsored` transaction: point at the program logs / rebate. "Every one of these gates ran on-chain."

6. **How it was built (30s).** Flip to the "How we built it" tab. Scroll the timeline slowly: research → competitor check → account model → guarded build → adversarial tests (65 unit tests, 100k+ fuzz invocations) → audit (which caught a committable API key) → monetization rework → packaging. "The prompts on screen are the actual playbook — steal it."

7. **Close (15s).** "Non-custodial, policy-gated, reputation-portable — live on devnet with a public explorer. Repo, docs, and a Solana-101 for web2 devs are all in the README." End on the program address or the repo.

## Things NOT to do on camera

- Don't connect the wallet before section 4 — the wallet-less Explorer is a differentiator; let it breathe.
- Don't run the seed script live (slow, rate-limit roulette). It already ran; the data is there.
- Don't say "Helius/Jupiter partnership" — the campaign names are fictional demo data (the UI and README say so; keep the narration honest: "imagine Helius funding this pool").
- Don't show `.env.local`, the `keys/` directory, or a terminal with the RPC URL in scrollback.
