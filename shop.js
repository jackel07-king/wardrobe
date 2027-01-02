// Storefront: routing, home page, collections, search, cart, styles, layering and feedback.
const rupee = n => '₹' + Math.round(n).toLocaleString('en-IN');
function cost(prices) { const ok = prices.map(Catalog.inr).filter(Boolean); return ok.length ? 'Outfit cost ' + rupee(ok.reduce((a, b) => a + b, 0)) + (ok.length < prices.length ? ` <small>(${ok.length} of ${prices.length} priced)</small>` : '') : '<span class="mute">No prices added yet</span>'; }

const SHOP_CATS = ['Tops','T-shirts','Shirts','Hoodies','Sweatshirts','Jackets','Jeans','Cargo pants','Trousers','Shorts','Dresses','Skirts','Footwear','Accessories'];
const has = s => p => p.styles.includes(s), cat = (...c) => p => c.includes(p.category), both = (a, b) => p => a(p) && b(p);
const COMMON = { 'T-shirts': cat('T-shirts'), Shirts: cat('Shirts'), Hoodies: cat('Hoodies'), Sweatshirts: cat('Sweatshirts'), Jackets: cat('Jackets'), Jeans: cat('Jeans'), 'Baggy jeans': both(cat('Jeans'), has('Baggy')), 'Bootcut jeans': both(cat('Jeans'), has('Bootcut')) };
const TAIL = { 'Formal wear': has('Formal'), Streetwear: has('Streetwear'), Athleisure: has('Athleisure'), Footwear: cat('Footwear'), Accessories: cat('Accessories') };
const SECTIONS = {
  men: { title: 'Men', subs: { 'T-shirts': COMMON['T-shirts'], 'Oversized T-shirts': both(cat('T-shirts'), has('Oversized')), ...COMMON, 'Cargo pants': cat('Cargo pants'), ...TAIL } },
  women: { title: 'Women', subs: { Tops: cat('Tops'), ...COMMON, Dresses: cat('Dresses'), Skirts: cat('Skirts'), ...TAIL } },
  athletics: { title: 'Athletics', subs: Object.fromEntries(Object.entries({
    'Gym wear': /gym|workout/, Running: /running|runner/, Training: /training|train\b/, Sportswear: /sport|jersey|football|cricket|badminton|tennis/,
    'Compression wear': /compression/, 'Athletic shoes': null, 'Sports accessories': null, 'Performance clothing': /performance|dry.?fit|moisture|sweat.?wicking/
  }).map(([k, re]) => [k, k === 'Athletic shoes' ? cat('Footwear') : k === 'Sports accessories' ? cat('Accessories') : p => re.test((p.title + ' ' + p.desc).toLowerCase())])) }
};
const STYLE_INFO = {
  Baggy: ['Relaxed volume through the leg.', 'black t-shirt with baggy jeans'], Bootcut: ['Fitted at the thigh, opening over the shoe.', 'white shirt with bootcut jeans'],
  Oversized: ['Dropped shoulders and room to move.', 'oversized t-shirt with cargo pants'], Streetwear: ['Graphics, cargos and statement sneakers.', 'black hoodie with cargo pants'],
  Minimalist: ['Solid neutrals, clean lines.', 'white t-shirt with black trousers'], 'Old money': ['Knitwear, linen, pleats and loafers.', 'cream shirt with beige trousers'],
  Y2K: ['Baby tees, low rises, a little shine.', 'pink top with baggy jeans'], Techwear: ['Utility pockets and weather-ready shells.', 'black jacket with black cargo pants'],
  Athleisure: ['Gym comfort, worn all day.', 'grey sweatshirt with joggers'], Casual: ['The everyday uniform.', 'white t-shirt with blue jeans'],
  'Smart casual': ['Polished without a suit.', 'navy polo with beige chinos'], Vintage: ['Washed fabrics and retro cuts.', 'vintage t-shirt with blue jeans'],
  Layered: ['Depth from two, three or four pieces.', 'white t-shirt and navy shirt and black jacket']
};
const RETAILERS = [
  ['Nike', q => 'https://www.nike.com/in/w?q=' + q], ['Puma', q => 'https://in.puma.com/in/en/search?q=' + q], ['Adidas', q => 'https://www.adidas.co.in/search?q=' + q],
  ['Decathlon', q => 'https://www.decathlon.in/search?query=' + q], ['Performax (AJIO)', q => 'https://www.ajio.com/search/?text=performax%20' + q], ['Myntra', q => 'https://www.myntra.com/' + q.replace(/%20/g, '-') + '?rawQuery=' + q]
];
const KEY = '<svg class="key" viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="12" r="4.5"/><circle cx="8" cy="12" r="1.2"/><path d="M12.5 12H22M18 12v3.5M21 12v2.5"/></svg>';

// ---------- catalogue ----------
const Cat = { live: new Map(), published: [], loading: false, errors: [], all: [] };
const stores = () => { const m = new Map(); [...(CONFIG.stores || []), ...S.stores].forEach(s => m.set(Catalog.domainOf(s.domain), s)); return [...m.values()]; };
function rebuild() {
  Cat.all = Catalog.dedupe([...Cat.published, ...S.feeds.flatMap(f => f.products), ...[...Cat.live.values()]]);
  // carry fresh prices into the cart and saved list
  const by = new Map(Cat.all.map(p => [p.id, p])); let changed = false;
  for (const l of S.cart) { const p = by.get(l.p.id); if (p && p.checked > l.p.checked) { if (p.price !== l.p.price) l.was = l.p.price; l.p = p; changed = true; } }
  if (changed) persist('cart');
}
const addLive = list => list.forEach(p => { const old = Cat.live.get(p.id); Cat.live.set(p.id, { ...p, best: p.best || (old && old.best) || 0 }); });
async function fromStores(opts) {
  const results = await Promise.allSettled(stores().map(s => Catalog.shopify(s, opts)));
  Cat.errors = [];
  results.forEach((r, i) => r.status === 'fulfilled' ? addLive(r.value) : Cat.errors.push((stores()[i].name || stores()[i].domain) + ': ' + (r.reason.name === 'AbortError' ? 'timed out' : r.reason.message)));
}
async function loadCatalogue() {
  Cat.loading = true; rebuild(); render();
  try { const r = await fetch('catalog.json'); if (r.ok) Cat.published = Catalog.parseFeed(await r.text(), 'Catalogue').products; } catch (e) {}
  await Promise.all([fromStores({ sort: 'BEST_SELLING' }), fromStores({ sort: 'CREATED_AT', reverse: true })]);
  Cat.loading = false; rebuild(); softRender();
}
const findProduct = id => Cat.all.find(p => p.id === id) || (S.cart.find(l => l.p.id === id) || {}).p || S.saved.find(p => p.id === id) || S.history.find(p => p.id === id);
const persist = k => save(k, { list: S[k] });

// ---------- cart, saved, history ----------
function addToCart(p, size) {
  if (!size && p.sizes.length === 1) size = p.sizes[0];
  if (!size && p.sizes.length > 1) { location.hash = 'product/' + p.id; notify('Choose a size first.'); return; }
  const line = S.cart.find(l => l.p.id === p.id && l.size === (size || ''));
  if (line) line.qty = Math.min(20, line.qty + 1); else S.cart.push({ p, size: size || '', qty: 1 });
  persist('cart'); notify('Added to cart'); paintNav();
}
function cartWish(id) {
  const i = S.items.find(x => x.id === id), price = Catalog.inr(i.price);
  if (!price) return notify('Add this item’s price in ₹ first, then add it to the cart.');
  const known = Cat.all.find(p => i.url && p.url === i.url);
  addToCart(known || { id: 'w_' + i.id, title: i.name, brand: i.brand || 'Your wishlist', source: 'Your wishlist', url: Catalog.safeUrl(i.url), image: i.img, price, mrp: null, sizes: i.size ? [i.size] : [], colours: [i.colour], category: i.cat, styles: [], desc: '', checked: Date.now(), mine: true }, i.size);
}
async function markOwned(id) { await update(id, { wishlist: false, bought: iso(new Date()) }); st.open = S.items.find(x => x.id === id); render(); }
function toggleSave(p) { const i = S.saved.findIndex(x => x.id === p.id); i < 0 ? S.saved.unshift(p) : S.saved.splice(i, 1); persist('saved'); }
function viewed(p) { S.history = [p, ...S.history.filter(x => x.id !== p.id)].slice(0, 40); persist('history'); }
let noteTimer;
function notify(t) { const n = document.getElementById('note'); n.textContent = t; n.classList.add('on'); clearTimeout(noteTimer); noteTimer = setTimeout(() => n.classList.remove('on'), 2600); }

// ---------- product cards ----------
const stars = p => p.rating ? `<div class="rate">★ ${p.rating.toFixed(1)}${p.reviews ? ` <span class="mute">(${p.reviews.toLocaleString('en-IN')})</span>` : ''}</div>` : '';
const priceLine = p => `<span class="pr">${rupee(p.price)}</span>${p.mrp ? ` <s class="mute">${rupee(p.mrp)}</s> <span class="off">${Catalog.discount(p)}% off</span>` : ''}`;
const img = (src, alt, w = 480) => src ? `<img loading="lazy" decoding="async" src="${esc(/cdn\.shopify\.com|\/cdn\/shop\//.test(src) ? src + (src.includes('?') ? '&' : '?') + 'width=' + w : src)}" alt="${esc(alt)}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'noimg',textContent:'Image unavailable'}))">` : '<span class="noimg">No image from source</span>';
function card(p, why) {
  const saved = S.saved.some(x => x.id === p.id);
  return `<article class="pc"><a class="ph" href="#product/${esc(p.id)}">${img(p.image, p.title)}<span class="src">${esc(p.source)}</span></a>
  <button class="heart${saved ? ' on' : ''}" data-act="save" data-id="${esc(p.id)}" aria-label="Save" aria-pressed="${saved}">${saved ? '♥' : '♡'}</button>
  <div class="pb"><span class="br">${esc(p.brand)}</span><a class="tt" href="#product/${esc(p.id)}">${esc(p.title)}</a><div>${priceLine(p)}</div>${stars(p)}
  <div class="sz">${p.sizes.length ? 'Sizes ' + esc(p.sizes.slice(0, 7).join(' · ')) : 'Sizes on retailer site'}</div>${p.desc ? `<p class="ds">${esc(p.desc)}</p>` : ''}${why ? `<div class="why">${esc(why)}</div>` : ''}
  <div class="acts"><button data-act="cart" data-id="${esc(p.id)}">${KEY} Cart</button><a href="${esc(p.url)}" target="_blank" rel="noopener sponsored">View on site ↗</a></div></div></article>`;
}
const grid = (list, cls = '') => `<div class="pgrid ${cls}">${list.map(x => x.p ? card(x.p, x.why) : card(x)).join('')}</div>`;
const rail = list => grid(list, 'rail');
const head = (title, link, label = 'View all') => `<div class="sh"><h2>${title}</h2>${link ? `<a href="${link}">${label} →</a>` : ''}</div>`;
const retailerLinks = q => `<div class="chips">${RETAILERS.map(([n, u]) => `<a class="chip" target="_blank" rel="noopener" href="${u(encodeURIComponent(q))}">${n} ↗</a>`).join('')}</div>`;
const connectCard = () => `<div class="card connect"><h3>No live products yet</h3><p class="mute">Atelier only shows real listings. Connect a brand’s store or import a retailer’s product feed to fill these shelves.</p><p class="row"><a class="btn" href="#sources">Add a product source</a></p></div>`;
const status = () => (Cat.loading ? '<p class="mute">Loading live products…</p>' : '') + (Cat.errors.length ? `<div class="card err">Some stores could not be reached: ${esc(Cat.errors.join('; '))}</div>` : '');

// ---------- filters ----------
const filters = {};
function filtered(list, key) {
  const f = filters[key] || {};
  let out = list.filter(p => (!f.brand || p.brand === f.brand) && (!f.source || p.source === f.source) && (!f.size || p.sizes.includes(f.size)) && (!f.colour || p.colours.includes(f.colour)) &&
    (!f.category || p.category === f.category) && (!f.style || p.styles.includes(f.style)) && (!f.min || p.price >= +f.min) && (!f.max || p.price <= +f.max));
  const by = { low: (a, b) => a.price - b.price, high: (a, b) => b.price - a.price, off: (a, b) => Catalog.discount(b) - Catalog.discount(a), rating: (a, b) => (b.rating || 0) - (a.rating || 0), new: (a, b) => b.added - a.added }[f.sort];
  return by ? [...out].sort(by) : out;
}
let pageList = [], shown = 24;
function results(list, key) {
  const f = filtered(list, key);
  if (!list.length) return '';
  return `<p class="mute">${f.length} product${f.length === 1 ? '' : 's'} from ${new Set(f.map(p => p.source)).size} source(s)</p>${f.length ? grid(f.slice(0, shown)) : '<div class="card mute">No product matches these filters.</div>'}${f.length > shown ? '<p class="center"><button class="ghost" data-act="more">Show more</button></p>' : ''}`;
}
function listing(list, key) {
  pageList = list; const f = filters[key] || {};
  const uniq = g => [...new Set(list.flatMap(g))].filter(Boolean).sort((a, b) => String(a).localeCompare(b, 'en', { numeric: true }));
  const sel = (name, label, opts) => `<select data-f="${name}" aria-label="${label}"><option value="">${label}</option>${opts.map(o => `<option ${f[name] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  return list.length ? `<div class="filters" data-key="${esc(key)}">${sel('category', 'Category', uniq(p => [p.category]))}${sel('brand', 'Brand', uniq(p => [p.brand]))}${sel('size', 'Size', uniq(p => p.sizes))}${sel('colour', 'Colour', uniq(p => p.colours))}${sel('style', 'Style', uniq(p => p.styles))}${sel('source', 'Website', uniq(p => [p.source]))}
  <input data-f="min" type="number" inputmode="numeric" placeholder="Min ₹" value="${esc(f.min || '')}" aria-label="Minimum price"><input data-f="max" type="number" inputmode="numeric" placeholder="Max ₹" value="${esc(f.max || '')}" aria-label="Maximum price">
  <select data-f="sort" aria-label="Sort">${[['', 'Sort: relevance'], ['low', 'Price: low to high'], ['high', 'Price: high to low'], ['off', 'Biggest discount'], ['rating', 'Top rated'], ['new', 'Newest']].map(o => `<option value="${o[0]}" ${(f.sort || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div><div id="results">${results(list, key)}</div>` : '';
}

// ---------- pages ----------
const recCtx = () => ({ wardrobe: S.items, profile: S.p || {}, history: S.history, saved: S.saved });
const forMe = list => list.filter(p => Catalog.fitsGender(p, (S.p || {}).gender));
function outfitCard(o, k) {
  return `<article class="ofc"><div class="flat">${o.items.slice(0, 5).map(i => `<img loading="lazy" src="${esc(i.img)}" alt="${esc(i.name)}">`).join('')}</div><h3>${esc(o.name)}</h3><p class="mute">${esc(o.why)}</p><p>${cost(o.items.map(i => i.price))}</p><div class="row"><button data-act="wear" data-id="${k}">Wear today</button><button class="ghost" data-act="tolayer" data-id="${k}">Layer it</button></div></article>`;
}
let homeOutfits = [];
function heroMedia() {
  const own = (CONFIG.heroImages || []).filter(Boolean);
  const pics = own.length ? own : forMe(Cat.all).filter(p => p.image).sort((a, b) => b.added - a.added).slice(0, 3).map(p => p.image);
  const src = pics.length ? pics : S.items.slice(0, 3).map(i => i.img);
  return src.length ? `<div class="collage n${Math.min(3, src.length)}">${src.slice(0, 3).map((s, i) => `<figure><img ${i ? 'loading="lazy"' : 'fetchpriority="high"'} src="${esc(s)}" alt=""></figure>`).join('')}</div>`
    : '<div class="collage art" aria-hidden="true"><figure></figure><figure></figure><figure></figure></div>';
}
function home() {
  const mine = forMe(Cat.all); homeOutfits = Engine.outfits(S.items);
  const owned = S.items.filter(i => !i.wishlist), recs = Engine.recommend(Cat.all, recCtx(), 8), completes = Engine.recommend(Cat.all, { wardrobe: S.items, profile: { gender: (S.p || {}).gender } }, 8).filter(r => /your|wardrobe/.test(r.why));
  const ath = mine.filter(p => p.athletic).sort((a, b) => (a.best || 999) - (b.best || 999)), best = mine.filter(p => p.best).sort((a, b) => a.best - b.best), fresh = mine.filter(p => p.added).sort((a, b) => b.added - a.added);
  const s = Engine.season(), warm = s === 'Winter' ? ['Hoodies', 'Sweatshirts', 'Jackets', 'Sweaters'] : ['T-shirts', 'Shirts', 'Shorts', 'Dresses', 'Tops'];
  const seasonal = mine.filter(p => warm.includes(p.category));
  const tile = (h, t, sub, pick) => { const p = mine.find(x => pick(x) && x.image); return `<a class="tile" href="${h}">${p ? img(p.image, '', 900) : ''}<span><b>${t}</b><small>${sub}</small></span></a>`; };
  return `<section class="hero"><div class="hc"><span class="kicker">${s} ${new Date().getFullYear()}${S.p && S.p.name ? ' · for ' + esc(S.p.name) : ''}</span><h1>Dress from what you own.<br><em>Add only what’s missing.</em></h1><p>Outfits built from your wardrobe, and real products from the stores you connect.</p><div class="row"><a class="btn" href="#${(S.p || {}).gender === 'women' ? 'women' : 'men'}">Shop the edit</a><a class="btn ghost" href="#wardrobe">${owned.length ? 'Open wardrobe' : 'Add your clothes'}</a></div></div>${heroMedia()}</section>
  ${status()}
  ${head('Your outfits today', '#stylist', 'AI Stylist')}
  ${homeOutfits.length ? `<div class="orail">${homeOutfits.map(outfitCard).join('')}</div>` : `<div class="card"><p>Add at least one top and one bottom to your wardrobe and complete outfits appear here.</p><a class="btn" href="#wardrobe">Add clothes</a></div>`}
  ${recs.length ? head('Picked for you') + rail(recs) : ''}
  ${head('Collections')}<div class="tiles">${tile('#men', 'Men', 'Shirts, denim, cargos', p => p.gender === 'men')}${tile('#women', 'Women', 'Tops, dresses, denim', p => p.gender === 'women')}</div>
  ${head(ath.some(p => p.best) ? 'Trending athletic wear' : 'Athletics', '#athletics')}${ath.length ? rail(ath.slice(0, 8)) : `<a class="tile wide" href="#athletics"><span><b>Move</b><small>Gym, running, training and compression</small></span></a>`}
  ${head('Style directions', '#styles')}<div class="styles">${Object.entries(STYLE_INFO).slice(0, 8).map(([n, d]) => `<a href="#styles/${encodeURIComponent(n)}"><b>${n}</b><small>${d[0]}</small></a>`).join('')}</div>
  ${completes.length ? head('Completes your wardrobe') + rail(completes) : ''}
  ${best.length ? head('Best sellers across stores') + rail(best.slice(0, 10)) : ''}
  <section class="feature"><div><span class="kicker">Layering studio</span><h2>Base, second, third, outer.</h2><p>Stack pieces you own or have saved, see them together and find the missing layer.</p><a class="btn" href="#layer">Build a look</a></div><div class="popular"><span class="kicker">Popular outfit formulas</span>${Object.values(STYLE_INFO).slice(2, 7).map(d => `<a href="#search/${encodeURIComponent(d[1])}">${d[1]} <span>→</span></a>`).join('')}</div></section>
  ${fresh.length ? head('New arrivals') + rail(fresh.slice(0, 10)) : ''}
  ${seasonal.length ? head(s + ' collection') + rail(seasonal.slice(0, 8)) : ''}
  ${S.history.length ? head('Recently viewed') + rail(S.history.slice(0, 8)) : ''}
  ${Cat.all.length ? '' : connectCard()}
  ${head('Shop sportswear at the source')}${retailerLinks('sportswear')}`;
}
function section(key, sub) {
  const sec = SECTIONS[key], base = Cat.all.filter(p => key === 'athletics' ? p.athletic : Catalog.fitsGender(p, key));
  const list = sub && sec.subs[sub] ? base.filter(sec.subs[sub]) : base;
  return `<div class="banner ${key}"><h1>${sec.title}</h1></div><div class="chips scroll"><a class="chip ${sub ? '' : 'on'}" href="#${key}">All</a>${Object.keys(sec.subs).map(n => `<a class="chip ${sub === n ? 'on' : ''}" href="#${key}/${encodeURIComponent(n)}">${n}</a>`).join('')}</div>
  ${status()}${listing(list, key + '/' + (sub || '')) || (Cat.all.length ? '<div class="card mute">Your connected sources have nothing in this category yet.</div>' : connectCard())}
  ${head('Also search the retailers')}${retailerLinks((key === 'athletics' ? '' : key + ' ') + (sub || (key === 'athletics' ? 'sportswear' : 'clothing')))}`;
}
let searchState = { q: '', busy: false };
const brandList = () => [...new Set(Cat.all.map(p => p.brand))];
async function runSearch(q) {
  searchState = { q, busy: true }; softRender();
  const groups = Catalog.search([], q, brandList());
  await Promise.all(groups.map(g => fromStores({ q: (g.q.categories[0] || g.q.styles[0] || g.q.words[0] || g.q.brands[0] || g.q.colours[0] || (g.q.athletic ? 'sport' : '')).toLowerCase(), n: 30 })));
  rebuild(); if (searchState.q === q) { searchState.busy = false; softRender(); }
}
function searchPage(q) {
  if (!q) return `<h1>Search</h1><p class="mute">Try “athletic black oversized t-shirt” or “white shirt with blue jeans”.</p>`;
  if (searchState.q !== q) { searchState = { q, busy: true }; setTimeout(() => runSearch(q)); }
  const groups = Catalog.search(Cat.all, q, brandList()), pq = Catalog.parseQuery(q, brandList());
  const mine = S.items.filter(i => (!pq.categories.length || pq.categories.includes(i.cat === 'Shoes' ? 'Footwear' : i.cat)) && (!pq.colours.length || pq.colours.includes(i.colour)) && (pq.categories.length || pq.colours.length));
  let body = '';
  if (groups.length > 1) body = groups.map(g => head(esc(g.label), '#search/' + encodeURIComponent(g.label)) + (g.items.length ? rail(g.items.slice(0, 8)) : '<p class="mute">No match in your connected sources.</p>')).join('');
  else if (groups[0].items.length) body = listing(groups[0].items, 'search/' + q);
  else {
    const near = Catalog.search(Cat.all, [...pq.categories, ...(pq.categories.length ? [] : pq.colours)].join(' '), [])[0];
    body = `<div class="card mute">No exact match for “${esc(q)}” in your connected sources.</div>` + (near.q.categories.length || near.q.colours.length ? (near.items.length ? head('Close matches') + rail(near.items.slice(0, 12)) : '') : '');
  }
  return `<h1>“${esc(q)}”</h1>${searchState.busy ? '<p class="mute">Searching your stores…</p>' : ''}${status()}${body}${!Cat.all.length ? connectCard() : ''}
  ${mine.length ? head('In your wardrobe') + `<div class="grid">${mine.map(item).join('')}</div>` : ''}${head('Search this on retailer sites')}${retailerLinks(q)}`;
}
function productPage(id) {
  const p = findProduct(id);
  if (!p) return '<div class="card">This product is no longer in your sources. <a href="#home">Go home</a></div>';
  if ((S.history[0] || {}).id !== p.id) viewed(p);
  const similar = Cat.all.filter(x => x.id !== p.id && x.category === p.category && Catalog.fitsGender(x, p.gender === 'unisex' ? '' : p.gender)).slice(0, 8);
  const partners = S.items.filter(i => !i.wishlist && Engine.GROUP[i.cat] !== Engine.GROUP[p.category] && p.colours[0] && Engine.pairScore(p.colours[0], i.colour) >= 2.5).slice(0, 6);
  return `<div class="pd"><div class="pdi">${img(p.image, p.title, 1200)}</div><div><span class="src static">${esc(p.source)}</span><span class="br">${esc(p.brand)}</span><h1>${esc(p.title)}</h1><p class="big">${priceLine(p)}</p>${stars(p)}<p class="mute">Price as of ${new Date(p.checked).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}. The retailer’s page is final.</p>
  ${p.sizes.length ? `<label>Size</label><div class="chips" id="sizes">${p.sizes.map(s => `<button class="chip" data-act="size" data-id="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : '<p class="mute">Check sizes on the retailer’s page.</p>'}
  <div class="row" style="margin:18px 0"><button data-act="cart" data-id="${esc(p.id)}">${KEY} Add to cart</button><button class="ghost" data-act="save" data-id="${esc(p.id)}">${S.saved.some(x => x.id === p.id) ? '♥ Saved' : '♡ Save'}</button><a class="btn ghost" href="${esc(p.url)}" target="_blank" rel="noopener sponsored">Buy on ${esc(p.source)} ↗</a></div><p>${esc(p.desc)}</p></div></div>
  ${partners.length ? head('Wear it with your') + `<div class="grid">${partners.map(item).join('')}</div>` : ''}${similar.length ? head('More like this') + rail(similar) : ''}`;
}
function cartPage() {
  const total = S.cart.reduce((a, l) => a + l.p.price * l.qty, 0), wish = S.items.filter(i => i.wishlist && !S.cart.some(l => l.p.id === 'w_' + i.id || (i.url && l.p.url === i.url)));
  return `<h1>${KEY} Cart</h1>${S.cart.length ? `<div class="cart">${S.cart.map((l, k) => `<div class="line">${img(l.p.image, l.p.title, 200)}<div class="li"><b>${esc(l.p.title)}</b><span class="mute">${esc(l.p.brand)} · ${esc(l.p.source)}</span><span>${rupee(l.p.price)} each${l.was ? ` <small class="off">was ${rupee(l.was)}</small>` : ''}</span>
  <div class="row">${l.p.sizes.length > 1 ? `<select data-cart="size" data-id="${k}" aria-label="Size">${l.p.sizes.map(s => `<option ${s === l.size ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>` : `<span class="mute">Size ${esc(l.size || 'not listed')}</span>`}
  <span class="qty"><button class="ghost" data-act="qty" data-id="${k}" data-d="-1" aria-label="Less">−</button><b>${l.qty}</b><button class="ghost" data-act="qty" data-id="${k}" data-d="1" aria-label="More">+</button></span><button class="link" data-act="remove" data-id="${k}">Remove</button>${l.p.url ? `<a href="${esc(l.p.url)}" target="_blank" rel="noopener sponsored">Buy ↗</a>` : ''}</div></div><b class="lt">${rupee(l.p.price * l.qty)}</b></div>`).join('')}</div>
  <div class="card total"><span>Total (${S.cart.reduce((a, l) => a + l.qty, 0)} items)</span><b>${rupee(total)}</b></div><p class="mute">Atelier doesn’t take payments. Use “Buy” to order each item from its retailer; delivery fees are extra.</p>` : '<div class="card">Your cart is empty. <a href="#home">Start browsing</a></div>'}
  ${wish.length ? head('From your wishlist') + `<div class="grid">${wish.map(item).join('')}</div>` : ''}`;
}
function savedPage() { return `<h1>Saved</h1>${S.saved.length ? grid(S.saved.map(p => findProduct(p.id) || p)) : '<div class="card mute">Tap ♡ on a product to keep it here.</div>'}`; }
function stylesPage(name) {
  if (!STYLE_INFO[name]) return `<h1>Style directions</h1><div class="styles">${Object.entries(STYLE_INFO).map(([n, d]) => `<a href="#styles/${encodeURIComponent(n)}"><b>${n}</b><small>${d[0]}</small></a>`).join('')}</div>`;
  const own = S.items.filter(i => Catalog.stylesOf([i.name, i.cat, i.style, i.tags].join(' ')).includes(name));
  return `<h1>${name}</h1><p>${STYLE_INFO[name][0]}</p><p class="row"><a class="btn" href="#search/${encodeURIComponent(STYLE_INFO[name][1])}">Try: ${STYLE_INFO[name][1]}</a><a class="btn ghost" href="#layer">Layering studio</a></p>
  ${own.length ? head('From your wardrobe') + `<div class="grid">${own.map(item).join('')}</div>` : ''}${head('Shop the style')}${listing(Cat.all.filter(p => p.styles.includes(name)), 'style/' + name) || '<p class="mute">No tagged products in your sources yet.</p>'}${retailerLinks(name + ' clothing')}`;
}

// ---------- layering ----------
const LAYERS = [['base', 'Base layer', ['T-shirts', 'Tops', 'Dresses']], ['second', 'Second layer', ['Shirts']], ['third', 'Third layer', ['Hoodies', 'Sweatshirts', 'Sweaters']], ['outer', 'Outer layer', ['Jackets']], ['bottom', 'Bottom', ['Jeans', 'Trousers', 'Cargo pants', 'Shorts', 'Skirts']], ['feet', 'Footwear', ['Shoes', 'Footwear']]];
const look = {};
function pool() {
  const p = [...S.saved, ...S.cart.map(l => l.p).filter(x => !x.mine)];
  return [...S.items.map(i => ({ key: i.id, name: i.name, cat: i.cat, colour: i.colour, img: i.img, price: i.price, tag: i.wishlist ? 'wishlist' : 'owned' })),
    ...[...new Map(p.map(x => [x.id, x])).values()].map(x => ({ key: x.id, name: x.title, cat: x.category, colour: x.colours[0] || '', img: x.image, price: x.price, tag: x.source }))];
}
const chosen = () => { const all = pool(); return LAYERS.map(([k]) => all.find(x => x.key === look[k])).filter(Boolean); };
function layerPage() {
  const all = pool(), picks = chosen(), missing = LAYERS.find(([k]) => !look[k]);
  let sugg = [];
  if (missing) sugg = forMe(Cat.all).filter(p => missing[2].includes(p.category)).map(p => ({ p, s: picks.reduce((a, x) => a + (p.colours[0] && x.colour ? Engine.pairScore(p.colours[0], x.colour) : 1), 0), why: 'For your ' + missing[1].toLowerCase() })).sort((a, b) => b.s - a.s).slice(0, 8);
  return `<h1>Layering studio</h1><div class="studio"><div>${LAYERS.map(([k, label, cats]) => { const o = all.filter(x => cats.includes(x.cat)); return `<label>${label}</label><select data-layer="${k}"><option value="">${o.length ? 'None' : 'Nothing in this category yet'}</option>${o.map(x => `<option value="${esc(x.key)}" ${look[k] === x.key ? 'selected' : ''}>${esc(x.name)} (${esc(x.tag)})</option>`).join('')}</select>`; }).join('')}</div>
  <div class="board">${picks.length ? picks.map((x, i) => `<figure style="--i:${i}">${img(x.img, x.name)}<figcaption>${esc(x.name)}</figcaption></figure>`).join('') : '<p class="mute">Choose pieces to see them together.</p>'}</div></div>
  <p>${picks.length ? cost(picks.map(x => x.price)) : ''}</p>${picks.length > 1 ? '<div class="row"><input id="lname" placeholder="Name this look" style="max-width:260px"><button data-act="savelook">Save outfit</button></div>' : ''}
  ${sugg.length ? head('Missing: ' + missing[1].toLowerCase()) + rail(sugg) : missing && picks.length ? `<p class="mute">Missing ${missing[1].toLowerCase()}. Search: </p>` + retailerLinks(missing[2][0]) : ''}
  ${S.outfits.length ? head('Saved outfits') + `<div class="orail">${S.outfits.map((o, k) => `<article class="ofc"><div class="flat">${Object.values(o.look).map(id => all.find(x => x.key === id)).filter(Boolean).map(x => img(x.img, x.name, 200)).join('')}</div><h3>${esc(o.name)}</h3><div class="row"><button class="ghost" data-act="openlook" data-id="${k}">Open</button><button class="link" data-act="dellook" data-id="${k}">Delete</button></div></article>`).join('')}</div>` : ''}`;
}

// ---------- product sources ----------
let importNote = '';
function sourcesPage() {
  return `<h1>Product sources</h1><p class="mute">Everything shown in the shop comes from these. Only add stores and feeds you are allowed to use.</p>${status()}
  <div class="card"><h3>Connect a Shopify store</h3><p class="mute">Uses Shopify’s official Storefront API for live prices, sizes and stock. Many independent fashion and athletics brands run on Shopify; Nike, Puma, Adidas and Decathlon need a feed instead.</p>
  <label>Brand name</label><input id="sn" placeholder="Brand"><label>Store address</label><input id="sd" placeholder="brand.com or brand.myshopify.com" autocapitalize="off"><label>Who it is for</label><select id="sg"><option value="">Both / read from titles</option><option value="men">Men</option><option value="women">Women</option></select><p><button data-act="addstore">Test and connect</button></p><div id="smsg" class="mute"></div>
  ${stores().map((s, k) => `<div class="row between"><span><b>${esc(s.name || s.domain)}</b> <span class="mute">${esc(s.domain)}</span></span>${S.stores.includes(s) ? `<button class="link" data-act="delstore" data-id="${esc(s.domain)}">Remove</button>` : '<span class="mute">from config.js</span>'}</div>`).join('')}</div>
  <div class="card"><h3>Import a retailer feed</h3><p class="mute">Join a retailer’s affiliate programme (directly or through a network such as Cuelinks, Admitad or vCommission), download its product feed, and load it here. CSV, TSV, JSON or XML. Needs a name, link and price in ₹ for each row; rows in other currencies or out of stock are skipped.</p>
  <label>Retailer name</label><input id="fn" placeholder="Decathlon"><label>Feed file</label><input id="ff" type="file" accept=".csv,.tsv,.json,.xml,.txt"><label>…or feed address (the server must allow browser access)</label><input id="fu" placeholder="https://…"><p><button data-act="import">Import</button></p><div class="mute">${esc(importNote)}</div>
  ${S.feeds.map((f, k) => `<div class="row between"><span><b>${esc(f.name)}</b> <span class="mute">${f.products.length} products · ${new Date(f.at).toLocaleDateString('en-IN')}</span></span><button class="link" data-act="delfeed" data-id="${k}">Remove</button></div>`).join('')}
  ${S.feeds.length ? '<p class="mute">Imports stay on this device. To show them to every visitor, download catalog.json and upload it next to index.html.</p><button class="ghost" data-act="export">Download catalog.json</button>' : ''}</div>`;
}
async function addStore() {
  const s = { name: $('#sn').value.trim(), domain: Catalog.domainOf($('#sd').value), gender: $('#sg').value }, m = $('#smsg');
  if (!s.domain) return m.textContent = 'Enter a store address.';
  m.textContent = 'Testing…';
  try {
    const found = await Catalog.shopify(s, { sort: 'BEST_SELLING' });
    if (!found.length) return m.textContent = 'Connected, but it returned no in-stock products priced in ₹, so it was not added.';
    S.stores = [...S.stores.filter(x => x.domain !== s.domain), s]; await persist('stores'); addLive(found); rebuild(); render(); notify(found.length + ' products connected');
  } catch (e) { m.textContent = 'Could not connect: ' + (e.name === 'AbortError' ? 'the store timed out' : e.message) + '. It may not be a Shopify store, or it may block outside access.'; }
}
async function importFeed() {
  const name = $('#fn').value.trim() || 'Imported feed', file = $('#ff').files[0], url = $('#fu').value.trim();
  try {
    if (!file && !Catalog.safeUrl(url)) throw Error('Choose a file or paste a feed address.');
    let body;
    if (file) body = await file.text(); else { const r = await fetch(url); if (!r.ok) throw Error('Feed replied with error ' + r.status); body = await r.text(); }
    const r = Catalog.parseFeed(body, name);
    if (!r.products.length) throw Error('No usable products: each row needs a name, a link and a ₹ price.');
    S.feeds = [...S.feeds.filter(f => f.name !== name), { name, products: r.products, at: Date.now() }]; await persist('feeds');
    importNote = `Imported ${r.products.length} products from ${r.rows} rows (${r.skipped} skipped; size variants merged).`; rebuild();
  } catch (e) { importNote = 'Import failed: ' + (e instanceof TypeError ? 'that server does not allow browser access. Download the file and choose it instead.' : e.message); }
  render();
}
function exportCatalogue() {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(Catalog.dedupe(S.feeds.flatMap(f => f.products)).map(p => ({ ...p, type: p.category, added: p.added ? new Date(p.added).toISOString() : '' })))], { type: 'application/json' }));
  a.download = 'catalog.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- feedback (read only by the admin, see admin.html) ----------
function feedbackPage() {
  if (!CONFIG.supabaseUrl) return '<h1>Feedback</h1><div class="card">Feedback isn’t open yet. The site owner needs to finish setting it up.</div>';
  return `<h1>Feedback</h1><p class="mute">Only the site owner can read this.</p><form class="card" id="fb"><label>Type</label><select name="kind"><option value="review">Review</option><option value="suggestion">Suggestion</option><option value="bug">Something broken</option></select><label>Rating</label><select name="rating" required><option value="">Choose</option>${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${'★'.repeat(n)}</option>`).join('')}</select><label>Name (optional)</label><input name="name" maxlength="60"><label>Message</label><textarea name="message" rows="5" minlength="3" maxlength="2000" required></textarea><p><button>Send</button></p><div id="fbmsg" class="mute"></div></form>`;
}
async function sendFeedback(form) {
  const d = Object.fromEntries(new FormData(form)), m = $('#fbmsg'), b = form.querySelector('button');
  b.disabled = true; m.textContent = 'Sending…';
  try {
    const r = await fetch(CONFIG.supabaseUrl + '/rest/v1/reviews', { method: 'POST', headers: { apikey: CONFIG.supabaseKey, 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify({ kind: d.kind, rating: +d.rating, name: d.name.trim(), message: d.message.trim() }) });
    if (!r.ok) throw Error();
    form.reset(); m.textContent = 'Thank you. Your feedback was sent.';
  } catch (e) { m.textContent = 'Could not send. Check your connection and try again.'; }
  b.disabled = false;
}

// ---------- routing, navigation, theme ----------
function route() { const [page, ...rest] = location.hash.slice(1).split('/'); let arg = rest.join('/'); try { arg = decodeURIComponent(arg); } catch (e) {} return { page: page || 'home', arg }; }
function go(t) { st.open = null; st.err = ''; if (location.hash.slice(1) === t) render(); else location.hash = t; scrollTo(0, 0); }
function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('atelier-theme', t); } catch (e) {} paintNav(); }
const isDark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')) === 'dark';
const PAGES = { home, men: a => section('men', a), women: a => section('women', a), athletics: a => section('athletics', a), search: searchPage, product: productPage, cart: cartPage, saved: savedPage, styles: stylesPage, layer: layerPage, sources: sourcesPage, feedback: feedbackPage, wardrobe, stylist, discover, profile, planner };
function paintNav() {
  const { page } = route(), n = S.cart.reduce((a, l) => a + l.qty, 0), on = p => page === p ? 'class="on" aria-current="page"' : '';
  $('#links').innerHTML = [['men', 'Men'], ['women', 'Women'], ['athletics', 'Athletics'], ['styles', 'Styles'], ['wardrobe', 'Wardrobe'], ['stylist', 'AI Stylist']].map(([p, t]) => `<a href="#${p}" ${on(p)}>${t}</a>`).join('');
  $('#theme').textContent = isDark() ? '☀' : '☾';
  $('#cartlink').innerHTML = `${KEY}<span>Cart</span>${n ? `<i>${n}</i>` : ''}`;
  $('#nav').innerHTML = [['home', '⌂', 'Home'], ['men', '◫', 'Shop'], ['wardrobe', '▦', 'Wardrobe'], ['stylist', '✦', 'Stylist'], ['profile', '◯', 'Profile']].map(([p, i, t]) => `<a href="#${p}" ${on(p)}><span>${i}</span>${t}</a>`).join('');
}
let lastRoute = '';
function render() {
  const { page, arg } = route(), key = page + '/' + arg;
  if (key !== lastRoute) { shown = 24; lastRoute = key; }
  const m = $('#m');
  let h = (busy ? `<div class="card">${esc(busy)}</div>` : '') + (st.err ? `<div class="card err">${esc(st.err)}</div>` : '');
  h += st.open ? detail(st.open) : (PAGES[page] || home)(arg);
  m.className = (st.open || ['wardrobe', 'stylist', 'discover', 'profile', 'planner', 'feedback', 'sources', 'cart'].includes(page)) ? 'narrow' : '';
  m.innerHTML = h; paintNav();
}
// background updates must not wipe something the person is typing into
function softRender() { const a = document.activeElement; if (a && $('#m').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; if (['profile', 'feedback', 'sources'].includes(route().page) || st.open) return; render(); }

const ACT = {
  save: (id, el) => { const p = findProduct(id); if (p) { toggleSave(p); render(); } },
  cart: id => { const p = findProduct(id); if (!p) return; const s = document.querySelector('#sizes .on'); addToCart(p, route().page === 'product' && s ? s.dataset.id : ''); },
  size: (id, el) => { el.parentNode.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === el)); },
  qty: (id, el) => { const l = S.cart[id]; l.qty = Math.max(1, Math.min(20, l.qty + +el.dataset.d)); persist('cart'); render(); },
  remove: id => { S.cart.splice(+id, 1); persist('cart'); render(); },
  more: () => { shown += 24; $('#results').innerHTML = results(pageList, $('.filters').dataset.key); },
  wear: id => { const o = homeOutfits[id]; wearToday({ name: o.name, items: o.items.map(i => i.id) }).then(() => notify('Added to today in your planner')); },
  tolayer: id => { LAYERS.forEach(([k, , cats]) => { const i = homeOutfits[id].items.find(x => cats.includes(x.cat)); look[k] = i ? i.id : ''; }); go('layer'); },
  savelook: () => { S.outfits.unshift({ name: $('#lname').value.trim() || 'Look ' + (S.outfits.length + 1), look: { ...look }, at: Date.now() }); persist('outfits'); render(); notify('Outfit saved'); },
  openlook: id => { LAYERS.forEach(([k]) => look[k] = S.outfits[id].look[k] || ''); render(); scrollTo(0, 0); },
  dellook: id => { S.outfits.splice(+id, 1); persist('outfits'); render(); },
  addstore: addStore, import: importFeed, export: exportCatalogue,
  delstore: d => { S.stores = S.stores.filter(s => s.domain !== d); persist('stores'); Cat.live.clear(); loadCatalogue(); },
  delfeed: k => { S.feeds.splice(+k, 1); persist('feeds'); rebuild(); render(); }
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el.dataset.id, el); });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.f) { const key = t.closest('.filters').dataset.key; (filters[key] = filters[key] || {})[t.dataset.f] = t.value; shown = 24; $('#results').innerHTML = results(pageList, key); }
  else if (t.dataset.layer) { look[t.dataset.layer] = t.value; render(); }
  else if (t.dataset.cart) { const k = +t.dataset.id, l = S.cart[k], twin = S.cart.findIndex((x, i) => i !== k && x.p.id === l.p.id && x.size === t.value); l.size = t.value; if (twin >= 0) { l.qty = Math.min(20, l.qty + S.cart[twin].qty); S.cart.splice(twin, 1); } persist('cart'); render(); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'fb') sendFeedback(e.target);
  if (e.target.id === 'sf') { const q = $('#q').value.trim(); $('#sugg').hidden = true; $('#q').blur(); if (q) go('search/' + encodeURIComponent(q)); }
});
function suggest(q) {
  const box = $('#sugg'), t = q.trim().toLowerCase();
  const all = [...Object.keys(STYLE_INFO).map(s => [s, 'Style', 'styles/' + s]), ...Object.entries(SECTIONS).flatMap(([k, s]) => Object.keys(s.subs).map(n => [n, s.title, k + '/' + n])),
    ...brandList().map(b => [b, 'Brand', 'search/' + b]), ...Object.values(STYLE_INFO).map(d => [d[1], 'Outfit', 'search/' + d[1]]), ...Cat.all.slice(0, 300).map(p => [p.title, p.source, 'product/' + p.id])];
  const hit = t ? all.filter(x => x[0].toLowerCase().includes(t)).slice(0, 7) : [];
  box.hidden = !hit.length;
  box.innerHTML = hit.map(([n, k, h]) => `<a href="#${esc(encodeURI(h))}">${esc(n)}<small>${esc(k)}</small></a>`).join('');
}
$('#q').addEventListener('input', e => suggest(e.target.value));
document.addEventListener('click', e => { if (!e.target.closest('#sf') || e.target.closest('#sugg a')) $('#sugg').hidden = true; });
$('#theme').onclick = () => setTheme(isDark() ? 'light' : 'dark');
addEventListener('hashchange', () => { st.open = null; st.err = ''; render(); scrollTo(0, 0); });
init();
