// Merchant registration page at /register (owner: Junaid, Member 2).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useWallet } from "../shared/WalletContext";
import NeedWallet from "../shared/NeedWallet";
import { friendlyError, txLink } from "../shared/wallet";

export default function Register() {
  const { account, contracts } = useWallet();
  const [name, setName] = useState("");
  const [shopName, setShopName] = useState(""); // "" means not registered
  const [checking, setChecking] = useState(true);
  const [status, setStatus] = useState("");
  const [txHash, setTxHash] = useState("");

  // Runs when the wallet connects: is this wallet already registered?
  useEffect(() => {
    if (!contracts || !account) return;
    setChecking(true);
    contracts.payments.merchantNames(account)
      .then(setShopName)
      .catch((err) => setStatus("Failed: " + friendlyError(err)))
      .finally(() => setChecking(false));
  }, [contracts, account]);

  async function handleSubmit(e) {
    e.preventDefault(); // stop the browser from reloading the page
    if (!name.trim()) return setStatus("Please enter a shop name.");
    try {
      setStatus("Confirm in MetaMask...");
      const tx = await contracts.payments.registerMerchant(name.trim());
      setTxHash(tx.hash);
      setStatus("Waiting for the blockchain to confirm...");
      await tx.wait();
      setShopName(name.trim());
      setStatus("");
    } catch (err) {
      setStatus("Failed: " + friendlyError(err)); // "Failed" is shown on screen only
    }
  }

  if (!account) return <NeedWallet title="Register as a merchant" />;
  if (checking) return <div><h2>Register as a merchant</h2><p>Checking your wallet...</p></div>;

  if (shopName) {
    return (
      <div>
        <h2>You're registered ✅</h2>
        <p><strong>Shop:</strong> {shopName}</p>
        <p><strong>Wallet:</strong> {account}</p>
        {txHash && <p><a href={txLink(txHash)} target="_blank" rel="noreferrer">View registration on Etherscan</a></p>}
        <p><Link to="/create">Create your first payment request →</Link></p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>Register as a merchant</h2>
      <p>Wallet: {account}</p>
      <input
        placeholder="Shop name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" disabled={status.startsWith("Confirm") || status.startsWith("Waiting")}>Register</button>
      <p>{status}</p>
    </form>
  );
}
