import { PublicKey, SystemProgram } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import type { Program } from "@coral-xyz/anchor";
import BN from "bn.js";
import type { AgentTrustLayer } from "../idl/agent_trust_layer";
import { policyPda, reputationPda, pendingPda, ataFor } from "./pda";
import { getAgentKeypair } from "./agentKeys";
import type { CompartmentAccount } from "./types";

/** Shared write actions used by both the Studio and Advanced views, so the
 * account wiring for each instruction lives in exactly one place. */

export async function runApproveSpend(
  program: Program<AgentTrustLayer>,
  orgWallet: PublicKey,
  mint: PublicKey,
  compartmentPk: PublicKey,
  compartment: CompartmentAccount,
  pendingPk: PublicKey,
  destinationOwner: PublicKey,
): Promise<string> {
  const agentKeypair = getAgentKeypair(compartment.agentAuthority.toBase58());
  if (!agentKeypair) {
    throw new Error(
      "This agent's signing key isn't in this browser — approve from the device that created it.",
    );
  }
  const [policy] = policyPda(compartmentPk);
  const [reputation] = reputationPda(compartment.agentAuthority);
  const compartmentAta = ataFor(mint, compartmentPk, true);
  const destinationAta = ataFor(mint, destinationOwner, false);

  return program.methods
    .approveSpend()
    .accounts({
      rentDestination: orgWallet,
      humanCosigner: orgWallet,
      agentAuthority: compartment.agentAuthority,
      compartment: compartmentPk,
      policy,
      reputation,
      pending: pendingPk,
      compartmentAta,
      destinationAta,
      mint,
      tokenProgram: TOKEN_PROGRAM_ID,
    } as never)
    .signers([agentKeypair])
    .rpc();
}

/** Attempts a direct agent payment; if it exceeds the approval threshold, automatically
 * falls back to staging a human-approval request instead — matching the on-chain policy. */
export async function runAgentPaymentOrRequestApproval(
  program: Program<AgentTrustLayer>,
  orgWallet: PublicKey,
  mint: PublicKey,
  compartmentPk: PublicKey,
  compartment: CompartmentAccount,
  destinationOwner: PublicKey,
  amountBase: BN,
): Promise<{ mode: "paid" | "requested"; sig: string }> {
  const agentKeypair = getAgentKeypair(compartment.agentAuthority.toBase58());
  if (!agentKeypair) {
    throw new Error("This agent's signing key isn't in this browser.");
  }
  const [policy] = policyPda(compartmentPk);
  const [reputation] = reputationPda(compartment.agentAuthority);
  const compartmentAta = ataFor(mint, compartmentPk, true);
  const destinationAta = ataFor(mint, destinationOwner, false);

  try {
    const sig = await program.methods
      .agentSpend(amountBase)
      .accounts({
        agentAuthority: compartment.agentAuthority,
        compartment: compartmentPk,
        policy,
        reputation,
        compartmentAta,
        destinationAta,
        mint,
        tokenProgram: TOKEN_PROGRAM_ID,
      } as never)
      .signers([agentKeypair])
      .rpc();
    return { mode: "paid", sig };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (
      !message.includes("0x1773") &&
      !message.includes("6003") &&
      !message.toLowerCase().includes("abovethreshold")
    ) {
      throw e;
    }
    const nonce = new BN(Date.now());
    const [pendingPk] = pendingPda(compartmentPk, nonce);
    const sig = await program.methods
      .requestHumanApproval(amountBase, destinationOwner, nonce)
      .accounts({
        payer: orgWallet,
        agentAuthority: compartment.agentAuthority,
        compartment: compartmentPk,
        policy,
        pending: pendingPk,
        systemProgram: SystemProgram.programId,
      } as never)
      .signers([agentKeypair])
      .rpc();
    return { mode: "requested", sig };
  }
}
