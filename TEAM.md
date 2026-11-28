# Pulse Team Handoff

Merchant crypto payments: a merchant creates a request, shares a link or QR code, and the customer pays in pUSD.

## Status
Done (Member 1): contracts, tests, Sepolia deployment. Details in contracts/README.md.
Pending: all frontend work.

## Setup
Install Node.js 22.13+, Git and MetaMask.

    git clone <repo-url>
    cd pulse

## Stack
React (Vite, JavaScript), React Router, Ethers.js v6, qrcode.react
Network: Sepolia (chain ID 11155111)
Addresses and ABIs: frontend/src/shared/deployment.json (keys: token, payments)

## Owners
| Member | Branch | Folder | Pages |
|---|---|---|---|
| 1 | contracts | contracts/ | none |
| 2 | merchant | frontend/src/merchant/ | /register, /create, /dashboard |
| 3 | checkout | frontend/src/checkout/ and shared/ | /pay/:id |

## Order of work
1. Member 2 creates the app and pushes it to main:
   git checkout -b merchant
   cd frontend
   npm create vite@latest . -- --template react
   Choose "Ignore files and continue", or deployment.json gets deleted.
2. Member 3 pulls main, creates the checkout branch and writes the shared functions first:
   - connectWallet(): connects MetaMask on Sepolia, returns an ethers signer
   - getContracts(signer): returns { token, payments }
3. Both build their pages.

## Contract notes
- pUSD has 18 decimals: use parseUnits and formatUnits.
- After createPayment, read the new ID from the PaymentCreated event.
- Link and QR contain only the payment ID. Read amount and merchant with getPayment(id).
- Pay: token.approve(paymentsAddress, amount), wait, then payments.pay(id).
- Refund: the merchant approves the amount, waits, then calls payments.refund(id).
- Status: 0 Pending, 1 Paid, 2 Refunded. "Failed" is shown on screen only.
- Dashboard: getMerchantPayments(address), then getPayment(id). Revenue counts Paid only.
- Verification: show a link to https://sepolia.etherscan.io/tx/<hash>
- Test money: anyone can call token.mint(address, amount). Gas needs free Sepolia ETH.

## Rules
- Do not commit a deployment.json from a local deploy.
- Ask Member 1 before changing contracts/.
- Before pushing to main: git pull origin main
