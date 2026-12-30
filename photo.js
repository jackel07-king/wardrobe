// Photo pipeline: cut-out, colour-safe tone adjustments, manual touch-up.
// Rule: garment pixels are never changed unless the photo is clearly underexposed or you move a slider.
const MAXSIDE = 1400;
let segWorker, segSeq = 0;
const segWait = new Map();
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function segment(src) {
  if (!segWorker) {
    segWorker = new Worker('seg-worker.js');
    segWorker.onmessage = e => { const w = segWait.get(e.data.id); if (!w) return; segWait.delete(e.data.id); e.data.error ? w[1](Error(e.data.error)) : w[0](e.data); };
    segWorker.onerror = () => { segWait.forEach(w => w[1](Error('Cut-out engine failed to load'))); segWait.clear(); segWorker.terminate(); segWorker = null; };
  }
  const s = canvas(320, 320), x = s.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, 320, 320);
  const rgba = x.getImageData(0, 0, 320, 320).data, id = ++segSeq;
  return new Promise((res, rej) => { segWait.set(id, [res, rej]); segWorker.postMessage({ id, rgba }, [rgba.buffer]); });
}

// Scale the model's mask to photo size, firm up soft edges and drop stray specks.
function cleanMask(mask, w, h) {
  const m = canvas(320, 320), mx = m.getContext('2d'), id = mx.createImageData(320, 320);
  for (let p = 0; p < mask.length; p++) { id.data[p * 4] = mask[p]; id.data[p * 4 + 3] = 255; }
  mx.putImageData(id, 0, 0);
  const b = canvas(w, h), bx = b.getContext('2d', { willReadFrequently: true });
  bx.imageSmoothingQuality = 'high'; bx.drawImage(m, 0, 0, w, h);
  const d = bx.getImageData(0, 0, w, h).data, N = w * h, a = new Uint8ClampedArray(N);
  for (let p = 0; p < N; p++) { let t = (d[p * 4] / 255 - .25) / .5; t = t < 0 ? 0 : t > 1 ? 1 : t; a[p] = t * t * (3 - 2 * t) * 255; }
  // keep every piece at least 3% the size of the largest (so both shoes survive)
  const label = new Int32Array(N), sizes = [0], stack = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    if (a[s] < 128 || label[s]) continue;
    const n = sizes.length; let top = 0, count = 0; stack[top++] = s; label[s] = n;
    while (top) {
      const p = stack[--top], px = p % w; count++;
      for (const q of [px ? p - 1 : -1, px < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < N && !label[q] && a[q] >= 128) { label[q] = n; stack[top++] = q; }
    }
    sizes.push(count);
  }
  const biggest = sizes.reduce((x, y) => Math.max(x, y), 0);
  for (let p = 0; p < N; p++) if (label[p] && sizes[label[p]] < biggest * .03) a[p] = 0;
  return { alpha: a, area: sizes.filter(s => s >= biggest * .03).reduce((x, y) => x + y, 0) / N };
}

// Exposure gain only for truly dark photos: judged on the whole frame, so dark clothes on a normal photo stay dark.
function autoExposure(data) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) hist[Math.max(data[i], data[i + 1], data[i + 2])]++;
  let left = data.length / 4 * .01, v = 255;
  while (v > 0 && (left -= hist[v]) > 0) v--;
  return v >= 150 || v < 10 ? 1 : Math.min(1.5, 185 / v);
}

const NEUTRAL = { gain: 1, warmth: 0, shadows: 0 };
function adjust(data, t) {
  if (t.gain === 1 && !t.warmth && !t.shadows) return;
  const k = [t.gain * (1 + t.warmth / 400), t.gain, t.gain * (1 - t.warmth / 400)];
  for (let i = 0; i < data.length; i += 4) {
    const l = (.2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2]) / 255;
    const lift = 1 + t.shadows / 100 * Math.max(0, 1 - l * 2);
    for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * k[c] * lift;
  }
}

function lab(r, g, b) {
  const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const f = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  r = lin(r); g = lin(g); b = lin(b);
  const X = f((.4124 * r + .3576 * g + .1805 * b) / .95047), Y = f(.2126 * r + .7152 * g + .0722 * b), Z = f((.0193 * r + .1192 * g + .9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}

// Most common colour of the garment pixels themselves (background excluded).
function dominant(d) {
  const hist = new Map();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 240) continue;
    const k = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4;
    let e = hist.get(k); if (!e) hist.set(k, e = [0, 0, 0, 0]);
    e[0]++; e[1] += d[i]; e[2] += d[i + 1]; e[3] += d[i + 2];
  }
  let top = null; hist.forEach(e => { if (!top || e[0] > top[0]) top = e; });
  return top ? hx(top[1] / top[0], top[2] / top[0], top[3] / top[0]) : '#888888';
}

// original pixels + mask + tone -> transparent catalogue image
function compose(base, alpha, tone) {
  const { width: w, height: h } = base, x = base.getContext('2d', { willReadFrequently: true });
  const im = x.getImageData(0, 0, w, h), d = im.data;
  adjust(d, tone);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let p = 0; p < alpha.length; p++) {
    d[p * 4 + 3] = alpha[p];
    if (alpha[p] > 12) { const px = p % w, py = (p / w) | 0; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
  }
  if (x1 < 0) throw Error('Nothing is left in the picture. Use Restore to bring the garment back.');
  const cut = canvas(w, h); cut.getContext('2d').putImageData(im, 0, 0);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const W = Math.round(Math.max(480, Math.min(1000, Math.max(cw, ch / 1.2) / .9))), H = Math.round(W * 1.2);
  const o = canvas(W, H), y = o.getContext('2d'), f = Math.min(W * .9 / cw, H * .9 / ch);
  y.imageSmoothingQuality = 'high';
  y.drawImage(cut, x0, y0, cw, ch, (W - cw * f) / 2, (H - ch * f) / 2, cw * f, ch * f);
  return { out: o, dom: dominant(d) };
}

async function decode(file) {
  const bm = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const sc = Math.min(1, MAXSIDE / Math.max(bm.width, bm.height));
  const c = canvas(Math.round(bm.width * sc), Math.round(bm.height * sc)), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(bm, 0, 0, c.width, c.height); bm.close();
  return c;
}

async function autoMask(base) {
  const { mask, confidence } = await segment(base), { width: w, height: h } = base;
  const r = cleanMask(mask, w, h);
  if (confidence < .5 || r.area < .02 || r.area > .98) throw Error('No clear garment found');
  return r.alpha;
}

async function finish(base, alpha, tone) {
  const { out, dom } = compose(base, alpha, tone);
  const dataUrl = out.toDataURL('image/png');
  const preview = canvas(out.width, out.height), p = preview.getContext('2d');
  p.fillStyle = '#e9e9e9'; p.fillRect(0, 0, out.width, out.height); p.drawImage(out, 0, 0);
  const blob = await new Promise(r => preview.toBlob(r, 'image/jpeg', .92)); // for optional AI tagging
  return { dataUrl, dom, blob };
}

async function proc(file) {
  const base = await decode(file);
  const tone = { ...NEUTRAL, gain: autoExposure(base.getContext('2d').getImageData(0, 0, base.width, base.height).data) };
  let alpha, removed = true, why = '';
  try { alpha = await autoMask(base); }
  catch (e) { removed = false; why = e.message; alpha = new Uint8ClampedArray(base.width * base.height).fill(255); }
  return { ...await finish(base, alpha, tone), removed, why, tone, original: file, mask: await maskBlob(alpha, base.width, base.height) };
}

async function maskBlob(alpha, w, h) {
  const c = canvas(w, h), x = c.getContext('2d'), id = x.createImageData(w, h);
  for (let p = 0; p < alpha.length; p++) { id.data[p * 4] = alpha[p]; id.data[p * 4 + 3] = 255; }
  x.putImageData(id, 0, 0);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
async function readMask(blob, w, h) {
  const bm = await createImageBitmap(blob), c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bm, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, a = new Uint8ClampedArray(w * h);
  for (let p = 0; p < a.length; p++) a[p] = d[p * 4];
  return a;
}

// ---------- touch-up editor ----------
async function openEditor(source, savedMask, savedTone, onSave) {
  const base = await decode(source), w = base.width, h = base.height, N = w * h;
  let alpha = savedMask ? await readMask(savedMask, w, h) : new Uint8ClampedArray(N).fill(255);
  let tone = { ...NEUTRAL, ...savedTone }, mode = 'erase', size = 24, compare = false, undo = [], down = null;
  const el = document.createElement('div'); el.id = 'editor';
  el.innerHTML = `<div class="ed-top"><button class="ghost" data-a="cancel">Cancel</button><b>Edit photo</b><button data-a="save">Save</button></div>
  <div class="ed-stage"><canvas></canvas></div><div class="ed-tools"><p class="err" hidden></p>
  <div class="row"><button data-a="erase">Erase</button><button class="ghost" data-a="restore">Restore</button><button class="ghost" data-a="undo">Undo</button></div>
  <label>Brush size</label><input type="range" data-s="size" min="6" max="70" value="24">
  <div class="row"><button class="ghost" data-a="auto">Auto cut-out</button><button class="ghost" data-a="all">Keep background</button><button class="ghost" data-a="hold">Hold: original</button></div>
  <label>Brightness</label><input type="range" data-s="gain" min="70" max="160">
  <label>Cooler ↔ warmer</label><input type="range" data-s="warmth" min="-60" max="60">
  <label>Lift shadows</label><input type="range" data-s="shadows" min="0" max="80">
  <button class="ghost" data-a="reset">Original colours</button></div>`;
  document.body.appendChild(el);
  const view = el.querySelector('canvas'), vx = view.getContext('2d');
  view.width = w; view.height = h;
  const toned = canvas(w, h), tx2 = toned.getContext('2d'), cut = canvas(w, h), cx = cut.getContext('2d');
  let shown;
  const retone = () => { const im = base.getContext('2d').getImageData(0, 0, w, h); adjust(im.data, tone); tx2.putImageData(im, 0, 0); shown = im; draw(); };
  let queued = false;
  const draw = () => { if (queued) return; queued = true; requestAnimationFrame(() => {
    queued = false; vx.clearRect(0, 0, w, h);
    if (compare) return vx.drawImage(base, 0, 0);
    for (let p = 0; p < N; p++) shown.data[p * 4 + 3] = alpha[p];
    cx.putImageData(shown, 0, 0); vx.drawImage(cut, 0, 0); }); };
  const sliders = () => { el.querySelector('[data-s=gain]').value = tone.gain * 100; el.querySelector('[data-s=warmth]').value = tone.warmth; el.querySelector('[data-s=shadows]').value = tone.shadows; };
  const msg = t => { const p = el.querySelector('.err'); p.textContent = t; p.hidden = !t; };
  const remember = () => { undo.push(alpha.slice()); if (undo.length > 8) undo.shift(); };
  function dab(x, y) {
    const r = size * w / view.getBoundingClientRect().width / 2, v = mode === 'erase' ? 0 : 255;
    for (let j = Math.max(0, y - r | 0); j <= Math.min(h - 1, y + r); j++)
      for (let i = Math.max(0, x - r | 0); i <= Math.min(w - 1, x + r); i++) {
        const k = Math.min(1, (r - Math.hypot(i - x, j - y)) / (r * .25));
        if (k > 0) { const p = j * w + i; alpha[p] += (v - alpha[p]) * k; }
      }
  }
  const at = e => { const b = view.getBoundingClientRect(); return [(e.clientX - b.left) * w / b.width, (e.clientY - b.top) * h / b.height]; };
  view.onpointerdown = e => { view.setPointerCapture(e.pointerId); remember(); down = at(e); dab(...down); draw(); };
  view.onpointermove = e => {
    if (!down) return;
    const n = at(e), steps = Math.max(1, Math.ceil(Math.hypot(n[0] - down[0], n[1] - down[1]) / 6));
    for (let s = 1; s <= steps; s++) dab(down[0] + (n[0] - down[0]) * s / steps, down[1] + (n[1] - down[1]) * s / steps);
    down = n; draw();
  };
  view.onpointerup = view.onpointercancel = () => down = null;
  el.oninput = e => { const s = e.target.dataset.s; if (s === 'size') size = +e.target.value; else { tone[s] = s === 'gain' ? e.target.value / 100 : +e.target.value; retone(); } };
  const hold = el.querySelector('[data-a=hold]');
  hold.onpointerdown = () => { compare = true; draw(); };
  hold.onpointerup = hold.onpointerleave = hold.onpointercancel = () => { compare = false; draw(); };
  el.onclick = async e => {
    const a = e.target.dataset.a; if (!a) return;
    msg('');
    if (a === 'cancel') el.remove();
    else if (a === 'erase' || a === 'restore') { mode = a; el.querySelector('[data-a=erase]').className = a === 'erase' ? '' : 'ghost'; el.querySelector('[data-a=restore]').className = a === 'restore' ? '' : 'ghost'; }
    else if (a === 'undo') { if (undo.length) { alpha = undo.pop(); draw(); } }
    else if (a === 'all') { remember(); alpha.fill(255); draw(); }
    else if (a === 'reset') { tone = { ...NEUTRAL }; sliders(); retone(); }
    else if (a === 'auto') { e.target.disabled = true; try { const m = await autoMask(base); remember(); alpha = m; draw(); } catch (err) { msg(err.message); } e.target.disabled = false; }
    else if (a === 'save') {
      e.target.disabled = true;
      try { const r = await finish(base, alpha, tone); await onSave({ ...r, tone, mask: await maskBlob(alpha, w, h), removed: alpha.some(v => v < 128) }); el.remove(); }
      catch (err) { msg(err.message); e.target.disabled = false; }
    }
  };
  sliders(); retone();
}
