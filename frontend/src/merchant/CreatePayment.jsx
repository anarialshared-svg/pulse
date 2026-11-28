import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { createPayment } from "./mockPulse";

export default function CreatePayment() {
  const [amount, setAmount] = useState("");
  const [paymentId, setPaymentId] = useState(null);
  const [status, setStatus] = useState("");

  // The link carries ONLY the payment ID (agreed rule).
  const link = paymentId ? `${window.location.origin}/pay/${paymentId}` : "";

  async function handleSubmit(e) {
    e.preventDefault();
    if (!(Number(amount) > 0)) return setStatus("Amount must be above zero.");
    try {
      setStatus("Waiting for confirmation...");
      const id = await createPayment(amount);
      setPaymentId(id);
      setStatus("");
    } catch (err) {
      setStatus("Failed: " + err.message);
    }
  }

  return (
    <div>
      <h2>Create a payment request</h2>
      <form onSubmit={handleSubmit}>
        <input
          type="number" min="0" step="any" placeholder="Amount in pUSD"
          value={amount} onChange={(e) => setAmount(e.target.value)}
        />
        <button type="submit">Create</button>
      </form>
      <p>{status}</p>

      {paymentId && (
        <div style={{ marginTop: 16 }}>
          <h3>Payment #{paymentId} for {amount} pUSD</h3>
          <p>Share this link or QR code with your customer:</p>
          <p>
            <code>{link}</code>{" "}
            <button onClick={() => navigator.clipboard.writeText(link)}>Copy</button>
          </p>
          <QRCodeSVG value={link} size={180} />
        </div>
      )}
    </div>
  );
}

