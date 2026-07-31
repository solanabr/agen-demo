import { useCallback, useState } from "react";
import { decodeAnchorError } from "../lib/format";

interface TxState {
  loading: boolean;
  sig: string | null;
  error: string | null;
}

/** Wraps an async tx-sending function with loading/sig/error state and Anchor error decoding. */
export function useTxRunner() {
  const [state, setState] = useState<TxState>({
    loading: false,
    sig: null,
    error: null,
  });

  const run = useCallback(async (fn: () => Promise<string>) => {
    setState({ loading: true, sig: null, error: null });
    try {
      const sig = await fn();
      setState({ loading: false, sig, error: null });
      return sig;
    } catch (err) {
      setState({ loading: false, sig: null, error: decodeAnchorError(err) });
      return null;
    }
  }, []);

  const reset = useCallback(
    () => setState({ loading: false, sig: null, error: null }),
    [],
  );

  return { ...state, run, reset };
}
