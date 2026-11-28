import { useEffect, useState } from "react";
import { getMerchantPayments, getPayment, refund, fakePay, STATUS, FAKE_WALLET } from "./mockPulse";

export default function Dashboard() {
  const [payments, setPayments] = useState([]);
  const [message, setMessage] = useState("");

  async function loadPayments() {
    const ids = await getMerchantPayments(FAKE_WALLET);
    const list = await Promise.all(ids.map((id) => getPayment(id)));
    setPayments(list.reverse()); // newest first
  }

  useEffect(() => { loadPayments(); }, []);

  // Rule: revenue counts only Paid payments.
  const revenue = payments.filter((p) => p.status === 1).reduce((sum, p) => sum + p.amount, 0);

  async function handleRefund(id) {
    try {
      setMessage(`Refunding #${id}...`);
      await refund(id);
      setMessage("");
      loadPayments();
    } catch (err) {
      setMessage("Failed: " + err.message); // "Failed" is shown on screen only
    }
  }

  async function handleFakePay(id) {
    await fakePay(id);
    loadPayments();
  }

  return (
    <div>
      <h2>Dashboard</h2>
      <p><strong>Revenue:</strong> {revenue} pUSD</p>
      <p>{message}</p>
      {payments.length === 0 ? (
        <p>No payments yet. Create one on the Create payment page.</p>
      ) : (
        <table border="1" cellPadding="6" style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr><th>ID</th><th>Amount</th><th>Status</th><th>Created</th><th>Customer</th><th>Action</th></tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <td>{p.id}</td>
                <td>{p.amount} pUSD</td>
                <td>{STATUS[p.status]}</td>
                <td>{new Date(p.createdAt).toLocaleString()}</td>
                <td>{p.customer ? p.customer.slice(0, 8) + "..." : "-"}</td>
                <td>
                  {p.status === 1 && <button onClick={() => handleRefund(p.id)}>Refund</button>}
                  {p.status === 0 && <button onClick={() => handleFakePay(p.id)}>Test: mark paid</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

