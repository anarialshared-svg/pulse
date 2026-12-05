# Pulse Smart Contracts

Pulse lets merchants request payments in an ERC-20 token. Customers pay into the PulsePayments contract, which **holds the tokens in escrow** until the customer confirms delivery (or a waiting period runs out after shipping). Then the merchant is paid.

## Contracts

- `PulseUSD.sol`: test token (pUSD, 18 decimals). Anyone can mint up to 10,000 at a time. Supports **permit (EIP-2612)**, so customers can approve with a free signature.
- `PulsePayments.sol`: merchant registration, payment requests, escrow, disputes, refunds, platform fee and emergency pause.

## Status values

| Number | Status | Meaning |
|---|---|---|
| 0 | Pending | Waiting for the customer to pay |
| 1 | Paid | Paid, money held in escrow |
| 2 | Refunded | Everything was refunded to the customer |
| 3 | Shipped | Merchant marked it shipped; the waiting period is running |
| 4 | Released | Merchant has been paid |
| 5 | Cancelled | Merchant cancelled the unpaid request |
| 6 | Disputed | Customer reported a problem; the admin decides |

"Expired" (Pending past its expiry time) and "Failed" are shown on screen only.

## Payment flow

1. The merchant registers and creates a request: amount, optional description, optional expiry.
2. The customer pays with `payWithPermit` (sign + one transaction) or `approve` then `pay`. The tokens go **into the contract**.
3. The merchant ships and calls `markShipped(id)`. This starts the waiting period (`releaseDelay`, 7 days by default).
4. The customer calls `confirmDelivery(id)` and the merchant is paid. If the customer does nothing, the merchant calls `claimAfterTimeout(id)` after the waiting period.
5. Before release, the customer can `openDispute(id)`. The owner (Pulse admin) calls `resolveDispute(id, refundCustomer)`.
6. The merchant can `refund(id, amount)` fully or partly at any time after payment. While in escrow the money comes from the contract (no approval needed). After release it comes from the merchant's wallet (approve first).

## Functions

| Function | Who can call | Purpose |
|---|---|---|
| `registerMerchant(name)` | Any wallet, once | Register as a merchant |
| `updateMerchantName(name)` | Registered merchant | Change the shop name |
| `createPayment(amount, description, expiresIn)` | Registered merchant | Create a request (`expiresIn` in seconds, 0 = never) |
| `cancel(id)` | That payment's merchant | Cancel an unpaid request |
| `pay(id)` | Any wallet except the merchant | Pay after approving the token |
| `payWithPermit(id, deadline, v, r, s)` | Any wallet except the merchant | Pay with a permit signature (one transaction) |
| `markShipped(id)` | That payment's merchant | Start the waiting period |
| `confirmDelivery(id)` | That payment's customer | Release the money to the merchant |
| `claimAfterTimeout(id)` | That payment's merchant | Collect after the waiting period |
| `openDispute(id)` | That payment's customer | Report a problem before release |
| `resolveDispute(id, refundCustomer)` | Owner | Refund the customer or pay the merchant |
| `refund(id, amount)` | That payment's merchant | Full or partial refund |
| `setFee(bps, recipient)` | Owner | Platform fee for new requests, max 5% (100 bps = 1%) |
| `setReleaseDelay(seconds)` | Owner | Waiting period, 1 minute to 30 days |
| `pause()` / `unpause()` | Owner | Stop new registrations, requests and payments |
| `getPayment(id)` | Anyone | Read one payment |
| `getMerchantPayments(wallet)` / `getCustomerPayments(wallet)` | Anyone | List payment IDs |
| `paymentCount()` | Anyone | Number of requests created |

## Events

`MerchantRegistered`, `MerchantRenamed`, `PaymentCreated`, `PaymentPaid`, `PaymentShipped`, `PaymentReleased`, `PaymentRefunded`, `PaymentCancelled`, `DisputeOpened`, `DisputeResolved`, `FeeChanged`, `ReleaseDelayChanged`

## Security

- Status is updated before tokens move (checks-effects-interactions), and every function that moves tokens also has OpenZeppelin's `nonReentrant`.
- OpenZeppelin `SafeERC20` handles token transfers.
- The fee is locked when a request is created, so the admin can't raise it on money already in escrow, and it is capped at 5%.
- Pausing stops new money coming in but never traps money already held: release, refund and disputes still work.
- A merchant can't pay their own request.

## Limitations

- For testing only: anyone can mint pUSD.
- A blockchain can't see a parcel arrive. "Delivered" means the customer confirmed, the waiting period ran out, or the admin decided.
- The admin (owner wallet) settles disputes, which is a trusted role.
- The contracts have not been professionally audited.

## Run

    npm install
    npx hardhat build
    npx hardhat test

Local deployment (run the node in a separate terminal):

    npx hardhat node
    npx hardhat run scripts/deploy.ts --network localhost

Sepolia deployment (set the keystore values first):

    npx hardhat keystore set SEPOLIA_RPC_URL
    npx hardhat keystore set SEPOLIA_PRIVATE_KEY
    npx hardhat run scripts/deploy.ts --network sepolia

For a live demo, use a short waiting period so you can show "Claim payment" (PowerShell):

    $env:RELEASE_DELAY=300; npx hardhat run scripts/deploy.ts --network sepolia

Addresses and ABIs are saved to `frontend/src/shared/deployment.json`. The deploying wallet becomes the Pulse admin (owner).

## Verify on Etherscan

Get a free API key at etherscan.io (My Account → API Keys), then:

    npx hardhat keystore set ETHERSCAN_API_KEY
    npx hardhat verify --network sepolia <pUSD address>
    npx hardhat verify --network sepolia <PulsePayments address> <pUSD address> <release delay>

The deploy script prints both commands with the right values. After verifying, Etherscan shows the code, the name "Pulse USD (pUSD)", and readable function names.
