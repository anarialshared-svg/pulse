// Customer transaction history at /history (owner: Ali, Member 3).
// Lists every payment the connected wallet has made, straight from the contract.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useWallet } from "../shared/WalletContext";
import NeedWallet from "../shared/NeedWallet";
import CustomerActions from "../shared/CustomerActions";
import {
  toPayment, formatAmount, friendlyError, formatDate, statusLabel, statusClass, tokenLink,
  heldAmount, TOKEN_SYMBOL,
} from "../shared/wallet";

export default function History() {
  const { account, contracts } = useWallet();
  const [rows, setRows] = useState([]); // [{ payment, shopName }]
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [openId, setOpenId] = useState(null); // row whose escrow buttons are showing

  const load = useCallback(async () => {
    if (!contracts || !account) return;
    try {
      const ids = await contracts.payments.getCustomerPayments(account);
      const list = await Promise.all(ids.map(async (id) => {
        const payment = toPayment(await contracts.payments.getPayment(id));
        const shopName = await contracts.payments.merchantNames(payment.merchant);
        return { payment, shopName };
      }));
      setRows(list.reverse()); // newest first
      setMessage("");
    } catch (err) {
      setMessage("Failed: " + friendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [contracts, account]);

  useEffect(() => { load(); }, [load]);

  if (!account) return <NeedWallet title="My payments" />;

  const totalPaid = rows.reduce((sum, r) => sum + r.payment.amount, 0n);
  const totalRefunded = rows.reduce((sum, r) => sum + r.payment.refunded, 0n);
  const inEscrow = rows.reduce((sum, r) => sum + heldAmount(r.payment), 0n);

  return (
    <div>
      <h2>My payments</h2>
      <p>
        <strong>Paid:</strong> {formatAmount(totalPaid)} {TOKEN_SYMBOL} ·{" "}
        <strong>Refunded:</strong> {formatAmount(totalRefunded)} {TOKEN_SYMBOL} ·{" "}
        <strong>Held in escrow:</strong> {formatAmount(inEscrow)} {TOKEN_SYMBOL}
      </p>
      <p>
        <a href={tokenLink(account)} target="_blank" rel="noreferrer">See all your pUSD transfers on Etherscan</a>
      </p>
      {message && <p className="error">{message}</p>}
      <button onClick={load}>Refresh</button>

      {loading ? (
        <p>Loading your payments from the blockchain...</p>
      ) : rows.length === 0 ? (
        <p>You haven't paid any requests with this wallet yet.</p>
      ) : (
        <table>
          <thead>
            <tr><th>ID</th><th>Shop</th><th>Amount</th><th>Status</th><th>Paid on</th><th>Action</th></tr>
          </thead>
          <tbody>
            {rows.map(({ payment: p, shopName }) => (
              <tr key={p.id}>
                <td>{p.id}</td>
                <td>{shopName}{p.description && <div className="muted">{p.description}</div>}</td>
                <td>
                  {formatAmount(p.amount)} {TOKEN_SYMBOL}
                  {p.refunded > 0n && <div className="muted">refunded {formatAmount(p.refunded)}</div>}
                </td>
                <td><span className={`badge ${statusClass(p)}`}>{statusLabel(p)}</span></td>
                <td>{formatDate(p.paidAt)}</td>
                <td>
                  <Link to={`/receipt/${p.id}`}>Receipt</Link>
                  {heldAmount(p) > 0n && (
                    <>
                      {" · "}
                      <button onClick={() => setOpenId(openId === p.id ? null : p.id)}>
                        {openId === p.id ? "Close" : "Escrow"}
                      </button>
                    </>
                  )}
                  {openId === p.id && <CustomerActions payment={p} onDone={load} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
