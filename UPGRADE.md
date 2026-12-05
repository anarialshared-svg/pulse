# Escrow upgrade: what changed and how to switch over

Branch: `escrow-upgrade`. `main` is untouched and still works with the old contracts.

## What's new

| Feature | Where | Contract change? |
|---|---|---|
| Escrow: money held until the customer confirms delivery | Checkout, My payments, Dashboard | Yes |
| Waiting period: merchant can claim if the customer doesn't respond after shipping | Dashboard | Yes |
| Disputes settled by the Pulse admin | My payments, Admin | Yes |
| Partial refunds, and refunds from escrow without approving | Dashboard | Yes |
| Cancel a request, and requests that expire | Create payment, Dashboard | Yes |
| Description on each request ("2x chairs, order #1042") | Create payment, Checkout | Yes |
| One-transaction payment with a permit signature | Checkout | Yes (pUSD too) |
| Platform fee (0% by default, max 5%) | Admin | Yes |
| Emergency pause | Admin | Yes |
| Change shop name | Register | Yes |
| Merchants can't pay their own requests | Contract | Yes |
| "Add pUSD to MetaMask" button | Top bar, Checkout | No |
| Customer transaction history | `/history` (My payments) | Uses new contract |
| Printable receipt with Etherscan links | `/receipt/:id` | Uses new contract |
| Dashboard updates by itself every 15 seconds | Dashboard | No |
| QR code opens the MetaMask phone app | Create payment | No |
| Etherscan verification of both contracts | `contracts/` | No |

The new contracts were deployed to Sepolia and verified on Etherscan on 5 Dec 2026 (addresses in README.md). Old test payments stay on the old contract, merchants register again, and everyone mints new test pUSD (the token is new too, because it now supports permit).

## How it was deployed (in `contracts/`, Command Prompt)

1. GitHub Desktop → Current branch → `escrow-upgrade`.
2. `npm install`
3. `npx hardhat test` should show all tests passing.
4. Save the network and the admin wallet's key in Hardhat's encrypted keystore (it asks the keystore password first, then the value):

       npx hardhat keystore set SEPOLIA_RPC_URL
       npx hardhat keystore set SEPOLIA_PRIVATE_KEY

5. Deploy. A 5-minute waiting period lets you demo "Claim payment" (Command Prompt; in PowerShell use `$env:RELEASE_DELAY=300`):

       set RELEASE_DELAY=300
       npx hardhat run scripts/deploy.ts --network sepolia

   Leave `RELEASE_DELAY` out for the normal 7 days. The admin can change it later on `/admin`.
6. Verify on Etherscan (needs a free Etherscan API key; the deploy script prints these commands):

       npx hardhat keystore set ETHERSCAN_API_KEY
       npx hardhat verify --network sepolia <pUSD address>
       npx hardhat verify --network sepolia <PulsePayments address> <pUSD address> <release delay>

7. Commit `frontend/src/shared/deployment.json` (from this Sepolia deploy) and update the addresses in README.md.

The wallet that deploys becomes the **Pulse admin**: only it can use `/admin`. Here that is the MetaMask account "Pulse Admin".

## Test it (everyone)

1. `cd frontend`, `npm install`, `npm run dev`
2. Merchant wallet: Register → Create payment with a description and "1 hour" expiry.
3. Customer wallet: open the link → **Get 1000 test pUSD** → **Pay**. MetaMask asks for a signature (free), then one transaction.
4. Click **Add pUSD to MetaMask** and check that the balance shows in MetaMask.
5. Merchant: Dashboard shows it as **Paid (in escrow)** within 15 seconds, and "Held in escrow" goes up. Click **Mark as shipped**.
6. Customer: **My payments** → **Escrow** → **I received my order**. Merchant's revenue goes up.
7. Repeat with a new payment, but this time the merchant waits out the waiting period and clicks **Claim payment**.
8. Repeat with a new payment where the customer clicks **Report a problem**; the admin wallet settles it on `/admin`.
9. Try a partial refund (for example 5 of 25 pUSD) while the money is in escrow.
10. Open a **Receipt** and try **Print or save as PDF**.
11. On Etherscan, open a payment transaction: the "ERC-20 Tokens Transferred" section shows the pUSD moving into the contract, and later from the contract to the merchant.
