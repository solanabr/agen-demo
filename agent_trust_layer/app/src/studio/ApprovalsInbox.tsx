import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import { useProgram } from "../hooks/useProgram";
import {
  useTreasury,
  useCompartments,
  usePendingForOrg,
} from "../hooks/useOrgReads";
import { useMint } from "../context/MintContext";
import { runApproveSpend } from "../lib/actions";
import { formatTokenAmount, decodeAnchorError } from "../lib/format";
import { getStudioAgent } from "../lib/agentKeys";
import { Avatar, friendlyNameOf } from "./ui/Avatar";
import { useT } from "../i18n";

export function ApprovalsInbox({ orgAuthority }: { orgAuthority: PublicKey }) {
  const { t } = useT();
  const program = useProgram();
  const { publicKey } = useWallet();
  const { mint } = useMint();
  const { treasuryPk } = useTreasury(orgAuthority);
  const { compartments, refresh: refreshCompartments } =
    useCompartments(treasuryPk);
  const { pending, refresh } = usePendingForOrg(compartments);
  const [busySig, setBusySig] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const compartmentByPubkey = new Map(
    compartments.map((c) => [c.pubkey.toBase58(), c.account]),
  );

  const approve = async (
    pendingPk: PublicKey,
    compartmentPk: string,
    destinationOwner: string,
  ) => {
    setError(null);
    setBusySig(pendingPk.toBase58());
    try {
      if (!program || !publicKey || !mint)
        throw new Error(t("Connect a wallet first."));
      const compartmentAccount = compartmentByPubkey.get(compartmentPk);
      if (!compartmentAccount) throw new Error(t("Agent not found."));
      await runApproveSpend(
        program,
        publicKey,
        new PublicKey(mint),
        new PublicKey(compartmentPk),
        compartmentAccount,
        pendingPk,
        new PublicKey(destinationOwner),
      );
      await Promise.all([refresh(), refreshCompartments()]);
    } catch (e) {
      setError(decodeAnchorError(e));
    } finally {
      setBusySig(null);
    }
  };

  return (
    <div className="card" style={{ borderRadius: 16, padding: 20 }}>
      <h2 style={{ fontSize: 15, margin: "0 0 4px", fontWeight: 650 }}>
        {t("Approvals")}
      </h2>
      <p className="muted" style={{ fontSize: 12.5, margin: "0 0 16px" }}>
        {t(
          "Payments above an agent's approval threshold wait here for your sign-off.",
        )}
      </p>

      {error && (
        <div className="result-box err" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      {pending.length === 0 ? (
        <div style={{ textAlign: "center", padding: "24px 0" }}>
          <div style={{ fontSize: 26, marginBottom: 6 }}>✅</div>
          <div className="muted" style={{ fontSize: 13 }}>
            {t("Nothing needs your approval.")}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {pending.map(({ pubkey, account }) => {
            const agentPubkey = account.agentAuthority.toBase58();
            const agentName =
              getStudioAgent(agentPubkey)?.name ?? friendlyNameOf(agentPubkey);
            const destName = friendlyNameOf(
              account.destinationOwner.toBase58(),
            );
            const amount = formatTokenAmount(BigInt(account.amount.toString()));
            const isBusy = busySig === pubkey.toBase58();
            return (
              <div
                key={pubkey.toBase58()}
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: "1px solid var(--hairline)",
                }}
              >
                <Avatar pubkey={agentPubkey} size={30} />
                <div style={{ flex: 1, fontSize: 13, lineHeight: 1.4 }}>
                  <strong>{agentName}</strong> {t("wants to pay")}{" "}
                  <strong className="tnum">{amount} USDC</strong> {t("to")}{" "}
                  {destName}.
                </div>
                <button
                  className="btn"
                  disabled={isBusy}
                  onClick={() =>
                    approve(
                      pubkey,
                      account.compartment.toBase58(),
                      account.destinationOwner.toBase58(),
                    )
                  }
                >
                  {isBusy ? t("Approving…") : t("Approve")}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
