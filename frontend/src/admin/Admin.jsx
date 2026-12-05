// Pulse admin page at /admin (owner: Ali, Member 3). Only the wallet that deployed
// PulsePayments (the contract owner) can use it: settle disputes, set the fee and
// the escrow waiting period, and pause new payments in an emergency.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useWallet } from "../shared/WalletContext";
import NeedWallet from "../shared/NeedWallet";
import { toPayment, formatAmount, friendlyError, shortAddress, txLink, S, TOKEN_SYMBOL } from "../shared/wallet";

export default function Admin() {
  const { account, contracts } = useWallet();
  const [info, setInfo] = useState(null); // { owner, paused, feeBps, feeRecipient, releaseDelay }
  const [disputes, setDisputes] = useState([]);
  const [message, setMessage] = useState("");
  const [txHash, setTxHash] = useState("");
  const [busy, setBusy] = useState(false);
  const [feePercent, setFeePercent] = useState("");
  const [feeRecipient, setFeeRecipient] = useState("");
  const [delayMinutes, setDelayMinutes] = useState("");

  const load = useCallback(async () => {
    if (!contracts) return;
    try {
      const pulse = contracts.payments;
      const [owner, paused, feeBps, recipient, delay, count] = await Promise.all([
        pulse.owner(), pulse.paused(), pulse.feeBps(), pulse.feeRecipient(), pulse.releaseDelay(), pulse.paymentCount(),
      ]);
      setInfo({ owner, paused, feeBps: Number(feeBps), feeRecipient: recipient, releaseDelay: Number(delay) });
      setFeePercent(String(Number(feeBps) / 100));
      setFeeRecipient(recipient);
      setDelayMinutes(String(Number(delay) / 60));
      // Find disputed payments (fine for a small project: reads every payment).
      const all = await Promise.all(
        Array.from({ length: Number(count) }, (_, i) => pulse.getPayment(i + 1).then(toPayment)),
      );
      setDisputes(all.filter((p) => p.status === S.Disputed));
    } catch (err) {
      setMessage("Failed: " + friendlyError(err));
    }
  }, [contracts]);

  useEffect(() => { load(); }, [load]);

  async function run(label, send) {
    setBusy(true); setTxHash("");
    try {
      setMessage(`${label}: confirm in MetaMask...`);
      const tx = await send();
      setTxHash(tx.hash);
      setMessage(`${label}: waiting for confirmation...`);
      await tx.wait();
      setMessage(`${label}: done.`);
      load();
    } catch (err) {
      setMessage("Failed: " + friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  if (!account) return <NeedWallet title="Admin" />;
  if (!info) return <div><h2>Admin</h2><p>Loading...</p>{message && <p className="error">{message}</p>}</div>;

  const isOwner = account.toLowerCase() === info.owner.toLowerCase();
  if (!isOwner) {
    return (
      <div>
        <h2>Admin</h2>
        <p>This page is only for the Pulse admin wallet ({shortAddress(info.owner)}).</p>
      </div>
    );
  }

  const pulse = contracts.payments;

  return (
    <div>
      <h2>Admin</h2>
      <p>{message} {txHash && <a href={txLink(txHash)} target="_blank" rel="noreferrer">View on Etherscan</a>}</p>

      <h3>Disputes</h3>
      {disputes.length === 0 ? (
        <p>No open disputes.</p>
      ) : (
        <table>
          <thead><tr><th>ID</th><th>Amount held</th><th>Merchant</th><th>Customer</th><th>Decision</th></tr></thead>
          <tbody>
            {disputes.map((p) => (
              <tr key={p.id}>
                <td><Link to={`/receipt/${p.id}`}>{p.id}</Link></td>
                <td>{formatAmount(p.amount - p.refunded)} {TOKEN_SYMBOL}</td>
                <td>{shortAddress(p.merchant)}</td>
                <td>{shortAddress(p.customer)}</td>
                <td className="actions">
                  <button disabled={busy} onClick={() => run(`Refund customer #${p.id}`, () => pulse.resolveDispute(p.id, true))}>
                    Refund customer
                  </button>
                  <button disabled={busy} onClick={() => run(`Pay merchant #${p.id}`, () => pulse.resolveDispute(p.id, false))}>
                    Pay merchant
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3>Platform fee</h3>
      <p>Applies to new requests only. Current: {info.feeBps / 100}% to {shortAddress(info.feeRecipient)}</p>
      <form onSubmit={(e) => {
        e.preventDefault();
        const bps = Math.round(Number(feePercent) * 100);
        run("Set fee", () => pulse.setFee(bps, feeRecipient.trim()));
      }}>
        <input type="number" min="0" max="5" step="0.01" value={feePercent} onChange={(e) => setFeePercent(e.target.value)} placeholder="Fee %" />
        <input value={feeRecipient} onChange={(e) => setFeeRecipient(e.target.value)} placeholder="Fee wallet address" />
        <button type="submit" disabled={busy}>Save fee</button>
      </form>

      <h3>Escrow waiting period</h3>
      <p>
        After the merchant marks an order shipped, the customer has this long to confirm or report a
        problem. Then the merchant can claim. Current: {Math.round(info.releaseDelay / 60)} minutes.
      </p>
      <form onSubmit={(e) => {
        e.preventDefault();
        run("Set waiting period", () => pulse.setReleaseDelay(Math.round(Number(delayMinutes) * 60)));
      }}>
        <input type="number" min="1" step="1" value={delayMinutes} onChange={(e) => setDelayMinutes(e.target.value)} placeholder="Minutes" />
        <button type="submit" disabled={busy}>Save</button>
      </form>

      <h3>Emergency stop</h3>
      <p>
        {info.paused
          ? "Pulse is PAUSED: no new registrations, requests or payments. Escrow can still be released and refunded."
          : "Pulse is running normally."}
      </p>
      <button disabled={busy} onClick={() => run(info.paused ? "Unpause" : "Pause", () => (info.paused ? pulse.unpause() : pulse.pause()))}>
        {info.paused ? "Unpause Pulse" : "Pause Pulse"}
      </button>
    </div>
  );
}
