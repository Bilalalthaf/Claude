import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ALL, find, ownWords, soft, understand } from './gemini.js';
import { STORES, startCatalog } from './stores.js';

try { process.loadEnvFile(fileURLToPath(new URL('.env', import.meta.url))); } catch { /* no .env file */ }

const MAX_BODY = 4_000_000, PER_MINUTE = Number(process.env.PER_MINUTE) || 8, CACHE_MS = 30 * 60_000;
const cache = new Map(), hits = new Map();
const page = new URL('public/index.html', import.meta.url);

setInterval(() => hits.clear(), 60_000).unref();

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'cache-control': 'no-cache' });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
};

async function readJson(req) {
  const parts = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw Object.assign(new Error('That photo is too large.'), { http: 413 });
    parts.push(c);
  }
  try { return JSON.parse(Buffer.concat(parts)) || {}; }
  catch { throw Object.assign(new Error('Bad request.'), { http: 400 }); }
}

async function search(req, res) {
  const ip = (process.env.TRUST_PROXY === '1' && (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']?.split(',')[0].trim())) || req.socket.remoteAddress;
  const n = (hits.get(ip) || 0) + 1; hits.set(ip, n);
  if (n > PER_MINUTE) return send(res, 429, { error: 'Too many searches. Please wait a minute and try again.' });
  if (!process.env.GEMINI_API_KEY) return send(res, 503, { error: 'Search is not set up yet. Add GEMINI_API_KEY to the .env file and restart the server.' });

  const b = await readJson(req);
  const q = typeof b.q === 'string' ? b.q.trim().slice(0, 200) : '';
  const area = (typeof b.area === 'string' && b.area.trim().slice(0, 40)) || ALL;
  if (!/^[A-Za-z ]+$/.test(area)) return send(res, 400, { error: 'Pick a district from the list.' });
  let image;
  if (b.image) {
    const m = typeof b.image === 'string' && /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b.image);
    if (!m) return send(res, 400, { error: 'Please use a JPG, PNG or WebP photo.' });
    image = { mime: m[1], data: m[2] };
  }
  if (!image && q.length < 2) return send(res, 400, { error: 'Type a name or add a photo.' });

  // With stream: true the answer is one JSON message per line, so the page can show results as they arrive.
  let open = false;
  const emit = m => {
    if (!b.stream) return;
    if (!open) res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' });
    open = true;
    if (!res.destroyed) res.write(JSON.stringify(m) + '\n');
  };
  const finish = data => { if (!b.stream) return send(res, 200, data); emit({ type: 'done', data }); res.end(); };
  const unknown = image ? 'I could not tell what is in that photo. Try a closer, brighter one, or type the name.' : 'I could not tell what that is. Try a simpler product or service name.';

  const key = image ? '' : `${q.toLowerCase()}|${area}`, old = cache.get(key);
  if (old && Date.now() - old.at < CACHE_MS) return finish(old.data);
  try {
    // Shops can still be searched by the typed words when Gemini is slow, busy or over its limit.
    const asked = image ? understand(q, image) : soft(understand(q), 8_000, { query: q, keywords: [q] });
    const found = await find({ text: q, own: image ? [] : ownWords(q) }, asked, area, emit);
    if (!found) throw Object.assign(new Error(unknown), { http: 422 });
    const data = { ...found, area, at: new Date().toISOString() };
    if (cache.size >= 500) cache.delete(cache.keys().next().value);
    if (key && data.mode === 'live') cache.set(key, { at: Date.now(), data });
    finish(data);
  } catch (e) {
    if (!open) throw e;
    if (!e.http) console.error('[koheda]', e.message);
    emit({ type: 'error', error: e.http ? e.message : 'The search did not finish. Please try again.' });
    res.end();
  }
}

export const server = http.createServer(async (req, res) => {
  try {
    const path = req.url.split('?')[0];
    if (req.method === 'POST' && path === '/api/search') return await search(req, res);
    if (req.method === 'GET' && path === '/') return send(res, 200, (await readFile(page, 'utf8')).replaceAll('{{SITES}}', STORES.length + 1), 'text/html; charset=utf-8');
    send(res, 404, { error: 'Not found' });
  } catch (e) {
    if (e.http) return send(res, e.http, { error: e.message });
    console.error('[koheda]', e.message);
    if (e.status === 429) return send(res, 503, { error: "Today's free search limit has been reached. Please try again later." });
    send(res, 502, { error: 'The search did not work this time. Please try again.' });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  startCatalog();
  server.listen(port, () => console.log(`Koheda is running at http://localhost:${port}`));
}
