# Day 1 data-source findings (8 Dec 2026)

Everything below was measured on 8 Dec 2026 (UTC) from the build container. Probe scripts and raw output are in `scripts/probe/` and `data/probe-2026-12-08/`. Nothing signed or sent a transaction; the OnRe quote used `simulateTransaction` only.

## 0. Hackathon page vs the brief

Read from https://superteam.fun/earn/hackathon/long-tail and the Analytics listing API.

| Item | Page says | Brief says | OK? |
|---|---|---|---|
| Deadline | 2026-12-15 23:59:59 UTC | 15 Dec 23:59 UTC | yes |
| Results | 22 Dec | n/a | |
| Submission fields | repo, demo video ≤3 min (YouTube/Loom/X), name + pitch, CoinGecko role, Solana use, X handles, optional feedback | same | yes |
| Prizes | $27,310 per track (USDC only for places 1–3: $3,000 / $2,000 / $1,250; rest is a CoinGecko API plan) | n/a | |
| Judging | usefulness, CoinGecko data at work, execution ("a judge can run it from the README"), Solana integration, design/demo. Track lens: "is the insight original and accurate, and would people share it?" | n/a | add: README must be runnable by a judge |
| Rules | built during hackathon; CoinGecko data must be core; Solana must be used; leaked keys or fabricated results disqualify | consistent | |

## 1. Network

The session's default allow-list was empty, so I created a personal environment `Jiguck` with these hosts: superteam.fun, api.kamino.finance, docs.kamino.finance, lite-api.jup.ag, api.jup.ag, dev.jup.ag, api.coingecko.com, pro-api.coingecko.com, docs.coingecko.com, api.geckoterminal.com, docs.onre.finance, api.mainnet-beta.solana.com. `raw.githubusercontent.com` also works.

Still blocked (docs only, not needed for the APIs): `kamino.com` (Kamino docs redirect there), `developers.jup.ag` (Jupiter docs redirect there). I could not read either vendor's current docs, so "Jupiter lite-api is still the supported endpoint" is **unverified**; it works today.

## 2. Source by source

### Kamino: works, no key
- `GET /v2/kamino-market`: 52 markets. `GET /kamino-market/{m}/reserves/metrics`: 299 reserves across all markets, 0 failures. **Requires a non-default User-Agent** (Python's default gets 403), so the app must send its own.
- 19 collateral tokens (maxLtv > 0) with ≥ $10M, i.e. your 18 plus USDC. Matches the snapshot.
- Caveat: `totalSupplyUsd` is total deposits in the reserve. For borrowable assets (SOL, USDG, PYUSD, USDC) it includes deposits that are lent out, so it is not "posted as collateral". For collateral-only reserves it is.
- Wallet endpoints exist and work: `GET /kamino-market/{m}/users/{wallet}/obligations` (raw obligation + `refreshedStats`, one call per market) and `GET /kvaults/users/{wallet}/positions`. `/kvaults/vaults` lists 201 vaults; `/kvaults/{vault}/metrics` gives TVL and APY. The kvault **positions response shape is not yet captured** (I hit public-RPC 429s while hunting for a holder).
- Obligations of one market can be enumerated with `getProgramAccounts` (2,676 on the ONyc market), which is useful for per-position attribution later.

### Jupiter: works, no key
- `lite-api.jup.ag/swap/v1/quote` and `/ultra/v1/order` both answer. Ultra adds a 10 bps platform fee; I use `swap/v1/quote` for loss.
- 17 tokens × 5 sizes × 2 samples at 2.5 s pacing: no 429s.
- Quotes swing: ONyc at $1M gave 44.8% and 82.6% in consecutive samples; 84–89% at $5M. Confirms the "sample repeatedly, show the range" requirement.

### CoinGecko (Analyst key): works
`/key`: 500 req/min, 500k credits/month. Verified endpoints: `/simple/token_price/solana`, `/onchain/networks/solana/tokens/multi/{addrs}` (price, reserve, 24h volume, `coingecko_coin_id`), `/onchain/networks/solana/tokens/{addr}/pools`, pool and token OHLCV (`/ohlcv/day`), `/coins/solana/contract/{addr}/market_chart`, `/coins/{id}/tickers?depth=true` (has `cost_to_move_down_usd`), `/onchain/pools/megafilter`.

**Data-quality findings (these are product features, not just bugs):**
- `simple/token_price` is badly wrong for **dSOL (+89.5%)** and **dfdvSOL (+76.1%)** against CoinGecko's own onchain price. Onchain price for dSOL is ~6% below Jupiter. Every reference price must be cross-checked and flagged.
- **aSOL has no CoinGecko record at all** (`/coins/solana/contract` and `/onchain/.../tokens` both 404). UNKNOWN, as you predicted.
- nOPAL: even a $1k quote lands ~21% below CoinGecko's price, and there is no route at $100k.
- Pool totals understate depth again: ONyc's CoinGecko pool reserve is $0.76M while Jupiter fills $100k at 0.1% loss.

### Solana RPC (public): works but rate-limited
`getAccountInfo`, `getMultipleAccounts`, `getProgramAccounts` and `simulateTransaction` all work; bursts hit **HTTP 429**. Production needs a keyed RPC. **Decision needed from you (see §5).**

### OnRe (ONyc): the issuer quote works on-chain

Program `onreuGhHHgVzMWSkj2oQDLDtvvGvoepBPkqyaubFcwe`. The docs omit the account list, so I took it from the public IDL (`onre-finance/onre-sol`, `target/idl/onreapp.json`).

`quote_swap_sell(token_in_amount: u64)` is read-only. Accounts: `offer` = PDA(`offer`, **USDG**, ONyc) (the reverse stable→ONyc offer), `prop_amm_pair_state` = PDA(`prop_amm_pair`, offer), `redemption_offer` = PDA(`redemption_offer`, ONyc, USDG), `state`, `redemption_vault_authority`, its USDG ATA, ONyc mint, USDG mint, USDG token program (Token-2022), `market_stats`. A simulated call returns 152 bytes of return data: offsets 96/104/112/120/128/136/144 = amount in, net after fee, fee, quote out (USDG 6dp), min out, NAV price (9dp), timestamp. No signature, no funds needed (any funded address works as fee payer with `sigVerify:false`).

Measured at about 00:06–00:20 UTC, NAV 1.1739, vault 4,122,047 USDG, pending redemption queue 0 ONyc, fee 20 bps (min 5 ONyc):

| ONyc sold | NAV value | USDG out | loss vs NAV |
|---|---|---|---|
| 10,000 | $11.7k | 11.7k | 0.2% |
| 250,000 | $293k | 291k | 0.9% |
| 500,000 | $587k | 564k | 4.0% |
| 750,000 | $880k | 782k | 11.1% |
| 1,000,000 | $1.17M | 886k | 24.5% |
| 1,200,000 | $1.41M | 825k | 41.4% |
| 1,500,000 | $1.76M | 341k | 80.6% |
| ≥1,800,000 | ≥$2.1M | 0 | 100% |
| ≥3,600,000 | ≥$4.2M | error `InsufficientBalance` (6095) | n/a |

**The output is non-monotonic**: proceeds peak at about $0.89M and then fall to zero. The binding limit is the pressure-adjusted wall in `min(wall, vault, TVL target)`, not the $4.1M vault. The wall depends on current epoch selling (this epoch had $633k sold, previous net $1.53M), so capacity changes through the day and must be sampled.

Queued path: `create_redemption_request` → `fulfill_redemption_request` by OnRe's worker. On-chain I can read pending `requested_redemptions` (0 now) and `executed_redemptions` (14.9 ONyc). **The docs state no delay, per-epoch cap or queue limit**, and say about 15% of capital is reserved for redemptions. So I can show the queue is empty and cite the docs, but I cannot quantify queued capacity.

Eligibility is **unclear**: the docs say app redemptions require KYC/AML-verified wallets, and say nothing either way about the program-native `open_swap_sell` (Titan route). I cannot tell from a quote whether an arbitrary liquidator could execute it. The UI must say "quote only; eligibility not verified".

### Other issuers (first pass, from search results + Hastra's public repo; weaker evidence than OnRe)
- **AUTO / PRIME (Hastra)**: AUTO burns into **wYLDS** at a Chainlink-verified price on-chain (no fee or queue stated; fails if the stored price is stale). wYLDS → USDC is a separate request ticket completed off-chain (third-party summary mentions a $2,000 minimum). CoinGecko shows wYLDS 24h volume $0, so there's no market to finish the exit. Classification: instant to an intermediate asset, then queued to cash. Mainnet program IDs not located yet (the README shows devnet only; mint authorities are PDAs).
- **syrupUSDC (Maple)**: queue-based withdrawals (docs/third-party say typically instant buffer, up to ~24h normally, 30 days maximum; instant-liquidity pools exist on Ethereum, not Solana). Source conflict on whether yield accrues while queued. Not machine-readable on Solana as far as I found.
- **nOPAL (Nest)**: "redeemable at any point" per Plume's press release; no Solana redeem mechanics found.
- **PST (Huma)**: third-party report says median redemption ~7h, max ~3 days, 15–20% liquid buffer, daily redemption frequency. Market already fills $5M at 0.4%.
- **LSTs (JitoSOL, JupSOL, hSOL, mSOL…)**: not examined yet. Market loss at $5M is ~5% for most; mSOL is the exception (47%).
- **cbBTC**: not examined; no on-chain issuer route that a third party can use (Coinbase redemption is account-based). I'll record it as "no machine-checkable issuer exit", which keeps its label UNKNOWN-or-market-based per your rules.

## 3. Market loss, all 18 tokens (Jupiter, token → USDC, vs a $1k quote of the same token)

| Token | On Kamino | $0.1M | $1M | $5M |
|---|---|---|---|---|
| ONyc | $154.1M | 0.1% | 45–83% | 84–89% |
| SOL | $150.4M | 0.0% | 0.4% | 1.5–1.6% |
| dSOL ⚠ | $114.8M | 0.0% | 0.0–0.2% | 2.0–2.2% |
| AUTO | $90.3M | 0.0% | 0.2% | 39.8% |
| PRIME | $82.1M | 0.0% | 0.1% | 0.3% |
| JitoSOL | $74.6M | 0.0% | 0.4% | 5.2% |
| USDG | $47.3M | 0.0% | 0.0% | 0.0% |
| dfdvSOL ⚠ | $41.5M | 0.1% | 0.2–0.3% | 2.2% |
| syrupUSDC | $41.1M | 0.0% | 0.0% | no route |
| PST | $31.3M | 0.0% | 0.0% | 0.4% |
| cbBTC | $31.2M | 0.0% | 0.7% | 23.3% |
| JupSOL | $27.9M | 0.1% | 0.5% | 5.2–5.3% |
| JLP | $27.8M | 0.1% | 0.4% | 0.6–0.7% |
| PYUSD | $25.9M | 0.0% | 0.0% | 0.0% |
| aSOL | $18.4M | not quoted: no CoinGecko record | | |
| nOPAL | $15.0M | no route | no route | no route (and $1k quote is ~21% below CG) |
| mSOL | $14.9M | 0.0% | 0.9% | 47.2% |
| hSOL | $10.1M | 0.1–0.2% | 0.6% | 5.3% |

⚠ These two rows are **invalid as sized**: I sized trades from CoinGecko's wrong simple price, so the "$1M/$5M" columns were really about $0.56M/$2.8M. They must be re-run with a cross-checked price. All other rows used prices within 2% of CoinGecko's onchain price (nOPAL 1.9%).

Reproduces your snapshot: ONyc, AUTO ~40%, mSOL ~47%, cbBTC ~23%. syrupUSDC now shows no route at $5M, with no 29% sample this time.

## 4. What this does to the headline

The idea survives, and gets sharper. It is not weakened the way "OnRe can buy $5M near reference" would have weakened it.

- OnRe's instant issuer exit is **much better than the market at $1M** (24.5% vs 45–83%) but **tops out near $0.9M of proceeds**, against a 25% stress amount of roughly **$21M** (the ONyc market's debt is $85.8M, and it is essentially all backed by ONyc: $154M ONyc plus ~$1.7M of PT-ONyc). So neither instant exit covers the stress amount. Only the queued redemption could, and its limits and timing are undocumented. By your rules that is **UNKNOWN or YELLOW**, never GREEN or RED. That is a defensible, non-alarmist headline: "instant exits cover about 5% of the stress amount; the rest depends on a queue whose limits aren't published."
- The strongest, most shareable insight is the **non-monotonic issuer curve** plus the **3-way split** (market / issuer instant / issuer queued) on real numbers.
- CoinGecko is central in a way that shows: reference price, price history, volume/depth, and (new) cross-source price validation catching its own bad dSOL/dfdvSOL prices.

## 5. Decisions I need from you

1. **ONyc label.** Queue limits are undocumented. Should a documented-but-unquantified queue count as "covers" (YELLOW), or stay UNKNOWN? I recommend UNKNOWN, with the docs link and the live queue size shown.
2. **RPC provider.** Public RPC returns 429 under light bursts. Please create a free keyed RPC (e.g. Helius or similar) and add the host plus key through the secure credential form. This costs nothing, but I won't pick a vendor for you.
3. **Docs hosts.** Allow `developers.jup.ag` and `kamino.com` if you want me to verify the current Jupiter and Kamino endpoints against their docs. The APIs work today without them.
4. **Demo wallet.** I can see real Kamino depositors on-chain (public data), but I won't publish a private individual's address as the demo without your OK. Options: a wallet you control, or a protocol treasury/known institution. Tell me which.
5. **Stablecoins and SOL in the overview.** SOL, USDG, PYUSD and USDC pass the $10M filter, but their deposits are mostly lent-out liquidity, not collateral. Keep them with a note, or show them in a separate "liquid reserves" group?

## 6. Not done yet / unverified

kvault positions response shape; Jupiter Lend data; LST unstake routes; cbBTC; mainnet Hastra program IDs; nOPAL/Maple on-chain exits; Titan execution eligibility for OnRe; vault-and-wall behaviour over a full day (needs the collector).
