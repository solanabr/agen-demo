import { PublicKey, SystemProgram } from "@solana/web3.js";
import BN from "bn.js";
import type { Program } from "@coral-xyz/anchor";
import type { AgentTrustLayer } from "../idl/agent_trust_layer";
import { PROGRAM_ID } from "./constants";

/**
 * Single adapter for the Sponsored-Rules campaign + co-signer marketplace layer.
 * The bundled typed IDL predates these accounts/instructions, so every `as any`
 * needed to reach the new namespaces is confined to this file. Panels gate on
 * `hasCampaigns()` and fall back to a placeholder until the program upgrade lands.
 */

const enc = (s: string): Buffer => Buffer.from(s, "utf8");

export const CAMPAIGN_ACCOUNTS = {
  protocolConfig: "protocolConfig",
  campaign: "campaign",
  couponClip: "couponClip",
  cosignerListing: "cosignerListing",
} as const;

export const CAMPAIGN_STATUS: Record<number, string> = {
  0: "Active",
  1: "Paused",
  2: "Closed",
};

export type AnyProgram = Program<AgentTrustLayer>;

export interface CampaignAccount {
  sponsorAuthority: PublicKey;
  mint: PublicKey;
  campaignId: BN;
  name: number[];
  sponsoredDestinations: PublicKey[];
  rebateBps: number;
  maxRebatePerCompartment: BN;
  endTime: BN;
  status: number;
  totalFunded: BN;
  totalRebated: BN;
  clipCount: number;
  bump: number;
}

export interface CouponClipAccount {
  campaign: PublicKey;
  compartment: PublicKey;
  rebateClaimed: BN;
  spendVolume: BN;
  enrolledAt: BN;
  bump: number;
}

export interface CosignerListingAccount {
  authority: PublicKey;
  feePerApproval: BN;
  active: boolean;
  approvalsCount: BN;
  totalVolumeCosigned: BN;
  registeredAt: BN;
  bump: number;
}

export interface Decoded<T> {
  pubkey: PublicKey;
  account: T;
}

/** True once the deployed program's IDL carries the campaign account namespaces. */
export function hasCampaigns(program: AnyProgram): boolean {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return CAMPAIGN_ACCOUNTS.campaign in (program.account as any);
}

export function protocolPda(): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([enc("protocol")], PROGRAM_ID);
}

export function campaignPda(
  sponsorAuthority: PublicKey,
  campaignId: bigint | BN | number,
): [PublicKey, number] {
  const bn = BN.isBN(campaignId) ? campaignId : new BN(campaignId.toString());
  return PublicKey.findProgramAddressSync(
    [
      enc("campaign"),
      sponsorAuthority.toBuffer(),
      bn.toArrayLike(Buffer, "le", 8),
    ],
    PROGRAM_ID,
  );
}

export function clipPda(
  campaign: PublicKey,
  compartment: PublicKey,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [enc("clip"), campaign.toBuffer(), compartment.toBuffer()],
    PROGRAM_ID,
  );
}

export function cosignerPda(authority: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [enc("cosigner"), authority.toBuffer()],
    PROGRAM_ID,
  );
}

/** Decode a 32-byte zero-padded utf8 campaign name into a display string. */
export function campaignName(bytes: number[]): string {
  const raw = bytes ?? [];
  const end = raw.indexOf(0);
  const trimmed = end === -1 ? raw : raw.slice(0, end);
  const decoded = new TextDecoder().decode(Uint8Array.from(trimmed)).trim();
  return decoded || "Untitled campaign";
}

/* eslint-disable @typescript-eslint/no-explicit-any */

export async function fetchAllCampaigns(
  program: AnyProgram,
): Promise<Decoded<CampaignAccount>[]> {
  if (!hasCampaigns(program)) return [];
  const all = await (program.account as any).campaign.all();
  return all.map((a: any) => ({
    pubkey: a.publicKey as PublicKey,
    account: a.account as CampaignAccount,
  }));
}

export async function fetchAllClips(
  program: AnyProgram,
): Promise<Decoded<CouponClipAccount>[]> {
  if (!hasCampaigns(program)) return [];
  const all = await (program.account as any).couponClip.all();
  return all.map((a: any) => ({
    pubkey: a.publicKey as PublicKey,
    account: a.account as CouponClipAccount,
  }));
}

export async function fetchAllCosigners(
  program: AnyProgram,
): Promise<Decoded<CosignerListingAccount>[]> {
  if (!hasCampaigns(program)) return [];
  const all = await (program.account as any).cosignerListing.all();
  return all.map((a: any) => ({
    pubkey: a.publicKey as PublicKey,
    account: a.account as CosignerListingAccount,
  }));
}

export async function clipCoupon(
  program: AnyProgram,
  args: {
    orgAuthority: PublicKey;
    compartment: PublicKey;
    policy: PublicKey;
    campaign: PublicKey;
  },
): Promise<string> {
  const [clip] = clipPda(args.campaign, args.compartment);
  return (program.methods as any)
    .clipCoupon()
    .accounts({
      orgAuthority: args.orgAuthority,
      compartment: args.compartment,
      policy: args.policy,
      campaign: args.campaign,
      clip,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
}

export async function registerCosigner(
  program: AnyProgram,
  args: { authority: PublicKey; feePerApproval: BN },
): Promise<string> {
  const [cosigner] = cosignerPda(args.authority);
  return (program.methods as any)
    .registerCosigner(args.feePerApproval)
    .accounts({
      authority: args.authority,
      cosigner,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
}
