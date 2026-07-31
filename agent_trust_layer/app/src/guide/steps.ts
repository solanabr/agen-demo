export interface GuideStep {
  phase: string;
  title: string;
  story: string;
  prompt: string;
  tip: string;
}

export const GUIDE_INTRO =
  "Agen was vibecoded in one workshop session using Solana AI Kit — Claude Code plus Solana-specific rules, skills, and agent teams. These are the steps and the actual style of prompts that took it from blank repo to a deployed, audited, seeded devnet product. Steal this playbook.";

export const GUIDE_STEPS: GuideStep[] = [
  {
    phase: "Research",
    title: "Validate before you build",
    story:
      "We started with market research, not code. The Colosseum Copilot skill searched 5,400+ past hackathon projects: the 'Solana AI agent infrastructure' cluster had 325 projects and a ~4.3% win rate — a red ocean. Winners overindexed on stablecoin payments and real infrastructure.",
    prompt:
      "Use Colosseum Copilot to research agentic payments on Solana. What's saturated, what actually wins, and where's the gap worth building in?",
    tip: "A crowded category isn't a stop sign — it tells you exactly what the baseline is. Find the axis nobody else is on.",
  },
  {
    phase: "Research",
    title: "Survive the competitor check",
    story:
      "Mid-research we found Mercantill had already shipped a similar spend-control idea and won money with it. Instead of pivoting away, we sharpened the moat: fully non-custodial policy vaults plus portable on-chain agent reputation — a data network effect competitors can't copy overnight.",
    prompt:
      "Someone already built almost this and placed 4th. Be blunt: what is our actual moat, and is it worth building anyway?",
    tip: "Ask the model to argue against your idea. The moat you can defend in one sentence is the one that survives judging.",
  },
  {
    phase: "Design",
    title: "Lock the account model first",
    story:
      "Before any handler code, a solana-architect agent designed the four core accounts — Treasury, AgentCompartment, Policy, ReputationRecord — with PDA seeds that structurally isolate each agent (blast radius = its own compartment, never the org treasury).",
    prompt:
      "Create an agent team: solana-architect designs the account model for per-agent spend compartments with policy caps and portable reputation. Seeds and sizes before any code.",
    tip: "Account layout is the hardest thing to change after deploy. Spend your design tokens there — reserve bytes for upgrades (_reserved fields saved us later).",
  },
  {
    phase: "Build",
    title: "Build inside guardrails",
    story:
      "The kit's rules files (anchor.md, rust.md) enforce checked arithmetic, stored PDA bumps, no unwrap(), transfer_checked. All 9 original instructions were written under those rules — and when three contexts blew the 4KB BPF stack (ATL-STACK-1), the fix was the documented one: Box the heavy accounts.",
    prompt:
      "Implement the program: initialize_treasury, deposit, create_compartment, agent_spend with recorded (not reverted) policy blocks, human approval above a threshold. Follow the repo rules.",
    tip: "Encode your non-negotiables (checked math, account validation) as rules files, not memory. The model can't forget what's in its context every turn.",
  },
  {
    phase: "Test",
    title: "Test like an adversary, in parallel",
    story:
      "Two agent teammates ran concurrently: qa-litesvm wrote in-process LiteSVM tests for every instruction and block path, while fuzz-trident encoded the money invariants (conservation, cap-safety, isolation) and hammered them — 100k+ invocations, zero panics. 65 unit tests today.",
    prompt:
      "Spawn qa-litesvm to cover every instruction including the blocked paths, and fuzz-trident to encode conservation and cap-safety invariants. Run them in parallel while we keep building.",
    tip: "Use LiteSVM or Mollusk, not solana-test-validator — in-process tests run in milliseconds, so the model actually runs them after every change.",
  },
  {
    phase: "Ship",
    title: "Deploy, then simplify",
    story:
      "Deployed to devnet with the IDL published on-chain, plus an 'Advanced' dashboard of raw instruction cards. First feedback: too technical. So a second UI — Studio mode — renders the same accounts as plain language: agents, allowances, approvals. Same program, two audiences.",
    prompt:
      "This dashboard is for protocol engineers. Add a simple mode a non-crypto founder can use: name agents, give them an allowance, approve big spends.",
    tip: "Judges and users see the simple mode; you debug in the advanced one. Build both on one read layer and it's nearly free.",
  },
  {
    phase: "Audit",
    title: "Audit before you brag",
    story:
      "Three parallel auditors (program, economic logic, infra/supply-chain) plus /audit-solana. The program came back clean-ish (two guards added: cosigner-independence, stale-pending) — but the infra auditor found the scary stuff: a live API key and a keypair sitting in committable files. Fixed before the first real commit.",
    prompt:
      "Run an audit-and-fix team: program security, economic exploits, and infra/supply-chain. Treat anything committable holding a secret as critical.",
    tip: "Program audits find bugs; infra audits find the API key you pasted at 2am. Run both — and gitignore before your first commit, not after.",
  },
  {
    phase: "Improve",
    title: "Make the idea earn money",
    story:
      "The final pass reworked the idea itself: 'sponsored rules' — brands fund on-chain rebate campaigns tied to their destinations, orgs clip coupons for their agents, and the protocol skims basis points at funding time. Plus a co-signer marketplace. One devnet hot-upgrade later, it's live.",
    prompt:
      "Give me novel monetization ideas that make sense for this — something Solana-centric people would actually use. It's OK if we have to rework the program.",
    tip: "Monetization bolted on reads as a slide; monetization in the instruction set reads as a product.",
  },
  {
    phase: "Package",
    title: "Package like a winner",
    story:
      "Release pass: hardened gitignore and pinned CI before the first public commit, a seeded devnet (200+ transactions of realistic activity), the wallet-less Explorer you're looking at, a real README with architecture diagrams, and docs — including the build journal this timeline is distilled from.",
    prompt:
      "Final release run: seed devnet with realistic activity, add a public explorer, scan for disclosure risks, and write docs a newcomer can follow.",
    tip: "The last 10% — README, live data, a demo that loads without a wallet — is what separates 'cool repo' from 'winner'.",
  },
  {
    phase: "Polish",
    title: "Sweat the demo path",
    story:
      "After everything worked, we tuned the path a viewer actually walks: the app lands on the wallet-less Explorer and paints a baked on-chain snapshot in well under a second — real numbers before any RPC answers — then hydrates live. Heavy modes lazy-load behind it, the activity feed caches between tab switches instead of re-downloading history, polling pauses when the tab is hidden, and the seeder ran extra waves so devnet looks alive — including topping compartments back up when demo agents spent them down.",
    prompt:
      "Seed even more devnet usage data, and review whether we're being efficient with caching so everything feels smooth.",
    tip: "Judges never see your architecture first — they see whether the first ten seconds load fast and look alive. Budget real time for exactly that.",
  },
];

const PHASE_COLORS: Record<string, string> = {
  Research: "var(--violet)",
  Design: "#5CC8FF",
  Build: "var(--accent)",
  Test: "var(--warn)",
  Ship: "var(--accent)",
  Audit: "var(--crit)",
  Improve: "#FF8AC6",
  Package: "var(--violet)",
  Polish: "#FFD27A",
};

export function phaseColor(phase: string): string {
  return PHASE_COLORS[phase] ?? "var(--muted)";
}
