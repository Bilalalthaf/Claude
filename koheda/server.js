import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ALL, find, soft, understand } from './gemini.js';
import { STORES } from './stores.js';

try { process.loadEnvFile(fileURLToPath(new URL('.env', import.meta.url))); } catch { /* no .env file */ }

const MAX_BODY = 4_000_000, PER_MINUTE = 8, CACHE_MS = 30 * 60_000;
const cache = new Map(), hits = new Map();
const page = new URL('public/index.html', import.meta.url);

setInterval(() => hits.clear(), 60_000).unref();

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' });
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

  const key = image ? '' : `${q.toLowerCase()}|${area}`, old = cache.get(key);
  if (old && Date.now() - old.at < CACHE_MS) return send(res, 200, old.data);
  let item;
  try {
    // Do not keep a typed search waiting on a slow Gemini.
    item = image ? await understand(q, image) : await soft(understand(q), 8_000, { query: q, keywords: [q] });
  } catch (e) {
    // Shops can still be searched by the typed words when Gemini is busy or over its limit.
    if (image) throw e;
    console.warn('[koheda] using the typed words as they are:', e.message);
    item = { query: q, keywords: [q] };
  }
  if (!item) return send(res, 422, { error: image ? 'I could not tell what is in that photo. Try a closer, brighter one, or type the name.' : 'I could not tell what that is. Try a simpler product or service name.' });
  const data = { ...(await find(item, area)), query: item.keywords[0], area, at: new Date().toISOString() };
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  if (key && data.mode === 'live') cache.set(key, { at: Date.now(), data });
  send(res, 200, data);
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
  server.listen(port, () => console.log(`Koheda is running at http://localhost:${port}`));
}
