# Pulse: Decentralized Merchant Payment Platform

Pulse lets a shop owner get paid in crypto with no bank in the middle. The merchant creates a payment request, shares a link or QR code, and the customer pays with MetaMask. A smart contract on Ethereum (Sepolia test network) holds the money in **escrow** until the customer confirms delivery, then pays the merchant. Every step is recorded on the blockchain.

**To run it, follow [SETUP.md](SETUP.md).**

## How it works

1. The merchant connects MetaMask and registers a shop (`/register`).
2. The merchant creates a request for an amount and gets a link and QR code (`/create`).
3. The customer opens the link (`/pay/:id`), connects MetaMask, signs a free approval and pays in one transaction.
4. The contract marks it **Paid** and holds the pUSD in escrow.
5. The merchant clicks **Mark as shipped** on the dashboard (`/dashboard`).
6. The customer clicks **I received my order** (`/history`) and the merchant is paid. If the customer doesn't respond in time, the merchant can **Claim payment**.
7. If something goes wrong, the merchant can refund (fully or partly), or the customer can report a problem and the Pulse admin decides (`/admin`).
8. Anyone can open a printable receipt with Etherscan links (`/receipt/:id`).

## Team and who built what

| Member | Name | Part | Folder | Branch |
|---|---|---|---|---|
| 1 | Abdullah | Smart contracts (Solidity, Hardhat, OpenZeppelin), tests, Sepolia deployment | `contracts/` | `abdullah-contracts` |
| 2 | Junaid | Merchant website: register, create payment (link and QR), dashboard and refunds | `frontend/src/merchant/` | `junaid-merchant` |
| 3 | Ali | Customer checkout, MetaMask connection, shared Ethers.js code, connecting all parts | `frontend/src/checkout/`, `frontend/src/shared/` | `ali-checkout` |

`main` holds all three parts merged into the working app. Full details are in [TEAM.md](TEAM.md).

## Folder map

    contracts/                 Abdullah
      contracts/PulsePayments.sol   registration, payments, escrow, disputes, refunds
      contracts/PulseUSD.sol        test token (pUSD)
      test/                         contract tests
      scripts/deploy.ts, mint.ts    deploy to Sepolia, mint test pUSD
    frontend/                  React app (Vite)
      src/App.jsx                   pages and top bar
      src/merchant/                 Junaid: Register, CreatePayment, Dashboard
      src/checkout/                 Ali: Checkout (/pay/:id)
      src/customer/                 Ali: History (/history), Receipt (/receipt/:id)
      src/admin/                    Ali: Admin (/admin) for disputes, fee, pause
      src/shared/                   Ali: wallet.js, WalletContext, ConnectButton, NeedWallet,
                                    AddTokenButton, CustomerActions
                                    Abdullah: deployment.json (addresses and ABIs)

## Technologies

React (Vite), React Router, Ethers.js v6, qrcode.react, Solidity 0.8, Hardhat 3, OpenZeppelin ERC-20 and SafeERC20, MetaMask, Sepolia testnet.

## Deployed contracts (Sepolia)

Escrow version, deployed 5 Dec 2026 and verified on Etherscan:

- pUSD token: [`0xF41db777B427652790ed34131D9de6651e4f9bCa`](https://sepolia.etherscan.io/address/0xF41db777B427652790ed34131D9de6651e4f9bCa#code)
- PulsePayments: [`0xd8C8F3e30005351C05CC81F5B5538d7a6450a2c9`](https://sepolia.etherscan.io/address/0xd8C8F3e30005351C05CC81F5B5538d7a6450a2c9#code)
- Escrow waiting period: 5 minutes (for demos; the admin can change it on `/admin`)

First version (direct payments, no escrow), no longer used by the website:

- pUSD token: `0xD28401263b2736d7D85eC742d3d8CcdB4027e07F`
- PulsePayments: `0x5884aB66cc61EA06088007891Aab217349b28982`
