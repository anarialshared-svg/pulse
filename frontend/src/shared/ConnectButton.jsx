// "Connect wallet" button for the top bar (owner: Ali, Member 3).
import { useWallet } from "./WalletContext";
import AddTokenButton from "./AddTokenButton";
import { shortAddress, hasMetaMask } from "./wallet";

export default function ConnectButton() {
  const { account, connect, connecting, error } = useWallet();

  if (!hasMetaMask()) {
    return (
      <a className="wallet-pill" href="https://metamask.io/download/" target="_blank" rel="noreferrer">
        Install MetaMask
      </a>
    );
  }
  if (account) {
    return (
      <span className="wallet-row">
        <AddTokenButton small />
        <span className="wallet-pill connected" title={account}>{shortAddress(account)}</span>
      </span>
    );
  }

  return (
    <span className="wallet-area">
      <button className="wallet-button" onClick={connect} disabled={connecting}>
        {connecting ? "Connecting..." : "Connect wallet"}
      </button>
      {error && <small className="wallet-error">{error}</small>}
    </span>
  );
}
