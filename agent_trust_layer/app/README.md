# Agen — app

Vite + React 19 SPA for the `agent_trust_layer` program. Connects a wallet, reads on-chain accounts, and builds/sends the program's instructions. No backend — everything talks directly to a Solana RPC.

## Four modes

A pill toggle in the header (`src/App.tsx`) switches between four views of the same on-chain state:

| Mode | For | What it shows |
|---|---|---|
| **Simple** (`src/studio/`) | Org operators | Plain-language onboarding, agent cards with budget progress bars, an approvals inbox, and an activity feed — no pubkeys or base units on screen unless you ask for them. |
| **Explore** (`src/explorer/`) | Anyone, no wallet needed | A wallet-less, program-wide view: ecosystem stats (orgs, agents, total settled, violations blocked), the campaign directory with a one-click "clip this coupon" action, an agent trust leaderboard, and the co-signer directory. Polls every 30s via `useEcosystem` (`src/hooks/useExplorerReads.ts`). |
| **How we built it** (`src/guide/`) | Workshop attendees / newcomers | A static visual timeline of the Solana AI Kit playbook that built this project — nine steps, each with the reconstructed prompt (copy button included) and a hard-won tip. No wallet, no RPC. |
| **Advanced** (`src/AdvancedPanel.tsx`) | Integrators / debugging | One raw instruction card per program instruction — the accounts and arguments as the program actually sees them. |

Explore mode detects whether the connected RPC's on-chain IDL carries the campaign/cosigner instructions (`hasCampaigns()` in `src/lib/campaigns.ts`) and shows a "rolling out" placeholder instead of erroring if it doesn't.

The UI ships in English, Brazilian Portuguese, and Spanish (`src/i18n/` — English-string-keyed dictionaries, no i18n library). The default follows the browser language; the EN/PT/ES pills in the header persist the choice in `localStorage`. On-chain identifiers, addresses, and the guide's copy-paste prompts stay in English in every locale.

## Environment setup

Copy `app/.env.local.example` if present, or create `app/.env.local` directly:

```bash
VITE_RPC_URL=https://your-devnet-rpc-endpoint
```

`app/.env.local` is gitignored — **never commit an RPC URL that embeds an API key**. The app falls back to the public `https://api.devnet.solana.com` endpoint if `VITE_RPC_URL` is unset, which works but rate-limits quickly under repeated polling (Explore mode's 30s ecosystem poll in particular).

## Test-mint flow

The program moves real SPL tokens, so every card needs a mint to work against. The **Devnet Setup** panel (`src/components/DevnetSetupPanel.tsx`, surfaced in Advanced mode) gives two paths:

- **Create new test mint** — mints a fresh 6-decimal SPL token (mint authority = your connected wallet), creates your ATA, and mints 10,000 test tokens to it in one transaction (`createTestMint` in `src/lib/testMint.ts`). "Top up" mints more to the same mint later.
- **Use an existing mint** — paste a mint pubkey directly. Paste the seeded devnet test mint to see and interact with the demo data populated by `scripts/seed-devnet-demo.mjs`:

  ```
  n2TaMtQvEAA6irTSP3FBn2VvkuhisgxVYEDHf7VxXXt
  ```

The selected mint is held in `MintContext` and used as the default across every card and the Explorer.

## Scripts

```bash
npm install
npm run dev      # dev server with HMR
npm run build    # tsc -b && vite build
npm run lint      # oxlint
```

Seeding devnet demo data (orgs, agents, campaigns, spend activity) is run from the parent directory, not here:

```bash
cd .. && node scripts/seed-devnet-demo.mjs
```

## Deploying to Vercel

The app is a static Vite build; `vercel.json` in this directory carries the build config. From this directory:

```bash
npx vercel login
npx vercel          # preview deploy
npx vercel --prod   # production
```

If you import the repo through the Vercel dashboard instead, set **Root Directory** to `agent_trust_layer/app`.

Set the `VITE_RPC_URL` environment variable in the Vercel project settings (all environments). Note that any `VITE_`-prefixed value is inlined into the client bundle and therefore public — use a devnet key you are comfortable exposing, ideally one restricted to this app's domain in the Helius dashboard. The public fallback RPC will rate-limit Explore mode's account scans, so a real key is strongly recommended for demos.
