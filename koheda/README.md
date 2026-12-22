# Koheda (කොහෙද?)

Find a product or service in Sri Lanka from a photo or a name, with price range, sellers and locations.

## Run it

1. Get a free key at https://aistudio.google.com/apikey
2. `cp .env.example .env` and paste the key after `GEMINI_API_KEY=`
3. `npm start`, then open http://localhost:3000

Needs Node 20.6 or newer. Nothing to install. `npm test` runs the tests against a fake Gemini server.

## Put it online with Render

`render.yaml` in the repository root sets everything up. In Render choose New, Blueprint, pick this repository and the branch, and paste the Gemini key when asked.

## How it works

- `gemini.js` turns the photo or words into search keywords, then looks for offers in this order:
  1. Google Search through Gemini. Google refuses this on free keys, so it normally applies only with billing turned on. An offer is shown only if its website is among the pages Google returned.
  2. Current ikman.lk ads, read by Gemini's URL context tool. This works on a free key. Check ikman's terms before running the site publicly.
- If neither gives a usable price, it shows a price estimate labelled as an estimate, with links to Google Maps, ikman and Daraz.
- `server.js` keeps the key private, limits each visitor to 8 searches a minute and caches results for 30 minutes.
- `npm run preview` writes `dist/index.html`, which runs on sample data without a server.

Free limits and models change. If one is retired, edit `GEMINI_MODELS` in `.env`.
