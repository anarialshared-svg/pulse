// Escrow buttons for the customer who paid: "I received my order" and
// "Report a problem" (owner: Ali, Member 3). Used on checkout and history.
import { useState } from "react";
import { useWallet } from "./WalletContext";
import { S, friendlyError, formatDate, txLink } from "./wallet";

export default function CustomerActions({ payment, onDone }) {
  const { account, contracts } = useWallet();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [txHash, setTxHash] = useState("");

  const isCustomer = account && payment.customer && account.toLowerCase() === payment.customer.toLowerCase();
  if (!isCustomer) return null;

  const inEscrow = payment.status === S.Paid || payment.status === S.Shipped;
  const disputeOpen = payment.status === S.Paid
    || (payment.status === S.Shipped && Date.now() < payment.claimableAt);
  if (!inEscrow && payment.status !== S.Disputed) return null;

  async function run(label, send) {
    setBusy(true); setTxHash(""); setMessage(`${label}: confirm in MetaMask...`);
    try {
      const tx = await send();
      setTxHash(tx.hash);
      setMessage(`${label}: waiting for confirmation...`);
      await tx.wait();
      setMessage(`${label}: done.`);
      onDone?.();
    } catch (err) {
      setMessage("Failed: " + friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelivery() {
    run("Releasing payment to the merchant", () => contracts.payments.confirmDelivery(payment.id));
  }
  function openDispute() {
    run("Opening a dispute", () => contracts.payments.openDispute(payment.id));
  }

  return (
    <div className="escrow-box">
      {payment.status === S.Disputed ? (
        <p>⚖️ You reported a problem. The Pulse admin will refund you or pay the merchant.</p>
      ) : (
        <>
          <p>
            🔒 Your money is held safely by the Pulse contract. The merchant is paid only when you
            confirm you received the order
            {payment.status === S.Shipped
              ? `, or automatically after ${formatDate(payment.claimableAt)} if you don't respond.`
              : "."}
          </p>
          {payment.status === S.Shipped && <p>📦 The merchant marked this order as shipped on {formatDate(payment.shippedAt)}.</p>}
          <div className="button-row">
            <button onClick={confirmDelivery} disabled={busy}>I received my order</button>
            {disputeOpen && (
              <button className="secondary" onClick={openDispute} disabled={busy}>Report a problem</button>
            )}
          </div>
        </>
      )}
      {message && <p className="step">{message}</p>}
      {txHash && <p><a href={txLink(txHash)} target="_blank" rel="noreferrer">View on Etherscan</a></p>}
    </div>
  );
}
