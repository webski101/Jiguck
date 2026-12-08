# Decisions

| # | Date | Decision | Why |
|---|---|---|---|
| 1 | 2026-12-08 | A queued redemption whose limits and delay are not published stays **UNKNOWN**. It never counts as "covers", so it cannot make a token YELLOW. The UI shows the docs link and the live on-chain queue size (ONyc: `requested_redemptions`) next to the label. | OnRe's docs give no delay, cap or queue limit, so the queued exit cannot be checked. Missing data is never GREEN or RED. |
| 4 | 2026-12-08 | Demo wallet is `4XvHhosuVKrufgY3edMppi1xdimuocn3UqUWvtMu15Wp`, a program-controlled (off-curve) address with a public Kamino position on the OnRe market (about $573k ONyc deposited, about $378k USDC borrowed when checked). The UI calls it "an example address with a public Kamino position". It does not claim the owner is a company or protocol, because that was not verified. | Judges need an address with real positions. Chosen over an individual's wallet. Position values change, so the page must read live data. |
| 5 | 2026-12-08 | The overview's main list shows collateral tokens only. SOL, USDG, PYUSD and USDC go in a separate "Liquid reserves" section below it, with a note that these deposits are mostly lent-out liquidity, not collateral. | Their deposits are mostly lent out, so listing them next to ONyc would overstate collateral risk. |
| 6 | 2026-12-08 | In a market with several collateral types the debt is still **not** assigned to a token. Instead the label uses a **worst-case bound**: the most debt the token could back there, which is the smaller of the market's debt and the token's own collateral value (a loan cannot exceed its collateral; max LTV is not used because elevated LTV groups go above it). GREEN or YELLOW at the bound are shown with "covered even if this token backed the most debt it could possibly back". Failing at the bound is **UNKNOWN, never RED**, because the real debt may be much smaller. Coverage stays marked "not attributable". | Position-based attribution is not feasible on free tiers: the SOL/BTC market has 101,492 obligations and $310M of debt, and all seven LSTs and cbBTC sit in it with 1-16% shares each. Option 1 (leave UNKNOWN) would have labelled half the overview "not enough data". |

## Open (waiting on owner)
2. Keyed RPC: Helius rejects header-injected keys (401), so dev uses the public RPC; owner sets `SOLANA_RPC_URL` in Vercel at deploy.
3. Allow `developers.jup.ag` and `kamino.com` for docs checks.

## Wallet view (8 Dec)

- The demo address `4XvHhosuVKrufgY3edMppi1xdimuocn3UqUWvtMu15Wp` is a **borrower**, not a lender: about $573k of ONyc posted as collateral, about $378k of USDC borrowed, 66% loan to value against a 75% limit. The page therefore shows "Collateral you posted" for it. Lenders and vault depositors see "What backs your deposit" instead (tested with a USDG vault holder and an OnRe Market USDC lender).
- Wallet reads are the one live call a visitor causes. They go to Kamino's public API only (never Jupiter), take about 3 seconds (one request per market, 8 at a time), are cached for a minute per address, and any failure is shown on screen.
- Vault value = shares x Kamino's share price. Where a vault lends comes from Kamino's own allocations endpoint. Collateral lists show what a market accepts, not a split of its debt.
- Positions under $1 are counted and left out, and the page says how many.

## UNKNOWN review (8 Dec)

Checked why ten tokens ($602M of $773M) are UNKNOWN, using the live snapshot.

- **Price disagreements (dSOL, dfdvSOL, nOPAL; aSOL has no CoinGecko onchain price).** These are real disagreements between sources, not a mapping bug. For dSOL, CoinGecko's coin-level price is 128.9, its onchain price 68.05 and the Jupiter quote 72.43. The dSOL pools hold about $0.4M to $0.6M with zero 24h volume, so the onchain price may be stale. I could not settle which is right: Sanctum's API (the natural third reference for liquid staking tokens) is blocked from this sandbox, and the app has no way to read stake-pool rates yet. Decision: they stay UNKNOWN. A conflicting price is never resolved by picking the convenient one.
- **Issuer exits that cannot be measured (ONyc queue, AUTO, PRIME, syrupUSDC).** The issuers describe redemptions that are request-based or completed off-chain, with no published limit or delay. Their label is UNKNOWN by design, not by lack of effort. ONyc's instant exit is measured and does not cover the stress amount; its queued exit is unquantified.
- **cbBTC, MSOL.** MSOL's instant-unstake pool is now read from the chain (derived address from the program source, one balance read, no fee curve). On 8 Dec it held about 105 SOL, about $6k, against a $3.6M stress amount, so the instant exit cannot take it. MSOL stays UNKNOWN because its delayed-unstake exit is not machine-checkable. cbBTC redemption is custodial.

Consequence: most of the UNKNOWN value is UNKNOWN for reasons that more work will not remove. The product says so on screen rather than guessing.

## History and alerts (8 Dec)

- History is one compact record per hourly run in `data/history.json` on the data branch (30 days, about 0.5 MB at most). No backfill: past labels cannot be reconstructed honestly, so the page says history starts at the first run that wrote it.
- A label change counts only after two runs in a row show the new label, to stop one noisy Jupiter quote from raising an alert. Cost: an alert arrives about an hour after the first sign.
- Changes involving UNKNOWN are "data changes", worded as what the data shows. They are never called better or worse, and never use "unsafe".
- Alerts are an Atom feed (no accounts, no cost, nothing to sign) plus an optional webhook the owner enables with a secret. The app itself stores nothing about visitors.
- A history failure in the workflow must never block the snapshot, so the step is allowed to fail.
