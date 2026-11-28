// Create payment request page at /create (owner: Junaid, Member 2).
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";
import { useWallet } from "../shared/WalletContext";
import NeedWallet from "../shared/NeedWallet";
import { friendlyError, parseAmount, txLink, TOKEN_SYMBOL } from "../shared/wallet";

export default function CreatePayment() {
  const { account, contracts } = useWallet();
  const [amount, setAmount] = useState("");
  const [created, setCreated] = useState(null); // { id, amount, hash }
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);

  // The link carries ONLY the payment ID (agreed rule).
  const link = created ? `${window.location.origin}/pay/${created.id}` : "";

  async function handleSubmit(e) {
    e.preventDefault();
    if (!(Number(amount) > 0)) return setStatus("Amount must be above zero.");
    try {
      setCreated(null); setCopied(false);
      // Check first, so the merchant gets a clear message instead of a failed transaction.
      setStatus("Checking your wallet...");
      if (!(await contracts.payments.isRegistered(account))) {
        return setStatus("Failed: Register this wallet as a merchant first.");
      }
      setStatus("Confirm in MetaMask...");
      const tx = await contracts.payments.createPayment(parseAmount(amount));
      setStatus("Waiting for the blockchain to confirm...");
      const receipt = await tx.wait();
      // Read the new payment ID from the PaymentCreated event (agreed rule).
      const event = receipt.logs
        .map((log) => { try { return contracts.payments.interface.parseLog(log); } catch { return null; } })
        .find((e) => e && e.name === "PaymentCreated");
      setCreated({ id: Number(event.args.id), amount, hash: tx.hash });
      setStatus("");
    } catch (err) {
      setStatus("Failed: " + friendlyError(err)); // "Failed" is shown on screen only
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  }

  if (!account) return <NeedWallet title="Create a payment request" />;

  const working = status.startsWith("Confirm") || status.startsWith("Waiting");

  return (
    <div>
      <h2>Create a payment request</h2>
      <form onSubmit={handleSubmit}>
        <input
          type="number" min="0" step="any" placeholder={`Amount in ${TOKEN_SYMBOL}`}
          value={amount} onChange={(e) => setAmount(e.target.value)}
        />
        <button type="submit" disabled={working}>Create</button>
      </form>
      <p>{status}</p>
      {status.includes("Register this wallet") && <p><Link to="/register">Go to Register →</Link></p>}

      {created && (
        <div style={{ marginTop: 16 }}>
          <h3>Payment #{created.id} for {created.amount} {TOKEN_SYMBOL}</h3>
          <p>Share this link or QR code with your customer:</p>
          <p>
            <code>{link}</code>{" "}
            <button onClick={copyLink}>{copied ? "Copied" : "Copy"}</button>
          </p>
          <QRCodeSVG value={link} size={180} />
          <p><a href={txLink(created.hash)} target="_blank" rel="noreferrer">View on Etherscan</a></p>
        </div>
      )}
    </div>
  );
}
