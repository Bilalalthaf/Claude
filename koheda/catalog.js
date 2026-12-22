// Shopify limits how often one address may search across all its shops together. So instead of asking every
// Shopify shop on every search, this keeps a small copy of their public product lists and refreshes it slowly.
const PAGE = 250, GAP = 1_200, REFRESH = 6 * 3600_000;
const FULL = 8, PART = 4; // pages kept for a whole shop, and for one too large to keep whole
const shelves = new Map();
const wait = ms => new Promise(r => setTimeout(r, ms).unref());

export function rowsOf(products, host) {
  return products.flatMap(p => {
    const open = (p.variants || []).filter(v => v.available !== false).map(v => Math.round(Number(v.price))).filter(n => n > 0);
    if (!open.length || !p.title || !p.handle) return [];
    return [{ title: String(p.title), type: String(p.product_type || ''), min: Math.min(...open), max: Math.max(...open),
      url: `https://${host}/products/${encodeURIComponent(p.handle)}`, image: p.images?.[0]?.src || '' }];
  });
}

export const setShelf = (host, rows, whole) => shelves.set(host, { rows, whole });
export const getShelf = host => shelves.get(host);

async function page(host, n, headers, gap) {
  for (let tries = 0; ; tries++) {
    await wait(gap);
    const r = await fetch(`https://${host}/products.json?limit=${PAGE}&page=${n}`, { headers, signal: AbortSignal.timeout(20_000) });
    if (r.ok) return (await r.json()).products || [];
    if (r.status !== 429 || tries === 2) throw new Error(`HTTP ${r.status}`);
    console.warn(`[catalog] ${host}: asked to slow down`);
    await wait(Math.min(300, Number(r.headers.get('retry-after')) || 60) * 1000);
  }
}

// The newest products of every shop come first, so searches are useful within about a minute. Then the rest.
export async function fill(hosts, headers, gap = GAP) {
  const more = new Map();
  const tried = async (host, job) => { try { await job(); } catch (e) { console.warn(`[catalog] ${host}: ${e.message}`); } };
  for (const host of hosts) await tried(host, async () => {
    const list = await page(host, 1, headers, gap), rows = rowsOf(list, host), whole = list.length < PAGE;
    if (whole || !getShelf(host)) setShelf(host, rows, whole);
    if (!whole) more.set(host, rows);
  });
  console.log(`[catalog] first pages ready: ${shelves.size} shops`);
  for (const [host, rows] of more) await tried(host, async () => {
    for (let n = 2; n <= FULL; n++) {
      const list = await page(host, n, headers, gap);
      rows.push(...rowsOf(list, host));
      if (list.length < PAGE) return setShelf(host, rows, true);
    }
    // A shop with this many products is searched live too, so only its newest ones are kept.
    setShelf(host, rows.slice(0, PART * PAGE), false);
  });
  console.log(`[catalog] ${shelves.size} shops, ${[...shelves.values()].reduce((n, s) => n + s.rows.length, 0)} products`);
}

export async function keepFilled(hosts, headers) {
  for (;;) { await fill(hosts, headers); await wait(REFRESH); }
}
