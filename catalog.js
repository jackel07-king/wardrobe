// Product data: classification, feed import, official Shopify Storefront connector, search.
// Nothing here invents a listing, price, rating or discount: every value comes from a source.
(function (root) {
'use strict';
const COLOURS = ['black','charcoal','grey','white','cream','beige','tan','brown','navy','blue','light blue','green','olive','burgundy','red','pink','orange','yellow','purple'];
const SYN = { gray:'grey', 'off white':'white', 'off-white':'white', ivory:'cream', ecru:'cream', khaki:'olive', maroon:'burgundy', wine:'burgundy', 'sky blue':'light blue', mustard:'yellow', lavender:'purple', lilac:'purple', peach:'pink', coral:'orange', teal:'green', mint:'green', sand:'beige', camel:'tan', 'jet black':'black' };
const CATS = [
  ['Footwear', /\b(shoes?|sneakers?|trainers?|loafers?|boots?|sandals?|slippers?|slides|flip[- ]?flops?|heels|footwear)\b/],
  ['Accessories', /\b(bags?|backpacks?|duffle|caps?|hats?|beanies?|belts?|wallets?|watch(es)?|scar(f|ves)|sunglasses|socks?|gloves?|bottles?|headbands?|wristbands?|mats?|jewellery|necklaces?|rings?|tie)\b/],
  ['Dresses', /\b(dress(es)?(?! shirt| pant| shoe)|gowns?|jumpsuits?)\b/],
  ['Skirts', /\b(skirts?|skorts?)\b/],
  ['Hoodies', /\bhood(ie|ies|y)\b/],
  ['Sweatshirts', /\bsweat[- ]?shirts?\b/],
  ['Sweaters', /\b(sweaters?|cardigans?|pullovers?|knitwear)\b/],
  ['Jackets', /\b(jackets?|blazers?|coats?|bombers?|parkas?|windbreakers?|gilets?|shackets?|overshirts?)\b/],
  ['Cargo pants', /\bcargos?\b(?!.*\bshorts\b)/],
  ['Jeans', /\b(jeans|denim pants?)\b/],
  ['Shorts', /\bshorts\b/],
  ['Trousers', /\b(trousers?|pants?|chinos?|joggers?|leggings?|tights|track ?pants?|slacks|palazzos?)\b/],
  ['T-shirts', /\b(t[- ]?shirts?|tees?|polos?|jerseys?)\b/],
  ['Shirts', /\bshirts?\b/],
  ['Tops', /\b(tops?|blouses?|camisoles?|tank|crop|bodysuits?|corsets?|sports bra|bra)\b/],
];
const STYLE_RULES = {
  Baggy:/\b(baggy|wide[- ]leg|loose fit|balloon|parachute)\b/, Bootcut:/\b(boot ?cut|flared?)\b/, Oversized:/\b(over ?sized?|boxy|drop[- ]shoulder)\b/,
  Streetwear:/\b(street|graphic|cargo|baggy|oversized|sneakers?|bomber|varsity)\b/, Minimalist:/\b(minimal|solid|plain|basic|essential)\b/,
  'Old money':/\b(old money|linen|cable[- ]knit|oxford|loafers?|pleated|polo|knit blazer)\b/, Y2K:/\b(y2k|baby tee|low[- ]rise|rhinestone)\b/,
  Techwear:/\b(tech ?wear|water[- ]?proof|water[- ]repellent|utility|tactical|shell)\b/,
  Athleisure:/\b(athleisure|joggers?|track|sweat|hoodie|leggings?)\b/, Casual:/\b(casual|tee|t-shirt|denim|jeans|everyday)\b/,
  'Smart casual':/\b(smart casual|chinos?|oxford|polo|blazer|loafers?)\b/, Vintage:/\b(vintage|retro|washed|acid wash)\b/,
  Layered:/\b(layer|overshirt|shacket|jacket|cardigan|gilet|hoodie)\w*\b/, Formal:/\b(formal|blazer|suit|dress shirt|office|tuxedo)\b/
};
const ATHLETIC = /\b(athletic|athleisure|gym|running|runner|training|sports?|sportswear|performance|compression|dry[- ]?fit|workout|yoga|football|cricket|badminton|tennis|basketball|track ?(pants?|suit|jacket)|jersey)\b/;

const text = s => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const safeUrl = u => /^https?:\/\/[^\s"'<>]+$/i.test(String(u || '').trim()) ? String(u).trim() : '';
function coloursIn(s) {
  let t = ' ' + String(s || '').toLowerCase().replace(/[^a-z -]/g, ' ') + ' ';
  const out = [];
  for (const [k, v] of Object.entries(SYN)) if (t.includes(' ' + k + ' ')) { out.push(v); t = t.replace(' ' + k + ' ', ' '); }
  for (const c of [...COLOURS].sort((a, b) => b.length - a.length)) if (t.includes(' ' + c + ' ')) { out.push(c); t = t.replace(' ' + c + ' ', ' '); }
  return [...new Set(out)];
}
const categoryOf = s => (CATS.find(r => r[1].test(String(s).toLowerCase())) || [''])[0];
const stylesOf = s => Object.keys(STYLE_RULES).filter(k => STYLE_RULES[k].test(String(s).toLowerCase()));
function genderOf(s, cat) {
  const t = String(s || '').toLowerCase();
  if (/\b(unisex)\b/.test(t)) return 'unisex';
  const w = /\b(women'?s?|woman|ladies|female|girls?)\b/.test(t), m = /\b(men'?s?|man|male|boys?)\b/.test(t);
  if (w !== m) return w ? 'women' : 'men';
  return cat === 'Dresses' || cat === 'Skirts' ? 'women' : 'unisex';
}
// Rupee amounts only. A value marked with another currency returns null (never converted or guessed).
function inr(v) {
  if (typeof v === 'number') return v > 0 && isFinite(v) ? v : null;
  const s = String(v ?? '').trim();
  if (!s || /[$€£¥]|\b(usd|eur|gbp|aed|sgd|aud|cad|jpy)\b/i.test(s)) return null;
  const m = s.replace(/,/g, '').replace(/^(₹|rs\.?|inr|mrp)\s*:?\s*/i, '').match(/^(\d+(\.\d+)?)\s*(inr|rs\.?|\/-)?$/i);
  return m && +m[1] > 0 ? +m[1] : null;
}
const discount = p => p.mrp && p.price && p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;

// raw source record -> product, or null if it lacks a name, link or rupee price
function normalise(r) {
  const title = text(r.title).slice(0, 180), url = safeUrl(r.url), price = inr(r.price);
  if (!title || !url || !price) return null;
  const desc = text(r.desc).slice(0, 500), hay = [title, r.type].join(' ');
  const category = categoryOf(title) || categoryOf(r.type) || 'Other';
  const mrp = inr(r.mrp);
  let colours = coloursIn([].concat(r.colours || []).join(' '));
  if (!colours.length) colours = coloursIn(title);
  const rating = +r.rating > 0 && +r.rating <= 5 ? +r.rating : null;
  return {
    id: 'p_' + hash(url.split('#')[0]), title, brand: text(r.brand) || text(r.source), source: text(r.source) || 'Imported feed', url,
    image: safeUrl(r.image), price, mrp: mrp && mrp > price ? mrp : null, sizes: [...new Set([].concat(r.sizes || []).map(text).filter(Boolean))],
    colours, category, gender: genderOf([r.gender, title, r.type].join(' '), category),
    styles: stylesOf(hay + ' ' + (r.tags || '')), athletic: ATHLETIC.test((hay + ' ' + (r.tags || '') + ' ' + desc.slice(0, 160)).toLowerCase()),
    desc, rating, reviews: rating && +r.reviews > 0 ? Math.round(+r.reviews) : null,
    added: Date.parse(r.added) || 0, best: r.best > 0 ? +r.best : 0, checked: r.checked || Date.now()
  };
}
function hash(s) { let h = 2166136261, g = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = Math.imul(h ^ c, 16777619); g = Math.imul(g, 33) ^ c; } return (h >>> 0).toString(36) + (g >>> 0).toString(36); }

// Same link, or same brand + name + price + colour from another feed, is one product. Sizes are merged.
function dedupe(list) {
  const seen = new Map(), out = [];
  for (const p of list) {
    const k2 = [p.brand, p.title, p.price, p.colours.join()].join('|').toLowerCase().replace(/[^a-z0-9|,]/g, '');
    const hit = seen.get(p.id) || seen.get(k2);
    if (hit) { hit.sizes = [...new Set([...hit.sizes, ...p.sizes])]; hit.best = hit.best || p.best; hit.added = hit.added || p.added; if (!hit.image) hit.image = p.image; continue; }
    const c = { ...p, sizes: [...p.sizes] }; seen.set(p.id, c); seen.set(k2, c); out.push(c);
  }
  return out;
}

// ---------- affiliate / product feeds ----------
function parseCSV(s) {
  const rows = []; let row = [], cell = '', q = false;
  const delim = (s.split('\n')[0].match(/\t/g) || []).length > 2 ? '\t' : ',';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && !cell) q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  const head = (rows.shift() || []).map(h => h.replace(/^\uFEFF/, '').trim());
  return rows.filter(r => r.some(Boolean)).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
function parseXML(s) {
  const doc = new DOMParser().parseFromString(s, 'application/xml');
  if (doc.querySelector('parsererror')) throw Error('The XML feed is not well formed.');
  return [...doc.querySelectorAll('item, entry, product')].map(n => {
    const o = {};
    for (const c of n.children) { const k = c.localName; const v = c.getAttribute('href') && !c.textContent.trim() ? c.getAttribute('href') : c.textContent.trim(); o[k] = o[k] ? o[k] + ',' + v : v; }
    return o;
  });
}
function parseFeed(s, sourceName) {
  s = s.trim();
  let rows;
  if (s[0] === '<') rows = parseXML(s);
  else if (s[0] === '[' || s[0] === '{') { const j = JSON.parse(s); rows = Array.isArray(j) ? j : j.products || j.items || []; }
  else rows = parseCSV(s);
  const groups = new Map();
  let skipped = 0;
  for (const row of rows) {
    const o = {}; for (const [k, v] of Object.entries(row)) o[k.toLowerCase().replace(/^g:/, '').replace(/[\s-]+/g, '_')] = v;
    const get = (...k) => { for (const x of k) if (o[x] != null && o[x] !== '') return o[x]; return ''; };
    const avail = String(get('availability', 'in_stock', 'stock_status')).toLowerCase();
    if (/out.?of.?stock|^(false|no|0)$/.test(avail)) { skipped++; continue; }
    const cur = String(get('currency'));
    if (cur && !/^(inr|₹|rs\.?)$/i.test(cur)) { skipped++; continue; }
    const sale = get('sale_price', 'discounted_price', 'selling_price', 'offer_price'), base = get('price', 'current_price');
    const list = v => Array.isArray(v) ? v : String(v).split(/[,|;]/).filter(Boolean);
    const p = normalise({
      title: get('title', 'name', 'product_name', 'product_title'), url: get('affiliate_link', 'deeplink', 'url', 'link', 'product_url'),
      image: get('image', 'image_link', 'image_url', 'imageurl', 'product_image'), price: sale || base,
      mrp: get('mrp', 'original_price', 'retail_price', 'compare_at_price') || (sale ? base : ''),
      brand: get('brand', 'manufacturer'), source: get('source', 'retailer', 'merchant', 'store') || sourceName,
      type: get('category', 'product_type', 'google_product_category'), gender: get('gender'), sizes: list(get('sizes', 'size')),
      colours: list(get('colours', 'colour', 'color')), desc: get('desc', 'description'), rating: get('rating', 'average_rating'),
      reviews: get('reviews', 'review_count', 'ratings_count'), added: get('added', 'date_added', 'created_at'), best: get('best', 'bestseller_rank'), tags: get('tags'),
      checked: +get('checked') || Date.now()
    });
    if (!p) { skipped++; continue; }
    const g = (get('item_group_id') || p.url) + '|' + p.colours.join();
    const had = groups.get(g);
    if (had) had.sizes = [...new Set([...had.sizes, ...p.sizes])]; else groups.set(g, p);
  }
  return { products: dedupe([...groups.values()]), skipped, rows: rows.length };
}

// ---------- Shopify Storefront API (official, tokenless) ----------
const API = '2026-10';
const domainOf = s => String(s || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase();
async function shopify(src, { q = '', sort = q ? 'RELEVANCE' : 'BEST_SELLING', reverse = false, n = 20 } = {}, fetcher = fetch) {
  const domain = domainOf(src.domain);
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) throw Error('Enter a store address such as brand.com');
  const query = `query($q:String,$n:Int!,$s:ProductSortKeys,$r:Boolean,$v:Int!) @inContext(country:IN){
    products(first:$n,query:$q,sortKey:$s,reverse:$r){nodes{title handle vendor productType createdAt description onlineStoreUrl
    featuredImage{url} variants(first:$v){nodes{availableForSale selectedOptions{name value} price{amount currencyCode} compareAtPrice{amount}}}}}}`;
  let j, count = n, v = 20;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 9000);
    try {
      const r = await fetcher(`https://${domain}/api/${API}/graphql.json`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify({ query, variables: { q: q || null, n: count, s: sort, r: reverse, v } }) });
      if (!r.ok) throw Error('Store replied with error ' + r.status);
      j = await r.json();
    } finally { clearTimeout(t); }
    if (j.errors && j.errors.some(e => e.extensions && e.extensions.code === 'MAX_COMPLEXITY_EXCEEDED')) { count = Math.ceil(count / 2); v = Math.ceil(v * .7); continue; }
    break;
  }
  if (j.errors) throw Error(j.errors[0].message);
  return j.data.products.nodes.map((p, i) => {
    const vs = p.variants.nodes.filter(x => x.availableForSale && x.price.currencyCode === 'INR');
    if (!vs.length) return null;
    const cheap = vs.reduce((a, b) => +b.price.amount < +a.price.amount ? b : a);
    const opt = re => vs.flatMap(x => x.selectedOptions.filter(o => re.test(o.name)).map(o => o.value));
    return normalise({ title: p.title, url: p.onlineStoreUrl || `https://${domain}/products/${p.handle}`, image: p.featuredImage && p.featuredImage.url,
      price: +cheap.price.amount, mrp: cheap.compareAtPrice ? +cheap.compareAtPrice.amount : null, brand: p.vendor, source: src.name || domain,
      type: p.productType, gender: src.gender, sizes: opt(/size/i), colours: opt(/colou?r/i), desc: p.description, added: p.createdAt,
      best: sort === 'BEST_SELLING' ? i + 1 : 0 });
  }).filter(Boolean);
}

// ---------- search ----------
const CAT_WORDS = [['Cargo pants','cargo pants|cargo pant|cargos|cargo'],['T-shirts','t-shirts|t-shirt|t shirts|t shirt|tshirts|tshirt|tees|tee'],['Sweatshirts','sweatshirts|sweatshirt'],['Hoodies','hoodies|hoodie'],['Jackets','jackets|jacket|blazers|blazer|coat'],['Jeans','jeans|denim'],['Shorts','shorts'],['Trousers','trousers|trouser|pants|joggers|jogger|leggings|chinos|track pants'],['Dresses','dresses|dress'],['Skirts','skirts|skirt'],['Shirts','shirts|shirt'],['Footwear','footwear|shoes|shoe|sneakers|sneaker|boots|loafers|sandals'],['Accessories','accessories|accessory|bag|backpack|cap|belt|socks|watch'],['Tops','tops|top|blouse|sports bra'],['Sweaters','sweaters|sweater|cardigan']];
const STYLE_WORDS = ['smart casual','old money','baggy','bootcut','oversized','streetwear','minimalist','y2k','techwear','athleisure','casual','vintage','layered','formal'];
function parseQuery(q, brands = []) {
  let t = ' ' + String(q).toLowerCase().replace(/[^a-z0-9₹ -]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const out = { colours: [], categories: [], styles: [], brands: [], gender: '', athletic: false, max: 0, min: 0, words: [] };
  const take = w => { const k = ' ' + w + ' '; if (!t.includes(k)) return false; t = t.replace(k, ' '); return true; };
  let m = t.match(/ (?:under|below|less than) ₹? ?(\d+) /); if (m) { out.max = +m[1]; t = t.replace(m[0], ' '); }
  m = t.match(/ (?:above|over) ₹? ?(\d+) /); if (m) { out.min = +m[1]; t = t.replace(m[0], ' '); }
  for (const b of brands) if (b && take(b.toLowerCase())) out.brands.push(b);
  for (const s of STYLE_WORDS) if (take(s)) out.styles.push(s[0].toUpperCase() + s.slice(1));
  if (take('boot cut')) out.styles.push('Bootcut');
  for (const w of ['athletic','gym','running','training','sportswear','sports','compression','performance','workout']) if (take(w)) { out.athletic = true; if (!['athletic','sportswear','sports'].includes(w)) out.words.push(w); }
  for (const [c, alts] of CAT_WORDS) for (const a of alts.split('|')) if (take(a)) { if (!out.categories.includes(c)) out.categories.push(c); }
  for (const w of ['womens','women s','women','ladies']) if (take(w)) out.gender = 'women';
  for (const w of ['mens','men s','men']) if (take(w)) out.gender = 'men';
  out.colours = coloursIn(t);
  for (const c of [...out.colours, ...Object.keys(SYN)]) take(c);
  out.words.push(...t.trim().split(' ').filter(w => w && !['for','the','a','of','in','s','and','with','outfit','wear'].includes(w)));
  return out;
}
const fitsGender = (p, g) => !g || g === 'all' || p.gender === g || p.gender === 'unisex';
function score(p, q) {
  const hay = (p.title + ' ' + p.brand + ' ' + p.category).toLowerCase();
  if (!fitsGender(p, q.gender) || (q.max && p.price > q.max) || (q.min && p.price < q.min)) return -1;
  if (q.categories.length && !q.categories.includes(p.category)) return -1;
  if (q.colours.length && !q.colours.some(c => p.colours.includes(c))) return -1;
  if (q.brands.length && !q.brands.includes(p.brand)) return -1;
  if (q.athletic && !p.athletic) return -1;
  let s = 1;
  for (const st of q.styles) { if (p.styles.includes(st)) s += 5; else if (['Baggy','Bootcut','Oversized'].includes(st)) return -1; }
  for (const w of q.words) { if (hay.includes(w)) s += 3; else if (p.desc.toLowerCase().includes(w)) s += 1; else s -= 1.5; }
  if (q.words.length && s <= 1 - q.words.length * 1.5 && !q.categories.length && !q.colours.length && !q.styles.length && !q.athletic) return -1;
  return Math.max(0.1, s);
}
// "black tee with cargo pants" -> one result group per piece
function search(list, query, brands) {
  const parts = String(query).split(/\s+(?:with|and|\+|&)\s+|\s*\+\s*/i).filter(Boolean);
  const parsed = parts.map(s => parseQuery(s, brands));
  const combo = parts.length > 1 && parsed.every(p => p.categories.length);
  return (combo ? parts.map((s, i) => [s, parsed[i]]) : [[query, parseQuery(query, brands)]]).map(([label, q]) => ({ label, q,
    items: list.map(p => [score(p, q), p]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0] || a[1].price - b[1].price).map(x => x[1]) }));
}

const api = { COLOURS, STYLE_RULES, normalise, dedupe, parseCSV, parseFeed, shopify, domainOf, parseQuery, search, coloursIn, categoryOf, stylesOf, genderOf, inr, discount, safeUrl, fitsGender };
if (typeof module !== 'undefined') module.exports = api; else root.Catalog = api;
})(this);
