import { BrowserRouter, Routes, Route, NavLink, Navigate } from "react-router-dom";
// Junaid (Member 2): merchant pages
import Register from "./merchant/Register.jsx";
import CreatePayment from "./merchant/CreatePayment.jsx";
import Dashboard from "./merchant/Dashboard.jsx";
// Ali (Member 3): customer checkout and shared wallet code
import Checkout from "./checkout/Checkout.jsx";
import { WalletProvider } from "./shared/WalletContext.jsx";
import ConnectButton from "./shared/ConnectButton.jsx";

export default function App() {
  return (
    <WalletProvider>
      <BrowserRouter>
        <nav style={{ display: "flex", gap: 16, padding: 16, borderBottom: "1px solid #ccc" }}>
          <strong>Pulse</strong>
          <NavLink to="/register">Register</NavLink>
          <NavLink to="/create">Create payment</NavLink>
          <NavLink to="/dashboard">Dashboard</NavLink>
          <span className="nav-spacer" />
          <ConnectButton />
        </nav>
        <div style={{ padding: 16 }}>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" />} />
            <Route path="/register" element={<Register />} />
            <Route path="/create" element={<CreatePayment />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/pay/:id" element={<Checkout />} />
            <Route path="*" element={<h2>Page not found</h2>} />
          </Routes>
        </div>
      </BrowserRouter>
    </WalletProvider>
  );
}
