// Searches Sri Lankan shops through their own public product search, one request per shop.
import { getShelf, keepFilled } from './catalog.js';
import { PHONES } from './phones.js';

const UA = 'KohedaBot/1.0 (+https://koheda.onrender.com)';
const TIMEOUT = 9_000, PER_STORE = 6;
// Shops asked at the same time, and when to stop waiting for the slow ones.
const AT_ONCE = 48, DEADLINE = 24_000;

const PATHS = {
  shopify: q => `/search/suggest.json?q=${q}&resources%5Btype%5D=product&resources%5Blimit%5D=10`,
  woo: q => `/wp-json/wc/store/v1/products?search=${q}&per_page=10&_fields=name,permalink,prices,images,is_in_stock`,
  menu: () => '/api/menu',
};
const SEE = { shopify: q => `/search?q=${q}&type=product`, woo: q => `/?s=${q}&post_type=product`, menu: q => `/?q=${q}` };

// For HTML shops: text is cut at each `card`, then the first link, title, price and picture in each piece are read.
// `before` is how many pieces earlier the picture is, when it comes ahead of the cut.
const IMG = /<img[^>]*?\ssrc="([^"]+)"/;
const h = (name, host, path, card, title, price, link, img = IMG, before = 0) => ({ name, host, type: 'html', path, card, title, price, link, img, before });
const s = (type, name, host) => ({ type, name, host });
const all = (name, host, page, ...rest) => ({ ...h(name, host, () => [].concat(page)[0], ...rest), whole: [].concat(page) });
// WooCommerce shops whose product feed is closed but whose search page is open.
const w = (name, host) => h(name, host, SEE.woo, /class="[^"]*\btype-product\b/, /(?:loop-product__title|entities-title)"[^>]*>(?:\s*<a[^>]*>)?([^<]+)/, wooPrice, /href="(https:\/\/[^"]+\/product\/[^"]+)"/);
function wooPrice(card) {
  const p = card.split('class="price"')[1]?.slice(0, 1200) || '', sale = p.indexOf('<ins');
  return /currencySymbol"[^>]*>[^<]*<\/span>(?:&nbsp;|\s)*([\d,.]+)/.exec(sale < 0 ? p : p.slice(sale))?.[1];
}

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
  s('shopify', 'GFlock', 'gflock.lk'), s('shopify', 'Emerald', 'emerald.lk'),
  s('woo', 'Dialcom', 'dialcom.lk'),
  s('woo', 'Present Solution', 'presentsolution.lk'),
  s('woo', 'Homemart', 'homemart.lk'), s('woo', 'Idealz', 'idealz.lk'),
  s('shopify', 'ZigZag', 'zigzag.lk'), s('shopify', 'Cosmetics.lk', 'cosmetics.lk'), s('shopify', 'Essence', 'essence.lk'),
  s('shopify', 'Arienti', 'www.arienti.lk'), s('shopify', 'Laural', 'lauralclothing.lk'), s('shopify', 'Vecno', 'vecno.lk'),
  s('shopify', 'Viento', 'viento.lk'), s('shopify', 'Edys', 'edys.lk'), s('shopify', 'Revlon', 'revlon.lk'),
  s('shopify', 'Souvenir.lk', 'souvenir.lk'), s('shopify', 'Sun Online', 'www.sunonline.lk'), s('shopify', 'Amante', 'amante.lk'),
  s('shopify', 'Fashion Market', 'fashionmarket.lk'), s('shopify', 'Who We Are', 'whoweare.lk'), s('shopify', 'Mongo', 'mongo.lk'),
  s('shopify', 'Perfect Deals', 'perfect.lk'), s('shopify', 'Mirror Mirror', 'www.mirrormirror.lk'), s('shopify', 'ONEi', 'onei.lk'),
  s('shopify', 'Baby Bear', 'babybear.lk'), s('shopify', 'The Patchee', 'thepatchee.lk'), s('shopify', 'The Concept Store', 'agc.lk'),
  s('shopify', 'Thirteen31', 'www.thirteen31.com'), 
  s('woo', 'Haylou', 'haylou.lk'), s('woo', 'The Brand Hub', 'thebrandhub.lk'), 
  s('woo', 'Bargain Books', 'bargainbooks.lk'), s('woo', 'Try Clothing', 'tryclothing.lk'), s('woo', 'Rohto', 'rohto.lk'),
  s('woo', 'Notely', 'notely.lk'), s('woo', 'Lino', 'lino.lk'),
  s('woo', 'KidzCare', 'kidzcare.lk'), s('woo', 'Baby Planet', 'babyplanet.lk'),
  s('woo', 'Little Styles', 'www.littlestyles.lk'), s('woo', 'Books4Life', 'books4life.lk'), s('woo', 'Books.lk', 'books.lk'),
  s('woo', 'New Lanka Pharmacy', 'newlankapharmacy.lk'), s('woo', 'SportsShop', 'www.sportsshop.lk'),
  s('woo', 'Gadget Asia', 'gadgetasia.lk'),
  s('woo', 'Chinahub', 'chinahub.lk'), s('woo', 'SpareHub', 'www.sparehub.lk'),
  s('woo', 'Wish', 'wish.lk'), s('woo', 'My Memory', 'mymemorylk.com'), s('woo', 'UnikWear', 'www.unikwear.lk'),
  s('woo', 'Gleam', 'gleamonline.lk'), s('woo', 'Akira', 'akira.lk'), 
  s('woo', 'Peacock', 'peacock.lk'), s('woo', 'Signature', 'signature.lk'), 
  s('woo', 'Uhome', 'uhome.lk'), s('woo', 'Shopzee', 'shopzee.lk'), s('woo', 'Smart Shoppers', 'smartshoppers.lk'),
  s('woo', 'Golden Aquaria', 'goldenaquaria.lk'), s('woo', 'Minipura Aqua', 'minipuraaqua.lk'), s('woo', 'Aquafin', 'aquafintraders.com'),
  s('woo', 'Ceylon Agri', 'www.ceylonagri.lk'), s('woo', 'Genuine Product 247', 'genuineproduct247.com'),
  s('menu', 'BetaBuy Store', 'betabuystore.lk'), s('menu', 'Cookie Monster', 'www.cookiemonster.lk'),
  s('woo', 'Shopping Kingdom', 'shoppingkingdom.lk'), s('woo', 'Shans Crafts', 'shanscraftsstore.com'), s('woo', 'Panther', 'panther.lk'),
  s('woo', 'Redragon', 'www.redragon.lk'), s('woo', 'MyStuffs', 'mystuffs.lk'),
  h('MSK Computers', 'www.mskcomputers.lk', q => `/products/search?q=${q}`, '<a href="https://www.mskcomputers.lk/', /<h3[^>]*>([\s\S]*?)<\/h3>/, /LKR\s*([\d,.]+)/, /^([\w-]+\/[\w-]+)"/),
  h('Twee Line', 'tweeline.lk', q => `/shop?q=${q}`, '<h3 class="line-clamp-2', /<a[^>]*>([^<]+)</, />\s*Rs\.?\s*([\d,.]+)/, /href="([^"]+)"/, IMG, 1),
  h('SafeTrade', 'safetrade.lk', q => `/search?keyword=${q}`, '<h3 class="fw-400', /<a[^>]*>([^<]+)</, /text-primary">\s*Rs\.?\s*([\d,.]+)/, /href="([^"]*\/product\/[^"]+)"/, IMG, 1),
  // Groceries and food
  s('shopify', 'SPAR', 'spar2u.lk'), s('shopify', 'Bring Maalu', 'bringmaalu.lk'), s('shopify', 'The Grocery Basket', 'thegrocerybasketsl.com'),
  s('shopify', 'UOS', 'uos.lk'), s('shopify', 'eBuyOnline', 'ebuyonline.lk'), s('shopify', 'Lakdiva Tea', 'lakdivatea.com'),
  s('shopify', 'The Beans Coffee', 'www.thebeans.lk'), s('shopify', 'Temple Grounds Coffee', 'templegroundscoffee.lk'), s('shopify', 'uStore', 'ustore.lk'),
  s('shopify', 'Soul Coffee', 'www.soulcoffee.lk'),
  s('woo', 'Sugar World', 'sugarworld.lk'), s('woo', 'Nature Fresh', 'naturefresh.lk'), s('woo', 'Nuts & Co', 'nutsandco.lk'),
  s('woo', 'Chocolate.lk', 'chocolate.lk'), s('woo', 'TNS-GO', 'tns-go.com'), s('woo', 'Bunny Cakes', 'bunnycakeslk.com'),
  s('woo', 'Cake.lk', 'cake.lk'), s('woo', 'Love Ceylon', 'love-ceylon.com'), s('woo', 'Damn Fine Coffee', 'damnfine.co'),
  s('woo', 'BreadTalk', 'breadtalk.lk'), s('woo', 'NutHouse', 'nuthouse.lk'), s('woo', 'Convenience Store', 'conveniencestore.lk'),
  s('woo', 'Korean Mini Mart', 'koreanminimart.lk'), s('woo', 'Milky Fresh Dairies', 'milkyfresh.lk'), s('woo', 'Maxies', 'www.maxies.lk'),
  s('woo', 'The Cake Factory', 'www.cakefactory.lk'), s('woo', 'Treats N Stuff', 'treatsnstuff.com'), s('woo', 'Fuel Juices', 'fuel.lk'),
  s('woo', 'Ceylon Brands', 'www.ceylonbrands.lk'), s('woo', 'MyHerbals', 'myherbals.lk'),
  w('The Chocolate House', 'thechocolatehouse.lk'), w('MD Foods', 'mdfood.lk'),
  h('Nutty Frutyss', 'nuttyfrutyss.lk', SEE.woo, '<div class="nf-card-body"', /nf-card-title"[^>]*>([^<]+)/, /currencySymbol"[^>]*>[^<]*<\/span>(?:&nbsp;|\s)*([\d,.]+)/, /nf-card-title"[^>]*href="([^"]+)"/, IMG, 1),
  h('Three Star Organic', 'threestarorganic.com', q => `/shop?q=${q}`, '<article class="p-card', /class="p-name"[^>]*>\s*<a[^>]*>([^<]+)/, /class="p-now"[^>]*>\s*Rs\.?\s*([\d,.]+)/, /href="([^"]*\/product\/[^"]+)"/),
  h('Apestore', 'www.apestore.lk', q => `/shop?q=${q}`, /<a[^>]*href="(?=\/shop\/[^"/]+\/[^"/]+"|\/product\/)/, /<h3[^>]*>([^<]+)/, />\s*Rs\.?(?:\s|<!-- -->)*([\d,.]+)/, /^([^"]+)"/, /\ssrc="([^"]+)"/),
  h('Maruwata', 'maruwata.com', q => `/search.php?query=${q}`, /search-product-image"/, /<h3>\s*<a[^>]*>([^<]+)/, /search-new-price"[^>]*>\s*Rs\.?\s*([\d,.]+)/, /<h3>\s*<a\s+href="([^"]+)"/),
  h('Noonuts', 'noonuts.com', q => `/search?controller=search&s=${q}`, '<div class="thumbnail-container"', /product-title"[^>]*>\s*<a[^>]*>([^<]+)/, /class="price"[^>]*>\s*Rs\.?\s*([\d,.]+)/, /href="([^"#]+)/),
  h('Shalanka', 'shalanka.lk', q => `/index.php?page=products&q=${q}`, /<a class="product-image"/, /<h3>\s*<a[^>]*>([^<]+)/, /<strong>\s*LKR\s*([\d,.]+)/, c => /href="([^"]+)"/.exec(c)?.[1].replace(/&amp;/g, '&')),
  // Small shops with everything on one page. The page is kept for a few hours, so these shops are asked rarely.
  all('Spice Isle', 'spiceisle.lk', '/', '<li class="card"', /class="card-link"[^>]*>([^<]+)/, /class="price-now">\s*Rs\.?\s*([\d,.]+)/, /href="(\/products\/[^"]+)"/),
  all('Sihini Spices', 'sihinispices.com', '/', '<article class="product-card"', /<h3>([^<]+)/, /product-price">\s*LKR\s*([\d,.]+)/, /href="([^"]*\/product\/[^"]+)"/),
  all('K Foods', 'kfoods.lk', '/', '<article class="pcard', /class="pcard__name"[^>]*>\s*<a[^>]*>([^<]+)/, /pcard__amount">\s*LKR\s*(?:<!-- -->)?\s*([\d,.]+)/, /href="(\/products\/[^"]+)"/),
  all('PowerCrunch', 'www.powercrunch.lk', '/en', /<article/, /<h3[^>]*>([^<]+)/, />\s*රු\.?\s*([\d,.]+)/, /href="([^"]*\/shop\/[^"]+)"/, /\ssrc="([^"]+)"/),
  all('Miss Nutri', 'missnutri.lk', '/', /class="ProductCard-module__\w+__card[ "]/, /<h3[^>]*>([^<]+)/, />\s*Rs\.?(?:\s|<!-- -->)*([\d,.]+)/, /href="(\/product\/[^"]+)"/, /\ssrc="([^"]+)"/),
  all('Coco Lanka', 'ceyloncocolanka.com', '/', '<article class="prod-card', /<h3>\s*<a[^>]*>([^<]+)/, /class="price">\s*Rs\.?\s*([\d,.]+)/, /href="([^"]*\/products\/[^"]+)"/),
  all('Ceylon Rich Products', 'www.ceylonrichproducts.com', '/products', /label-mono capitalize/, /<a[^>]*href="\/products\/[^"]+"[^>]*>([^<]+)/, />\s*([\d,.]+)(?:\s|<!-- -->)*LKR/, /href="(\/products\/[^"]+)"/, /\ssrc="([^"]+)"/, 1),
  all('Negombo Dry Fish', 'dryfish.shophere.lk', '/store/dryfish/', /<h3 class="heading-title product-name"/, /<a[^>]*>([^<]+)/, wooPrice, /href="([^"]*\/product\/[^"]+)"/, /data-src="([^"]+)"/, 1),
  all('Kavum Kokis', 'kavumkokis.com', '/shop', /shop-product-card/, /product-title-limit[^>]*>([^<]+)/, /product-price[^>]*>\s*([\d,.]+)\s*LKR/, /href="([^"]*\/product\/[^"]+)"/),
  all('Nut Shut', 'www.nutshut.lk', [1, 2, 3, 4, 5, 8].map(n => `/products.php?category=${n}`), /class="item-box shop-item/, /item-title">([^<]+)/, /<span>\s*Rs\.?\s*([\d,.]+)/, /href="(product\.php\?id=\d+)"/),
  all('Lakwimana', 'lakwimana.com', '/cakes/lakwimana-cakes-c-43_183.html', /class="productHolder/, /pr_name">\s*<a[^>]*>([^<]+)/, c => /pr_price">([\s\S]*?)<\/p>/.exec(c)?.[1].replace(/<del[\s\S]*?<\/del>/g, '').match(/Rs:?\s*([\d,.]+)/)?.[1], /href="([^"]+-p-\d+\.html)/, /data-src="([^"]+)"/),
  w('ABtronics', 'abtronics.lk'), w('Smartwatches.lk', 'smartwatches.lk'),
  h('Tudo', 'tudo.lk', q => `/products?s=${q}`, 'class="mp-mobile-shop-image"', /<h3><a[^>]*>([^<]+)</, /<strong>LKR\s*([\d,.]+)/, /href="(\/product\/[^"]+)"/),
  h('OKNET', 'oknet.lk', q => `/search/?q=${q}`, 'class="card-copy"', /<h3>([^<]+)</, /class="cur lkr"><span>LKR\s*([\d,.]+)/, /href="(\/products\/[^"]+)"/, IMG, 1),
  h('Lanka Cosmetics', 'lankacosmetics.lk', q => `/shop?q=${q}`, '<a href="https://lankacosmetics.lk/', /^[^>]*line-clamp-1[^>]*>([^<]+)</, /LKR\s*([\d,.]+)/, /^(product\/[^"]+)"/, IMG, 2),
  h('Algo', 'algo.lk', q => `/search?q=${q}`, '<a href="/', /<p class="line-clamp-2[^>]*>([^<]+)</, /text-foreground">\s*Rs\.?\s*([\d,.]+)/, /^(product\/[^"]+)"/),
  h('Lanka Chemist', 'lankachemist.com', q => `/search?q=${q}`, '<a class="flex flex-col after:absolute', /<p class="line-clamp-2[^>]*>([^<]+)</, /sr-ptag[\s\S]{0,200}?LKR\s*([\d,.]+)/, /href="(\/products\/[^"]+)"/),
  h('Sri Lanka Stores', 'www.srilankastores.com', q => `/products?search=${q}`, 'class="tp-product-title', /<a[^>]*>([^<]+)</, /product-price"\s*>\s*Rs\.?\s*([\d,.]+)/, /href="([^"]*\/products\/[^"]+)"/, IMG, 1),
  h('SellX', 'sellx.lk', q => `/shop?q=${q}`, '<h3 class="text-sm leading-snug', /<a[^>]*>([^<]+)</, />\s*Rs\.?\s*([\d,.]+)/, /href="(\/product\/[^"]+)"/, IMG, 1),
  h('Singer', 'www.singersl.com', q => `/filter?search=${q}`, 'class="card-title product__name', /<a[^>]*>([^<]+)</, /class="price"[^>]*>\s*Rs\.?\s*([\d,]+)/i, /href="([^"]*\/product\/[^"]+)"/, /card-img-top"[^>]*src="([^"]+)"/, 1),
  h('Singhagiri', 'singhagiri.lk', q => `/filter?search=${q}`, 'class="product_title"', /<a[^>]*>([^<]+)</, /class="price">\s*Rs\.?\s*([\d,]+)/i, /href="([^"]*\/product\/[^"]+)"/, IMG, 1),
  h('Softlogic', 'mysoftlogic.lk', q => `/search?search-text=${q}`, '<a href="/', /class="product_name[^>]*>(?:\s*<[^>]+>)*\s*([^<]+)</, /data-price="([\d.]+)"/, /^([^"]+\/p\/\d+)"/),
  h('Odel', 'odel.lk', q => `/search?q=${q}`, 'data-product-id="', /class="name"[^>]*>([^<]+)</, /class="price"[^>]*>\s*LKR\s*([\d,.]+)/, /href="(\/product\/\d+)"/, /data-default-src="([^"]+)"/),
  h('Glomark', 'glomark.lk', q => `/search?search-text=${q}`, 'class="product-caption"', /class="light-font">([^<]+)</, /class="clr-txt">\s*Rs\s*([\d,.]+)/, /href="([^"]+\/p\/\d+)"/, /<img class="prod-img[^>]*src="([^"]+)"/, 1),
  h('LuxuryX', 'luxuryx.lk', q => `/search?q=${q}`, 'href="https://luxuryx.lk/', /<h3[^>]*>([^<]+)</, /text-red-600">\s*LKR\s*([\d,.]+)/, /^([^"]+)"/),
  h('BigDeals', 'bigdeals.lk', q => `/search/result/list?key=${q}`, 'class="product-container"', /product-title">([^<]+)</, /price product-price"[^>]*>\s*Rs\.?\s*([\d,]+)/i, /href="([^"]+)"/, /grid-product"[^>]*src="([^"]+)"/),
  { ...h('Abans', 'buyabans.com', q => `/search/show?query=${q}`, 'class="product-list-item"', /pro-name-compact[^>]*>([^<]+)</, /class="selling-price">\s*Rs\.?\s*([\d,]+)/i, /href="([^"]+)"/, /grid-product-img"[^>]*src="([^"]+)"/), next: abansList },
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
      .map(p => ({ title: p.title, min: num(p.price_min ?? p.price), max: num(p.price_max ?? p.price), url: String(p.url).split('?')[0], image: small(p.image || p.featured_image?.url) }));
  } else if (store.type === 'woo') {
    rows = JSON.parse(body).filter(p => p.is_in_stock !== false && p.prices?.currency_code === 'LKR').map(p => {
      const d = 10 ** (p.prices.currency_minor_unit ?? 2), r = p.prices.price_range;
      return { title: p.name, min: Math.round((r?.min_amount ?? p.prices.price) / d), max: Math.round((r?.max_amount ?? p.prices.price) / d), url: p.permalink, image: p.images?.[0]?.thumbnail || p.images?.[0]?.src };
    });
  } else if (store.type === 'menu') {
    const j = JSON.parse(body);
    rows = (j.products || []).filter(p => p.left !== 0).map(p => ({ title: p.name, min: num(p.price), max: num(p.price), image: p.image,
      url: `/p/${p.id}-${String(p.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70)}` }))
      // Cookie Monster has a page per category, not per item.
      .concat((j.menu || []).map(p => {
        const all = (p.variants || []).map(v => num(v.price)).filter(n => n > 0);
        return { title: p.name, min: Math.min(...all), max: Math.max(...all), image: p.image, url: `${MENU[p.cat] || '/'}#${p.key}` };
      }));
  } else {
    const html = store.next ? JSON.parse(body).html || '' : body;
    // Keep each piece short of the next card, so one product's price never lands on another.
    const pieces = html.split(store.card);
    rows = pieces.slice(1).map((c, i) => {
      const g = f => (typeof f === 'function' ? f(c) : f.exec(c)?.[1]);
      const min = num(g(store.price));
      let url = g(store.link) || '';
      if (url && !/^(https?:|\/)/.test(url)) url = '/' + url;
      const image = store.before ? [...(pieces[i + 1 - store.before] || '').matchAll(new RegExp(store.img, 'g'))].at(-1)?.[1] : g(store.img);
      return { title: g(store.title), min, max: min, url, image };
    });
  }
  const seen = new Set();
  return rows.flatMap(r => {
    const title = plain(r.title);
    let url; try { url = new URL(r.url, `https://${store.host}`); } catch { return []; }
    if (!title || !(r.min >= 20 && r.min < 1e9) || seen.has(url.href) || url.protocol !== 'https:' ||
      url.hostname.replace(/^www\./, '') !== store.host.replace(/^www\./, '')) return [];
    seen.add(url.href);
    return [{ title, min: r.min, max: Math.max(r.min, r.max || 0), url: url.href, image: picture(r.image, store.host) }];
  });
}

const MENU = { cookies: '/cookies-sri-lanka', cakes: '/cakes-sri-lanka', gifts: '/gifts-sri-lanka', donuts: '/donuts-colombo', brownies: '/brownies-colombo', bento: '/bento-cakes-colombo', cupcakes: '/cupcakes-colombo' };
// Shopify resizes pictures on request, which keeps the results light on phones.
const small = u => (u ? `${u}${String(u).includes('?') ? '&' : '?'}width=240` : '');
export function picture(src, host) {
  if (!src) return '';
  try {
    const u = new URL(String(src).replace(/&amp;/g, '&').trim(), `https://${host}`);
    return u.protocol === 'https:' && u.href.length < 3000 ? u.href : '';
  } catch { return ''; }
}

export const seeUrl = (store, q) => `https://${store.host}${(store.see || SEE[store.type] || store.path)(encodeURIComponent(q))}`;

// Live Shopify searches are counted, so a busy minute does not get every Shopify shop refused.
// Shops with no kept list may use a few more, because they have nothing else to show.
export const live = { asked: [] };
function mayAsk(limit) {
  const now = Date.now();
  live.asked = live.asked.filter(t => now - t < 60_000);
  return live.asked.length < limit && !!live.asked.push(now);
}

// The cookie asks for rupee prices.
const SHOPIFY = { 'user-agent': UA, accept: 'application/json', cookie: 'localization=LK; cart_currency=LKR' };
export const startCatalog = () => keepFilled(STORES.filter(s => s.type === 'shopify').map(s => s.host), SHOPIFY);

// Products filed under the searched name come before ones that only mention it.
export function onShelf(rows, q) {
  const hit = rows.filter(r => matches(r.title, q));
  return [...hit.filter(r => matches(r.type, q)), ...hit.filter(r => !matches(r.type, q))].slice(0, 10)
    .map(({ type, ...r }) => ({ ...r, title: plain(r.title), image: picture(small(r.image), 'cdn.shopify.com') }));
}

// One-page shops: the page is read at most once in 6 hours, shared by every search. An old copy is used if a refresh fails.
const pages = new Map();
const gone = signal => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason), { once: true }));
function pageOf(store) {
  const had = pages.get(store.host);
  if (had && Date.now() - had.at < 6 * 3600_000) return had.rows;
  const rows = Promise.all(store.whole.map(async path => {
    const r = await fetch(`https://${store.host}${path}`, { headers: { 'user-agent': UA, accept: 'text/html' }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return parse(store, await r.text());
  })).then(all => all.flat());
  const kept = { at: Date.now(), rows };
  pages.set(store.host, kept);
  // After a failure, try again in 5 minutes.
  kept.rows = rows.catch(e => { kept.at = Date.now() - 6 * 3600_000 + 300_000; if (had) return had.rows; throw e; });
  kept.rows.catch(() => {});
  return kept.rows;
}

async function one(store, q, stop) {
  const base = { name: store.name, site: store.host.replace(/^www\./, ''), see: seeUrl(store, q) };
  const shelf = store.type === 'shopify' && getShelf(store.host);
  const kept = shelf ? onShelf(shelf.rows, q) : [];
  if (shelf?.whole || (store.type === 'shopify' && !mayAsk(shelf ? 16 : 24))) return { ...base, ok: !!shelf, items: kept };
  try {
    stop.throwIfAborted();
    const signal = AbortSignal.any([stop, AbortSignal.timeout(TIMEOUT)]);
    if (store.whole) return { ...base, ok: true, items: (await Promise.race([pageOf(store), gone(signal)])).filter(x => matches(x.title, q)) };
    const get = async path => {
      const headers = store.type === 'shopify' ? SHOPIFY : { 'user-agent': UA, accept: store.type === 'html' && !store.next ? 'text/html' : 'application/json, text/html' };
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
    if (shelf) return { ...base, ok: true, items: kept };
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

// Does a title really name this brand and model? "iPhone 16" accepts "iPhone15/16" but not "iPhone 16 Pro", "Moto G85" or "16GB".
const VARIANT = new Set(['pro', 'max', 'plus', 'ultra', 'mini', 'lite', 'fe', 'air', 'e', '+']);
const pieces = t => t.toLowerCase().replace(/(\d+(?:\.\d+)?)\s*(gb|tb|mm|cm|mah|w|kg|ml|l|inch|pcs|pc|h|d|mp|hz)\b/g, ' ')
  .match(/\d+(?:\.\d+)?|\p{L}[\p{L}\p{M}]*|[+/,&|]/gu) || [];
const variants = (list, i) => { const v = []; while (VARIANT.has(list[++i])) v.push(list[i] === '+' ? 'plus' : list[i]); return v.sort().join(); };
export function fits(title, model) {
  if (!model) return true;
  const split = x => pieces(x.replace(/pro\s*max/gi, 'pro max'));
  const t = split(title), m = split(model).filter(x => !/^[/,&|]$/.test(x)), numbered = m.some(x => /^\d/.test(x));
  return m.every((x, i) => (/^\d/.test(x) ? t.some((y, j) => y === x && variants(t, j) === variants(m, i))
    // With a model number, only the word before it counts: "Samsung Galaxy S24" also accepts "S24 case".
    : VARIANT.has(x) || (numbered && !/^\d/.test(m[i + 1] || '')) || t.includes(x)));
}

// `onShop(result, retry)` is told about each shop as it answers. `more` may bring other names for the item later.
export async function searchStores(keywords, stores = STORES, onShop = () => {}, more = null, model = null) {
  const stop = AbortSignal.timeout(DEADLINE);
  const first = await ask(stores, keywords, keywords[0], stop, onShop);
  if (more) keywords = await more;
  const need = await model;
  const exact = r => ({ ...r, items: r.items.filter(x => fits(x.title, need)) });
  let all = first.map(exact);
  // Few shops matched, so try the item's other common names in the shops that answered with nothing.
  for (const name of keywords.slice(1)) {
    if (all.filter(r => r.items.length).length >= 5) break;
    const again = await ask(stores.filter((_, i) => all[i].ok && !all[i].items.length), keywords, name, stop,
      r => { const e = exact(r); if (e.items.length) onShop(e, true); }, need);
    all = all.map(r => again.map(exact).find(a => a.site === r.site && a.items.length) || r);
  }
  return all;
}

async function ask(stores, keywords, phrase, stop, onShop, need = '') {
  const out = [];
  let next = 0;
  const worker = async () => {
    while (next < stores.length) {
      const i = next++, store = stores[i], r = await one(store, phrase, stop);
      const items = r.items.filter(x => fits(x.title, need) && keywords.some(k => matches(x.title, k))).slice(0, PER_STORE);
      out[i] = { ...r, items: items.map(x => ({ ...x, seller: r.name, site: r.site, home: `https://${store.host}`, phone: PHONES[store.host] || '', unit: '', location: '', condition: /pre.?owned|\bused\b|refurb/i.test(x.title) ? 'used' : 'new' })) };
      onShop(out[i]);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return out;
}

// The picture on an ikman ad, read from the top of the ad's own page.
export async function adPicture(url) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html' }, signal: AbortSignal.timeout(5_000) });
    if (!r.ok) return '';
    let head = '';
    const text = new TextDecoder();
    for await (const part of r.body) {
      head += text.decode(part, { stream: true });
      const m = /property="og:image"\s+content="([^"]+)"/.exec(head);
      if (m) return picture(m[1], 'ikman.lk');
      if (head.length > 300_000) break;
    }
  } catch (e) { console.warn('[ikman] picture:', e.message); }
  return '';
}
