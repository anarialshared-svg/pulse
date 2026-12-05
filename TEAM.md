# Pulse Team Handoff

Merchant crypto payments: a merchant creates a request, shares a link or QR code, and the customer pays in pUSD.

## Status

| Member | Part | Status |
|---|---|---|
| Abdullah (1) | Contracts, tests, Sepolia deployment | ✅ Done. Details in contracts/README.md |
| Junaid (2) | Merchant pages: /register, /create, /dashboard | ✅ Done. Connected to the real contract |
| Ali (3) | Checkout /pay/:id, MetaMask, shared code, integration | ✅ Done. All parts merged into main |

Tested end to end on Sepolia (29 Nov 2026): register (shop "PakFurnish"), create payment, customer pays from a separate wallet, dashboard revenue, refund. All passed.

Next: each member writes up their part for the presentation.

## Setup

Follow [SETUP.md](SETUP.md). Short version: Node.js 22.13+, MetaMask on Sepolia, then

    cd frontend
    npm install
    npm run dev

## Stack

React (Vite, JavaScript), React Router, Ethers.js v6, qrcode.react
Network: Sepolia (chain ID 11155111)
Addresses and ABIs: frontend/src/shared/deployment.json (keys: token, payments)

## Owners

| Member | Branch | Folder | Pages and files |
|---|---|---|---|
| Abdullah (1) | abdullah-contracts | contracts/ | PulsePayments.sol, PulseUSD.sol, tests, deploy and mint scripts, shared/deployment.json |
| Junaid (2) | junaid-merchant | frontend/src/merchant/ | /register, /create, /dashboard, app setup, index.css theme |
| Ali (3) | ali-checkout | frontend/src/checkout/ and shared/ | /pay/:id, wallet.js, WalletContext.jsx, ConnectButton.jsx, NeedWallet.jsx |

Branch history: `abdullah-contracts` = Abdullah's commits. `junaid-merchant` = Abdullah's + Junaid's (merchant pages on mock data). `ali-checkout` = all of that + Ali's checkout and the switch from mock data to the real contract. `main` = everything merged. (The older `contracts` and `member2-merchant` branches are the same commits under their first names.)

## Shared functions (frontend/src/shared/wallet.js)

- `connectWallet()`: connects MetaMask, switches to Sepolia, returns an ethers signer
- `getContracts(signer)`: returns `{ token, payments }`
- `getReadContracts()`: read-only contracts, no wallet needed (used by checkout)
- `parseAmount("10")` / `formatAmount(value)`: convert between typed amounts and 18-decimal values
- `friendlyError(err)`: turns MetaMask and contract errors into plain messages
- `useWallet()` (WalletContext.jsx): gives any page `{ account, contracts, connect }`

## Contract notes

- pUSD has 18 decimals: use parseAmount and formatAmount.
- After createPayment, read the new ID from the PaymentCreated event.
- Link and QR contain only the payment ID. Read amount and merchant with getPayment(id).
- Pay: sign a permit and call payWithPermit(id, deadline, v, r, s) (one transaction). Fallback: token.approve, wait, then payments.pay(id).
- Refund: refund(id, amount), full or partial. In escrow no approval is needed; after release the merchant approves first.
- Status: 0 Pending, 1 Paid (in escrow), 2 Refunded, 3 Shipped, 4 Released, 5 Cancelled, 6 Disputed. "Expired" and "Failed" are shown on screen only.
- Escrow: pay puts the money in the contract. Merchant markShipped(id); customer confirmDelivery(id), or merchant claimAfterTimeout(id) after the waiting period. Customer openDispute(id); owner resolveDispute(id, refundCustomer).
- Dashboard: getMerchantPayments(address), then getPayment(id). Revenue = sum of merchantNet (money released to the merchant, minus later refunds). "Held in escrow" is shown separately.
- Customer history: getCustomerPayments(address).
- Verification: show a link to https://sepolia.etherscan.io/tx/<hash>
- Test money: anyone can call token.mint(address, amount). The checkout page has a "Get 1000 test pUSD" button. Gas needs free Sepolia ETH.

## Rules

- Do not commit a deployment.json from a local deploy. (A deployment.json from the Sepolia deploy is the one to commit.)
- Ali maintains the whole project, contracts included (from 5 Dec 2026).
- Before pushing to main: pull main first (GitHub Desktop: Fetch origin, then Pull).
