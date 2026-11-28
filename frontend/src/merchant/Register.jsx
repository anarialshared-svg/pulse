import { useEffect, useState } from "react";
import { registerMerchant, isRegistered, FAKE_WALLET } from "./mockPulse";

export default function Register() {
  const [name, setName] = useState("");
  const [registered, setRegistered] = useState(false);
  const [status, setStatus] = useState("");

  // Runs once when the page opens: are we already registered?
  useEffect(() => {
    isRegistered(FAKE_WALLET).then(setRegistered);
  }, []);

  async function handleSubmit(e) {
    e.preventDefault(); // stop the browser from reloading the page
    if (!name.trim()) return setStatus("Please enter a shop name.");
    try {
      setStatus("Waiting for confirmation...");
      await registerMerchant(name.trim());
      setRegistered(true);
      setStatus("");
    } catch (err) {
      setStatus("Failed: " + err.message);
    }
  }

  if (registered) {
    return (
      <div>
        <h2>You're registered ✅</h2>
        <p>Wallet: {FAKE_WALLET}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>Register as a merchant</h2>
      <p>Wallet: {FAKE_WALLET}</p>
      <input
        placeholder="Shop name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit">Register</button>
      <p>{status}</p>
    </form>
  );
}

