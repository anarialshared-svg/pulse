// Merchant dashboard at /dashboard: history, revenue, escrow and refunds (owner: Junaid, Member 2).
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useWallet } from "../shared/WalletContext";
import NeedWallet from "../shared/NeedWallet";
import {
  toPayment, formatAmount, parseAmount, friendlyError, shortAddress, txLink, formatDate,
  statusLabel, statusClass, heldAmount, isHeld, S, TOKEN_SYMBOL, PAYMENTS_ADDRESS,
} from "../shared/wallet";

const REFRESH_SECONDS = 15; // the dashboard checks the blockchain this often

export default function Dashboard() {
  const { account, contracts } = useWallet();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [message, setMessage] = useState("");
  const [txHash, setTxHash] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [refundFor, setRefundFor] = useState(null); // payment ID with the refund box open
  const [refundAmount, setRefundAmount] = useState("");
  const [newIds, setNewIds] = useState([]); // payments that were just paid (highlighted)

  const loadPayments = useCallback(async () => {
    if (!contracts || !account) return;
    try {
      const ids = await contracts.payments.getMerchantPayments(account);
      const list = await Promise.all(ids.map(async (id) => toPayment(await contracts.payments.getPayment(id))));
      list.reverse(); // newest first
      setPayments((old) => {
        // Highlight requests that became paid since the last check.
        const was = new Map(old.map((p) => [p.id, p.status]));
        const justPaid = list.filter((p) => was.get(p.id) === S.Pending && p.status !== S.Pending).map((p) => p.id);
        if (justPaid.length) setNewIds((n) => [...n, ...justPaid]);
        return list;
      });
      setUpdatedAt(new Date());
    } catch (err) {
      setMessage("Failed: " + friendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [contracts, account]);

  // Load now, then keep checking so new payments appear without refreshing.
  useEffect(() => {
    loadPayments();
    const timer = setInterval(loadPayments, REFRESH_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [loadPayments]);

  // Revenue = what the merchant has actually received and kept (released, minus later refunds).
  const revenue = payments.reduce((sum, p) => sum + p.merchantNet, 0n);
  const inEscrow = payments.reduce((sum, p) => sum + heldAmount(p), 0n);

  // Runs one contract call with on-screen progress messages.
  async function run(p, label, send) {
    setBusyId(p.id); setTxHash("");
    try {
      setMessage(`${label} #${p.id}: confirm in MetaMask...`);
      const tx = await send();
      setTxHash(tx.hash);
      setMessage(`${label} #${p.id}: waiting for confirmation...`);
      await tx.wait();
      setMessage(`${label} #${p.id}: done.`);
      loadPayments();
      return true;
    } catch (err) {
      setMessage("Failed: " + friendlyError(err)); // "Failed" is shown on screen only
      return false;
    } finally {
      setBusyId(null);
    }
  }

  const markShipped = (p) => run(p, "Mark shipped", () => contracts.payments.markShipped(p.id));
  const claim = (p) => run(p, "Claim payment", () => contracts.payments.claimAfterTimeout(p.id));
  const cancel = (p) => run(p, "Cancel request", () => contracts.payments.cancel(p.id));

  // Refund all or part. While the money is in escrow it comes straight out of the
  // contract. After release it comes from the merchant's wallet, so approve first.
  async function refund(p) {
    let value;
    try {
      value = parseAmount(refundAmount || "0");
    } catch {
      return setMessage("Enter a valid refund amount.");
    }
    if (value <= 0n) return setMessage("Enter a refund amount above zero.");
    if (!isHeld(p)) {
      const { token } = contracts;
      const allowance = await token.allowance(account, PAYMENTS_ADDRESS);
      if (allowance < value) {
        const ok = await run(p, "Approve refund", () => token.approve(PAYMENTS_ADDRESS, value));
        if (!ok) return;
      }
    }
    const ok = await run(p, "Refund", () => contracts.payments.refund(p.id, value));
    if (ok) { setRefundFor(null); setRefundAmount(""); }
  }

  function openRefund(p) {
    setRefundFor(refundFor === p.id ? null : p.id);
    setRefundAmount(formatAmount(p.amount - p.refunded)); // default: everything left
  }

  if (!account) return <NeedWallet title="Dashboard" />;

  const busy = busyId !== null;
  const now = Date.now();

  return (
    <div>
      <h2>Dashboard</h2>
      <p>
        <strong>Revenue:</strong> {formatAmount(revenue)} {TOKEN_SYMBOL} ·{" "}
        <strong>Held in escrow:</strong> {formatAmount(inEscrow)} {TOKEN_SYMBOL}
      </p>
      <p className="muted">
        Updates automatically every {REFRESH_SECONDS} seconds
        {updatedAt && ` · last checked ${updatedAt.toLocaleTimeString()}`}
      </p>
      <p>
        {message}{" "}
        {txHash && <a href={txLink(txHash)} target="_blank" rel="noreferrer">View on Etherscan</a>}
      </p>
      <button onClick={loadPayments}>Refresh</button>
      {loading ? (
        <p>Loading payments from the blockchain...</p>
      ) : payments.length === 0 ? (
        <p>No payments yet. <Link to="/create">Create one</Link> on the Create payment page.</p>
      ) : (
        <table>
          <thead>
            <tr><th>ID</th><th>Amount</th><th>Status</th><th>Created</th><th>Customer</th><th>Action</th></tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className={newIds.includes(p.id) ? "just-paid" : ""}>
                <td>{p.id}</td>
                <td>
                  {formatAmount(p.amount)} {TOKEN_SYMBOL}
                  {p.description && <div className="muted">{p.description}</div>}
                  {p.refunded > 0n && <div className="muted">refunded {formatAmount(p.refunded)}</div>}
                </td>
                <td>
                  <span className={`badge ${statusClass(p)}`}>{statusLabel(p)}</span>
                  {newIds.includes(p.id) && <div className="muted">New!</div>}
                </td>
                <td>{formatDate(p.createdAt)}</td>
                <td>{shortAddress(p.customer)}</td>
                <td className="actions">
                  {p.status === S.Pending && statusLabel(p) !== "Expired" && (
                    <Link to={`/pay/${p.id}`}>Open payment link</Link>
                  )}
                  {p.status === S.Pending && (
                    <button onClick={() => cancel(p)} disabled={busy}>Cancel</button>
                  )}
                  {p.status === S.Paid && (
                    <button onClick={() => markShipped(p)} disabled={busy}>Mark as shipped</button>
                  )}
                  {p.status === S.Shipped && (now >= p.claimableAt ? (
                    <button onClick={() => claim(p)} disabled={busy}>Claim payment</button>
                  ) : (
                    <span className="muted">Waiting for customer. You can claim after {formatDate(p.claimableAt)}</span>
                  ))}
                  {p.status === S.Disputed && <span className="muted">Customer reported a problem. The admin will decide, or you can refund.</span>}
                  {(isHeld(p) || p.status === S.Released) && p.amount > p.refunded && (
                    <button onClick={() => openRefund(p)} disabled={busy}>
                      {refundFor === p.id ? "Close" : "Refund"}
                    </button>
                  )}
                  {refundFor === p.id && (
                    <div className="refund-box">
                      <input
                        type="number" min="0" step="any" value={refundAmount}
                        onChange={(e) => setRefundAmount(e.target.value)}
                      />
                      <button onClick={() => refund(p)} disabled={busy}>
                        {busyId === p.id ? "Working..." : `Refund ${TOKEN_SYMBOL}`}
                      </button>
                      <div className="muted">
                        {isHeld(p) ? "Paid back from escrow." : "Paid from your wallet (you approve first)."}
                      </div>
                    </div>
                  )}
                  <Link to={`/receipt/${p.id}`}>Receipt</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
