// Merchant dashboard at /dashboard: history, revenue and refunds (owner: Junaid, Member 2).
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useWallet } from "../shared/WalletContext";
import NeedWallet from "../shared/NeedWallet";
import {
  toPayment, formatAmount, friendlyError, shortAddress, txLink, STATUS, TOKEN_SYMBOL, PAYMENTS_ADDRESS,
} from "../shared/wallet";

export default function Dashboard() {
  const { account, contracts } = useWallet();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [txHash, setTxHash] = useState("");
  const [busyId, setBusyId] = useState(null);

  const loadPayments = useCallback(async () => {
    if (!contracts || !account) return;
    try {
      const ids = await contracts.payments.getMerchantPayments(account);
      const list = await Promise.all(ids.map(async (id) => toPayment(await contracts.payments.getPayment(id))));
      setPayments(list.reverse()); // newest first
    } catch (err) {
      setMessage("Failed: " + friendlyError(err));
    } finally {
      setLoading(false);
    }
  }, [contracts, account]);

  useEffect(() => { loadPayments(); }, [loadPayments]);

  // Rule: revenue counts only Paid payments.
  const revenue = payments.filter((p) => p.status === 1).reduce((sum, p) => sum + p.amount, 0n);

  // Refund: the merchant approves the amount, waits, then calls refund (agreed rule).
  async function handleRefund(p) {
    setBusyId(p.id); setTxHash("");
    try {
      const { token, payments: pulse } = contracts;
      const allowance = await token.allowance(account, PAYMENTS_ADDRESS);
      if (allowance < p.amount) {
        setMessage(`Refund #${p.id}, step 1 of 2: approve ${formatAmount(p.amount)} ${TOKEN_SYMBOL} in MetaMask...`);
        const approveTx = await token.approve(PAYMENTS_ADDRESS, p.amount);
        await approveTx.wait();
      }
      setMessage(`Refund #${p.id}, step 2 of 2: confirm the refund in MetaMask...`);
      const tx = await pulse.refund(p.id);
      setTxHash(tx.hash);
      setMessage(`Refunding #${p.id}, waiting for confirmation...`);
      await tx.wait();
      setMessage(`Payment #${p.id} refunded.`);
      loadPayments();
    } catch (err) {
      setMessage("Failed: " + friendlyError(err)); // "Failed" is shown on screen only
    } finally {
      setBusyId(null);
    }
  }

  if (!account) return <NeedWallet title="Dashboard" />;

  return (
    <div>
      <h2>Dashboard</h2>
      <p><strong>Revenue:</strong> {formatAmount(revenue)} {TOKEN_SYMBOL}</p>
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
        <table border="1" cellPadding="6" style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr><th>ID</th><th>Amount</th><th>Status</th><th>Created</th><th>Customer</th><th>Action</th></tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td>{p.id}</td>
                <td>{formatAmount(p.amount)} {TOKEN_SYMBOL}</td>
                <td><span className={`badge ${STATUS[p.status].toLowerCase()}`}>{STATUS[p.status]}</span></td>
                <td>{new Date(p.createdAt).toLocaleString()}</td>
                <td>{shortAddress(p.customer)}</td>
                <td>
                  {p.status === 1 && (
                    <button onClick={() => handleRefund(p)} disabled={busyId !== null}>
                      {busyId === p.id ? "Refunding..." : "Refund"}
                    </button>
                  )}
                  {p.status === 0 && <Link to={`/pay/${p.id}`}>Open payment link</Link>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
