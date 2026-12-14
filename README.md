# TokenLens: scan before you buy

A native Android app for Solana Seeker. Point the camera at a token QR code (or paste an address) and TokenLens tells you, in plain language, whether the token looks dangerous: who can still mint or freeze it, how much liquidity there is, how old the pool is, how concentrated the holders are, and whether people are mostly selling. If you still want it, you buy through your own wallet in one tap.

Built for the **Seeker Mobile Apps** track of the Long Tail hackathon (Coingecko API x Superteam), started from the official `expo-web3js-wallet` Solana Mobile template.

- **APK:** [download the latest release](https://github.com/Ankita-Gajera/tokenlens/releases/latest)
- **Demo video:** [watch on Google Drive](https://drive.google.com/file/d/10B_GHWtkm3cgIZrzCb0nGBRwU4KIU5Ou/view) (92 seconds)

> **Note for testers:** the backend runs on a free instance that sleeps when idle. The app wakes it as soon as it opens, but the first scan after a quiet period can still take up to a minute. Later scans are fast.

## Screenshots

|                                                Welcome                                                 |                                                     Scan                                                      |                                                   Safety report                                                    |
| :----------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------: |
|  <img src="docs/screenshots/01-welcome.png" width="240" alt="Welcome screen with a sample report" />   | <img src="docs/screenshots/02-scan-home.png" width="240" alt="Scan home with token logos and recent scans" /> |         <img src="docs/screenshots/03-report.png" width="240" alt="Safety report for RENDER, score 68" />          |
|                                             **High risk**                                              |                                               **Wallet X-ray**                                                |                                                      **Buy**                                                       |
| <img src="docs/screenshots/04-high-risk.png" width="240" alt="High-risk report for GENNY, score 44" /> |         <img src="docs/screenshots/05-xray.png" width="240" alt="Wallet X-ray with value at risk" />          | <img src="docs/screenshots/06-buy.png" width="240" alt="Buy sheet with SOL or SKR and a high-risk confirmation" /> |

Light and dark themes are both available (Settings, Appearance).

## How it works

1. **Open.** Connect your wallet through Mobile Wallet Adapter, or continue without one. Scanning and X-ray need no wallet; buying, clean-up and Seeker verification do.
2. **Scan.** The camera reads a QR code. TokenLens understands bare mint addresses, Solana Pay URIs (`solana:...?spl-token=<mint>`) and links from explorers, DEXes and launchpads. You can also paste from the clipboard, and when you return to the app with a token address copied from a chat or a website, TokenLens offers to check it in one tap.
3. **Read the verdict.** A score gauge and one headline say _No major red flags_, _Be careful_ or _High risk_, with a 0 to 100 safety score and a one-sentence reason. Below it, every check is explained without jargon, worst first.
4. **Can I sell it?** Before you buy, TokenLens prices a small buy (0.1 SOL) and the sale of exactly what that buy returns, through Jupiter and without touching a wallet. If the buy can be priced and the sale cannot, the report says _No way to sell right now_ and the token is high risk: that is how honeypots behave. Otherwise it shows how much comes back, so taxes and thin liquidity are visible as one number.
5. **Hidden token rules.** The token's mint is read from Solana. For Token-2022 tokens, TokenLens flags a built-in transfer tax (and its size), a permanent delegate that can move or burn your balance, accounts that start frozen, transfer hooks and non-transferable tokens. Mint and freeze authority come from the chain too.
6. **What changed since last time.** Scan a token again later and the report shows how the score, liquidity and price moved since your previous check, and says so plainly when it got riskier. Recent scans on the home screen show the earlier score.
7. **Watchlist with risk alerts.** Turn on _Alert me if this gets riskier_ on any report (up to 8 tokens). TokenLens re-checks watched tokens in the background about every 15 minutes, and whenever the app is opened, and sends a phone notification when one gets worse: it can no longer be sold, a new red flag appears, the verdict drops, the score falls by 10 or more, or liquidity falls by 20% or more. Tapping the notification opens the report. Alerts are created on the phone itself, with no push service and no account.
8. **See the market.** A touch-to-read price chart for the last three days, the biggest recent buys and sells, and a warning when one wallet is doing most of the selling.
9. **X-ray a wallet.** Paste or scan any wallet address (or use your own) and TokenLens checks every token in it at once, showing how much of the wallet's value sits in high-risk tokens. It is read-only: balances are read from Solana and nothing is signed.
10. **Clean up your wallet.** In your own wallet's X-ray, TokenLens finds empty token accounts and spam tokens that have no market anywhere. You choose what to remove; it burns the spam, closes the accounts and returns the rent (about 0.002 SOL each) to you, in transactions your wallet signs and sends.
11. **Seeker.** One-tap SKR check on the home screen, pay with SOL or SKR when buying, and Seeker Genesis Token verification in Settings: a signed sign-in proves you own the wallet, the server checks the token onchain, and verified Seeker owners get a deeper X-ray (25 tokens fully checked instead of 10).
12. **Buy.** Pick an amount in SOL or SKR, see what you get and the price impact, and approve the swap in your wallet. Unless a token has no major red flags, the Buy button is deliberately calm and points back to the flags; for high-risk tokens you must tick an acknowledgement first.
13. **Real token logos, light and dark.** Every token shows its own logo from Coingecko, matched by mint address, with a lettered fallback when a token has none. Light and dark themes are chosen in Settings.

## How Coingecko API is used

Coingecko API onchain data drives every part of the report. The app never calls Coingecko directly; the proxy in [`server/`](server) does, so the API key never ships in the APK.

| Check in the app                                                             | Endpoint (`/onchain/networks/solana/...`)                               | Fields used                                                                                                                        |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Price, market cap, total liquidity                                           | `tokens/{address}`                                                      | `price_usd`, `market_cap_usd`, `fdv_usd`, `total_reserve_in_usd`, `volume_usd.h24`                                                 |
| Mint authority, freeze authority, honeypot flag, developer holding, GT score | `tokens/{address}/info`                                                 | `mint_authority`, `freeze_authority`, `is_honeypot`, `developer_holding_percentage`, `gt_score`, `holders.distribution_percentage` |
| Pool age, liquidity per pool, liquidity lock                                 | `tokens/{address}/pools?include=dex`                                    | `pool_created_at`, `reserve_in_usd`, `locked_liquidity_percentage`                                                                 |
| Largest holders                                                              | `tokens/{address}/top_holders`                                          | `holders[].percentage`, `holders[].address`                                                                                        |
| Sell pressure, biggest recent trades, whale warning                          | `pools/{pool}/trades?token={address}`                                   | `kind`, `volume_in_usd`, `tx_from_address`, `tx_hash` over the last 300 trades                                                     |
| Price chart (72 hours)                                                       | `tokens/{address}/ohlcv/hour` (falls back to `pools/{pool}/ohlcv/hour`) | `ohlcv_list`                                                                                                                       |
| Wallet X-ray values, token logos and prices on the home screen               | `tokens/multi/{addresses}`                                              | `price_usd`, `image_url`, `symbol`, `name`, `total_reserve_in_usd`                                                                 |

The scoring logic is in [`server/src/risk.mjs`](server/src/risk.mjs) and is unit tested in [`server/test/risk.test.mjs`](server/test/risk.test.mjs). If an endpoint is unavailable (for example `top_holders` on a plan that does not include it), that check is reported as "unknown" and lowers the score slightly; it is never shown as a pass. The sell check and the on-chain token rules are tested in [`server/test/exit.test.mjs`](server/test/exit.test.mjs).

Data is attributed on every screen that shows it, following the [attribution guide](https://brand.coingecko.com/resources/attribution-guide): see [`components/scan/coingecko-attribution.tsx`](components/scan/coingecko-attribution.tsx).

## How Solana Mobile is used

- **Template.** Scaffolded from the official `expo-web3js-wallet` template (`npx solana-mobile@latest create`).
- **Mobile Wallet Adapter.** Connecting goes through `@wallet-ui/react-native-web3js` (`app/sign-in.tsx`). The buy flow signs a swap transaction with `signTransaction` over MWA (`components/scan/use-buy-token.ts`); Seeker verification uses Sign in with Solana.
- **Onchain data.** Wallet X-ray reads SOL and SPL token balances (Token and Token-2022 programs) for any address from Solana RPC, on the server or on the phone as a fallback (`components/xray/use-xray.ts`), then values and risk-checks them with Coingecko API data.
- **Wallet clean-up.** Builds SPL Token and Token-2022 `BurnChecked` and `CloseAccount` instructions (`lib/cleanup-tx.ts`) and sends them with Mobile Wallet Adapter's `signAndSendTransactions`; the rent returns to the owner. Only empty accounts and tokens with no market are offered, and burning needs an explicit confirmation.
- **Seeker Genesis Token.** Sign In With Solana with a single-use server nonce, signature verified on the server (ed25519), then an onchain check that the wallet holds a Token-2022 token in the Seeker Genesis group (`server/src/seeker.mjs`), following Solana Mobile's "detecting Seeker users" guide.
- **SKR.** SKR can be scanned in one tap and used to pay for swaps (Jupiter routes SKR to the chosen token).
- **Sell check.** For every report the proxy asks Jupiter's Swap API for two quotes with no wallet attached: SOL to the token, then that exact amount back to SOL (`server/src/exit-check.mjs`). A rate limit or outage leaves the check out; it is never reported as "cannot sell".
- **Token-2022 rules.** `getAccountInfo` on the mint (`server/src/solana.mjs`, `parseMint`) reads authorities and the transfer-fee, permanent-delegate, default-account-state, transfer-hook and non-transferable extensions, using the fee that is in force for the current epoch.
- **Swap.** The proxy asks Jupiter's Swap API for an order (SOL to the scanned token), the wallet signs it, and the proxy submits the signed transaction to Jupiter's `/execute`, which lands and confirms it on mainnet.
- **Phone-only features.** Camera QR scanning with torch (`expo-camera`), haptic feedback on scan and on swap result, clipboard paste and detection, local scan history with change tracking, and background watchlist checks with local notifications (`expo-background-task`, `expo-notifications`; rules in `lib/watchlist.ts`).
- **Native app.** Expo / React Native with a native Android build. It is not a wrapped web app.

## Project layout

```
app/                    Expo Router screens (sign-in, scan, wallet, settings)
components/scan/        Scanner, risk report, chart, whale moves, buy panel, attribution
components/xray/        Wallet X-ray (read-only portfolio risk check)
lib/                    API client, QR/address parsing, formatters
server/                 Zero-dependency Node proxy (Coingecko API + Jupiter)
```

## Setup

You need Node 20 or newer. You do not need Android Studio: the APK is built in the cloud with EAS.

### 1. Run or deploy the proxy

```bash
cd server
cp .env.example .env        # then paste your Coingecko API key into .env
npm run dev                 # http://localhost:8787
npm test                    # unit tests
```

Check it: `curl http://localhost:8787/v1/scan/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`

To deploy, push this repo to GitHub and create a Render Blueprint from it (`render.yaml` is included), or use the `server/Dockerfile` on any host. Set `COINGECKO_API_KEY` in the host's environment settings. The app needs the proxy on an `https://` URL.

| Variable            | Required    | Purpose                                                                                                                                                                                      |
| ------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `COINGECKO_API_KEY` | yes         | Your Coingecko API key                                                                                                                                                                       |
| `COINGECKO_PLAN`    | no          | `pro` (default; Analyst and other paid plans) or `demo`                                                                                                                                      |
| `JUPITER_API_KEY`   | no          | Raises Jupiter's rate limit; keyless works at a low rate                                                                                                                                     |
| `SOLANA_RPC_URL`    | recommended | Mainnet RPC URL with its key, used by Wallet X-ray to read balances and by reports to read a token's on-chain rules. Falls back to the public RPC, then to the phone reading balances itself |
| `PORT`              | no          | Defaults to `8787`                                                                                                                                                                           |

### 2. Build the APK

```bash
npm install
npm install -g eas-cli
eas login                   # free Expo account
eas init                    # links the project
```

Open `eas.json` and replace `https://REPLACE-WITH-YOUR-PROXY.onrender.com` with your deployed proxy URL, then:

```bash
npm run build:apk           # eas build --platform android --profile preview
```

EAS prints a link to the finished `.apk`. Attach it to a GitHub release and link it at the top of this README.

For local development with a device or emulator, copy `.env.example` to `.env` and run `eas build --profile development --platform android` once, install that build, then `npm run dev`.

### 3. Test the wallet flow

Install the APK on a Seeker, any Android phone, or an emulator, together with a Mobile Wallet Adapter wallet (on Seeker, the built-in Seed Vault Wallet; elsewhere Phantom, Solflare, or the Solana Mobile [Fake Wallet](https://docs.solanamobile.com/) for testing).

- **Connect:** open the app, tap _Connect wallet_ and approve in the wallet.
- **Sign:** Settings, _Verify Seeker Genesis Token_, approve the sign-in message (nothing is sent or spent).
- **Scan:** tap _Scan QR code_, or paste `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`.
- **Buy:** needs a wallet with a little mainnet SOL. Pick 0.01 SOL and approve in the wallet.
- **Devnet:** Settings lets you switch to Devnet; the Wallet tab then supports airdrop and send for testing signing without real funds. Token reports and swaps are mainnet only.

## Checks

```bash
npm run typecheck           # TypeScript
npm run lint:check          # ESLint
npm run test:server         # proxy and risk engine unit tests
npm run test:app            # scan history, change tracking and watchlist alert rules
```

## Security notes

- No API key is bundled in the app. `EXPO_PUBLIC_*` values are public by design and hold only the proxy URL.
- `.env` files are git-ignored; only `.env.example` files are committed.
- The proxy validates every address, rate limits per IP, caches reports briefly, and only forwards the specific Coingecko and Jupiter calls the app needs.

## Disclaimer

TokenLens surfaces risk signals from public market data. It cannot detect every scam and is not financial advice. A token with no red flags can still go to zero.

## Built during the hackathon

Everything outside the template's wallet scaffolding was written for Long Tail (from 1 December 2026): the scanner, the risk engine and proxy, the report UI, Wallet X-ray and clean-up, Seeker verification, the buy flow and the light and dark design.
