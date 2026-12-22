import test, { before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { fill, getShelf } from '../catalog.js';
import { likely, SELLS } from '../sells.js';
import { PHONES } from '../phones.js';
import { fits, live, matches, onShelf, parse, picture, plain, searchStores, STORES } from '../stores.js';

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
  process.env.GEMINI_API_KEY = 'test'; process.env.GEMINI_MODELS = 'one,two'; process.env.TRUST_PROXY = '0'; process.env.PER_MINUTE = '100';
  // Shops never leave this machine during tests.
  globalThis.fetch = (u, o) => String(u).startsWith('http://127.') ? real(u, o) :
    Promise.resolve(shop(new URL(u)) ?? new Response('', { status: 503 }));
  ({ server } = await import('../server.js')); base = await listen(server);
});
beforeEach(() => { live.asked = []; });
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
test('streaming: shops arrive one by one, the last message is the full sorted answer', async () => {
  shop = u => ({ 'laptop.lk': new Response(shopify(fan)), 'petmart.lk': new Response(shopify({ ...fan, title: 'Pet Fan', price_min: '700', url: '/products/pet-fan' })) })[u.host] || adPage(u);
  plan = b => ({ understand: () => answer(item), ads: () => answer({ offers: [ad] }, true), refine: () => answer({ name: 'Fan', kind: 'product', about: '', drop: [] }) })[step(b)]();
  const r = await post({ q: 'box fan', stream: true });
  assert.match(r.headers.get('content-type'), /ndjson/);
  const m = (await r.text()).trim().split('\n').map(l => JSON.parse(l)), found = m.filter(x => x.type === 'found');
  assert.equal(m[0].type, 'start'); assert.equal(m[0].total, STORES.length + 1);
  assert.equal(Math.max(...found.map(x => x.done)), STORES.length + 1);
  assert.equal(found.flatMap(x => x.offers).find(o => o.site === 'laptop.lk').phone, '0773277277');
  assert.equal(m.at(-1).type, 'done');
  const prices = m.at(-1).data.offers.map(o => o.min); assert.ok(prices.length >= 2); assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  for (const [host, n] of Object.entries(PHONES)) { assert.ok(STORES.some(s => s.host === host), host); assert.match(n, /^0[1-9]\d{8}$/); }
});
test('Gemini over its limit: typed search still returns shop results', async () => {
  shop = laptop(fan); plan = () => quota;
  const d = await (await post({ q: 'fan' })).json();
  assert.equal(d.mode, 'live'); assert.equal(d.offers.length, 1);
});
test('nothing found: labelled estimate, no offers', async () => {
  shop = () => null;
  plan = (b, u) => u.includes('/one:') ? [404, { error: { message: 'gone' } }] : ({ understand: () => answer(item), ads: () => answer({ offers: [] }, true),
    estimate: () => answer({ name: 'Kettle', kind: 'product', priceMin: 3000, priceMax: 9000, shops: ['home appliances', 'made up'], places: [{ area: 'Pettah', why: 'x' }] }) })[step(b)]();
  const d = await (await post({ q: 'kettle' })).json();
  assert.equal(d.mode, 'estimate'); assert.deepEqual(d.offers, []); assert.equal(d.range.max, 9000);
  assert.equal(d.likely.length, 20); assert.equal(new Set(d.likely.map(s => s.site)).size, 20); assert.equal(d.likely[0].site, 'singersl.com'); assert.ok(d.likely.some(s => s.site === 'daraz.lk')); assert.match(d.likely[0].see, /^https:.*(fan|kettle)/);
  const food = likely('rice', ['groceries and household supplies']); assert.equal(food.length, 20); assert.equal(food[0].site, 'keellssuper.com'); assert.ok(food.some(s => s.site === 'daraz.lk'));
  assert.ok(!likely('piano', ['general']).some(s => s.site === 'keellssuper.com'));
  for (const h of Object.values(SELLS).join(' ').split(' ')) assert.ok(STORES.some(s => s.host === h), h);
  assert.equal(d.sites.length, STORES.length + 1);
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
  const page = `<li class="product type-product"><a href="https://smartwatches.lk/product/m/"><h2 class="woocommerce-loop-product__title">Mouse</h2><img width="3" src="/m.png"></a><span class="price"><del>${amount('17,500')}</del><ins>${amount('11,500.00')}</ins></span></li>`;
  assert.deepEqual(parse(by('Smartwatches.lk'), page).map(o => [o.title, o.min, o.image]), [['Mouse', 11500, 'https://smartwatches.lk/m.png']]);
  assert.equal(picture('javascript:alert(1)', 'x.lk'), ''); assert.equal(picture('http://x.lk/a.jpg', 'x.lk'), '');
});

test('kept Shopify lists: paging, sold-out items, slowing down when asked', async () => {
  const before = globalThis.fetch; let n = 0;
  const p = (title, available, product_type = '') => ({ title, handle: title.toLowerCase().replace(/ /g, '-'), product_type, variants: [{ price: '900.00', available }, { price: '1200.00', available }], images: [{ src: 'https://cdn.shopify.com/x.jpg?v=1' }] });
  globalThis.fetch = async u => (++n === 1 ? new Response('', { status: 429, headers: { 'retry-after': '0.01' } })
    : Response.json({ products: new URL(u).searchParams.get('page') === '1' ? [p('Fan Cover', true), p('Table Fan', true, 'Fans'), p('Old Fan', false), ...Array(247).fill(p('Mug', true))] : [p('Wall Fan', true)] }));
  const keep = setInterval(() => {}, 50);
  await fill(['shelf.test'], {}, 0); clearInterval(keep); globalThis.fetch = before;
  const shelf = getShelf('shelf.test');
  assert.equal(shelf.whole, true);
  assert.deepEqual(onShelf(shelf.rows, 'fan').map(r => r.title), ['Table Fan', 'Fan Cover', 'Wall Fan']);
  assert.deepEqual(onShelf(shelf.rows, 'table fan'), [{ title: 'Table Fan', min: 900, max: 1200, url: 'https://shelf.test/products/table-fan', image: 'https://cdn.shopify.com/x.jpg?v=1&width=240' }]);
});

test('live Shopify searches stop at the limit for one minute', async () => {
  let n = 0; const before = globalThis.fetch;
  globalThis.fetch = async () => { n++; return new Response(shopify(fan)); };
  const shops = Array.from({ length: 40 }, (_, i) => ({ type: 'shopify', name: `S${i}`, host: `s${i}.test` }));
  const r = await searchStores(['fan'], shops); globalThis.fetch = before;
  assert.equal(n, 24); assert.equal(r.filter(x => x.ok).length, 24); assert.equal(r.length, 40);
});

test('a named model must be in the title', () => {
  for (const ok of ['iPhone 16 Tempered Glass', 'Privacy glass for iPhone15/16', 'iPhone16 Screen Protector 9H', 'iPhone 16 Pro / 16 glass']) assert.ok(fits(ok, 'iPhone 16'), ok);
  for (const no of ['Motorola Moto G85 Tempered Glass', 'iPhone 15 glass 16GB', 'iPhone 16 Pro Max glass', 'iPhone 16e glass', 'iPhone 16 ProMax SuperD Glass', 'Samsung A16 glass']) assert.ok(!fits(no, 'iPhone 16'), no);
  assert.ok(fits('Samsung S24 Ultra case', 'S24 Ultra')); assert.ok(!fits('Samsung S24 case', 'S24 Ultra')); assert.ok(!fits('iPhone 16 Pro Max', 'iPhone 16 Pro')); assert.ok(fits('Any fan', '')); assert.ok(fits('Galaxy S24 Ultra cover', 'Samsung S24 Ultra')); assert.ok(!fits('Galaxy S23 Ultra cover', 'Samsung S24 Ultra')); assert.ok(!fits('LG fridge', 'Samsung'));
});
test('other models never come back through the broader name', async () => {
  const p = title => ({ ...fan, title, url: '/products/' + title.replace(/ /g, '-') });
  const before = globalThis.fetch; globalThis.fetch = async () => new Response(shopify(p('Moto G85 Screen Protector'), p('iPhone 16 Screen Protector')));
  const r = await searchStores(['iphone 16 screenguard'], [{ type: 'shopify', name: 'S', host: 's.test' }], () => {}, Promise.resolve(['iphone 16 screenguard', 'screen protector']), Promise.resolve('iPhone 16'));
  globalThis.fetch = before; assert.deepEqual(r[0].items.map(i => i.title), ['iPhone 16 Screen Protector']);
});

test('nothing found and Gemini over its limit: the 20 shops are still suggested', async () => {
  shop = () => null; plan = () => quota;
  const d = await (await post({ q: 'zzz lamp' })).json();
  assert.equal(d.mode, 'estimate'); assert.equal(d.range, null); assert.equal(d.likely.length, 20);
});

test('bad input is refused, then the rate limit applies', async () => {
  assert.equal((await post({ q: '' })).status, 400);
  assert.equal((await post({ image: 'data:text/html;base64,AAAA' })).status, 400);
  let s; for (let i = 0; i < 100; i++) s = (await post({ q: '' })).status;
  assert.equal(s, 429);
});

test('a shop with everything on one page is read once and searched from the copy', async () => {
  const real = global.fetch, shop = { ...STORES.find(s => s.host === 'spiceisle.lk'), host: 'spice.test' }; let asked = 0;
  global.fetch = async () => { asked++; return new Response('<li class="card"><img class="card-img" src="/a.webp"><a class="card-link" href="/products/pepper/">Black Pepper</a><strong class="price-now">Rs. 850</strong></li><li class="card"><a class="card-link" href="/products/clove/">Cloves</a><strong class="price-now">Rs. 400</strong></li>'); };
  try {
    const [a] = await searchStores(['pepper'], [shop]), [b] = await searchStores(['cloves'], [shop]);
    assert.equal(a.items[0].min, 850); assert.equal(a.items[0].url, 'https://spice.test/products/pepper/'); assert.equal(b.items[0].title, 'Cloves'); assert.equal(asked, 1);
  } finally { global.fetch = real; }
});
