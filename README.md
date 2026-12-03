# It’s Five O’Clock Somewhere

**5oclocksomew.here**

A buildless website that counts down to the next place in the world to reach 5 PM. At 5:00, the postcard opens automatically onto a seaside bar while the page is visible. Waves roll in and gulls call as a can cracks open and a pint fills. The round is open for the full minute. At 5:01, the glass tips, the surf fades, and the next countdown appears. If you close the scene, **Join the pour** reopens it during that minute.

## Run locally

From this folder, run:

```sh
npm run prepare:offline
python3 -m http.server 5170 --bind 127.0.0.1 --directory dist
```

Open [the local site](http://127.0.0.1:5170/). Sound is on by default. Click the postcard or **Preview the pour** to hear the beach, can crack, pour, and last sip in about 13 seconds. If your browser blocks automatic audio, tap the beach to start listening. The site remembers your sound preference. Reduced-motion mode uses a short dissolve. Close the scene with the × button or Escape. Tap a destination to see which places reach 5 PM together. **Next on tap** shows times in your own time zone and labels arrivals after local midnight.

## Install and use offline

Open **How it works** for the install option or use your browser’s install menu. On iPhone or iPad, choose **Add to Home Screen** from Safari’s Share menu and turn on **Open as Web App** if shown.

After **Ready to use offline** appears in **How it works**, the clock, schedule, postcard and live or preview pours can work without a connection. Offline mode uses the device clock, the bundled time-zone rules, and the lighter audio recordings. Live rounds open automatically while the app is visible. When an update is ready, close all Five O’Clock tabs and windows before reopening the app.

The clock can also run directly from the static files. `npm run prepare:offline` uses Node.js 24 or later to fingerprint the offline assets. Run it again after editing those files to test a new offline release locally.

## Deployment

Every push to `main` runs the clock tests, generates the offline release and opens the site in Chromium and WebKit. The browser checks cover previews, slow and failed audio, automatic live rounds, keyboard focus, local-time labels, short phone layouts, offline launch and cache upgrades. Passing builds publish `dist/` to [5oclocksomew.here](https://5oclocksomew.here/). [Deployment history](https://github.com/BaDxKaRMa/5oclocksomew.here/actions/workflows/pages.yml)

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
