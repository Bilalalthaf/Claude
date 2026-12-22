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

async function load(host, headers, gap) {
  const rows = [];
  for (let page = 1; ; page++) {
    await wait(gap);
    const r = await fetch(`https://${host}/products.json?limit=${PAGE}&page=${page}`, { headers, signal: AbortSignal.timeout(20_000) });
    if (r.status === 429) throw Object.assign(new Error('asked to slow down'), { wait: Math.min(300, Number(r.headers.get('retry-after')) || 60) * 1000 });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const list = (await r.json()).products || [];
    rows.push(...rowsOf(list, host));
    if (list.length < PAGE) return setShelf(host, rows, true);
    // A shop with this many products is searched live too, so only its newest ones are kept.
    if (page === FULL) return setShelf(host, rows.slice(0, PART * PAGE), false);
  }
}

export async function fill(hosts, headers, gap = GAP) {
  for (const host of hosts) {
    for (let tries = 0; tries < 3; tries++) {
      try { await load(host, headers, gap); break; } catch (e) {
        console.warn(`[catalog] ${host}: ${e.message}`);
        if (!e.wait) break;
        await wait(e.wait);
      }
    }
  }
  console.log(`[catalog] ${shelves.size} shops, ${[...shelves.values()].reduce((n, s) => n + s.rows.length, 0)} products`);
}

export async function keepFilled(hosts, headers) {
  for (;;) { await fill(hosts, headers); await wait(REFRESH); }
}
