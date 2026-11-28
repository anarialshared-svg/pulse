// Shared blockchain helpers (owner: Ali, Member 3).
// Every page uses these to talk to MetaMask and to Abdullah's contracts.
// Addresses and ABIs come from deployment.json, which Abdullah's deploy script writes.
import { BrowserProvider, Contract, JsonRpcProvider, formatUnits, parseUnits } from "ethers";
import deployment from "./deployment.json";

export const CHAIN_ID = deployment.chainId; // 11155111 = Sepolia
const CHAIN_HEX = "0x" + CHAIN_ID.toString(16);
const PUBLIC_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
export const PAYMENTS_ADDRESS = deployment.payments.address;
export const DECIMALS = 18; // pUSD has 18 decimals
export const TOKEN_SYMBOL = "pUSD";

// Matches the contract's enum Status { Pending, Paid, Refunded }
export const STATUS = ["Pending", "Paid", "Refunded"];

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
  };
}

// "10.5" -> 10500000000000000000n, and back again.
export const parseAmount = (text) => parseUnits(String(text), DECIMALS);
export const formatAmount = (value) => formatUnits(value, DECIMALS);

export const shortAddress = (a) => (a ? a.slice(0, 6) + "..." + a.slice(-4) : "-");
export const txLink = (hash) => `https://sepolia.etherscan.io/tx/${hash}`;
export const addressLink = (a) => `https://sepolia.etherscan.io/address/${a}`;

// The contract's error names, in plain words.
const CONTRACT_ERRORS = {
  EmptyName: "Please enter a shop name.",
  AlreadyRegistered: "This wallet is already registered.",
  NotRegistered: "Register this wallet as a merchant first.",
  ZeroAmount: "Amount must be above zero.",
  UnknownPayment: "This payment ID doesn't exist.",
  NotPending: "This payment has already been paid or refunded.",
  NotPaid: "Only paid payments can be refunded.",
  NotPaymentMerchant: "Only the merchant who created this payment can refund it.",
  ERC20InsufficientBalance: "Not enough pUSD in this wallet.",
  ERC20InsufficientAllowance: "The token approval was too small.",
};

// Turns any wallet or contract error into a short message for the screen.
export function friendlyError(err) {
  if (err?.code === "ACTION_REJECTED" || err?.code === 4001) return "You rejected the request in MetaMask.";
  const name = err?.revert?.name;
  if (name && CONTRACT_ERRORS[name]) return CONTRACT_ERRORS[name];
  if (err?.code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(err?.message || "")) {
    return "Not enough Sepolia ETH to pay the network fee. Get some free from a Sepolia faucet.";
  }
  return err?.shortMessage || err?.message || "Something went wrong.";
}
