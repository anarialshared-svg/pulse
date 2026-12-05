// Printable receipt at /receipt/:id (owner: Ali, Member 3).
// Anyone with the ID can open it: all of this is public on the blockchain anyway.
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  getReadContracts, toPayment, findPaymentEvents, formatAmount, formatDate, friendlyError,
  statusLabel, statusClass, txLink, addressLink, TOKEN_SYMBOL, PAYMENTS_ADDRESS,
} from "../shared/wallet";

// Plain names for the contract's events.
const EVENT_NAMES = {
  PaymentCreated: "Request created",
  PaymentPaid: "Paid into escrow",
  PaymentShipped: "Marked as shipped",
  PaymentReleased: "Released to merchant",
  PaymentRefunded: "Refunded",
  PaymentCancelled: "Request cancelled",
  DisputeOpened: "Dispute opened",
  DisputeResolved: "Dispute resolved",
};

export default function Receipt() {
  const { id } = useParams();
  const [payment, setPayment] = useState(null);
  const [shopName, setShopName] = useState("");
  const [events, setEvents] = useState(null); // null = still searching
  const [error, setError] = useState("");

  useEffect(() => {
    const { payments } = getReadContracts();
    (async () => {
      try {
        const p = toPayment(await payments.getPayment(BigInt(id)));
        setPayment(p);
        setShopName(await payments.merchantNames(p.merchant));
        setEvents(await findPaymentEvents(payments, BigInt(id)));
      } catch (err) {
        setError(friendlyError(err));
      }
    })();
  }, [id]);

  if (error) return <div><h2>Receipt #{id}</h2><p className="error">{error}</p></div>;
  if (!payment) return <div><h2>Receipt #{id}</h2><p>Loading from the blockchain...</p></div>;

  return (
    <div className="receipt">
      <h2>Receipt #{payment.id}</h2>
      <table>
        <tbody>
          <tr><th>Shop</th><td>{shopName} (<a href={addressLink(payment.merchant)} target="_blank" rel="noreferrer">{payment.merchant}</a>)</td></tr>
          {payment.description && <tr><th>For</th><td>{payment.description}</td></tr>}
          <tr><th>Amount</th><td>{formatAmount(payment.amount)} {TOKEN_SYMBOL}</td></tr>
          {payment.refunded > 0n && <tr><th>Refunded</th><td>{formatAmount(payment.refunded)} {TOKEN_SYMBOL}</td></tr>}
          <tr><th>Status</th><td><span className={`badge ${statusClass(payment)}`}>{statusLabel(payment)}</span></td></tr>
          <tr><th>Customer</th><td>{payment.customer || "-"}</td></tr>
          <tr><th>Created</th><td>{formatDate(payment.createdAt)}</td></tr>
          <tr><th>Paid</th><td>{formatDate(payment.paidAt)}</td></tr>
          {payment.releasedAt > 0 && <tr><th>Released</th><td>{formatDate(payment.releasedAt)}</td></tr>}
          <tr><th>Contract</th><td><a href={addressLink(PAYMENTS_ADDRESS)} target="_blank" rel="noreferrer">{PAYMENTS_ADDRESS}</a></td></tr>
        </tbody>
      </table>

      <h3>Blockchain record</h3>
      {events === null ? (
        <p>Looking up transactions...</p>
      ) : events.length === 0 ? (
        <p>Couldn't load the transaction list right now. The contract link above shows every transaction.</p>
      ) : (
        <ul className="timeline">
          {events.map((e) => (
            <li key={e.hash + e.name}>
              {EVENT_NAMES[e.name] || e.name}
              {e.name === "PaymentRefunded" && ` (${formatAmount(e.args.amount)} ${TOKEN_SYMBOL})`}
              {" · "}
              <a href={txLink(e.hash)} target="_blank" rel="noreferrer">view on Etherscan</a>
            </li>
          ))}
        </ul>
      )}

      <button className="no-print" onClick={() => window.print()}>Print or save as PDF</button>
    </div>
  );
}
