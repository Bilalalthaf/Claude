import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { matches, parse, picture, plain, STORES } from '../stores.js';

let fake, server, base, plan, calls, shop;
const listen = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const answer = (json, urlOk) => [200, { candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(json) + '\n```' }] },
  urlContextMetadata: urlOk ? { urlMetadata: [{ urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS' }] } : undefined }] }];
const real = globalThis.fetch;
const post = body => real(base + '/api/search', { method: 'POST', body: JSON.stringify(body) });
const step = b => b.tools ? 'ads' : /found \(false/.test(JSON.stringify(b)) ? 'understand' : /Return drop/.test(JSON.stringify(b)) ? 'refine' : 'estimate';
const quota = [429, { error: { message: 'quota' } }];
const item = { found: true, query: 'ceiling fan', keywords: ['fan', 'ceiling fan'] };
const ad = { title: 'Fan 56', price: 'Rs 9,000', location: 'Kandy', url: 'https://ikman.lk/en/ad/fan-56' };
const shopify = (...p) => JSON.stringify({ resources: { results: { products: p } } });

before(async () => {
  fake = http.createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c;
    const body = JSON.parse(b); calls.push(step(body));
    const [s, j] = plan(body, req.url); res.writeHead(s); res.end(JSON.stringify(j));
  });
  process.env.GEMINI_BASE = await listen(fake);
  process.env.GEMINI_API_KEY = 'test'; process.env.GEMINI_MODELS = 'one,two'; process.env.TRUST_PROXY = '0';
  // Shops never leave this machine during tests.
  globalThis.fetch = (u, o) => String(u).startsWith('http://127.') ? real(u, o) :
    Promise.resolve(shop(new URL(u)) ?? new Response('', { status: 503 }));
  ({ server } = await import('../server.js')); base = await listen(server);
});
after(() => { globalThis.fetch = real; fake.close(); server.close(); });

const adPage = u => u.host === 'ikman.lk' ? new Response('<meta property="og:image" content="https://i.ikman-st.com/a.jpg"/>') : null;
const laptop = (...p) => u => u.host === 'laptop.lk' ? new Response(shopify(...p)) : null;
const fan = { title: 'Box Fan', price: '5000.00', price_min: '5000.00', price_max: '6000.00', image: 'https://cdn.shopify.com/a.jpg?v=1', url: '/products/box-fan?_pos=1' };

test('every site is different, and the page states the right number', async () => {
  const n = STORES.length + 1;
  assert.equal(new Set([...STORES.map(s => s.host.replace(/^www\./, '')), 'ikman.lk']).size, n);
  for (const h of ['betabuystore.lk', 'www.cookiemonster.lk']) assert.ok(STORES.some(s => s.host === h));
  const html = await (await real(base + '/')).text();
  assert.match(html, new RegExp(`searches ${n} Sri Lankan sites`)); assert.ok(!html.includes('{{'));
});

test('photo: shops and ads are combined, accessories dropped, every site reported', async () => {
  calls = []; const shops = laptop(fan, { ...fan, title: 'Fan cover', url: '/products/cover' }); shop = u => shops(u) || adPage(u);
  plan = b => ({ understand: () => answer(item), ads: () => answer({ offers: [ad, ad, { ...ad, title: 'Fan B', url: 'javascript:alert(1)' }, { ...ad, title: 'Fan C', price: 9500, url: '/en/ad/fan-c?x=1', seller: 'not stated' }] }, true),
    refine: () => answer({ name: 'Fan', kind: 'product', about: 'x', drop: [2] }) })[step(b)]();
  const d = await (await post({ image: 'data:image/jpeg;base64,AAAA', area: 'Kandy' })).json();
  assert.equal(d.mode, 'live');
  assert.deepEqual(d.offers.map(o => o.title), ['Box Fan', 'Fan 56', 'Fan B', 'Fan C']);
  assert.equal(d.offers[3].url, 'https://ikman.lk/en/ad/fan-c'); assert.equal(d.offers[3].seller, ''); // cheapest first, "Fan cover" dropped
  assert.equal(d.offers[0].image, 'https://cdn.shopify.com/a.jpg?v=1&width=240'); assert.equal(d.offers[1].image, 'https://i.ikman-st.com/a.jpg'); assert.equal(d.offers[2].image, '');
  assert.equal(d.offers[0].home, 'https://laptop.lk');
  assert.equal(d.offers[2].url, 'https://ikman.lk/en/ads/kandy?query=fan');
  assert.equal(d.offers[0].url, 'https://laptop.lk/products/box-fan'); assert.equal(d.offers[0].max, 6000);
  assert.equal(d.sites.length, STORES.length + 1); assert.equal(d.sites.find(s => s.site === 'laptop.lk').found, 1);
  assert.equal(d.sites.find(s => s.site === 'dialcom.lk').ok, false);
});
test('Gemini over its limit: typed search still returns shop results', async () => {
  shop = laptop(fan); plan = () => quota;
  const d = await (await post({ q: 'fan' })).json();
  assert.equal(d.mode, 'live'); assert.equal(d.offers.length, 1);
});
test('nothing found: labelled estimate, no offers', async () => {
  shop = () => null;
  plan = (b, u) => u.includes('/one:') ? [404, { error: { message: 'gone' } }] : ({ understand: () => answer(item), ads: () => answer({ offers: [] }, true),
    estimate: () => answer({ name: 'Kettle', kind: 'product', priceMin: 3000, priceMax: 9000, places: [{ area: 'Pettah', why: 'x' }] }) })[step(b)]();
  const d = await (await post({ q: 'kettle' })).json();
  assert.equal(d.mode, 'estimate'); assert.deepEqual(d.offers, []); assert.equal(d.range.max, 9000); assert.equal(d.sites.length, STORES.length + 1);
});
test('bad input is refused, then the rate limit applies', async () => {
  assert.equal((await post({ q: '' })).status, 400);
  assert.equal((await post({ image: 'data:text/html;base64,AAAA' })).status, 400);
  let s; for (let i = 0; i < 6; i++) s = (await post({ q: '' })).status;
  assert.equal(s, 429);
});
test('parsing: WooCommerce prices, HTML cards, unsafe links, matching', () => {
  const woo = STORES.find(s => s.host === 'dialcom.lk'), singer = STORES.find(s => s.name === 'Singer');
  const p = { name: 'A &amp; B &#8211; Fan', permalink: 'https://dialcom.lk/p/a/', images: [{ thumbnail: 'https://dialcom.lk/t.jpg' }], prices: { price: '1890000', currency_code: 'LKR', currency_minor_unit: 2 } };
  assert.deepEqual(parse(woo, JSON.stringify([p, { ...p, permalink: 'https://evil.example/a' }, { ...p, prices: { ...p.prices, currency_code: 'USD' } }])),
    [{ title: 'A & B – Fan', min: 18900, max: 18900, url: 'https://dialcom.lk/p/a/', image: 'https://dialcom.lk/t.jpg' }]);
  const card = (n, price) => `<img class="card-img-top" src="/${n}.webp"><h5 class="card-title product__name mb-1"><a href="https://www.singersl.com/product/${n}"> ${n} </a></h5><span class="price" style="x"> ${price}<br>`;
  assert.deepEqual(parse(singer, '<p>' + card('no-price', 'Call us') + card('fan', 'Rs 7,409')).map(o => [o.title, o.min, o.image]), [['fan', 7409, 'https://www.singersl.com/fan.webp']]);
  assert.ok(matches('Philips Rice-Cookers 1.8L', 'rice cooker')); assert.ok(!matches('ODI Fan Jersey', 'ceiling fan'));
  assert.equal(plain('<b>x</b>&#99999999;'), 'x');
});
test('parsing: BetaBuy, Cookie Monster, sale prices on WooCommerce pages, pictures', () => {
  const by = n => STORES.find(s => s.name === n);
  const beta = [{ id: 7, name: 'Hook & Holder', price: 350, left: 2, image: '/img/a.jpg' }, { id: 8, name: 'Gone', price: 90, left: 0 }];
  assert.deepEqual(parse(by('BetaBuy Store'), JSON.stringify({ products: beta })),
    [{ title: 'Hook & Holder', min: 350, max: 350, url: 'https://betabuystore.lk/p/7-hook-holder', image: 'https://betabuystore.lk/img/a.jpg' }]);
  const menu = [{ key: 'g80', name: 'Nutella Cookie', cat: 'cookies', image: '/img/c.jpg', variants: [{ price: 500 }, { price: 900 }] }, { key: 'g1', name: 'No price', cat: 'cookies' }];
  assert.deepEqual(parse(by('Cookie Monster'), JSON.stringify({ menu })),
    [{ title: 'Nutella Cookie', min: 500, max: 900, url: 'https://www.cookiemonster.lk/cookies-sri-lanka#g80', image: 'https://www.cookiemonster.lk/img/c.jpg' }]);
  const amount = n => `<span class="woocommerce-Price-currencySymbol">Rs</span>${n}</bdi>`;
  const page = `<li class="product type-product"><a href="https://techzone.lk/product/m/"><h2 class="woocommerce-loop-product__title">Mouse</h2><img width="3" src="/m.png"></a><span class="price"><del>${amount('17,500')}</del><ins>${amount('11,500.00')}</ins></span></li>`;
  assert.deepEqual(parse(by('Tech Zone'), page).map(o => [o.title, o.min, o.image]), [['Mouse', 11500, 'https://techzone.lk/m.png']]);
  assert.equal(picture('javascript:alert(1)', 'x.lk'), ''); assert.equal(picture('http://x.lk/a.jpg', 'x.lk'), '');
});
