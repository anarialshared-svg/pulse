// Shown on a page when no wallet is connected yet (owner: Ali, Member 3).
import { useWallet } from "./WalletContext";
import { hasMetaMask } from "./wallet";

export default function NeedWallet({ title }) {
  const { connect, connecting, error } = useWallet();
  return (
    <div>
      <h2>{title}</h2>
      {hasMetaMask() ? (
        <>
          <p>Connect your MetaMask wallet on the Sepolia test network to continue.</p>
          <button onClick={connect} disabled={connecting}>{connecting ? "Connecting..." : "Connect wallet"}</button>
          {error && <p className="error">{error}</p>}
        </>
      ) : (
        <p>
          You need the MetaMask browser extension. Install it from{" "}
          <a href="https://metamask.io/download/" target="_blank" rel="noreferrer">metamask.io</a>, then refresh this page.
        </p>
      )}
    </div>
  );
}
