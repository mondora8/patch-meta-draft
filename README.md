# Patch-meta draft

A fantasy esports strategy game. Draft a team under one salary cap, read the patch notes, and make one sealed move a week against your rival. This is the solo version: one player against seven computer managers over ten weeks. Every team and player is fictional, and coins cannot be bought or cashed out.

Play it: https://patch-meta-draft.vercel.app

## Play it locally

```bash
python3 -m http.server 8000 --directory game
```

Then open http://localhost:8000. There is no build step. Pushing to `main` updates the live site (`vercel.json`).

## What is here

| Path | What it is |
| --- | --- |
| `game/engine.js` | All the rules: season feed, scoring, prices, computer managers, saves |
| `game/app.js`, `game/index.html` | Screens and styling |
| `patch_meta_sim.py` | Python reference for the season feed, and the bot simulator used to tune the economy |
| `patch-meta-economy-balance.xlsx` | Parameters, price list and live calculators |
| `test_engine.js` | Plays full seasons and checks the rules every week |
| `test_parity.py` | Checks that the JavaScript feed and scoring match Python |
| `test_ui.js` | Plays a season through the real page (needs Playwright) |
| `test_save.js` | Moves a season between two devices with a save code (needs Playwright) |

## Tests

```bash
node test_engine.js 300
python3 test_parity.py
node test_ui.js 390 light /tmp
node test_save.js
```

Put `SITE=https://patch-meta-draft.vercel.app/` in front of the last two to test the live site.

## Known limits

- The season is computed in the browser, so a determined player can look ahead. Online leagues need a server.
- Balance was tuned with computer managers only.
