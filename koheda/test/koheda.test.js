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

test('photo: identified, searched, and unsourced offers dropped', async () => {
  calls = [];
  plan = b => b.tools ? answer({ name: 'Fan', kind: 'product', offers: [offer, { ...offer, source: 'made-up.lk' }] }, grounding) : answer({ found: true, query: 'fan' });
  const d = await (await post({ image: 'data:image/jpeg;base64,AAAA' })).json();
  assert.equal(d.mode, 'live'); assert.equal(d.offers.length, 1);
  assert.equal(d.offers[0].min, 9800); assert.equal(d.offers[0].max, 9800); assert.equal(d.offers[0].url, 'https://example.com/r/1');
  assert.ok(calls[0].body.contents[0].parts[0].inlineData);
});
test('search refused on free tier: falls back to a labelled estimate', async () => {
  calls = [];
  plan = b => b.tools ? [429, { error: { message: 'quota' } }] : answer({ name: 'Kettle', kind: 'product', priceMin: 3000, priceMax: 9000, places: [{ area: 'Pettah', why: 'x' }] });
  const d = await (await post({ q: 'kettle' })).json();
  assert.equal(d.mode, 'estimate'); assert.deepEqual(d.offers, []); assert.equal(d.range.max, 9000);
  assert.equal(calls.length, 3); // both models tried live, then the estimate
});
test('retired first model: second one is used', async () => {
  calls = [];
  plan = (b, u) => u.includes('/one:') ? [404, { error: { message: 'gone' } }] : answer({ name: 'Tap', kind: 'product', offers: [offer] }, grounding);
  assert.equal((await (await post({ q: 'tap' })).json()).mode, 'live');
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
