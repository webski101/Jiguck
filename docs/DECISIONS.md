# Decisions

| # | Date | Decision | Why |
|---|---|---|---|
| 1 | 2026-12-08 | A queued redemption whose limits and delay are not published stays **UNKNOWN**. It never counts as "covers", so it cannot make a token YELLOW. The UI shows the docs link and the live on-chain queue size (ONyc: `requested_redemptions`) next to the label. | OnRe's docs give no delay, cap or queue limit, so the queued exit cannot be checked. Missing data is never GREEN or RED. |
| 4 | 2026-12-08 | Demo wallet is `4XvHhosuVKrufgY3edMppi1xdimuocn3UqUWvtMu15Wp`, a program-controlled (off-curve) address with a public Kamino position on the OnRe market (about $573k ONyc deposited, about $378k USDC borrowed when checked). The UI calls it "an example address with a public Kamino position". It does not claim the owner is a company or protocol, because that was not verified. | Judges need an address with real positions. Chosen over an individual's wallet. Position values change, so the page must read live data. |

## Open (waiting on owner)
2. Keyed RPC: Helius rejects header-injected keys (401), so dev uses the public RPC; owner sets `SOLANA_RPC_URL` in Vercel at deploy.
3. Allow `developers.jup.ag` and `kamino.com` for docs checks.
5. SOL / USDG / PYUSD / USDC: keep in overview with a note, or separate "liquid reserves" group.
