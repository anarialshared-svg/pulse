import { BrowserRouter, Routes, Route, NavLink, Navigate } from "react-router-dom";
import Register from "./merchant/Register.jsx";
import CreatePayment from "./merchant/CreatePayment.jsx";
import Dashboard from "./merchant/Dashboard.jsx";

export default function App() {
  return (
    <BrowserRouter>
      <nav style={{ display: "flex", gap: 16, padding: 16, borderBottom: "1px solid #ccc" }}>
        <strong>Pulse</strong>
        <NavLink to="/register">Register</NavLink>
        <NavLink to="/create">Create payment</NavLink>
        <NavLink to="/dashboard">Dashboard</NavLink>
      </nav>
      <div style={{ padding: 16 }}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" />} />
          <Route path="/register" element={<Register />} />
          <Route path="/create" element={<CreatePayment />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/pay/:id" element={<h2>Checkout (Member 3 will build this)</h2>} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
