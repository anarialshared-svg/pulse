// Create payment request page at /create (owner: Junaid, Member 2).
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";
import { useWallet } from "../shared/WalletContext";
import NeedWallet from "../shared/NeedWallet";
import { friendlyError, parseAmount, txLink, metamaskLink, TOKEN_SYMBOL } from "../shared/wallet";

// How long a request can be paid for. 0 = never expires.
const EXPIRY_OPTIONS = [
  { label: "Never expires", seconds: 0 },
  { label: "1 hour", seconds: 60 * 60 },
  { label: "24 hours", seconds: 24 * 60 * 60 },
  { label: "7 days", seconds: 7 * 24 * 60 * 60 },
];

export default function CreatePayment() {
  const { account, contracts } = useWallet();
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [expiresIn, setExpiresIn] = useState(0);
  const [created, setCreated] = useState(null); // { id, amount, hash }
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const [qrForPhone, setQrForPhone] = useState(true); // QR opens the MetaMask app
  const [feeBps, setFeeBps] = useState(0);

  // Show the platform fee, if the admin has set one.
  useEffect(() => {
    if (contracts) contracts.payments.feeBps().then((f) => setFeeBps(Number(f))).catch(() => {});
  }, [contracts]);

  // The link carries ONLY the payment ID (agreed rule).
  const link = created ? `${window.location.origin}/pay/${created.id}` : "";
  const qrValue = qrForPhone ? metamaskLink(link) : link;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!(Number(amount) > 0)) return setStatus("Amount must be above zero.");
    if (new TextEncoder().encode(description).length > 200) return setStatus("Description is too long (200 characters at most).");
    try {
      setCreated(null); setCopied(false);
      // Check first, so the merchant gets a clear message instead of a failed transaction.
      setStatus("Checking your wallet...");
      if (!(await contracts.payments.isRegistered(account))) {
        return setStatus("Failed: Register this wallet as a merchant first.");
      }
      setStatus("Confirm in MetaMask...");
      const tx = await contracts.payments.createPayment(parseAmount(amount), description.trim(), expiresIn);
      setStatus("Waiting for the blockchain to confirm...");
      const receipt = await tx.wait();
      // Read the new payment ID from the PaymentCreated event (agreed rule).
      const event = receipt.logs
        .map((log) => { try { return contracts.payments.interface.parseLog(log); } catch { return null; } })
        .find((e) => e && e.name === "PaymentCreated");
      setCreated({ id: Number(event.args.id), amount, hash: tx.hash });
      setStatus("");
      setDescription("");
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
        <input
          placeholder="What is it for? e.g. 2x chairs, order #1042 (optional)" maxLength={200}
          value={description} onChange={(e) => setDescription(e.target.value)}
        />
        <select value={expiresIn} onChange={(e) => setExpiresIn(Number(e.target.value))}>
          {EXPIRY_OPTIONS.map((o) => <option key={o.seconds} value={o.seconds}>{o.label}</option>)}
        </select>
        <button type="submit" disabled={working}>Create</button>
      </form>
      <p className="hint">
        The customer's money is held in escrow until they confirm delivery.
        {feeBps > 0 && ` Pulse keeps a ${feeBps / 100}% fee when the payment is released.`}
      </p>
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
          <QRCodeSVG value={qrValue} size={180} />
          <p>
            <label className="check">
              <input type="checkbox" checked={qrForPhone} onChange={(e) => setQrForPhone(e.target.checked)} />
              {" "}QR opens in the MetaMask phone app (recommended for scanning with a phone)
            </label>
          </p>
          <p><a href={txLink(created.hash)} target="_blank" rel="noreferrer">View on Etherscan</a></p>
        </div>
      )}
    </div>
  );
}
