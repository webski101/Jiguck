# Decisions

| # | Date | Decision | Why |
|---|---|---|---|
| 1 | 2026-12-08 | A queued redemption whose limits and delay are not published stays **UNKNOWN**. It never counts as "covers", so it cannot make a token YELLOW. The UI shows the docs link and the live on-chain queue size (ONyc: `requested_redemptions`) next to the label. | OnRe's docs give no delay, cap or queue limit, so the queued exit cannot be checked. Missing data is never GREEN or RED. |

## Open (waiting on owner)
2. Keyed RPC provider (public RPC returns 429).
3. Allow `developers.jup.ag` and `kamino.com` for docs checks.
4. Demo wallet address.
5. SOL / USDG / PYUSD / USDC: keep in overview with a note, or separate "liquid reserves" group.
