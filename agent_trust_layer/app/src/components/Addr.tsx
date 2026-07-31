import { copyToClipboard, truncate } from "../lib/format";

export function Addr({ value, chars = 4 }: { value: string; chars?: number }) {
  return (
    <button
      type="button"
      className="addr"
      title={`${value} (click to copy)`}
      onClick={() => copyToClipboard(value)}
    >
      {truncate(value, chars)}
    </button>
  );
}
