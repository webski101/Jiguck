# Proof Rush

**Pics or it didn't happen.**

A WarioWare-style rush of 4-second microgames themed on [poidh](https://poidh.xyz), the onchain bounty app on Base where people post bounties, others submit photo proof as claims, contributors vote, and the winning claim gets paid. Some rounds use your phone camera. When you run out of claim tickets you get a shareable **proof card** PNG styled like a poidh claim, with your score and the photos you took during the run.

**Built for poidh bounty #1584: <https://poidh.xyz/base/bounty/1584>**

![Open Graph image](og.png)

## How to play

- Tap **PLAY** (Classic) or **DAILY RUN** (same round order for everyone today, seeded from the UTC date).
- Each round flashes a prompt for 1 second, then you get a 4-second microgame. The fuse at the bottom shows the time left.
- Win and the claim is **ACCEPTED**. Lose and it's **REJECTED**, and you tear one of your 4 **claim tickets**.
- Every 8th round is a boss round (8 seconds). After every 8 rounds the speed goes up by 0.1: shorter timers, faster movement and a faster beat.
- At 0 tickets: **IT DIDN'T HAPPEN**. Then you get your proof card to share or download. Retry is one tap.
- Best score per mode is saved on your device (Daily Run best is per day).

Works with touch only on phones. On desktop, use the mouse. Keyboard extras: `Space`/`Enter` to tap or mash, `↑` to kickflip, `1`–`4` to pick a fake, `1`–`3` to pop boss bubbles, `←`/`→` for the escrow chest, `M` to mute, `P`/`Esc` to pause, `R` to retry on the game-over screen.

## Microgames

| # | Prompt | What you do |
|---|---|---|
| 1 | SNAP THE PROOF! | A skater, cat or UFO zips across a viewfinder. Tap the shutter while it's inside the centre frame. Outside means blurry, and the claim is rejected. A sharp shot goes on your proof card. |
| 2 | LAND THE KICKFLIP! | A skater rolls toward a ramp. Swipe up while on the lip. A nod to poidh's world-record kickflip bounty. |
| 3 | SPOT THE FAKE! | Four cartoon claim thumbnails. One has an obvious edit tell: an extra finger, warped text or a floating shadow. Tap it. |
| 4 | FUND THE ESCROW! | Drag the escrow chest left and right. Catch 5 falling ETH coins and dodge the red gas spikes. |
| 5 | WIN THE VOTE! | An open-bounty vote bar. Mash taps to push YES past 50% while NO votes push back in surges. |
| 6 | BEAT THE DEADLINE! | A clock races from 11:55 to 11:59. Drag your claim card into the SUBMIT slot before it closes. The slot moves at higher speeds. |
| 7 | SHOW ME RED! *(camera)* | Fill the centre box with the target colour (red, blue, green or yellow, picked at random) and hold it for 300 ms. |
| 8 | LIGHTS ON! *(camera)* | Point the camera at something bright and hold it for 300 ms. |
| Boss | THE OPEN BOUNTY | Three contributor avatars try to vote your claim down. Tap each one's NO bubble before it fills up and becomes a vote. It speeds up. Two NO votes and you lose. |

Rounds come in a shuffled order with no repeats until the whole pool has been used.

## Camera and privacy

- The camera is **never** requested on load. The first camera round shows an **Enable camera** button, and only that tap calls `getUserMedia({ video: { facingMode: 'environment' } })`. You can also choose **Skip camera rounds**.
- Every frame, the centre box is drawn onto a 64×64 offscreen canvas and the pixels are averaged and converted to HSV. Colour rounds need the right hue, saturation > 0.35 and value > 0.25. The bright round needs average V > 0.7, and also average luminance > 0.55 so a saturated blue wall doesn't count. You have to hold the match for 300 ms.
- When you win, a 256×256 JPEG of the frame is kept **in memory** for your proof card. **Nothing is uploaded.** The card is only shared if you press Share or Download.
- The camera tracks are stopped after every camera round, and when the page is hidden or closed.
- If the camera is denied or unavailable, a non-camera microgame takes the round's place and you don't lose a ticket. Devices with no camera (most desktops) never see camera rounds.
- Camera rounds get 5 seconds instead of 4 (you have to physically point at something), and the timer waits while the camera starts.

## Run locally

```sh
npx serve .
```

Then open the printed URL. Camera rounds need a secure context: `localhost` works, a LAN IP over plain HTTP does not. With `serve`, `/api/bounties` doesn't exist, so the ticker shows the sample list.

To run the bounties function locally as well (Node 18+, no dependencies):

```sh
node scripts/dev.mjs 3000
```

No build step, no framework, no npm runtime dependencies. Plain HTML/CSS and JS ES modules.

## Deploy (Vercel)

Import the repo into Vercel (or run `vercel`). It's a static site plus one serverless function in `api/`. `vercel.json` sets `"framework": null`, so no build runs.

The Open Graph tags in `index.html` point to `https://proof-rush.vercel.app/og.png`. If you deploy to another domain, update `og:url`, `og:image` and `twitter:image` to match. They must be absolute URLs.

To regenerate `og.png` (1200×630), drawn with the game's own art code:

```sh
node scripts/dev.mjs 3000 &
node scripts/make-og.cjs http://localhost:3000   # needs Playwright installed
```

## Live bounties: which API this uses

The title screen ticker shows real open poidh bounties (title and ETH amount), served by `api/bounties.js`. The endpoint was taken from the source, not guessed:

- [`picsoritdidnthappen/poidh-app`](https://github.com/picsoritdidnthappen/poidh-app): `src/trpc/routers/bounties.ts` defines the public tRPC procedure `bounties.fetchAll` with input `{ status: 'open' | 'progress' | 'past', sortType: 'value' | 'date', limit (1-100), cursor? }`, returning `{ items, nextCursor }`. Items are `Bounties` rows: `id`, `chainId`, `title`, `amount` (wei, as a string), …
- [`backmeupplz/poidh`](https://github.com/backmeupplz/poidh): a lean frontend that reads poidh.xyz's API. `public/lib.js` calls `GET /api/trpc/<procedure>?batch=1&input={"0":{"json":<input>}}` and reads `[0].result.data.json`. `public/app.js` and `server.ts` use `q('bounties.fetchAll', { status: 'open', sortType: 'value', limit: 12 })` for the home page, and build bounty links as `/<base|arbitrum|mainnet>/bounty/<id>` (chain IDs 8453, 42161 and 1).

So the function calls:

```
GET https://poidh.xyz/api/trpc/bounties.fetchAll?batch=1&input={"0":{"json":{"status":"open","sortType":"value","limit":20}}}
```

It trims each item to `{ title, amountEth, url }` and responds with `cache-control: public, s-maxage=600, stale-while-revalidate=3600` (cached for 10 minutes at the edge). poidh.xyz sends no CORS headers, which is why this goes through a function instead of the browser.

If anything fails (poidh is down, the response shape changes, timeout, running without the function), the function returns an empty list, and the client falls back to a hard-coded list of 10 sample bounties labelled **SAMPLE** instead of **LIVE**. The game never depends on the API.

## Project layout

```
index.html            DOM menus, meta/OG tags
style.css             layout, safe areas, ticker, buttons
src/main.js           state machine + main loop, HUD, prompt/splash, game over, sharing
src/engine.js         virtual canvas, pointer/keyboard input, seeded RNG, juice (shake, hit-stop, particles), drawing helpers
src/audio.js          WebAudio synth: blips, shutter, jingles, buzz, beat with rising tempo, mute
src/art.js            all character art (skater, cat, UFO, avatars, coins, chest, logo) drawn with canvas paths
src/camera.js         getUserMedia, on-device colour sampling, capture, cleanup
src/camround.js       shared logic for the two camera microgames
src/proofcard.js      1080×1350 proof card renderer
src/bounties.js       ticker data + fallback list
src/microgames/*.js   one file per microgame, same interface
api/bounties.js       Vercel function (poidh proxy)
scripts/              dev server, OG image source + generator (not deployed)
```

Each microgame exports `{ id, name, prompt, init(ctx, speed, opts), update(dt, input), draw(ctx), result() }`, where `result()` returns `'win' | 'lose' | null`. Optional: `onTimeout()`, `base` (seconds), `camera`, `locked`, `photo`.

## Assets

None from third parties. All art is drawn in code (canvas paths and inline SVG), all sound is generated with WebAudio, and all fonts are system fonts. No CDNs, no external requests except `/api/bounties`. The logo is an original drawing, not poidh's logo.

## License

[MIT](LICENSE)

---

Built for poidh bounty #1584: <https://poidh.xyz/base/bounty/1584>
