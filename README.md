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

Every push to `main` runs the clock tests and publishes `dist/` to GitHub Pages. The [deployment history](https://github.com/BaDxKaRMa/5oclocksomew.here/actions/workflows/pages.yml) links to the current site.

## Verify the clock

```sh
node --test tests/clock.test.mjs
```

The site ships its artwork, fonts, and time-zone data locally. The schedule covers 418 IANA geographic zones. It uses bundled 2026f rules for 2026–2027, then falls back to the browser’s available time-zone rules outside that period. To regenerate the two-year snapshot from an updated IANA zoneinfo installation, run `python3 scripts/refresh-clock-rules.py --year 2026`. Use `--tzdir` to specify a zoneinfo directory if needed.
