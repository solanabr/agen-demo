import { explorerTx } from "../lib/constants";
import { truncate } from "../lib/format";

export function TxResult({
  sig,
  error,
}: {
  sig: string | null;
  error: string | null;
}) {
  if (error) return <div className="result-box err">{error}</div>;
  if (sig) {
    return (
      <div className="result-box ok">
        <a href={explorerTx(sig)} target="_blank" rel="noreferrer">
          {truncate(sig, 8)} ↗ view on explorer
        </a>
      </div>
    );
  }
  return null;
}
