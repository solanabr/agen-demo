import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import BN from "bn.js";
import { PROGRAM_ID } from "./constants";

const enc = (s: string): Buffer => Buffer.from(s, "utf8");

export function treasuryPda(orgAuthority: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [enc("treasury"), orgAuthority.toBuffer()],
    PROGRAM_ID,
  );
}

export function compartmentPda(
  treasury: PublicKey,
  agentAuthority: PublicKey,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [enc("compartment"), treasury.toBuffer(), agentAuthority.toBuffer()],
    PROGRAM_ID,
  );
}

export function policyPda(compartment: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [enc("policy"), compartment.toBuffer()],
    PROGRAM_ID,
  );
}

export function reputationPda(agentAuthority: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [enc("reputation"), agentAuthority.toBuffer()],
    PROGRAM_ID,
  );
}

export function pendingPda(
  compartment: PublicKey,
  nonce: bigint | BN | number,
): [PublicKey, number] {
  const bn = BN.isBN(nonce) ? nonce : new BN(nonce.toString());
  return PublicKey.findProgramAddressSync(
    [enc("pending"), compartment.toBuffer(), bn.toArrayLike(Buffer, "le", 8)],
    PROGRAM_ID,
  );
}

export function ataFor(
  mint: PublicKey,
  owner: PublicKey,
  offCurve = false,
): PublicKey {
  return getAssociatedTokenAddressSync(mint, owner, offCurve);
}
