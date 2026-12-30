// Screens for Infinite Domain.
const LISTS = { wardrobe: 'Wardrobe', cart: 'Cart', want: 'Want to Buy' };
const NAV = [['home','Home','<path d="M4 11 12 4l8 7v9H4z"/>'],['discover','Discover','<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>'],
 ['wardrobe','Wardrobe','<path d="M12 8a2 2 0 1 1 2-2M12 8v2l9 7H3l9-7"/>'],['outfits','Outfits','<path d="M4 4h7v10H4zM13 4h7v6h-7zM13 12h7v8h-7zM4 16h7v4H4z"/>'],
 ['want','Want to Buy','<path d="M6 3h12v18l-6-4-6 4z"/>'],['cart','Cart','<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>'],
 ['colour','Colour Theory','<circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 12l8 4"/>'],['profile','Profile','<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>']];
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${NAV.find(n => n[0] === k)[2]}</svg>`;
const owned = () => S.items.filter(i => i.list === 'wardrobe');
const inList = l => S.items.filter(i => i.list === l);
const byId = id => S.items.find(i => i.id === id);
const num = v => { const m = String(v || '').replace(/,/g, '').match(/\d+(\.\d+)?/); return m ? +m[0] : 0; };
const money = v => !v ? '' : /^\s*\d[\d,.]*\s*$/.test(v) ? '₹' + num(v).toLocaleString('en-IN') : String(v);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
const link = u => /^https?:\/\//i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(host(u))}</a>` : '';
const opts = (a, v) => a.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
const chips = (a, v, fn) => `<div class="chips">${a.map(x => `<button class="chip ${x === v ? 'on' : ''}" onclick="${fn}('${x}')">${x}</button>`).join('')}</div>`;
const empty = (t, b = '') => `<div class="empty"><p>${t}</p>${b}</div>`;
const uploadBtn = (list, text) => `<label class="btn">${text}<input type="file" accept="image/*" multiple hidden onchange="addFiles(this.files${list ? `,'${list}'` : ''});this.value=''"></label>`;

async function signature(f) {
  if (!window.crypto || !crypto.subtle) return f.size + ':' + f.name;
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', await f.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
}

// ---- colour logic ----
const neutral = h => { const [, s, l] = hsl(h); return s < .18 || l < .18 || l > .85; };
const hueGap = (a, b) => { const d = Math.abs(hsl(a)[0] - hsl(b)[0]); return Math.min(d, 360 - d); };
function verdict(a, b) {
  if (neutral(a) || neutral(b)) return [3, 'Neutral anchor'];
  const d = hueGap(a, b);
  return d < 20 ? [3, 'Tonal'] : d < 50 ? [2, 'Analogous'] : Math.abs(d - 180) < 30 ? [2, 'Complementary'] : [0, 'Competing colours'];
}
const near = (a, b) => { const x = lab(...rgb(a)), y = lab(...rgb(b)); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const SLOT = { Shirts: 'Top', 'T-shirts': 'Top', Sweaters: 'Layer', Hoodies: 'Layer', Jackets: 'Layer', Trousers: 'Bottom', Jeans: 'Bottom', Shorts: 'Bottom', Shoes: 'Shoes', Accessories: 'Accessory', Watches: 'Accessory', Other: 'Accessory' };
const slotsFor = i => SLOT[i.cat] || 'Accessory';
function goesWith(it) {
  const mine = owned().filter(o => o.id !== it.id && slotsFor(o) !== slotsFor(it)).map(o => [verdict(it.hex, o.hex)[0], o]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]);
  const seen = {}; return mine.map(x => x[1]).filter(o => (seen[slotsFor(o)] = (seen[slotsFor(o)] || 0) + 1) <= 2).slice(0, 4);
}
const duplicateOf = it => owned().find(o => o.id !== it.id && o.cat === it.cat && near(o.hex, it.hex) < 10);
const PAIR = { Top: 'trousers', Bottom: 'shirt', Layer: 'trousers', Shoes: 'trousers', Accessory: 'shirt' };

// ---- shop links (live store searches; no prices are made up) ----
const STORES = [['Myntra', (q, m) => 'https://www.myntra.com/' + encodeURIComponent(q.replace(/\s+/g, '-')) + '?rawQuery=' + encodeURIComponent(q)],
 ['Ajio', q => 'https://www.ajio.com/search/?text=' + encodeURIComponent(q)],
 ['Amazon', (q, m) => 'https://www.amazon.in/s?k=' + encodeURIComponent(q) + (m ? '&rh=p_36%3A-' + m * 100 : '')],
 ['Flipkart', (q, m) => 'https://www.flipkart.com/search?q=' + encodeURIComponent(q) + (m ? '&p%5B%5D=facets.price_range.to%3D' + m : '')],
 ['Google Shopping', (q, m) => 'https://www.google.com/search?tbm=shop&q=' + encodeURIComponent(q + (m ? ' under ₹' + m : ''))]];
const shopLinks = (q, max) => `<div class="row">${STORES.map(([n, f]) => `<a class="chip" target="_blank" rel="noopener" href="${esc(f(q, max))}">${n}</a>`).join('')}</div>`;

// ---- cards ----
function card(i, extra = '') {
  return `<article class="it"><button class="pic" onclick="openItem('${i.id}')" aria-label="${esc(i.name)}"><img loading="lazy" src="${esc(i.img)}" alt=""></button>
  <div class="meta"><i style="background:${esc(i.hex)}"></i><strong>${esc(i.name)}</strong><span>${esc(i.cat)}${money(i.price) ? ', ' + esc(money(i.price)) : ''}</span>${extra}</div></article>`;
}
const grid = a => `<div class="grid">${a.map(i => card(i)).join('')}</div>`;
const rail = a => `<div class="rail">${a.map(i => `<button onclick="openItem('${i.id}')"><img src="${esc(i.img)}" alt="${esc(i.name)}"></button>`).join('')}</div>`;
const thumbs = ids => rail(ids.map(byId).filter(Boolean));

// ---- home ----
function home() {
  const mine = owned(), today = iso(new Date()), t = S.plans[today];
  const spine = [...mine].sort((a, b) => hsl(a.hex)[0] - hsl(b.hex)[0]);
  const y = cur.getFullYear(), mo = cur.getMonth(), first = new Date(y, mo, 1).getDay(), dim = new Date(y, mo + 1, 0).getDate();
  let cells = '<span></span>'.repeat(first);
  for (let d = 1; d <= dim; d++) { const k = iso(new Date(y, mo, d)); cells += `<button class="${S.plans[k] ? 'p ' : ''}${k === today ? 't ' : ''}${k === pickDay ? 's' : ''}" onclick="pickDay='${k}';render()">${d}</button>`; }
  const most = [...mine].sort((a, b) => (b.worn || 0) - (a.worn || 0));
  const have = s => mine.some(i => slotsFor(i) === s), missing = ['Top', 'Bottom', 'Shoes', 'Layer'].filter(s => !have(s));
  return `<h1>${S.p && S.p.name ? esc(S.p.name) + '’s' : 'Your'} domain</h1>
  ${spine.length ? `<div class="spine">${spine.map(i => `<button style="background:${esc(i.hex)}" onclick="openItem('${i.id}')" aria-label="${esc(i.name)}"></button>`).join('')}</div><p class="mute">Your wardrobe in colour: ${mine.length} piece${mine.length > 1 ? 's' : ''}. Tap a band to open it.</p>`
    : empty('Photograph a few pieces and your colour strip appears here.', uploadBtn('wardrobe', 'Add clothes'))}
  <h2>Today</h2>${t ? thumbs(t.items) + `<p>${esc(t.name)}</p>` : empty('Nothing planned for today.', `<button onclick="go('outfits')">Build an outfit</button>`)}
  ${most.length > 3 ? `<h2>Most worn</h2>${rail(most.slice(0, 4))}<h2>Waiting to be worn</h2>${rail(most.slice(-4).reverse())}` : ''}
  ${mine.length && missing.length ? `<h2>Gaps</h2><p class="mute">No ${missing.join(', ').toLowerCase()} in your wardrobe yet.</p>` : ''}
  <h2>${cur.toLocaleString('en', { month: 'long', year: 'numeric' })}</h2>
  <div class="row"><button class="ghost" onclick="cur=new Date(cur.getFullYear(),cur.getMonth()-1,1);render()">Previous</button><button class="ghost" onclick="cur=new Date(cur.getFullYear(),cur.getMonth()+1,1);render()">Next</button></div>
  <div class="cal">${['S','M','T','W','T','F','S'].map(d => `<span>${d}</span>`).join('')}${cells}</div>
  ${pickDay ? (S.plans[pickDay] ? thumbs(S.plans[pickDay].items) + `<p>${esc(S.plans[pickDay].name)}</p>` : `<p class="mute">Nothing planned on ${pickDay}. Build an outfit and choose “Plan”.</p>`) : ''}`;
}

// ---- wardrobe, want, cart ----
function filtered(list) {
  const q = (st.q || '').toLowerCase(), f = st.cat || 'All';
  return inList(list).filter(i => (f === 'All' || i.cat === f) && (!q || [i.name, i.brand, i.colour, i.cat].join(' ').toLowerCase().includes(q)));
}
function search(v) { st.q = v; $('#res').innerHTML = listHtml(tab); }
function pickCat(c) { st.cat = c; render(); }
function listHtml(list) { const a = filtered(list); return a.length ? grid(a) : empty(inList(list).length ? 'Nothing matches that filter.' : 'No pieces here yet.'); }
const filters = () => `<input type="search" placeholder="Search name, brand or colour" value="${esc(st.q || '')}" oninput="search(this.value)">${chips(['All', ...CATS], st.cat || 'All', 'pickCat')}`;
function wardrobe() {
  return `<h1>Wardrobe</h1><div class="row">${uploadBtn(null, 'Upload photos')}<label class="btn ghost">Take a photo<input type="file" accept="image/*" capture="environment" hidden onchange="addFiles(this.files);this.value=''"></label><button class="ghost" onclick="st.manual=!st.manual;render()">Add without photo</button></div>
  <p class="mute">Backgrounds are removed on your phone. Colours are kept as photographed.</p>
  ${st.manual ? `<div class="panel"><label>Name</label><input id="mn"><label>Category</label><select id="mc">${opts(CATS)}</select><label>Colour</label><select id="mh">${opts(PAL.map(p => p[0]))}</select><label>Brand</label><input id="mb"><label>Price</label><input id="mp" inputmode="decimal"><p><button onclick="addManual()">Save piece</button></p></div>` : ''}
  ${filters()}<div id="res">${listHtml('wardrobe')}</div>`;
}
async function addManual() {
  const colour = $('#mh').value, hex = PAL.find(p => p[0] === colour)[1], full = hex.length === 4 ? '#' + [...hex.slice(1)].map(v => v + v).join('') : hex;
  const it = { name: $('#mn').value || 'Item', cat: $('#mc').value, hex: full, colour, img: ph(full), brand: $('#mb').value, price: $('#mp').value, list: 'wardrobe', qty: 1, worn: 0, added: Date.now() };
  const id = 'i_' + Date.now(); S.items.unshift({ id, ...it }); await save(id, it); st.manual = false; render();
}
function importer() {
  const j = st.imp;
  return `<div class="panel"><input id="url" placeholder="Paste a product, Instagram or other link" value="${esc(st.url || '')}">
  <p class="row"><button onclick="st.url=$('#url').value;importUrl()" ${busy ? 'disabled' : ''}>Read link</button><button class="ghost" onclick="pasteLink()">Paste from clipboard</button><button class="ghost" onclick="manualImport()">Enter by hand</button></p>
  ${j ? `<label>Name</label><input id="in" value="${esc(j.name)}"><label>Brand</label><input id="ib" value="${esc(j.brand)}"><label>Current price</label><input id="ip" inputmode="decimal" value="${esc(j.price)}"><label>Original price, if shown</label><input id="io" inputmode="decimal" value="${esc(j.was || '')}"><label>Colour</label><select id="ih">${opts(PAL.map(p => p[0]), (j.colours || [])[0] && String(j.colours[0]).toLowerCase())}</select><label>Category</label><select id="ic">${opts(CATS, j.cat)}</select>
  <p><label class="btn ghost">${st.impImg ? 'Photo added' : 'Add product photo or screenshot'}<input type="file" accept="image/*" hidden onchange="impPhoto(this.files[0])"></label></p>
  <p class="row">${Object.entries(LISTS).map(([k, n]) => `<button onclick="addImp('${k}')">Save to ${n}</button>`).join('')}</p>` : '<p class="mute">Many stores and Instagram block automatic reading. A screenshot plus the link always works.</p>'}</div>`;
}
function manualImport() { st.url = $('#url').value; st.imp = { name: '', brand: '', price: '', cat: 'Shirts', colours: [], url: st.url, ...(st.url ? guess(st.url) : {}) }; st.err = ''; render(); }
function keepImp() { if ($('#in')) st.imp = { ...st.imp, name: $('#in').value, brand: $('#ib').value, price: $('#ip').value, was: $('#io').value, cat: $('#ic').value, colours: [$('#ih').value] }; }
async function addImp(list) {
  keepImp(); const j = st.imp, r = st.impImg;
  const old = j.url && S.items.find(i => i.url === j.url && i.list === list);
  if (old) return toast('That link is already in ' + LISTS[list] + '.');
  const p = PAL.find(x => x[0] === (j.colours || [])[0]) || PAL[0], pick = p[1].length === 4 ? '#444444' : p[1], hex = r ? r.dom : pick, id = 'i_' + Date.now();
  if (r) await savePhoto(id, r);
  const it = { name: j.name || 'Imported item', cat: CATS.includes(j.cat) ? j.cat : 'Other', hex, colour: cname(hex), img: r ? r.dataUrl : ph(hex), brand: j.brand || '', price: j.price || '', was: j.was || '', history: j.price ? [[iso(new Date()), j.price]] : [], url: j.url || '', list, qty: 1, cleaned: r ? r.removed : true, worn: 0, added: Date.now() };
  S.items.unshift({ id, ...it }); await save(id, it); st.imp = st.impImg = null; st.url = ''; st.err = ''; go(list);
}
function want() {
  return `<h1>Want to Buy</h1><div class="row">${uploadBtn('want', 'Upload screenshots')}</div>${importer()}${filters()}<div id="res">${listHtml('want')}</div>`;
}
function cart() {
  const a = inList('cart'), total = a.reduce((s, i) => s + num(i.price) * (i.qty || 1), 0), unpriced = a.filter(i => !num(i.price)).length;
  const saved = a.reduce((s, i) => s + Math.max(0, num(i.was) - num(i.price)) * (i.qty || 1), 0);
  const match = [...new Map(a.flatMap(goesWith).map(i => [i.id, i])).values()].slice(0, 6);
  return `<h1>Cart</h1>${a.length ? a.map(i => `<div class="line"><button class="pic" onclick="openItem('${i.id}')"><img src="${esc(i.img)}" alt=""></button><div><strong>${esc(i.name)}</strong><p>${money(i.price) ? esc(money(i.price)) : 'No price yet'} ${i.url ? link(i.url) : ''}</p>${duplicateOf(i) ? `<p class="err">You already own a similar ${esc(duplicateOf(i).colour)} piece.</p>` : ''}
   <div class="row"><button class="ghost" onclick="qty('${i.id}',-1)" aria-label="Less">−</button><b>${i.qty || 1}</b><button class="ghost" onclick="qty('${i.id}',1)" aria-label="More">+</button><button class="text" onclick="move('${i.id}','want')">Save for later</button><button class="text" onclick="if(confirm('Remove this piece?'))delItem('${i.id}')">Remove</button></div></div></div>`).join('')
   + `<div class="total"><span>Total</span><b>₹${total.toLocaleString('en-IN')}</b></div>${unpriced ? `<p class="mute">${unpriced} piece(s) without a price are not counted.</p>` : ''}${saved ? `<p class="mute">₹${saved.toLocaleString('en-IN')} below original prices.</p>` : ''}<p class="mute">Nothing is bought here. Use each store link to check out.</p>
   ${match.length ? `<h2>From your wardrobe, to wear with these</h2>${rail(match)}` : ''}` : empty('Your cart is empty.', `<button onclick="go('discover')">Find something</button>`)}`;
}
async function qty(id, d) { const i = byId(id); await update(id, { qty: Math.max(1, (i.qty || 1) + d) }); render(); }
async function move(id, list) { await update(id, { list, wishlist: list === 'want' }); st.err = ''; render(); }

// ---- item detail ----
function openItem(id) { st.open = id; st.err = ''; render(); scrollTo(0, 0); }
function detail(o) {
  const g = goesWith(o), d = o.list !== 'wardrobe' && duplicateOf(o), was = num(o.was), now = num(o.price), h = o.history || [];
  return `<button class="text" onclick="st.open=null;render()">Back</button><img class="hero" src="${esc(o.img)}" alt=""><h1>${esc(o.name)}</h1>
  <p>${sw([o.hex])} ${esc(o.colour)}, ${esc(o.cat)}, in ${LISTS[o.list]}</p>
  <p>${money(o.price) ? `<b>${esc(money(o.price))}</b> ` : ''}${was > now && now ? `<s>${esc(money(o.was))}</s> ${Math.round((1 - now / was) * 100)}% off ` : ''}${o.url ? link(o.url) : ''}</p>
  ${h.length > 1 ? `<p class="mute">Price history: ${h.map(x => esc(x[0] + ' ' + money(x[1]))).join(', ')}</p>` : ''}
  ${d ? `<p class="err">You already own a similar piece: ${esc(d.name)}.</p>` : ''}${o.cleaned === false ? '<p class="mute">Background not removed. Edit the photo to erase it.</p>' : ''}
  <div class="row">${Object.entries(LISTS).filter(([k]) => k !== o.list).map(([k, n]) => `<button onclick="move('${o.id}','${k}')">${k === 'wardrobe' ? 'I bought this' : 'Move to ' + n}</button>`).join('')}${o.list === 'wardrobe' ? `<button class="ghost" onclick="startOutfit('${o.id}')">Style this</button>` : ''}</div>
  <div class="row"><button class="ghost" onclick="editPhoto('${o.id}')">Edit photo</button><button class="ghost" onclick="restorePhoto('${o.id}')">Use original</button><label class="btn ghost">Replace photo<input type="file" accept="image/*" hidden onchange="replacePhoto('${o.id}',this.files[0])"></label></div>
  ${g.length ? `<h2>Wear it with</h2>${rail(g)}` : ''}
  <h2>Cheaper or similar</h2><p class="mute">Opens live store searches for this colour and type${now ? `, under ₹${now} where the store allows` : ''}. Compare the design yourself.</p>${shopLinks(`${o.colour} ${o.cat} men women`.replace(' men women', ''), now)}
  <h2>Details</h2><label>Name</label><input id="en" value="${esc(o.name)}"><label>Category</label><select id="ec">${opts(CATS, o.cat)}</select><label>Colour</label><select id="eh">${opts(PAL.map(p => p[0]), o.colour)}</select><label>Brand</label><input id="eb" value="${esc(o.brand)}"><label>Current price</label><input id="ep" inputmode="decimal" value="${esc(o.price)}"><label>Original price</label><input id="eo" inputmode="decimal" value="${esc(o.was || '')}"><label>Product link</label><input id="eu" value="${esc(o.url || '')}">
  <p class="row"><button onclick="saveDetail('${o.id}')">Save details</button><button class="text" onclick="if(confirm('Delete this piece?'))delItem('${o.id}')">Delete</button></p>`;
}
async function saveDetail(id) {
  const o = byId(id), price = $('#ep').value, h = o.history || (o.price ? [['earlier', o.price]] : []);
  await update(id, { was: $('#eo').value, url: $('#eu').value.trim(), history: price && price !== o.price ? [...h, [iso(new Date()), price]] : h });
  await saveEdit(id);
}

async function impPhoto(f) { if (!f) return; keepImp(); busy = 'Processing photo…'; render(); try { st.impImg = await proc(f); if (!st.imp) st.imp = { name: '', brand: '', price: '', cat: 'Shirts', colours: [], url: '' }; st.imp.colours = [cname(st.impImg.dom)]; } catch (e) { st.err = 'Could not read that image.'; } busy = ''; render(); }

// ---- discover ----
function findQuery() { const f = st.find || {}; return [f.colour, f.style, f.brand, f.what].filter(Boolean).join(' ') || 'clothing'; }
function setFind(k, v) { st.find = { ...st.find, [k]: v }; $('#links').innerHTML = shopLinks(findQuery(), num(st.find.max)); }
function discover() {
  const f = st.find || {}, sel = (k, a, any) => `<select onchange="setFind('${k}',this.value)"><option value="">${any}</option>${opts(a, f[k])}</select>`;
  const gaps = ['Top', 'Bottom', 'Shoes', 'Layer'].filter(s => !owned().some(i => slotsFor(i) === s));
  const base = owned().filter(i => slotsFor(i) !== 'Accessory').slice(0, 3);
  return `<h1>Discover</h1><div class="panel"><input placeholder="What are you looking for? e.g. linen shirt" value="${esc(f.what || '')}" oninput="setFind('what',this.value)">
  <div class="two">${sel('colour', PAL.map(p => p[0]), 'Any colour')}${sel('style', STYLES, 'Any style')}</div><div class="two"><input placeholder="Brand" value="${esc(f.brand || '')}" oninput="setFind('brand',this.value)"><input placeholder="Max price ₹" inputmode="numeric" value="${esc(f.max || '')}" oninput="setFind('max',this.value)"></div>
  <p class="mute">Search on:</p><div id="links">${shopLinks(findQuery(), num(f.max))}</div></div>
  ${base.length || gaps.length ? `<h2>Suggested for your wardrobe</h2>${base.map(i => { const q = `${neutral(i.hex) ? 'burgundy' : 'cream'} ${PAIR[slotsFor(i)]}`; return `<div class="line"><button class="pic" onclick="openItem('${i.id}')"><img src="${esc(i.img)}" alt=""></button><div><p>Try a ${q.split(" ")[0]} ${PAIR[slotsFor(i)] === "trousers" ? "pair of trousers" : "shirt"} with your ${esc(i.colour)} ${esc(i.cat.toLowerCase())}.</p>${shopLinks(q)}</div></div>`; }).join('')}` : ''}
  <h2>Save a find</h2>${importer()}`;
}

// ---- colour theory ----
const SEASONS = { Spring: ['#f2c6b4', '#f4dd8b', '#a8cf9a', '#8cc5d6'], Summer: ['#b9c6dc', '#c9a9bd', '#8fa9a6', '#e8e4de'], Autumn: ['#8a3b24', '#b9862f', '#5c6134', '#4a2f22'], Winter: ['#14213d', '#7a0f2b', '#0f5c55', '#f5f5f2'] };
const INSPIRED = { 'Persimmon and indigo': ['#d9623b', '#27365c', '#eadfc6'], 'Moss and rose': ['#69713f', '#d8a0a0', '#f0e9dc'], 'Ochre and slate': ['#c38d2e', '#4f5d66', '#1f1c1a'], 'Plum and celadon': ['#5b2a4e', '#a9c4ac', '#d8d2c4'] };
function setBase(h) { st.base = h; render(); }
function palettes(h) {
  const [H, s, l] = hsl(h), s2 = Math.max(s, .25);
  return { Harmony: harmonies(h).map(x => [x[0], x[2], x[1]]).concat([['With neutrals', [h, '#efe6d2', '#444444'], 'Let one colour speak and keep the rest quiet.']]),
    Seasons: Object.entries(SEASONS).map(([n, c]) => [n, c, '']), 'Wada-inspired': Object.entries(INSPIRED).map(([n, c]) => [n, c, 'Our own pairing in the spirit of Sanzo Wada, not copied from his dictionary.']) };
}
function paletteCard([name, cols, why]) {
  const hits = cols.map(c => S.items.filter(i => near(i.hex, c) < 24)), all = [...new Map(hits.flat().map(i => [i.id, i])).values()];
  const top = all.find(i => slotsFor(i) === 'Top'), bot = all.find(i => slotsFor(i) === 'Bottom');
  return `<section class="pal"><h3>${esc(name)}</h3><div class="bands">${cols.map(c => `<button style="background:${c}" onclick="setBase('${c}')" aria-label="${cname(c)}"></button>`).join('')}</div>
  <div class="names">${cols.map(c => `<span>${cname(c)}<small>${c.toUpperCase()}</small></span>`).join('')}</div>${why ? `<p class="mute">${why}</p>` : ''}
  ${all.length ? rail(all.slice(0, 6)) : '<p class="mute">Nothing of yours matches yet.</p>'}
  ${top && bot ? `<button class="ghost" onclick="tryOutfit('${top.id}','${bot.id}')">Try as outfit</button>` : ''}
  <details><summary>Shop these colours</summary>${cols.map(c => `<p>${cname(c)}</p>${shopLinks(cname(c) + ' clothing')}`).join('')}</details></section>`;
}
function colour() {
  const h = st.base || (owned()[0] || {}).hex || '#6d1f2f', g = st.group || 'Harmony', p = palettes(h);
  return `<h1>Colour Theory</h1><p>Start from a colour.</p>
  <div class="dots">${PAL.map(x => { const c = x[1].length === 4 ? '#444444' : x[1]; return `<button style="background:${c}" class="${c === h ? 'on' : ''}" onclick="setBase('${c}')" aria-label="${x[0]}"></button>`; }).join('')}<input type="color" value="${esc(h)}" onchange="setBase(this.value)" aria-label="Custom colour"></div>
  <p>${sw([h])} <b>${cname(h)}</b> ${h.toUpperCase()}</p>${chips(Object.keys(p), g, 'setGroup')}${p[g].map(paletteCard).join('')}`;
}
function setGroup(g) { st.group = g; render(); }

// ---- outfit builder ----
const SLOTS = ['Top', 'Layer', 'Bottom', 'Shoes', 'Accessory'];
const look = () => (st.look = st.look || {});
function wear(slot, id) { look()[slot] = look()[slot] === id ? null : id; render(); }
function setSlot(s) { st.slot = s; render(); }
function tryOutfit(...ids) { st.look = {}; ids.map(byId).forEach(i => st.look[slotsFor(i)] = i.id); go('outfits'); }
function startOutfit(id) { tryOutfit(id); }
const lookItems = () => SLOTS.map(s => byId(look()[s])).filter(Boolean);
const current = () => ({ name: st.lookName || st.occ + ' outfit', items: lookItems().map(i => i.id) });
async function saveFit(o) { const sig = [...o.items].sort().join(); if (Object.values(S.fits).some(f => [...f.items].sort().join() === sig)) return toast('That outfit is already saved.'); const id = 'fit_' + Date.now(); S.fits[id.slice(4)] = o; await save(id, o); st.err = ''; render(); }
async function dropFit(k) { delete S.fits[k]; await tx('readwrite', s => s.delete('fit_' + k)); render(); }
function outfits() {
  const items = lookItems(), slot = st.slot || 'Top', pool = owned().filter(i => slotsFor(i) === slot);
  const pairs = items.flatMap((a, n) => items.slice(n + 1).map(b => verdict(a.hex, b.hex)));
  const clash = pairs.some(p => !p[0]), note = items.length < 2 ? '' : clash ? 'Two strong colours compete. Swap one for a neutral.' : 'Colours work together: ' + [...new Set(pairs.map(p => p[1].toLowerCase()))].join(', ') + '.';
  const need = ['Top', 'Bottom', 'Shoes'].filter(s => !look()[s]);
  return `<h1>Outfit Builder</h1>
  <div class="board">${items.length ? items.map(i => `<button class="s-${slotsFor(i)}" onclick="wear('${slotsFor(i)}','${i.id}')" aria-label="Remove ${esc(i.name)}"><img src="${esc(i.img)}" alt=""></button>`).join('') : '<p>Pick pieces below to lay out an outfit.</p>'}</div>
  ${note ? `<p>${note}</p>` : ''}${items.length && need.length ? `<p class="mute">Still missing: ${need.join(', ').toLowerCase()}.</p>` : ''}
  ${items.length ? `<div class="row"><button onclick="saveFit(current())">Save outfit</button><button class="ghost" onclick="wearToday(current())">Wearing today</button><button class="ghost" onclick="plan(current(),pickDay||iso(new Date(Date.now()+864e5)))">Plan for ${pickDay || 'tomorrow'}</button><button class="text" onclick="st.look={};render()">Clear</button></div>` : ''}
  ${chips(SLOTS, slot, 'setSlot')}
  ${pool.length ? `<div class="rail pick">${pool.map(i => `<button class="${look()[slot] === i.id ? 'on' : ''}" onclick="wear('${slot}','${i.id}')"><img src="${esc(i.img)}" alt="${esc(i.name)}"></button>`).join('')}</div>` : `<p class="mute">Nothing in your wardrobe for this slot.</p>${shopLinks({ Top: 'shirt', Layer: 'jacket', Bottom: 'trousers', Shoes: 'shoes', Accessory: 'accessories' }[slot], 1500)}`}
  <h2>Suggest outfits</h2><label>Style</label>${chips(STYLES, st.style, 'setStyle')}<label>Occasion</label>${chips(OCC, st.occ, 'setOcc')}<label>Weather</label><input value="${esc(st.weather)}" placeholder="e.g. 18°C, clear" oninput="st.weather=this.value"><p><button onclick="gen()" ${busy ? 'disabled' : ''}>Suggest</button></p>
  ${(st.outs || []).map((o, k) => `<section class="pal"><h3>${esc(o.name)}</h3>${thumbs(o.items)}<p>${esc(o.why)}</p>${o.tip ? `<p class="mute">${esc(o.tip)}</p>` : ''}<div class="row"><button onclick="tryOutfit(...st.outs[${k}].items)">Open in builder</button><button class="ghost" onclick="saveFit(st.outs[${k}])">Save</button></div></section>`).join('')}
  ${Object.keys(S.fits).length ? `<h2>Saved outfits</h2>${Object.entries(S.fits).map(([k, o]) => `<section class="pal"><h3>${esc(o.name)}</h3>${thumbs(o.items)}<div class="row"><button class="ghost" onclick="tryOutfit(...S.fits['${k}'].items.filter(byId))">Open</button><button class="text" onclick="dropFit('${k}')">Delete</button></div></section>`).join('')}` : ''}`;
}
function setStyle(v) { st.style = v; render(); }
function setOcc(v) { st.occ = v; render(); }

// ---- profile ----
function profile() {
  const p = S.p || {}, f = (k, label, extra = '') => `<label>${label}</label><input id="p_${k}" value="${esc(p[k] || '')}" ${extra}>`,
    sel = (k, label, a) => `<label>${label}</label><select id="p_${k}"><option value="">Not set</option>${opts(a, p[k])}</select>`,
    many = (k, label, a) => `<label>${label}</label><div class="chips" id="p_${k}">${a.map(o => `<button class="chip ${(p[k] || []).includes(o) ? 'on' : ''}" onclick="this.classList.toggle('on')">${o}</button>`).join('')}</div>`;
  return `<h1>Profile</h1><p class="mute">All optional. Stored on this phone.</p>${f('name', 'Name')}${f('height', 'Height (cm)', 'type="number"')}${f('shoulder', 'Shoulders (cm)', 'type="number"')}${f('chest', 'Chest (cm)', 'type="number"')}${f('waist', 'Waist (cm)', 'type="number"')}${f('meas', 'Other measurements')}
  ${sel('fit', 'Preferred fit', ['Slim', 'Regular', 'Relaxed', 'Oversized'])}${sel('muscle', 'Muscle development', ['Light', 'Moderate', 'Athletic', 'Very muscular'])}${sel('somatotype', 'Body type label', ['Ectomorph', 'Mesomorph', 'Endomorph'])}<p class="mute">These three labels are not a scientific way to predict fit. Your measurements matter more.</p>
  ${sel('shape', 'Body shape', ['Rectangle', 'Triangle', 'Inverted triangle', 'Hourglass', 'Oval', 'Athletic'])}${sel('face', 'Face shape', ['Oval', 'Round', 'Square', 'Heart', 'Oblong'])}${f('hair', 'Hair')}${sel('tone', 'Skin undertone', ['Warm', 'Cool', 'Neutral'])}${f('colours', 'Favourite colours')}${many('styles', 'Styles you like', STYLES)}${many('occs', 'Occasions', OCC)}${f('budget', 'Budget per item')}
  <p><button onclick="saveP()">Save profile</button></p>
  <h2>AI help (optional)</h2><p class="mute">With your own Claude API key, the app can tag photos, read some product links and suggest outfits using your profile.</p><label>API key</label><input id="k" type="password" value="${esc(cfg.key)}"><label>Model</label><input id="mo" value="${esc(cfg.model)}"><p><button onclick="saveCfg()">Save key</button></p>
  <h2>Appearance</h2><div class="row"><button class="ghost" onclick="theme('light')">Light</button><button class="ghost" onclick="theme('dark')">Dark</button></div>`;
}
function theme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) {} }
async function saveP() {
  const g = k => $('#p_' + k).value, c = k => [...$('#p_' + k).querySelectorAll('.on')].map(e => e.textContent);
  const p = { ...S.p }; ['name','height','shoulder','chest','waist','meas','fit','muscle','somatotype','shape','face','hair','tone','colours','budget'].forEach(k => p[k] = g(k));
  p.styles = c('styles'); p.occs = c('occs'); S.p = p; await save('profile', p); go('home');
}

// ---- shell ----
function ask(files) {
  const d = document.createElement('div'); d.className = 'sheet';
  d.innerHTML = `<div><h2>Where should ${files.length > 1 ? 'these ' + files.length + ' pieces' : 'this piece'} go?</h2>${Object.entries(LISTS).map(([k, n]) => `<button data-l="${k}">Add to ${n}</button>`).join('')}<button class="text" data-l="">Cancel</button></div>`;
  d.onclick = e => { const l = e.target.dataset.l; if (l === undefined && e.target !== d) return; d.remove(); if (l) { tab = l; st.open = null; addFiles(files, l); } };
  document.body.appendChild(d);
}
function go(t) { tab = t; st.open = null; st.q = ''; st.cat = 'All'; st.err = ''; render(); scrollTo(0, 0); }
const SCREENS = { home, discover, wardrobe, outfits, want, cart, colour, profile };
function render() {
  const n = inList('cart').reduce((s, i) => s + (i.qty || 1), 0);
  const b = ([k, label]) => `<button class="n-${k} ${tab === k ? 'on' : ''}" onclick="go('${k}')" ${tab === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${label}</span>${k === 'cart' && n ? `<em>${n}</em>` : ''}</button>`;
  $('#top').innerHTML = `<a onclick="go('home')">Infinite Domain</a><nav>${NAV.map(b).join('')}</nav>`;
  $('#nav').innerHTML = NAV.filter(x => ['home', 'discover', 'wardrobe', 'outfits', 'want'].includes(x[0])).map(b).join('');
  const o = st.open && byId(st.open);
  $('#m').innerHTML = (busy ? `<p class="note">${esc(busy)}</p>` : '') + (st.err ? `<p class="note err">${esc(st.err)}</p>` : '') + (o ? detail(o) : SCREENS[tab]());
}
document.addEventListener('paste', e => { const f = [...(e.clipboardData && e.clipboardData.files || [])].filter(f => f.type.startsWith('image/')); if (f.length && tab === 'wardrobe') { e.preventDefault(); addFiles(f); } });
try { const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
init();
