import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import type { WalletContextState } from "@solana/wallet-adapter-react";
import {
  TOKEN_PROGRAM_ID,
  MINT_SIZE,
  getMinimumBalanceForRentExemptMint,
  createInitializeMint2Instruction,
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { TOKEN_DECIMALS } from "./constants";

export interface CreateTestMintResult {
  mint: PublicKey;
  ata: PublicKey;
  sig: string;
}

/**
 * Creates a fresh 6-decimal SPL mint (mint authority = connected wallet), its ATA,
 * and mints 10,000 test tokens to the wallet — all in a single transaction.
 */
export async function createTestMint(
  connection: Connection,
  wallet: WalletContextState,
  amountHuman = 10_000,
): Promise<CreateTestMintResult> {
  if (!wallet.publicKey || !wallet.sendTransaction) {
    throw new Error("Connect a wallet first.");
  }
  const owner = wallet.publicKey;
  const mintKeypair = Keypair.generate();
  const mint = mintKeypair.publicKey;
  const ata = getAssociatedTokenAddressSync(mint, owner, false);
  const rentLamports = await getMinimumBalanceForRentExemptMint(connection);
  const amountBaseUnits = BigInt(amountHuman) * 10n ** BigInt(TOKEN_DECIMALS);

  const tx = new Transaction().add(
    SystemProgram.createAccount({
      fromPubkey: owner,
      newAccountPubkey: mint,
      space: MINT_SIZE,
      lamports: rentLamports,
      programId: TOKEN_PROGRAM_ID,
    }),
    createInitializeMint2Instruction(
      mint,
      TOKEN_DECIMALS,
      owner,
      null,
      TOKEN_PROGRAM_ID,
    ),
    createAssociatedTokenAccountIdempotentInstruction(owner, ata, owner, mint),
    createMintToInstruction(mint, ata, owner, amountBaseUnits),
  );

  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = owner;

  const sig = await wallet.sendTransaction(tx, connection, {
    signers: [mintKeypair],
  });
  await connection.confirmTransaction(
    { signature: sig, blockhash, lastValidBlockHeight },
    "confirmed",
  );

  return { mint, ata, sig };
}

/** Mints additional test tokens to the connected wallet's ATA for an existing test mint. */
export async function mintMoreTestTokens(
  connection: Connection,
  wallet: WalletContextState,
  mint: PublicKey,
  amountHuman: number,
): Promise<string> {
  if (!wallet.publicKey || !wallet.sendTransaction) {
    throw new Error("Connect a wallet first.");
  }
  const owner = wallet.publicKey;
  const ata = getAssociatedTokenAddressSync(mint, owner, false);
  const amountBaseUnits = BigInt(amountHuman) * 10n ** BigInt(TOKEN_DECIMALS);

  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(owner, ata, owner, mint),
    createMintToInstruction(mint, ata, owner, amountBaseUnits),
  );

  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = owner;

  const sig = await wallet.sendTransaction(tx, connection);
  await connection.confirmTransaction(
    { signature: sig, blockhash, lastValidBlockHeight },
    "confirmed",
  );
  return sig;
}
