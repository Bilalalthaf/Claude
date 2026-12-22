import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

let fake, server, base, plan, calls;
const listen = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const answer = (json, groundingMetadata) => [200, { candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify(json) + '\n```' }] }, groundingMetadata }] }];
const post = body => fetch(base + '/api/search', { method: 'POST', body: JSON.stringify(body) });

before(async () => {
  fake = http.createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c;
    const body = JSON.parse(b); calls.push({ url: req.url, body });
    const [s, j] = plan(body, req.url); res.writeHead(s); res.end(JSON.stringify(j));
  });
  process.env.GEMINI_BASE = await listen(fake);
  process.env.GEMINI_API_KEY = 'test'; process.env.GEMINI_MODELS = 'one,two';
  ({ server } = await import('../server.js')); base = await listen(server);
});
after(() => { fake.close(); server.close(); });

const grounding = { groundingChunks: [{ web: { uri: 'https://example.com/r/1', title: 'ikman.lk' } }] };
const offer = { title: 'Fan', seller: 'S', priceMin: 'Rs 9,800', priceMax: 0, location: 'Kandy', source: 'www.ikman.lk' };

const item = { found: true, query: 'fan', keywords: ['fan', 'ceiling fan'] };
const tool = b => Object.keys(b.tools?.[0] || {})[0];
test('photo: identified, searched, and unsourced offers dropped', async () => {
  calls = [];
  plan = b => tool(b) ? answer({ name: 'Fan', kind: 'product', offers: [offer, { ...offer, source: 'made-up.lk' }] }, grounding) : answer(item);
  const d = await (await post({ image: 'data:image/jpeg;base64,AAAA' })).json();
  assert.equal(d.mode, 'live'); assert.equal(d.offers.length, 1);
  assert.equal(d.offers[0].min, 9800); assert.equal(d.offers[0].max, 9800); assert.equal(d.offers[0].url, 'https://example.com/r/1');
  assert.ok(calls[0].body.contents[0].parts[0].inlineData);
});
test('retired first model: second one is used', async () => {
  calls = [];
  plan = (b, u) => u.includes('/one:') ? [404, { error: { message: 'gone' } }] : tool(b) ? answer({ name: 'Tap', kind: 'product', offers: [offer] }, grounding) : answer(item);
  assert.equal((await (await post({ q: 'tap' })).json()).mode, 'live');
});
const ad = { title: 'Fan 56', price: 'Rs 9,000', location: 'Kandy', url: 'https://ikman.lk/en/ad/fan-56' };
test('search refused on free key: reads ikman ads, checks links, drops repeats', async () => {
  calls = [];
  plan = b => {
    if (tool(b) === 'googleSearch') return [429, { error: { message: 'quota' } }];
    if (tool(b) !== 'urlContext') return answer(item);
    const r = answer({ name: 'Fan', kind: 'product', offers: [ad, ad, { ...ad, title: 'B', url: 'javascript:alert(1)' }, { title: 'No price' }] });
    r[1].candidates[0].urlContextMetadata = { urlMetadata: [{ retrievedUrl: 'x', urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS' }] };
    return r;
  };
  const d = await (await post({ q: 'fan', area: 'Nuwara Eliya' })).json();
  assert.equal(d.mode, 'live'); assert.deepEqual(d.offers.map(o => o.title), ['Fan 56', 'B']);
  assert.equal(d.offers[0].url, ad.url); assert.equal(d.offers[1].url, 'https://ikman.lk/en/ads/nuwara-eliya?query=fan');
});
test('pages could not be read: labelled estimate, no offers', async () => {
  calls = [];
  plan = b => tool(b) ? answer({ name: 'Kettle', offers: [ad] }) : /typical price/.test(JSON.stringify(b)) ? answer({ name: 'Kettle', kind: 'product', priceMin: 3000, priceMax: 9000, places: [{ area: 'Pettah', why: 'x' }] }) : answer(item);
  const d = await (await post({ q: 'kettle' })).json();
  assert.equal(d.mode, 'estimate'); assert.deepEqual(d.offers, []); assert.equal(d.range.max, 9000);
  assert.ok(!calls.some(c => tool(c.body) === 'googleSearch')); // refused earlier, so not asked again
});
test('bad input is refused', async () => {
  assert.equal((await post({ q: '' })).status, 400);
  assert.equal((await post({ image: 'data:text/html;base64,AAAA' })).status, 400);
});
test('quota used up gives a clear message, then rate limit applies', async () => {
  plan = () => [429, { error: { message: 'quota' } }];
  const r = await post({ q: 'lamp' }); assert.equal(r.status, 503); assert.match((await r.json()).error, /free search limit/);
  let s; for (let i = 0; i < 8; i++) s = (await post({ q: '' })).status;
  assert.equal(s, 429);
});
