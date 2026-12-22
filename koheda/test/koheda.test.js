import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { matches, parse, plain, STORES } from '../stores.js';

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

const laptop = (...p) => u => u.host === 'laptop.lk' ? new Response(shopify(...p)) : null;
const fan = { title: 'Box Fan', price: '5000.00', price_min: '5000.00', price_max: '6000.00', url: '/products/box-fan?_pos=1' };

test('every site is different, and the page states the right number', async () => {
  const n = STORES.length + 1;
  assert.equal(new Set([...STORES.map(s => s.host), 'ikman.lk']).size, n);
  assert.match(await (await real(base + '/')).text(), new RegExp(`searches ${n} Sri Lankan sites`));
});

test('photo: shops and ads are combined, accessories dropped, every site reported', async () => {
  calls = []; shop = laptop(fan, { ...fan, title: 'Fan cover', url: '/products/cover' });
  plan = b => ({ understand: () => answer(item), ads: () => answer({ offers: [ad, ad, { ...ad, title: 'Fan B', url: 'javascript:alert(1)' }, { ...ad, title: 'Fan C', price: 9500, url: '/en/ad/fan-c?x=1', seller: 'not stated' }] }, true),
    refine: () => answer({ name: 'Fan', kind: 'product', about: 'x', drop: [2] }) })[step(b)]();
  const d = await (await post({ image: 'data:image/jpeg;base64,AAAA', area: 'Kandy' })).json();
  assert.equal(d.mode, 'live');
  assert.deepEqual(d.offers.map(o => o.title), ['Box Fan', 'Fan 56', 'Fan B', 'Fan C']);
  assert.equal(d.offers[3].url, 'https://ikman.lk/en/ad/fan-c'); assert.equal(d.offers[3].seller, ''); // cheapest first, "Fan cover" dropped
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
  const p = { name: 'A &amp; B &#8211; Fan', permalink: 'https://dialcom.lk/p/a/', prices: { price: '1890000', currency_code: 'LKR', currency_minor_unit: 2 } };
  assert.deepEqual(parse(woo, JSON.stringify([p, { ...p, permalink: 'https://evil.example/a' }, { ...p, prices: { ...p.prices, currency_code: 'USD' } }])),
    [{ title: 'A & B – Fan', min: 18900, max: 18900, url: 'https://dialcom.lk/p/a/' }]);
  const card = (n, price) => `<h5 class="card-title product__name mb-1"><a href="https://www.singersl.com/product/${n}"> ${n} </a></h5><span class="price" style="x"> ${price}<br>`;
  assert.deepEqual(parse(singer, '<p>' + card('no-price', 'Call us') + card('fan', 'Rs 7,409')).map(o => [o.title, o.min]), [['fan', 7409]]);
  assert.ok(matches('Philips Rice-Cookers 1.8L', 'rice cooker')); assert.ok(!matches('ODI Fan Jersey', 'ceiling fan'));
  assert.equal(plain('<b>x</b>&#99999999;'), 'x');
});
