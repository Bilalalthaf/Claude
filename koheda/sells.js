import { PHONES } from './phones.js';
import { seeUrl, STORES } from './stores.js';

// What each shop mainly sells, best places first. Used to suggest shops when no site has a match.
export const SELLS = {
  'general': 'mysoftlogic.lk bigdeals.lk buyabans.com tudo.lk www.mirrormirror.lk lino.lk shoppingkingdom.lk safetrade.lk wish.lk smartshoppers.lk shopzee.lk genuineproduct247.com perfect.lk mongo.lk mystuffs.lk thilakawardhana.com odel.lk whoweare.lk',
  'electronics and phones': 'simplytek.lk dialcom.lk presentsolution.lk idealz.lk onei.lk luxuryx.lk mymemorylk.com gadgetasia.lk haylou.lk smartwatches.lk wish.lk mongo.lk perfect.lk mystuffs.lk mysoftlogic.lk www.singersl.com singhagiri.lk buyabans.com bigdeals.lk',
  'computers and gaming': 'laptop.lk sellx.lk www.mskcomputers.lk www.redragon.lk abtronics.lk simplytek.lk luxuryx.lk onei.lk www.singersl.com',
  'cameras and electronic parts': 'abtronics.lk chinahub.lk gadgetasia.lk onei.lk',
  'home appliances': 'www.singersl.com singhagiri.lk buyabans.com mysoftlogic.lk bigdeals.lk uhome.lk mystuffs.lk idealz.lk tudo.lk',
  'furniture and home': 'agc.lk edys.lk uhome.lk betabuystore.lk mysoftlogic.lk www.singersl.com tudo.lk odel.lk homemart.lk shopzee.lk smartshoppers.lk',
  'kitchen and household': 'betabuystore.lk tns-go.com uhome.lk edys.lk agc.lk homemart.lk shopzee.lk smartshoppers.lk genuineproduct247.com glomark.lk odel.lk',
  'hardware, tools and garden': 'homemart.lk www.ceylonagri.lk chinahub.lk genuineproduct247.com tudo.lk safetrade.lk bigdeals.lk',
  'vehicle parts': 'www.sparehub.lk homemart.lk tudo.lk safetrade.lk',
  'women clothing': 'kellyfelder.com mimosaforever.com gflock.lk zigzag.lk www.arienti.lk lauralclothing.lk oknet.lk fashionbug.lk coolplanet.lk www.thirteen31.com odel.lk amante.lk akira.lk gleamonline.lk www.unikwear.lk fashionmarket.lk www.srilankastores.com thilakawardhana.com',
  'men clothing': 'hameedia.com signature.lk emerald.lk viento.lk incarnage.com tryclothing.lk fashionbug.lk coolplanet.lk www.thirteen31.com odel.lk thilakawardhana.com thebrandhub.lk',
  'shoes, bags, jewellery and watches': 'www.mirrormirror.lk thepatchee.lk vecno.lk thebrandhub.lk coolplanet.lk fashionbug.lk odel.lk smartwatches.lk www.sunonline.lk thilakawardhana.com',
  'beauty and perfume': 'essentials.lk cosmetics.lk essence.lk peacock.lk lankacosmetics.lk luvesence.com revlon.lk rohto.lk odel.lk lankachemist.com',
  'pharmacy and health': 'lankachemist.com newlankapharmacy.lk essentials.lk essence.lk peacock.lk glomark.lk',
  'baby and toys': 'kidzcare.lk babyplanet.lk www.littlestyles.lk babybear.lk algo.lk panther.lk lino.lk tweeline.lk shoppingkingdom.lk safetrade.lk',
  'books and stationery': 'books.lk bargainbooks.lk books4life.lk tweeline.lk notely.lk shanscraftsstore.com panther.lk shoppingkingdom.lk babybear.lk',
  'arts, crafts and gifts': 'shanscraftsstore.com souvenir.lk www.srilankastores.com www.sunonline.lk whoweare.lk notely.lk',
  'groceries and household supplies': 'spar2u.lk glomark.lk ustore.lk conveniencestore.lk thegrocerybasketsl.com ebuyonline.lk uos.lk www.apestore.lk threestarorganic.com maruwata.com tudo.lk bigdeals.lk www.srilankastores.com shalanka.lk',
  'fresh food, fish, milk and meals': 'spar2u.lk glomark.lk bringmaalu.lk milkyfresh.lk www.maxies.lk threestarorganic.com www.ceylonagri.lk dryfish.shophere.lk ceyloncocolanka.com fuel.lk',
  'sweets, chocolate and cakes': 'chocolate.lk thechocolatehouse.lk sugarworld.lk www.cookiemonster.lk cake.lk www.cakefactory.lk lakwimana.com breadtalk.lk treatsnstuff.com bunnycakeslk.com tns-go.com kavumkokis.com thegrocerybasketsl.com conveniencestore.lk spar2u.lk glomark.lk',
  'tea, coffee, spices and nuts': 'lakdivatea.com love-ceylon.com www.thebeans.lk www.soulcoffee.lk damnfine.co templegroundscoffee.lk spiceisle.lk sihinispices.com nuthouse.lk nutsandco.lk naturefresh.lk nuttyfrutyss.lk www.nutshut.lk noonuts.com myherbals.lk www.ceylonbrands.lk spar2u.lk',
  'health food, sauces and imported food': 'www.powercrunch.lk missnutri.lk koreanminimart.lk kfoods.lk mdfood.lk www.ceylonrichproducts.com uos.lk nuthouse.lk conveniencestore.lk thegrocerybasketsl.com',
  'sports and fitness': 'www.sportsshop.lk incarnage.com odel.lk safetrade.lk tudo.lk',
  'pets, fish and plants': 'petmart.lk goldenaquaria.lk minipuraaqua.lk aquafintraders.com www.ceylonagri.lk glomark.lk',
};
export const KINDS = Object.keys(SELLS);

// Two very large shops that do not allow automatic searching, so they are only linked.
const big = q => [
  { name: 'Daraz', site: 'daraz.lk', see: `https://www.daraz.lk/catalog/?q=${encodeURIComponent(q)}`, phone: '' },
  { name: 'Kapruka', site: 'kapruka.com', see: `https://www.kapruka.com/searchLocal/searchEngine.jsp?searchQuery=${encodeURIComponent(q)}`, phone: '' },
];
// Two supermarkets whose own sites cannot be searched automatically, so they are only linked for food and groceries.
const FOOD = /grocer|food|sweets|spices/;
const supermarkets = [
  { name: 'Keells', site: 'keellssuper.com', see: 'https://www.keellssuper.com/', phone: '0112303500' },
  { name: 'Cargills Online', site: 'cargillsonline.com', see: 'https://cargillsonline.com/', phone: '' },
];

// The 20 likeliest shops for an item: those for its kinds first, then Daraz, Kapruka and ikman, then general shops.
export function likely(q, kinds = [], ikman = null) {
  const pick = k => (SELLS[k] || '').split(' ').map(h => STORES.find(s => s.host === h)).filter(Boolean)
    .map(s => ({ name: s.name, site: s.host.replace(/^www\./, ''), see: seeUrl(s, q), phone: PHONES[s.host] || '' }));
  const seen = new Set();
  return [...(kinds.some(k => FOOD.test(k)) ? supermarkets : []), ...kinds.flatMap(pick).slice(0, 15), ...big(q), ...(ikman ? [ikman] : []), ...pick('general'), ...pick('electronics and phones')]
    .filter(s => !seen.has(s.site) && seen.add(s.site)).slice(0, 20);
}
