// Customer checkout page at /pay/:id (owner: Ali, Member 3).
// The link only carries the payment ID. The amount and merchant are read from the
// contract, so nobody can change them by editing the URL.
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useWallet } from "../shared/WalletContext";
import {
  getReadContracts, toPayment, formatAmount, parseAmount, friendlyError,
  shortAddress, txLink, addressLink, STATUS, TOKEN_SYMBOL, PAYMENTS_ADDRESS, hasMetaMask,
} from "../shared/wallet";

export default function Checkout() {
  const { id } = useParams();
  const { account, contracts, connect, connecting } = useWallet();

  const [payment, setPayment] = useState(null);
  const [shopName, setShopName] = useState("");
  const [balance, setBalance] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(""); // what is happening right now
  const [failed, setFailed] = useState(""); // "Failed" is shown on screen only
  const [txHash, setTxHash] = useState("");

  // Read the payment (no wallet needed).
  const loadPayment = useCallback(async () => {
    try {
      setLoadError("");
      const { payments } = contracts || getReadContracts();
      const p = toPayment(await payments.getPayment(BigInt(id)));
      setPayment(p);
      setShopName(await payments.merchantNames(p.merchant));
    } catch (err) {
      setLoadError(friendlyError(err));
    }
  }, [id, contracts]);

  useEffect(() => { loadPayment(); }, [loadPayment]);

  // Read the customer's pUSD balance once a wallet is connected.
  const loadBalance = useCallback(async () => {
    if (!contracts || !account) return setBalance(null);
    setBalance(await contracts.token.balanceOf(account));
  }, [contracts, account]);

  useEffect(() => { loadBalance(); }, [loadBalance]);

  async function handlePay() {
    setFailed(""); setTxHash(""); setBusy(true);
    try {
      const { token, payments } = contracts;
      // Step 1: let the Pulse contract take exactly this amount from the wallet.
      const allowance = await token.allowance(account, PAYMENTS_ADDRESS);
      if (allowance < payment.amount) {
        setStep("Step 1 of 2: approve the amount in MetaMask...");
        const approveTx = await token.approve(PAYMENTS_ADDRESS, payment.amount);
        setStep("Step 1 of 2: waiting for the approval to confirm...");
        await approveTx.wait();
      }
      // Step 2: pay. The contract sends the tokens straight to the merchant.
      setStep("Step 2 of 2: confirm the payment in MetaMask...");
      const payTx = await payments.pay(payment.id);
      setTxHash(payTx.hash);
      setStep("Step 2 of 2: waiting for the payment to confirm...");
      await payTx.wait();
      setStep("");
      await loadPayment();
      await loadBalance();
    } catch (err) {
      setStep("");
      setFailed(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  // Free test money: the test token lets anyone mint pUSD.
  async function handleMint() {
    setFailed(""); setBusy(true);
    try {
      setStep("Confirm in MetaMask to get 1000 free test pUSD...");
      const tx = await contracts.token.mint(account, parseAmount("1000"));
      setStep("Waiting for confirmation...");
      await tx.wait();
      setStep("");
      await loadBalance();
    } catch (err) {
      setStep("");
      setFailed(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <div>
        <h2>Payment #{id}</h2>
        <p>Couldn't load this payment: {loadError}</p>
        <button onClick={loadPayment}>Try again</button>
      </div>
    );
  }
  if (!payment) return <div><h2>Payment #{id}</h2><p>Loading payment from the blockchain...</p></div>;

  const statusName = STATUS[payment.status];
  const notEnough = balance !== null && balance < payment.amount;

  return (
    <div className="checkout">
      <h2>Pay {shopName || "merchant"}</h2>
      <p className="big-amount">{formatAmount(payment.amount)} {TOKEN_SYMBOL}</p>
      <p>
        Payment #{payment.id} · Merchant <a href={addressLink(payment.merchant)} target="_blank" rel="noreferrer">{shortAddress(payment.merchant)}</a>
      </p>
      <p>Status: <span className={`badge ${failed ? "failed" : statusName.toLowerCase()}`}>{failed ? "Failed" : statusName}</span></p>

      {payment.status === 0 && (
        <div className="checkout-actions">
          {!hasMetaMask() ? (
            <p>Install <a href="https://metamask.io/download/" target="_blank" rel="noreferrer">MetaMask</a> to pay, then refresh this page.</p>
          ) : !account ? (
            <button onClick={connect} disabled={connecting}>{connecting ? "Connecting..." : "Connect wallet to pay"}</button>
          ) : account.toLowerCase() === payment.merchant.toLowerCase() ? (
            <p className="error">
              You're connected as the merchant who created this request. Switch to a different
              (customer) account in MetaMask to pay it.
            </p>
          ) : (
            <>
              <p>Your balance: <strong>{balance === null ? "..." : formatAmount(balance)} {TOKEN_SYMBOL}</strong></p>
              {notEnough && (
                <p>
                  Not enough pUSD. <button onClick={handleMint} disabled={busy}>Get 1000 test pUSD</button>
                </p>
              )}
              <button onClick={handlePay} disabled={busy || notEnough}>
                {busy ? "Working..." : `Pay ${formatAmount(payment.amount)} ${TOKEN_SYMBOL}`}
              </button>
            </>
          )}
        </div>
      )}

      {payment.status === 1 && <p>✅ Paid by {shortAddress(payment.customer)} on {new Date(payment.paidAt).toLocaleString()}.</p>}
      {payment.status === 2 && <p>↩️ This payment was refunded to {shortAddress(payment.customer)}.</p>}

      {step && <p className="step">{step}</p>}
      {failed && <p className="error">Failed: {failed}</p>}
      {txHash && (
        <p>
          Transaction: <a href={txLink(txHash)} target="_blank" rel="noreferrer">view on Etherscan</a>
        </p>
      )}
    </div>
  );
}
