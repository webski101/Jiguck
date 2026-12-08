# Demo video

**Finished cut: [`docs/demo/jiguck-demo.mp4`](demo/jiguck-demo.mp4)** (2:40, 1080p, voiceover and captions). It is a scripted tour of the app's production build running on the real collected data of 8 Dec 2026: the spoken numbers were read from that snapshot, not typed in. The on-screen cursor, highlights and captions are overlays added for the recording; the app itself is unchanged. Re-record it on the final day if the data has changed shape, or record your own voice over the script below.

## Script (3 minutes or less)

Record the live site, https://jiguck.vercel.app, on a phone-sized window first and then desktop. Read the numbers off the screen on the day; do not read the ones below, they will have moved.

| Time | Show | Say |
|---|---|---|
| 0:00-0:15 | Overview hero | "People lend stablecoins on Kamino. Borrowers post other tokens as collateral. If loans go bad, that collateral has to be turned into cash. Jiguck shows how it can actually be sold." |
| 0:15-0:40 | Summary strip and the label guide | "Every token with $10M or more gets one of four labels. Green: an instant exit takes the stress amount at 5% loss or less. Yellow: up to 15%, or only a queue. Red: every exit was checked and none covers it. Unknown: something we need was missing, failed or out of date." |
| 0:40-1:00 | Point at the UNKNOWN share | "A lot is Unknown, on purpose. Some issuers publish no redemption limit, and for some tokens the price sources disagree. We say we cannot tell instead of guessing. Missing data is never green or red." |
| 1:00-1:50 | Open a token page (ONyc), then the chart | "Three exits, always separate: sell on the market through Jupiter, sell back to the issuer instantly, or queue a redemption. We never add them together. This chart is loss against sale size. Sales of $1M cost under 1%. At the $21M stress amount the market takes 96% loss. The issuer's own quote is read straight from its program on Solana." Hover the chart. |
| 1:50-2:10 | Scroll to price and pools | "CoinGecko is the reference layer: onchain prices, 90-day history, pools and volume. We use it to catch bad data. Its coin-level price for dSOL was 89% off its own onchain price, so that token shows Unknown." |
| 2:10-2:35 | My deposit page, example wallet | "Paste any address to see what backs the money it has in Kamino. This example is a borrower, so it shows the collateral posted. For a lender or vault depositor it shows what the market accepts. Read-only. Nothing is signed." |
| 2:35-2:50 | Changes page | "Every hour we re-check and keep a record. A label change is listed once it shows in two runs in a row, and there is an Atom feed for alerts." |
| 2:50-3:00 | Overview, banner | "Kamino only for now. More lenders coming. Built for the CoinGecko Long Tail hackathon. Thank you." |

Checks before recording:
- The data pill says it was collected recently, not stale.
- The wallet page loads (it takes about 3 seconds).
- Do not say "unsellable", "insolvent" or "unsafe".
- Do not claim coverage beyond Kamino.
