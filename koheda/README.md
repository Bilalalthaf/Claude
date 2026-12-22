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

- `stores.js` lists 143 shops (ikman makes 144 sites) and searches each one's public product search, 40 at a time, one request per shop. Small shops with everything on one page (`all`) are read once in 6 hours. The page takes its site count from this list. To add a Shopify or WooCommerce shop, add one line.
- Each result shows the shop's own picture, loaded straight from the shop. If a picture is missing or will not load, a plain placeholder shows instead.
- `gemini.js` turns the photo or words into search keywords, reads current ikman.lk ads with Gemini's URL context tool, and removes accessories and lookalikes from the results.
- If Gemini is busy or over its free limit, typed searches still work across the shops. If no site has a match, a price estimate is shown and labelled as one.
- Not included because they refuse or forbid automated search: Daraz (linked instead), Damro, Wasi, Celltronics, Doctor Mobile, Genius Mobile, Onlinekade, Arpico Furniture, LifeMobile, Takas, RedTech, Dinapala, Bamagate, Babycare, HS Holdings, Lans, MyItem, TechPal, Union Chemists, Tech Zone, Supplement Vault, ORION XO, Katha, Kiddoz, Kids Market, Direct Dealz, Shantha Motors, Orion Beauty. Bijoux, WiFiCamera, PC.LK and Bookshop.lk do not publish prices in their search. Of the food sites checked, Helamart, ITCMega, Delmart, Ceylon Crunch, Lassana, Premium Fresh, Fresh Fish, Quickee, Dilmah, Mabroc, Treats N Stuff, Nuts & Co, Milky Fresh, Damn Fine Coffee and Kavum Kokis are left out: they load only with scripts, show no rupee prices, or refuse automated search. ikman's robots rules also limit search pages for unnamed bots, so ask ikman, and ideally the shops, before promoting the site.
- `catalog.js` keeps a small copy of each Shopify shop's public product list, refreshed every 6 hours at about one request a second, because Shopify limits how often one server may search. Shops too large to keep whole are also searched live.
- Results stream to the page as each shop answers, then the full list is sorted by price.
- When a brand or model is named, only listings that name it are shown (`fits` in `stores.js`).
- When nothing matches, `sells.js` picks 20 websites likely to sell the item, by what each shop sells. Daraz, Kapruka, Keells and Cargills Online are only linked.
- `phones.js` holds the phone numbers shops publish on their own websites. ikman sellers' numbers are not collected; the ad link shows them.
- `server.js` keeps the key private, limits each visitor to 8 searches a minute and caches results for 30 minutes.
- `npm run preview` writes `dist/index.html`, which runs on sample data without a server.

Free limits and models change. If one is retired, edit `GEMINI_MODELS` in `.env`.
