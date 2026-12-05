// Shared blockchain helpers (owner: Ali, Member 3).
// Every page uses these to talk to MetaMask and to Abdullah's contracts.
// Addresses and ABIs come from deployment.json, which Abdullah's deploy script writes.
import { BrowserProvider, Contract, Interface, JsonRpcProvider, Signature, formatUnits, parseUnits } from "ethers";
import deployment from "./deployment.json";

export const CHAIN_ID = deployment.chainId; // 11155111 = Sepolia
const CHAIN_HEX = "0x" + CHAIN_ID.toString(16);
const PUBLIC_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
export const PAYMENTS_ADDRESS = deployment.payments.address;
export const TOKEN_ADDRESS = deployment.token.address;
export const DEPLOY_BLOCK = deployment.deployBlock ?? 0; // first block to search for events
export const DECIMALS = 18; // pUSD has 18 decimals
export const TOKEN_SYMBOL = "pUSD";

// Matches the contract's enum Status { Pending, Paid, Refunded, Shipped, Released, Cancelled, Disputed }
export const STATUS = ["Pending", "Paid", "Refunded", "Shipped", "Released", "Cancelled", "Disputed"];
export const S = { Pending: 0, Paid: 1, Refunded: 2, Shipped: 3, Released: 4, Cancelled: 5, Disputed: 6 };

// Payments whose money is still held by the contract (escrow).
export const isHeld = (p) => p.status === S.Paid || p.status === S.Shipped || p.status === S.Disputed;
// Money still in escrow for one payment.
export const heldAmount = (p) => (isHeld(p) ? p.amount - p.refunded : 0n);

// Status text for the screen. "Expired" and "Failed" are shown on screen only.
export function statusLabel(p) {
  if (p.status === S.Pending && p.expiresAt && Date.now() > p.expiresAt) return "Expired";
  if (p.status === S.Paid) return "Paid (in escrow)";
  return STATUS[p.status];
}
// CSS class for the status badge.
export const statusClass = (p) => statusLabel(p).split(" ")[0].toLowerCase();

export function hasMetaMask() {
  return typeof window !== "undefined" && Boolean(window.ethereum);
}

// Make sure MetaMask is on Sepolia. Adds the network if MetaMask doesn't know it.
async function switchToSepolia() {
  const current = await window.ethereum.request({ method: "eth_chainId" });
  if (parseInt(current, 16) === CHAIN_ID) return;
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_HEX }] });
  } catch (err) {
    if (err.code !== 4902) throw err; // 4902 = network not added yet
    await window.ethereum.request({
      method: "wallet_addEthereumChain",
      params: [{
        chainId: CHAIN_HEX,
        chainName: "Sepolia",
        nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
        rpcUrls: [PUBLIC_RPC],
        blockExplorerUrls: ["https://sepolia.etherscan.io"],
      }],
    });
  }
}

// Connects MetaMask on Sepolia and returns an ethers signer (the user's wallet).
export async function connectWallet() {
  if (!hasMetaMask()) throw new Error("MetaMask is not installed. Install it from metamask.io and refresh.");
  await window.ethereum.request({ method: "eth_requestAccounts" });
  await switchToSepolia();
  const provider = new BrowserProvider(window.ethereum);
  return provider.getSigner();
}

// Returns { token, payments } contracts. Pass a signer to send transactions,
// or a provider to only read.
export function getContracts(signerOrProvider) {
  return {
    token: new Contract(deployment.token.address, deployment.token.abi, signerOrProvider),
    payments: new Contract(deployment.payments.address, deployment.payments.abi, signerOrProvider),
  };
}

// Read-only contracts that work without connecting a wallet
// (used by the checkout page to show the amount before the customer connects).
let readProvider;
export function getReadContracts() {
  if (!readProvider) readProvider = new JsonRpcProvider(PUBLIC_RPC, CHAIN_ID, { staticNetwork: true });
  return getContracts(readProvider);
}

// Turns a payment from the contract into plain JavaScript values.
export function toPayment(p) {
  return {
    id: Number(p.id),
    merchant: p.merchant,
    customer: p.customer === "0x0000000000000000000000000000000000000000" ? null : p.customer,
    amount: p.amount, // bigint, in the token's smallest unit
    status: Number(p.status),
    createdAt: Number(p.createdAt) * 1000, // contract stores seconds, JavaScript uses milliseconds
    paidAt: Number(p.paidAt) * 1000,
    expiresAt: Number(p.expiresAt) * 1000, // 0 = never
    shippedAt: Number(p.shippedAt) * 1000,
    claimableAt: Number(p.claimableAt) * 1000, // merchant can claim after this
    releasedAt: Number(p.releasedAt) * 1000,
    refunded: p.refunded, // bigint, total refunded so far
    merchantNet: p.merchantNet, // bigint, what the merchant kept
    feeBps: Number(p.feeBps), // 100 = 1%
    description: p.description,
  };
}

// "10.5" -> 10500000000000000000n, and back again.
export const parseAmount = (text) => parseUnits(String(text), DECIMALS);
export const formatAmount = (value) => formatUnits(value, DECIMALS);

export const shortAddress = (a) => (a ? a.slice(0, 6) + "..." + a.slice(-4) : "-");
export const txLink = (hash) => `https://sepolia.etherscan.io/tx/${hash}`;
export const addressLink = (a) => `https://sepolia.etherscan.io/address/${a}`;
export const tokenLink = (a) => `https://sepolia.etherscan.io/token/${TOKEN_ADDRESS}${a ? "?a=" + a : ""}`;
export const formatDate = (ms) => (ms ? new Date(ms).toLocaleString() : "-");

// A link that opens a page inside the MetaMask mobile app (its built-in browser),
// so a customer who scans the QR code with their phone can pay straight away.
export function metamaskLink(url) {
  return "https://metamask.app.link/dapp/" + url.replace(/^https?:\/\//, "");
}

// Shows pUSD in the user's MetaMask token list (EIP-747). MetaMask asks the user first.
export async function addTokenToMetaMask() {
  if (!hasMetaMask()) throw new Error("MetaMask is not installed.");
  return window.ethereum.request({
    method: "wallet_watchAsset",
    params: {
      type: "ERC20",
      options: { address: TOKEN_ADDRESS, symbol: TOKEN_SYMBOL, decimals: DECIMALS },
    },
  });
}

// Signs a permit (EIP-2612): a free signature that lets the Pulse contract take
// `value` pUSD, so paying needs one transaction instead of approve + pay.
export async function signPermit(signer, token, value) {
  const owner = await signer.getAddress();
  const deadline = Math.floor(Date.now() / 1000) + 30 * 60; // valid for 30 minutes
  const [name, nonce] = await Promise.all([token.name(), token.nonces(owner)]);
  const signature = await signer.signTypedData(
    { name, version: "1", chainId: CHAIN_ID, verifyingContract: TOKEN_ADDRESS },
    {
      Permit: [
        { name: "owner", type: "address" },
        { name: "spender", type: "address" },
        { name: "value", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    },
    { owner, spender: PAYMENTS_ADDRESS, value, nonce, deadline },
  );
  const { v, r, s } = Signature.from(signature);
  return { deadline, v, r, s };
}

// Finds the transaction hashes for a payment's events (paid, shipped, released, refunds...).
// Best effort: public nodes sometimes refuse big searches, then this returns [].
export async function findPaymentEvents(payments, id) {
  const names = ["PaymentCreated", "PaymentPaid", "PaymentShipped", "PaymentReleased", "PaymentRefunded",
    "PaymentCancelled", "DisputeOpened", "DisputeResolved"];
  try {
    const lists = await Promise.all(names.map((n) => payments.queryFilter(payments.filters[n](id), DEPLOY_BLOCK)));
    return lists.flat()
      .map((e) => ({ name: e.eventName || e.fragment?.name, hash: e.transactionHash, block: e.blockNumber, args: e.args }))
      .sort((a, b) => a.block - b.block);
  } catch {
    return [];
  }
}

// The contract's error names, in plain words.
const CONTRACT_ERRORS = {
  EmptyName: "Please enter a shop name.",
  AlreadyRegistered: "This wallet is already registered.",
  NotRegistered: "Register this wallet as a merchant first.",
  ZeroAmount: "Amount must be above zero.",
  UnknownPayment: "This payment ID doesn't exist.",
  NotPending: "This request is no longer open (already paid, cancelled or refunded).",
  NotPaid: "This payment isn't in the right state for that (it must be paid first).",
  NotPaymentMerchant: "Only the merchant who created this payment can do that.",
  NotPaymentCustomer: "Only the customer who paid can do that.",
  DescriptionTooLong: "The description is too long (200 characters at most).",
  Expired: "This payment request has expired. Ask the merchant for a new one.",
  MerchantCannotPay: "Merchants can't pay their own requests. Switch to a customer account.",
  NotInEscrow: "The money for this payment is no longer held in escrow.",
  NotShipped: "Mark the order as shipped first (or it's under dispute).",
  TooEarly: "The waiting period isn't over yet.",
  TooLate: "The waiting period is over, so a dispute can no longer be opened.",
  RefundTooLarge: "That's more than can still be refunded for this payment.",
  NotDisputed: "This payment isn't under dispute.",
  FeeTooHigh: "The fee can be at most 5%.",
  BadDelay: "The waiting period must be between 1 minute and 30 days.",
  ZeroAddress: "Please enter a valid wallet address.",
  EnforcedPause: "Pulse is paused by the admin for now. Please try again later.",
  OwnableUnauthorizedAccount: "Only the Pulse admin can do that.",
  MintTooLarge: "You can get at most 10,000 test pUSD at a time.",
  ERC20InsufficientBalance: "Not enough pUSD in this wallet.",
  ERC20InsufficientAllowance: "The token approval was too small.",
};

// MetaMask sometimes hides the contract's error data inside nested fields,
// so ethers can't name it. Look for it and decode it with both contracts' ABIs.
const ERROR_INTERFACES = [new Interface(deployment.payments.abi), new Interface(deployment.token.abi)];
function findRevertName(err) {
  if (err?.revert?.name) return err.revert.name;
  const candidates = [err?.data, err?.info?.error?.data, err?.info?.error?.data?.data, err?.error?.data, err?.error?.data?.data];
  for (const data of candidates) {
    if (typeof data !== "string" || !data.startsWith("0x") || data.length < 10) continue;
    for (const iface of ERROR_INTERFACES) {
      try {
        const parsed = iface.parseError(data);
        if (parsed) return parsed.name;
      } catch { /* not this contract's error */ }
    }
  }
  return null;
}

// Turns any wallet or contract error into a short message for the screen.
export function friendlyError(err) {
  if (err?.code === "ACTION_REJECTED" || err?.code === 4001) return "You rejected the request in MetaMask.";
  const name = findRevertName(err);
  if (name && CONTRACT_ERRORS[name]) return CONTRACT_ERRORS[name];
  if (err?.code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(err?.message || "")) {
    return "Not enough Sepolia ETH to pay the network fee. Get some free from a Sepolia faucet.";
  }
  const message = err?.shortMessage || err?.message || "Something went wrong.";
  // Unknown error: show its 4-byte code so the team can look it up.
  const raw = [err?.data, err?.info?.error?.data, err?.info?.error?.data?.data]
    .find((d) => typeof d === "string" && d.startsWith("0x") && d.length >= 10);
  return raw ? `${message} [code ${raw.slice(0, 10)}]` : message;
}
