# Pulse: Decentralized Merchant Payment Platform

Pulse lets a shop owner get paid in crypto with no bank in the middle. The merchant creates a payment request, shares a link or QR code, and the customer pays with MetaMask. A smart contract on Ethereum (Sepolia test network) sends the tokens straight to the merchant and records every payment on the blockchain.

**To run it, follow [SETUP.md](SETUP.md).**

## How it works

1. The merchant connects MetaMask and registers a shop (`/register`).
2. The merchant creates a request for an amount and gets a link and QR code (`/create`).
3. The customer opens the link (`/pay/:id`), connects MetaMask, approves the token, and pays.
4. The contract marks it **Paid** and moves the pUSD to the merchant.
5. The merchant sees it on the dashboard with total revenue, and can refund it (`/dashboard`).

## Team and who built what

| Member | Name | Part | Folder | Branch |
|---|---|---|---|---|
| 1 | Abdullah | Smart contracts (Solidity, Hardhat, OpenZeppelin), tests, Sepolia deployment | `contracts/` | `abdullah-contracts` |
| 2 | Junaid | Merchant website: register, create payment (link and QR), dashboard and refunds | `frontend/src/merchant/` | `junaid-merchant` |
| 3 | Ali | Customer checkout, MetaMask connection, shared Ethers.js code, connecting all parts | `frontend/src/checkout/`, `frontend/src/shared/` | `ali-checkout` |

`main` holds all three parts merged into the working app. Full details are in [TEAM.md](TEAM.md).

## Folder map

    contracts/                 Abdullah
      contracts/PulsePayments.sol   registration, payments, refunds
      contracts/PulseUSD.sol        test token (pUSD)
      test/                         contract tests
      scripts/deploy.ts, mint.ts    deploy to Sepolia, mint test pUSD
    frontend/                  React app (Vite)
      src/App.jsx                   pages and top bar
      src/merchant/                 Junaid: Register, CreatePayment, Dashboard
      src/checkout/                 Ali: Checkout (/pay/:id)
      src/shared/                   Ali: wallet.js, WalletContext, ConnectButton, NeedWallet
                                    Abdullah: deployment.json (addresses and ABIs)

## Technologies

React (Vite), React Router, Ethers.js v6, qrcode.react, Solidity 0.8, Hardhat 3, OpenZeppelin ERC-20 and SafeERC20, MetaMask, Sepolia testnet.

## Deployed contracts (Sepolia)

- pUSD token: [`0xD28401263b2736d7D85eC742d3d8CcdB4027e07F`](https://sepolia.etherscan.io/address/0xD28401263b2736d7D85eC742d3d8CcdB4027e07F)
- PulsePayments: [`0x5884aB66cc61EA06088007891Aab217349b28982`](https://sepolia.etherscan.io/address/0x5884aB66cc61EA06088007891Aab217349b28982)
