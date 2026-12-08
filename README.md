# Jiguck

**See what's really backing your yield.**

People lend stablecoins on Kamino. Borrowers post other tokens as collateral. If loans go bad, that collateral has to be turned into cash. Jiguck shows, for each collateral token, **how it can actually be turned into cash and how much of that is possible now**, with three exits always shown separately:

1. **Market**: sell now on Solana (Jupiter quote).
2. **Issuer, instant**: sell now to the company that issued the token, where it offers an executable quote.
3. **Issuer, queued**: request a redemption and wait. Known limits and delays are shown with a source link.

Built for the Long Tail: a CoinGecko API Hackathon on Solana, **Analytics track**.

> **Kamino only for now. More lenders coming.** Other lenders may accept the same token, so total selling pressure could be higher than shown. A wallet with no Kamino position may still have lending exposure elsewhere.

**Live demo:** https://jiguck.vercel.app

![Overview](docs/screenshots/overview.png)

> **Status:** work in progress during the hackathon. Built and tested: the data collector, exit engine and labels, the overview (cards and table), the token page with its loss-by-size chart, the wallet view ("What backs my deposit") and history and alerts. See `docs/DAY1_FINDINGS.md` for the measurements behind the design and `docs/DECISIONS.md` for the choices made.

## What the labels mean

The **stress amount** is 25% of the debt the token backs. It is a starting assumption, not a forecast. All thresholds are in one file, [`src/config/jiguck.ts`](src/config/jiguck.ts), and the app prints them.

| Label | Meaning |
|---|---|
| GREEN | An instant exit (market or issuer) takes the stress amount at 5% loss or less. |
| YELLOW | An instant exit takes it only at up to 15% loss, or only a queued redemption covers it. |
| RED | Every exit type was checked and none covers it. |
| UNKNOWN | Any unchecked, failed or stale source could change the answer. |

Rules the code enforces (see `tests/label.test.ts`):

- Missing data is never GREEN or RED. If the market fails the test and the issuer exit was not checked, the label is UNKNOWN.
- Market and issuer capacity are **never added together**, because routes can overlap. The better one is used and both are shown.
- A redemption queue whose limits are not published never counts as covering the stress amount.
- In a market with several collateral types, the market's debt is **not** assigned to one token. It is shown, and coverage is marked not attributable.
- Quotes move within minutes, so each check takes repeated samples, the worst one decides the label, and the range is shown.
- The product never says "unsellable", "insolvent" or "unsafe". A quote is an estimate at one moment.

### Why so much is UNKNOWN

On 8 Dec 2026 about $602M of the $773M tracked was UNKNOWN. That is on purpose. Some issuers publish no redemption limit or delay (OnRe's queue, Hastra, Maple), and for dSOL, dfdvSOL and nOPAL the price sources disagree with each other. Guessing in either direction would be wrong, so Jiguck says it cannot tell and shows why. The review is in [`docs/DECISIONS.md`](docs/DECISIONS.md).

## How Coingecko API is used

CoinGecko is the reference layer every number is checked against. It uses the **Analyst plan** (`pro-api.coingecko.com`) and the key stays on the server.

| Use | Endpoint |
|---|---|
| Reference price per token, and the cross-check against the market quote | `/onchain/networks/solana/tokens/multi/{addresses}`, `/simple/token_price/solana` |
| Price history: how far has this token fallen before? (90 days, max drawdown, worst day) | `/coins/solana/contract/{address}/market_chart` |
| Pools, liquidity and 24h volume: how many days of volume is this sale? | `/onchain/networks/solana/tokens/{address}/pools` and the multi-token volume |
| Exchange tickers and depth where a token is also listed outside Solana (Solana pools that CoinGecko also lists as tickers are filtered out, because they are not exchange listings) | `/coins/{id}/tickers?depth=true` (`cost_to_move_down_usd`) |

What CoinGecko data caught during testing (8 Dec 2026):

- Its coin-level price for **dSOL** was 89% above its own onchain price, and for **dfdvSOL** 76% above. Jiguck cross-checks prices and shows those tokens as UNKNOWN rather than sizing trades from a bad price.
- **aSOL** has no CoinGecko record at all, so it is UNKNOWN.
- Pool totals understate sale depth (ONyc's pooled reserve was $0.76M while a $100k sale cost about 0.1%), which is why loss comes from quotes and not from pool size.

Data provided by [CoinGecko](https://www.coingecko.com/en/api).

## How Solana is used

- **Mainnet reads.** Kamino reserves and debt (via Kamino's public API) and token decimals are read from Solana mainnet.
- **On-chain issuer quote.** For OnRe's ONyc, the instant sell quote is read straight from the OnRe program (`quote_swap_sell`) by **simulating** the instruction on mainnet. The collector also reads the redemption vault balance, the pending redemption queue and the pricing-curve state from program accounts. Account layout comes from the program's public IDL.
- **On-chain issuer pool for mSOL.** Marinade's instant-unstake pool is a program-derived account whose SOL balance is read from mainnet (seeds from the program's public source). On 8 Dec 2026 it held about 105 SOL (roughly $6k) against a $3.6M stress amount for mSOL, so that instant exit cannot take the stress amount. mSOL stays UNKNOWN because its delayed-unstake limits are not machine-checkable.
- **Wallet view (read-only).** Connect a wallet or paste an address to see Kamino lend and vault positions and the collateral behind them. Nothing is signed.
- **The app signs and sends nothing.** There is no key and no transaction-sending code. A test guards the OnRe client against ever sending.

## Prior work

- **Bidwall** ([jaypopat/bidwall](https://github.com/jaypopat/bidwall)) targets the same problem from the supply side: credit funds lock funded, fixed-price bids that buy collateral inside a Kamino liquidation. Its README describes a hackathon prototype running on a local mainnet fork and offline replays, not deployed to mainnet. Jiguck supplies no liquidity and executes nothing. It is a read-only monitor that measures the exits that exist today and shows each one separately with its source.
- **Philidor** and **Webacy** rate vault risk. We have not reviewed them in detail, so we make no comparison beyond that: Jiguck does not score vaults, it measures how collateral can be sold.

## History and alerts

Each hourly run also appends one compact record (label, worst market loss at the stress amount, supplied value, stress amount, per token) to `data/history.json` on the `data` branch, kept for 30 days. Nothing is backfilled: history starts at the first run that wrote it, and a missed hour is a gap.

- **Token page:** a strip with one block per check, coloured by label, and the changes for that token.
- **[/changes](https://jiguck.vercel.app/changes):** every confirmed label change, plus an **Atom feed** (`/changes/feed.xml`) that works in any feed reader. No accounts, nothing to sign.
- **A change is only reported once the new label shows in two runs in a row**, so one noisy quote does not raise an alert. A change involving UNKNOWN is described as a change in what the data shows, never as better or worse. Tests: `tests/history.test.ts`.
- **Optional push alerts:** set a repository secret `ALERT_WEBHOOK_URL` (a Discord or Slack incoming webhook) and the hourly workflow posts each newly confirmed change. Without the secret nothing is posted.

## Roadmap

More Solana lenders are coming. Each lender sits behind one adapter interface (`src/lib/lenders/types.ts`: markets, collateral, debt, wallet positions), so adding one does not change the exit engine or the labels. No lender other than Kamino is listed as supported until it works.

## Run it

```bash
npm install
cp .env.example .env.local        # add COINGECKO_API_KEY; optional SOLANA_RPC_URL
                                  # SNAPSHOT_URL is prefilled with the public data branch, so the app runs without a key
npm test                          # engine, labels, attribution, collector logic
npm run dev                       # http://localhost:3000
npx tsx scripts/collect.ts --samples=2 --out=out/snapshot.json
```

The collector pauses about 2.5 seconds between Jupiter quotes, takes repeated samples and writes one snapshot file. A scheduled workflow (`.github/workflows/collect.yml`) runs it hourly and publishes the snapshot to a `data` branch. The app reads that snapshot; **visitors never trigger live quotes**.

If a source fails, the app says so on screen. There is no mock data in the live app.

## Environment

See [`.env.example`](.env.example). API keys stay on the server. `.env` files are never committed.
