# It’s Five O’Clock Somewhere

**5oclocksomew.here**

A buildless website that counts down to the next place in the world to reach 5 PM. At 5:00, the postcard opens onto a seaside bar. Waves roll in and gulls call as a can cracks open and a pint fills. The city stays on screen for the full minute. At 5:01, the glass tips, the surf fades, and the next countdown appears. Opening the page midway through the minute joins the current round.

## Run locally

From this folder, run:

```sh
python3 -m http.server 5170 --bind 127.0.0.1 --directory dist
```

Open [the local site](http://127.0.0.1:5170/). Sound is on by default. Click the postcard or **Preview the pour** to hear the beach, can crack, pour, and last sip in about 13 seconds. If your browser pauses audio on a first visit during a live round, tap the beach to start listening. Either sound button mutes the site and remembers your choice for future visits. Reduced-motion mode uses a short dissolve. Close the scene with the × button or Escape. During a live round, **Join the pour** returns to the bar. Tap a destination on the clock page to see which places reach 5 PM together.

## Deployment

Every push to `main` runs the clock tests and opens the site in Chromium and WebKit. The browser checks cover the preview, sound, a failed recording, local-time labels, and the transition through 5:01. Passing builds publish `dist/` to [5oclocksomew.here](https://5oclocksomew.here/). [Deployment history](https://github.com/BaDxKaRMa/5oclocksomew.here/actions/workflows/pages.yml)

After each deployment and daily at 12:23 UTC, the live-site check verifies HTTPS, the apex and www redirects, JavaScript response types, and the contents of every published file. Every Monday at 12:17 UTC, the timezone check flags a new IANA release or fewer than 90 days of bundled coverage for review. Each check can also run manually from its Actions page. GitHub automatically disables scheduled workflows after 60 days without repository activity. [Live-site checks](https://github.com/BaDxKaRMa/5oclocksomew.here/actions/workflows/site-health.yml) · [Timezone checks](https://github.com/BaDxKaRMa/5oclocksomew.here/actions/workflows/time-zone-data.yml) · [GitHub schedule behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

## Verify the clock

```sh
node --test tests/clock.test.mjs
```

To run the browser checks locally, use Node.js 24 or later and Python 3. Playwright starts a loopback web server for the checks.

```sh
npm ci
npx playwright install chromium webkit
npm run test:browser
```

The site ships its artwork, fonts, and time-zone data locally. The schedule covers 418 IANA geographic zones. The clock and visitor-time labels share bundled 2026f rules for 2026–2027 and use the browser’s rules outside that period. To regenerate the two-year snapshot from an updated IANA zoneinfo installation, run `python3 scripts/refresh-clock-rules.py --year 2026`. To extend coverage through 2028 while retaining the 2026 regression cases, add `--years 3`. Use `--tzdir` to select a zoneinfo directory.
