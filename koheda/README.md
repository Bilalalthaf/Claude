# Koheda (කොහෙද?)

Find a product or service in Sri Lanka from a photo or a name, with price range, sellers and locations.

## Run it

1. Get a free key at https://aistudio.google.com/apikey
2. `cp .env.example .env` and paste the key after `GEMINI_API_KEY=`
3. `npm start`, then open http://localhost:3000

Needs Node 20.6 or newer. Nothing to install. `npm test` runs the tests against a fake Gemini server.

## How it works

- `gemini.js` identifies the photo, then asks Gemini to search Google for Sri Lankan offers. An offer is shown only if its website is among the pages Google Search returned.
- If Google Search is not available on the key, or finds nothing usable, it shows a price estimate labelled as an estimate, with links to Google Maps, ikman and Daraz.
- `server.js` keeps the key private, limits each visitor to 8 searches a minute and caches results for 30 minutes.
- `npm run preview` writes `dist/index.html`, which runs on sample data without a server.

Free limits and models change. If one is retired, edit `GEMINI_MODELS` in `.env`.
