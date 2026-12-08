# Day-1 data-source probes (8 Dec 2026)

Throwaway scripts used to test every source. They read/write files in the
current directory (run them from a scratch folder). Nothing here signs or sends
a transaction; `onre_quote_sell.js` only calls `simulateTransaction`.

- `kamino_all.py` – all markets → reserves → collateral tokens ≥ $10M
- `cg_sweep.py` – CoinGecko onchain multi-token sweep (needs `COINGECKO_API_KEY` / proxy-injected key)
- `market_all.py` – Jupiter `swap/v1/quote` size ladder, 2 samples, 2.5 s pacing
- `onre_quote_sell.js` – OnRe `quote_swap_sell` via simulation + RedemptionOffer / PropAmmPair state
- `find_obl.py` – list Kamino obligations of one market via `getProgramAccounts`

Raw outputs: `data/probe-2026-12-08/`.
