// Searches Sri Lankan shops through their own public product search, one request per shop.
const UA = 'KohedaBot/1.0 (+https://koheda.onrender.com)';
const TIMEOUT = 9_000, PER_STORE = 6;

const PATHS = {
  shopify: q => `/search/suggest.json?q=${q}&resources%5Btype%5D=product&resources%5Blimit%5D=10`,
  woo: q => `/wp-json/wc/store/v1/products?search=${q}&per_page=10`,
};
const SEE = { shopify: q => `/search?q=${q}&type=product`, woo: q => `/?s=${q}&post_type=product` };

// For HTML shops: text is cut at each `card`, then the first link, title and price in each piece are read.
const h = (name, host, path, card, title, price, link) => ({ name, host, type: 'html', path, card, title, price, link });
const s = (type, name, host) => ({ type, name, host });

// Abans' search page lists the matching product ids, then loads the products with a second request.
function abansList(html) {
  const i = html.indexOf("'product_ids='"), end = html.indexOf(']', i);
  if (i < 0 || end < 0) return null;
  const pairs = [...html.slice(i, end).matchAll(/'(\w+=[^']*)'(?:\s*\+\s*'([^']*)')?/g)].map(m => m[1] + (m[2] || ''));
  return '/product-list?' + encodeURI(pairs.join('&'));
}

export const STORES = [
  s('shopify', 'SimplyTek', 'simplytek.lk'), s('shopify', 'Laptop.lk', 'laptop.lk'),
  s('shopify', 'Essentials', 'essentials.lk'), s('shopify', 'Thilakawardhana', 'thilakawardhana.com'),
  s('shopify', 'Cool Planet', 'coolplanet.lk'), s('shopify', 'Fashion Bug', 'fashionbug.lk'),
  s('shopify', 'Kelly Felder', 'kellyfelder.com'), s('shopify', 'Mimosa', 'mimosaforever.com'),
  s('shopify', 'Hameedia', 'hameedia.com'), s('shopify', 'Carnage', 'incarnage.com'),
  s('shopify', 'Luv Essence', 'luvesence.com'), s('shopify', 'PetMart', 'petmart.lk'),
  s('woo', 'Dialcom', 'dialcom.lk'), s('woo', 'Doctor Mobile', 'doctormobile.lk'),
  s('woo', 'Present Solution', 'presentsolution.lk'), s('woo', 'Celltronics', 'celltronics.lk'),
  s('woo', 'Genius Mobile', 'www.geniusmobile.lk'), s('woo', 'Onlinekade', 'onlinekade.lk'),
  s('woo', 'Homemart', 'homemart.lk'), s('woo', 'Idealz', 'idealz.lk'),
  s('woo', 'Arpico Furniture', 'arpicofurniture.com'),
  h('Singer', 'www.singersl.com', q => `/filter?search=${q}`, 'class="card-title product__name', /<a[^>]*>([^<]+)</, /class="price"[^>]*>\s*Rs\.?\s*([\d,]+)/i, /href="([^"]*\/product\/[^"]+)"/),
  h('Singhagiri', 'singhagiri.lk', q => `/filter?search=${q}`, 'class="product_title"', /<a[^>]*>([^<]+)</, /class="price">\s*Rs\.?\s*([\d,]+)/i, /href="([^"]*\/product\/[^"]+)"/),
  h('Softlogic', 'mysoftlogic.lk', q => `/search?search-text=${q}`, '<a href="/', /class="product_name[^>]*>(?:\s*<[^>]+>)*\s*([^<]+)</, /data-price="([\d.]+)"/, /^([^"]+\/p\/\d+)"/),
  h('Odel', 'odel.lk', q => `/search?q=${q}`, 'data-product-id="', /class="name"[^>]*>([^<]+)</, /class="price"[^>]*>\s*LKR\s*([\d,.]+)/, /href="(\/product\/\d+)"/),
  h('Glomark', 'glomark.lk', q => `/search?search-text=${q}`, 'class="product-caption"', /class="light-font">([^<]+)</, /class="clr-txt">\s*Rs\s*([\d,.]+)/, /href="([^"]+\/p\/\d+)"/),
  h('LuxuryX', 'luxuryx.lk', q => `/search?q=${q}`, 'href="https://luxuryx.lk/', /<h3[^>]*>([^<]+)</, /text-red-600">\s*LKR\s*([\d,.]+)/, /^([^"]+)"/),
  h('BigDeals', 'bigdeals.lk', q => `/search/result/list?key=${q}`, 'class="product-container"', /product-title">([^<]+)</, /price product-price"[^>]*>\s*Rs\.?\s*([\d,]+)/i, /href="([^"]+)"/),
  { ...h('Abans', 'buyabans.com', q => `/search/show?query=${q}`, 'class="product-list-item"', /pro-name-compact[^>]*>([^<]+)</, /class="selling-price">\s*Rs\.?\s*([\d,]+)/i, /href="([^"]+)"/), next: abansList },
];

const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
export const plain = t => String(t ?? '').replace(/<[^>]*>/g, ' ')
  .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] !== '#') return ENT[e.toLowerCase()] ?? ' ';
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
  }).replace(/\s+/g, ' ').trim().slice(0, 160);

const num = v => Math.round(Number(String(v ?? '').replace(/,/g, '')));

export function parse(store, body) {
  let rows;
  if (store.type === 'shopify') {
    rows = (JSON.parse(body).resources?.results?.products || []).filter(p => p.available !== false)
      .map(p => ({ title: p.title, min: num(p.price_min ?? p.price), max: num(p.price_max ?? p.price), url: String(p.url).split('?')[0] }));
  } else if (store.type === 'woo') {
    rows = JSON.parse(body).filter(p => p.is_in_stock !== false && p.prices?.currency_code === 'LKR').map(p => {
      const d = 10 ** (p.prices.currency_minor_unit ?? 2), r = p.prices.price_range;
      return { title: p.name, min: Math.round((r?.min_amount ?? p.prices.price) / d), max: Math.round((r?.max_amount ?? p.prices.price) / d), url: p.permalink };
    });
  } else {
    const html = store.next ? JSON.parse(body).html || '' : body;
    // Keep each piece short of the next card, so one product's price never lands on another.
    rows = html.split(store.card).slice(1).map(c => {
      const g = re => re.exec(c)?.[1];
      const min = num(g(store.price));
      let url = g(store.link) || '';
      if (url && !/^(https?:|\/)/.test(url)) url = '/' + url;
      return { title: g(store.title), min, max: min, url };
    });
  }
  const seen = new Set();
  return rows.flatMap(r => {
    const title = plain(r.title);
    let url; try { url = new URL(r.url, `https://${store.host}`); } catch { return []; }
    if (!title || !(r.min >= 20) || seen.has(url.href) || url.protocol !== 'https:' ||
      url.hostname.replace(/^www\./, '') !== store.host.replace(/^www\./, '')) return [];
    seen.add(url.href);
    return [{ title, min: r.min, max: Math.max(r.min, r.max || 0), url: url.href }];
  });
}

const seeUrl = (store, q) => `https://${store.host}${(store.see || SEE[store.type] || store.path)(encodeURIComponent(q))}`;

async function one(store, q) {
  const base = { name: store.name, site: store.host.replace(/^www\./, ''), see: seeUrl(store, q) };
  try {
    const signal = AbortSignal.timeout(TIMEOUT);
    const get = async path => {
      const headers = { 'user-agent': UA, accept: 'application/json, text/html' };
      if (store.type === 'shopify') headers.cookie = 'localization=LK; cart_currency=LKR'; // rupee prices
      const r = await fetch(`https://${store.host}${path}`, { headers, signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.text();
    };
    let body = await get((store.path || PATHS[store.type])(encodeURIComponent(q)));
    if (store.next) {
      const path = store.next(body);
      if (!path) return { ...base, ok: true, items: [] };
      body = await get(path);
    }
    return { ...base, ok: true, items: parse(store, body) };
  } catch (e) {
    console.warn(`[store] ${base.site}: ${e.message}`);
    return { ...base, ok: false, items: [] };
  }
}

// "Rice Cookers" and "rice-cooker" both match "rice cooker".
const words = t => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}.]+/gu, ' ').split(' ').filter(Boolean)
  .map(w => (w.length > 3 && !w.endsWith('ss') ? w.replace(/s$/, '') : w));
export function matches(title, phrase) {
  const t = words(title), joined = t.join('');
  return words(phrase).every(w => t.includes(w) || (w.length > 3 && joined.includes(w)));
}

export async function searchStores(keywords, stores = STORES) {
  const first = await ask(stores, keywords, keywords[0]);
  const empty = r => r.ok && !r.items.length;
  if (!keywords[1] || first.filter(r => r.items.length).length >= 5) return first;
  // Few shops matched, so try the other common name in the shops that answered with nothing.
  const again = await ask(stores.filter((_, i) => empty(first[i])), keywords, keywords[1]);
  return first.map(r => (empty(r) && again.find(a => a.site === r.site && a.items.length)) || r);
}

function ask(stores, keywords, phrase) {
  return Promise.all(stores.map(async store => {
    const r = await one(store, phrase);
    const items = r.items.filter(i => keywords.some(k => matches(i.title, k))).slice(0, PER_STORE);
    return { ...r, items: items.map(i => ({ ...i, seller: r.name, site: r.site, unit: '', location: '', condition: /pre.?owned|\bused\b|refurb/i.test(i.title) ? 'used' : 'new' })) };
  }));
}
