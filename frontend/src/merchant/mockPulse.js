// Pretend version of Member 1's contract (PulsePayments.sol).
// Same function names, so swapping in the real contract later is easy.
// Data is saved in the browser (localStorage) so it survives a refresh.
const KEY = "pulse-mock";
const load = () => JSON.parse(localStorage.getItem(KEY)) || { merchants: {}, payments: [] };
const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));
const wait = () => new Promise((r) => setTimeout(r, 800)); // fake blockchain delay

// Matches the contract's enum Status { Pending, Paid, Refunded }
export const STATUS = ["Pending", "Paid", "Refunded"];

export const FAKE_WALLET = "0x1234567890abcdef1234567890abcdef12345678";

export async function registerMerchant(name) {
  await wait();
  const db = load();
  db.merchants[FAKE_WALLET] = name;
  save(db);
}

export async function isRegistered(wallet) {
  return Boolean(load().merchants[wallet]);
}

// Rule: only registered merchants, amount above zero. IDs start at 1.
export async function createPayment(amount) {
  await wait();
  const db = load();
  if (!db.merchants[FAKE_WALLET]) throw new Error("Not a registered merchant");
  if (!(Number(amount) > 0)) throw new Error("Amount must be above zero");
  const id = db.payments.length + 1;
  db.payments.push({
    id, merchant: FAKE_WALLET, customer: null, amount: Number(amount),
    status: 0, createdAt: Date.now(), paidAt: 0,
  });
  save(db);
  return id;
}

export async function getPayment(id) {
  const p = load().payments.find((x) => x.id === Number(id));
  if (!p) throw new Error("Unknown payment ID");
  return p;
}

export async function getMerchantPayments(merchant) {
  return load().payments.filter((p) => p.merchant === merchant).map((p) => p.id);
}

// Rule: only that payment's merchant, only if Paid, in full.
export async function refund(id) {
  await wait();
  const db = load();
  const p = db.payments.find((x) => x.id === Number(id));
  if (!p) throw new Error("Unknown payment ID");
  if (p.status !== 1) throw new Error("Only paid payments can be refunded");
  p.status = 2;
  save(db);
}

// TESTING ONLY: pretend a customer paid (Member 3's checkout does this for real).
export async function fakePay(id) {
  const db = load();
  const p = db.payments.find((x) => x.id === Number(id));
  if (p && p.status === 0) {
    p.status = 1; p.customer = "0xCustomer00000000000000000000000000000abc"; p.paidAt = Date.now();
    save(db);
  }
}

