// Outfit building from the user's own wardrobe, and product ranking that complements it.
(function (root) {
'use strict';
const NEUTRALS = new Set(['black','charcoal','grey','white','cream','beige','tan','navy','brown','olive']);
const HUE = { red:0, orange:28, yellow:48, green:140, blue:210, 'light blue':205, purple:265, pink:340, burgundy:350 };
const pairScore = (a, b) => {
  if (NEUTRALS.has(a) && NEUTRALS.has(b)) return a === b ? 2.5 : 3;
  if (NEUTRALS.has(a) || NEUTRALS.has(b)) return 3;
  if (a === b) return 2;
  const d = Math.abs((HUE[a] ?? 0) - (HUE[b] ?? 0)), x = Math.min(d, 360 - d);
  return x <= 45 ? 2 : x >= 150 ? 2 : 0;
};
const GROUP = { 'T-shirts':'top', Shirts:'top', Tops:'top', Sweaters:'mid', Hoodies:'mid', Sweatshirts:'mid', Jackets:'outer',
  Jeans:'bottom', Trousers:'bottom', Shorts:'bottom', Skirts:'bottom', 'Cargo pants':'bottom', Dresses:'dress', Shoes:'shoes', Footwear:'shoes', Accessories:'acc', Watches:'acc' };
const tagsOf = i => [i.name, i.cat, i.style, i.tags, i.fabric].join(' ').toLowerCase();
const TEST = {
  Athletic: i => /athletic|gym|sport|running|training|track|jersey|jogger|dry.?fit|compression|workout/.test(tagsOf(i)),
  Streetwear: i => /street|oversized|baggy|cargo|graphic|sneaker|hoodie|bomber/.test(tagsOf(i)),
  Casual: i => !/formal|suit|gym|compression/.test(tagsOf(i)),
};
function season(d = new Date()) { const m = d.getMonth(); return m >= 2 && m <= 4 ? 'Summer' : m >= 5 && m <= 8 ? 'Monsoon' : m >= 9 && m <= 10 ? 'Festive autumn' : 'Winter'; }

// Best combination from a pool; deterministic so the homepage does not reshuffle on every tap.
function build(pool, { layered = false, used = new Map() } = {}) {
  const by = g => pool.filter(i => GROUP[i.cat] === g);
  const fresh = i => -(used.get(i.id) || 0) * 2;
  const best = (list, against) => list.map(i => [against.reduce((s, a) => s + pairScore(i.colour, a.colour), 0) + fresh(i), i]).sort((a, b) => b[0] - a[0])[0]?.[1];
  const pairs = [];
  for (const t of by('top').length ? by('top') : by('mid')) for (const b of by('bottom')) pairs.push([pairScore(t.colour, b.colour) + fresh(t) + fresh(b), [t, b]]);
  for (const d of by('dress')) pairs.push([3 + fresh(d), [d]]);
  pairs.sort((a, b) => b[0] - a[0]);
  if (!pairs.length) return null;
  const items = [...pairs[0][1]];
  if (layered) {
    for (const g of ['mid', 'outer']) { const x = best(by(g).filter(i => !items.includes(i)), items); if (x) items.push(x); }
    if (!items.some(i => GROUP[i.cat] === 'outer' || GROUP[i.cat] === 'mid')) return null;
  }
  for (const g of ['shoes', 'acc']) { const x = best(by(g), items); if (x) items.push(x); }
  items.forEach(i => used.set(i.id, (used.get(i.id) || 0) + 1));
  return items;
}
function explain(items) {
  const main = items.filter(i => !['shoes', 'acc'].includes(GROUP[i.cat])), cols = [...new Set(main.map(i => i.colour))];
  if (cols.length === 1) return 'Tonal ' + cols[0] + ': one colour keeps the line clean.';
  const n = cols.filter(c => NEUTRALS.has(c));
  if (n.length === cols.length) return 'All neutrals (' + cols.join(', ') + '), easy to wear anywhere.';
  if (n.length) return n[0] + ' grounds the ' + cols.filter(c => !NEUTRALS.has(c)).join(' and ') + '.';
  return cols.join(' with ') + ': colours that ' + (cols.length > 1 && pairScore(cols[0], cols[1]) ? 'sit well together on the colour wheel.' : 'make a bold contrast.');
}
function outfits(wardrobe, date) {
  const owned = wardrobe.filter(i => !i.wishlist), used = new Map(), out = [], seen = new Set(), s = season(date);
  const add = (name, pool, opt) => {
    const items = build(pool, { ...opt, used });
    if (!items) return;
    const key = items.map(i => i.id).sort().join();
    if (seen.has(key)) return;
    seen.add(key); out.push({ name, items, why: explain(items) });
  };
  add('Casual', owned.filter(TEST.Casual));
  add('Athletic', owned.filter(i => TEST.Athletic(i) || GROUP[i.cat] === 'acc'));
  add('Streetwear', owned.filter(i => TEST.Streetwear(i) || GROUP[i.cat] === 'bottom' || GROUP[i.cat] === 'shoes'));
  add('Layered', owned, { layered: true });
  const cold = s === 'Winter';
  add(s + ' edit', cold ? owned : owned.filter(i => !['mid', 'outer'].includes(GROUP[i.cat])), { layered: cold });
  return out;
}
// What the wardrobe needs next, most useful first.
function gaps(wardrobe) {
  const owned = wardrobe.filter(i => !i.wishlist), n = g => owned.filter(i => GROUP[i.cat] === g).length;
  const want = { bottom: Math.max(2, Math.ceil(n('top') / 2)), top: Math.max(2, n('bottom')), shoes: 2, outer: 1, mid: 1, acc: 1 };
  return Object.keys(want).filter(g => n(g) < want[g]).sort((a, b) => n(a) / want[a] - n(b) / want[b]);
}
// Rank real products. Every point added has a plain-language reason the UI can show.
function recommend(products, ctx, limit = 12) {
  const { wardrobe = [], profile = {}, history = [], saved = [] } = ctx;
  const owned = wardrobe.filter(i => !i.wishlist), need = gaps(wardrobe);
  const tally = (list, f) => list.reduce((m, x) => (f(x).forEach(k => m[k] = (m[k] || 0) + 1), m), {});
  const seenCat = tally(history, h => [h.category]), seenBrand = tally([...history, ...saved], h => [h.brand]), savedStyle = tally(saved, h => h.styles || []);
  const favBrands = String(profile.brands || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  const favStyles = (profile.styles || []).map(s => s === 'Classy' ? 'Smart casual' : s === 'Sporty' ? 'Athleisure' : s);
  const favCats = profile.cats || [], gender = profile.gender || 'all';
  const ranked = [];
  for (const p of products) {
    if (gender !== 'all' && p.gender !== gender && p.gender !== 'unisex') continue;
    const g = GROUP[p.category], col = p.colours[0];
    let s = 0, why = '';
    const add = (n, w) => { s += n; if (w && (!why || n >= 4)) why = w; };
    // do not suggest what they already have
    if (col && owned.some(i => (i.cat === p.category || (i.cat === 'Shoes' && p.category === 'Footwear')) && i.colour === col)) s -= 8;
    if (col && owned.length) {
      const partners = owned.filter(i => GROUP[i.cat] !== g && GROUP[i.cat] !== 'acc' && pairScore(col, i.colour) >= 2.5);
      if (partners.length) add(Math.min(4, partners.length) + (need.includes(g) ? 3 : 0), 'Goes with your ' + partners[0].name);
    }
    if (need[0] === g && owned.length) add(3, why || 'Fills a gap in your wardrobe');
    const st = p.styles.find(x => favStyles.includes(x)); if (st) add(3, 'Matches your ' + st.toLowerCase() + ' style');
    if (favBrands.includes(p.brand.toLowerCase())) add(4, 'From ' + p.brand + ', a favourite of yours');
    if (favCats.includes(p.category)) add(2, 'In your chosen categories');
    if (seenCat[p.category]) add(Math.min(3, seenCat[p.category]), 'Because you viewed ' + p.category.toLowerCase());
    if (seenBrand[p.brand]) add(Math.min(2, seenBrand[p.brand]), 'More from ' + p.brand);
    p.styles.forEach(x => { if (savedStyle[x]) s += .5; });
    if (s > 0) ranked.push({ p, s, why });
  }
  ranked.sort((a, b) => b.s - a.s || a.p.price - b.p.price);
  const per = {}, out = [];
  for (const r of ranked) { per[r.p.category] = (per[r.p.category] || 0) + 1; if (per[r.p.category] <= 3) out.push(r); if (out.length >= limit) break; }
  return out;
}
const api = { pairScore, GROUP, outfits, build, explain, gaps, recommend, season };
if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
