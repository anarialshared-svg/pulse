// "Add pUSD to MetaMask" button (owner: Ali, Member 3).
// MetaMask shows a popup; once the user accepts, pUSD and its balance appear in the wallet.
import { useState } from "react";
import { addTokenToMetaMask, friendlyError, hasMetaMask } from "./wallet";

export default function AddTokenButton({ small = false }) {
  const [state, setState] = useState(""); // "", "added", or an error message

  if (!hasMetaMask()) return null;

  async function handleClick() {
    try {
      const added = await addTokenToMetaMask();
      setState(added ? "added" : "");
    } catch (err) {
      setState(friendlyError(err));
    }
  }

  return (
    <span className="add-token">
      <button className={small ? "wallet-button" : ""} onClick={handleClick} disabled={state === "added"}>
        {state === "added" ? "pUSD added ✓" : "Add pUSD to MetaMask"}
      </button>
      {state && state !== "added" && <small className="wallet-error">{state}</small>}
    </span>
  );
}
