import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { TEST_MINT_STORAGE_KEY } from "../lib/constants";

interface MintContextValue {
  mint: string;
  setMint: (mint: string) => void;
}

const MintContext = createContext<MintContextValue>({
  mint: "",
  setMint: () => {},
});

export function MintProvider({ children }: { children: ReactNode }) {
  const [mint, setMintState] = useState<string>(
    () => localStorage.getItem(TEST_MINT_STORAGE_KEY) ?? "",
  );

  useEffect(() => {
    if (mint) localStorage.setItem(TEST_MINT_STORAGE_KEY, mint);
  }, [mint]);

  const setMint = (m: string) => setMintState(m);

  return (
    <MintContext.Provider value={{ mint, setMint }}>
      {children}
    </MintContext.Provider>
  );
}

export function useMint() {
  return useContext(MintContext);
}
