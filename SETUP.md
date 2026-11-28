# Pulse: Setup and Run Guide (Windows)

This guide takes you from a fresh Windows PC to the full Pulse app running and tested.
Do the steps in order. Each step says what to do, how to check it worked, and what to do if it didn't.

Time: about 45 to 60 minutes the first time (most of it is waiting for downloads and test ETH).

---

## Part A: Install the software (one time)

### Step 1: Node.js (runs the website and the contract tools)

1. Open PowerShell: press the Windows key, type `PowerShell`, press Enter.
2. Type `node -v` and press Enter.
   - If it shows **v22.13 or higher** (for example `v22.14.0` or `v24.x`), you're done. Go to Step 2.
   - If it shows something lower, or "not recognized", continue.
3. Go to <https://nodejs.org>, download the **LTS** version for Windows, run it, and click Next until Finish (keep the default options).
4. Close PowerShell, open a new one, and run `node -v` again to check.

### Step 2: VS Code (the code editor)

Already installed? Skip this. Otherwise download it from <https://code.visualstudio.com> and install with the default options.

### Step 3: GitHub Desktop (downloads and uploads the code)

Already installed? Skip this. Otherwise download it from <https://desktop.github.com>, install it, and sign in with your GitHub account.

### Step 4: MetaMask (the crypto wallet, in Chrome)

1. If you don't have it: go to <https://metamask.io/download> in Chrome, click **Install MetaMask for Chrome**, and follow the setup. Write your Secret Recovery Phrase on paper and keep it private.
2. Turn on test networks: open MetaMask → click the network selector at the top left → turn on **Show test networks** → choose **Sepolia**.
3. Make a second account for testing: click the account name at the top → **Add account or hardware wallet** → **Add a new account**, and name it `Customer`. Rename the first one `Merchant`.

> Why two accounts? One plays the shop owner, the other plays the customer, so you can test a real payment between them.

### Step 5: Get free test ETH (pays the network fees)

Every blockchain action costs a tiny fee in Sepolia ETH, which is free test money. Each account needs about **0.02 ETH**.

1. In MetaMask, select **Merchant** and click the address at the top to copy it.
2. Try these faucets in order until one works:
   - Google Cloud faucet: <https://cloud.google.com/application/web3/faucet/ethereum/sepolia> (sign in with Google, paste the address, choose Sepolia).
   - PoW faucet: <https://sepolia-faucet.pk910.de> (paste the address, click Start Mining, leave it running a few minutes, then claim).
   - Ask Abdullah: he deployed the contracts, so his wallet has Sepolia ETH. Send him your address.
3. Send half to the Customer account: in MetaMask (on Merchant) click **Send**, choose your Customer account, enter `0.02`, and confirm.

Check: MetaMask shows a SepoliaETH balance on both accounts. It can take 1 to 2 minutes to arrive.

> Some faucets (Alchemy, QuickNode) need real ETH on mainnet first, so skip those.

---

## Part B: Get the code

### Step 6: Download the repository

1. Open GitHub Desktop → **File → Clone repository** → **URL** tab.
2. Paste `https://github.com/anarialshared-svg/pulse`.
3. Set **Local path** to `C:\Users\<you>\Documents\pulse` and click **Clone**.
4. At the top, click **Current branch** and choose **main**.

### Step 7: Open it in VS Code

In GitHub Desktop click **Open in Visual Studio Code**. Then open a terminal in VS Code: top menu **Terminal → New Terminal**.

The terminal line should end with `\pulse>`. Every command below starts from this folder.

---

## Part C: Run the website

### Step 8: Install and start the frontend

Type each line and press Enter, one at a time:

    cd frontend
    npm install
    npm run dev

- `npm install` downloads the libraries (1 to 2 minutes, only needed once).
- `npm run dev` starts the site. You'll see `Local: http://localhost:5173/`.

Ctrl+click that link (or open it in Chrome). You should see the Pulse top bar with **Connect wallet** on the right.

> Leave this terminal running while you use the site. To stop it, click in the terminal and press Ctrl+C.

**If `npm install` fails:** check `node -v` (Step 1), then run `npm install` again.
**If the page is blank:** press F12 in Chrome, click **Console**, and send the red error to the team.

---

## Part D: Test the whole flow

Use Chrome with MetaMask on **Sepolia**.

### Step 9: Merchant registers (Junaid's page)

1. In MetaMask select **Merchant**.
2. On the site click **Connect wallet** and approve in MetaMask.
3. Click **Register**, type a shop name, click **Register**, and confirm in MetaMask.
4. Wait about 15 seconds. You should see **You're registered ✅**.

### Step 10: Merchant creates a payment (Junaid's page)

1. Click **Create payment**, enter `25`, click **Create**, and confirm in MetaMask.
2. You get **Payment #N**, a link like `http://localhost:5173/pay/1`, and a QR code. Click **Copy**.

### Step 11: Customer pays (Ali's page)

1. In MetaMask switch to the **Customer** account. The site notices and reconnects.
2. Paste the payment link into the address bar. You see the shop name, **25 pUSD** and status **Pending**.
3. Your balance is 0 pUSD, so click **Get 1000 test pUSD** and confirm. Wait for the balance to update.
4. Click **Pay 25 pUSD**. MetaMask asks twice:
   - first to **approve** (lets the Pulse contract take 25 pUSD),
   - then to **pay**.
5. Status changes to **Paid** ✅, with a **view on Etherscan** link that proves it on the blockchain.

### Step 12: Merchant sees it and refunds (Junaid's page)

1. Switch MetaMask back to **Merchant** and open **Dashboard**.
2. Payment #N shows **Paid** and the revenue is **25 pUSD**.
3. Click **Refund** and confirm twice (approve, then refund).
4. Status becomes **Refunded** and the revenue goes back to **0**.

If all four steps work, the whole project works end to end. 🎉

---

## Part E: Check Abdullah's contracts (optional, good for the presentation)

Open a **second** terminal (the **+** at the top right of the terminal panel), then:

    cd contracts
    npm install
    npx hardhat test

You should see 7 passing tests. These run on a pretend blockchain on your PC, so they cost nothing.

---

## Common problems

| Problem | Fix |
|---|---|
| "MetaMask is not installed" | Use Chrome with the MetaMask extension (Step 4), then refresh. |
| MetaMask asks to switch network | Click **Switch network**. The app only works on Sepolia. |
| "Not enough Sepolia ETH to pay the network fee" | Get more from a faucet (Step 5). |
| "Register this wallet as a merchant first" | You're on the wrong MetaMask account, or haven't registered it yet. |
| "This payment has already been paid or refunded" | Each request can only be paid once. Create a new one. |
| Nothing happens after clicking a button | Check for a MetaMask popup. Click the fox icon in Chrome's toolbar. |
| Couldn't load the payment | Check the internet connection, then click **Try again**. |
| `npm` is not recognized | Install Node.js (Step 1) and reopen VS Code. |
