# Pulse Smart Contracts

Pulse lets merchants request payments in an ERC-20 token. Customers pay through a smart contract, which sends the tokens directly to the merchant. The contract never holds funds.

## Contracts

- `PulseUSD.sol`: test token (pUSD, 18 decimals). Anyone can mint it.
- `PulsePayments.sol`: merchant registration, payment requests, payments and refunds.

## Functions

| Function | Who can call | Purpose |
|---|---|---|
| `registerMerchant(name)` | Any wallet, once | Register as a merchant |
| `createPayment(amount)` | Registered merchant | Create a payment request |
| `pay(id)` | Any wallet with enough approved pUSD | Pay a pending request |
| `refund(id)` | That payment's merchant | Refund a paid request in full |
| `isRegistered(wallet)` | Anyone | Check registration |
| `getPayment(id)` | Anyone | Read one payment |
| `getMerchantPayments(merchant)` | Anyone | List a merchant's payment IDs |
| `merchantNames(wallet)` | Anyone | Read a shop name |
| `token()` | Anyone | Read the token address |

## Payment flow

1. The merchant registers and creates a request.
2. The customer approves the amount on the token contract.
3. The customer calls `pay(id)`. Status changes from Pending to Paid.
4. To refund, the merchant approves the amount, then calls `refund(id)`. Status changes to Refunded.

Status values: 0 = Pending, 1 = Paid, 2 = Refunded.

## Events

`MerchantRegistered`, `PaymentCreated`, `PaymentPaid`, `PaymentRefunded`

## Security

- The payment status is updated before tokens move, which prevents reentrancy and double payment.
- OpenZeppelin `SafeERC20` handles token transfers.
- Only registered merchants can create requests.
- Only the payment's merchant can refund it.

## Limitations

- For testing only: pUSD can be minted by anyone.
- Requests cannot be cancelled and do not expire.
- Merchant names cannot be changed.
- No partial refunds.
- The contracts have not been professionally audited.

## Run

    npm install
    npx hardhat build
    npx hardhat test

Local deployment (run the node in a separate terminal):

    npx hardhat node
    npx hardhat run scripts/deploy.ts --network localhost

Sepolia deployment (set both keystore values first):

    npx hardhat keystore set SEPOLIA_RPC_URL
    npx hardhat keystore set SEPOLIA_PRIVATE_KEY
    npx hardhat run scripts/deploy.ts --network sepolia

Addresses and ABIs are saved to `frontend/src/shared/deployment.json`.
