// Keeps the connected wallet in one place so every page and the top bar share it
// (owner: Ali, Member 3).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { connectWallet, getContracts, hasMetaMask, friendlyError, CHAIN_ID } from "./wallet";

const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");
  const [connecting, setConnecting] = useState(false);

  const connect = useCallback(async () => {
    setError("");
    setConnecting(true);
    try {
      const s = await connectWallet();
      setSigner(s);
      setAccount(await s.getAddress());
      return s;
    } catch (err) {
      setError(friendlyError(err));
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  useEffect(() => {
    if (!hasMetaMask()) return;
    // Reconnect quietly if this site was already allowed in MetaMask.
    window.ethereum.request({ method: "eth_accounts" }).then((accounts) => {
      if (accounts.length > 0) connect();
    });
    // If the user switches account or network in MetaMask, start fresh.
    const onAccounts = (accounts) => {
      if (accounts.length === 0) { setSigner(null); setAccount(null); } else connect();
    };
    const onChain = (chainId) => {
      if (parseInt(chainId, 16) !== CHAIN_ID) { setSigner(null); setAccount(null); } else connect();
    };
    window.ethereum.on?.("accountsChanged", onAccounts);
    window.ethereum.on?.("chainChanged", onChain);
    return () => {
      window.ethereum.removeListener?.("accountsChanged", onAccounts);
      window.ethereum.removeListener?.("chainChanged", onChain);
    };
  }, [connect]);

  const contracts = useMemo(() => (signer ? getContracts(signer) : null), [signer]);

  return (
    <WalletContext.Provider value={{ signer, account, contracts, connect, connecting, error }}>
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  return useContext(WalletContext);
}
