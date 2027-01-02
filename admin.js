// Admin dashboard. The page itself protects nothing: the database refuses to return, edit or
// delete reviews unless the signed-in user is listed in public.admins (see supabase.sql).
const el = document.getElementById('a');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let token = '', rows = [], kind = '', error = '';
try { token = sessionStorage.getItem('atelier-admin') || ''; } catch (e) {}
async function api(path, opt = {}) {
  const r = await fetch(CONFIG.supabaseUrl + path, { ...opt, headers: { apikey: CONFIG.supabaseKey, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...opt.headers } });
  if (r.status === 401 && token) { signOut(); throw Error('Your session ended. Sign in again.'); }
  const body = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) throw Error((body && (body.error_description || body.msg || body.message)) || 'Request failed (' + r.status + ')');
  return body;
}
function signOut() { token = ''; rows = []; try { sessionStorage.removeItem('atelier-admin'); } catch (e) {} draw(); }
async function load() {
  error = '';
  try {
    if (await api('/rest/v1/rpc/is_admin', { method: 'POST', body: '{}' }) !== true) { signOut(); error = 'This account is not an administrator.'; return draw(); }
    rows = [];
    for (let from = 0; ; from += 1000) { const page = await api('/rest/v1/reviews?select=*&order=created_at.desc&limit=1000&offset=' + from); rows.push(...page); if (page.length < 1000) break; }
  } catch (e) { error = e.message; }
  draw();
}
function draw() {
  if (!CONFIG.supabaseUrl) return el.innerHTML = '<h1>Admin</h1><div class="card">Not set up yet. Follow SETUP.md, then fill in config.js.</div>';
  const err = error ? `<div class="card err">${esc(error)}</div>` : '';
  if (!token) return el.innerHTML = `<h1>Admin sign in</h1>${err}<form class="card" id="login"><label>Email</label><input name="email" type="email" required autocomplete="username"><label>Password</label><input name="password" type="password" required autocomplete="current-password"><p><button>Sign in</button></p></form><p><a href="index.html">← Back to site</a></p>`;
  const rated = rows.filter(r => r.rating), avg = rated.length ? (rated.reduce((a, r) => a + r.rating, 0) / rated.length).toFixed(1) : '–';
  const list = rows.filter(r => !kind || r.kind === kind);
  el.innerHTML = `<div class="sh"><h1>Feedback</h1><button class="ghost" data-a="out">Sign out</button></div>${err}
  <div class="card stat"><div><span class="mute">Average rating</span><b>${avg}</b></div><div><span class="mute">Total</span><b>${rows.length}</b></div><div><span class="mute">New</span><b>${rows.filter(r => r.status === 'new').length}</b></div></div>
  <div class="chips">${[['', 'All'], ['review', 'Reviews'], ['suggestion', 'Suggestions'], ['bug', 'Problems']].map(([k, n]) => `<button class="chip ${kind === k ? 'on' : ''}" data-a="kind" data-v="${k}">${n}</button>`).join('')}</div>
  ${list.map(r => `<article class="card"><div class="row between"><b>${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)} · ${esc(r.kind)}</b><span class="mute">${esc(new Date(r.created_at).toLocaleString('en-IN'))}</span></div><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.message)}</p><p class="mute">${esc(r.name || 'Anonymous')}</p>
  <div class="row"><select data-status="${esc(r.id)}" aria-label="Status" style="width:auto">${['new', 'seen', 'done'].map(s => `<option ${r.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select><button class="ghost" data-a="del" data-v="${esc(r.id)}">Delete</button></div></article>`).join('') || '<div class="card mute">Nothing here yet.</div>'}`;
}
el.addEventListener('submit', async e => {
  e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); error = '';
  try {
    const s = await api('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify(d) });
    token = s.access_token; try { sessionStorage.setItem('atelier-admin', token); } catch (x) {}
    await load();
  } catch (x) { error = x.message; draw(); }
});
el.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const { a, v } = b.dataset;
  if (a === 'out') { api('/auth/v1/logout', { method: 'POST' }).catch(() => {}); signOut(); }
  else if (a === 'kind') { kind = v; draw(); }
  else if (a === 'del' && confirm('Delete this feedback permanently?')) {
    try { await api('/rest/v1/reviews?id=eq.' + encodeURIComponent(v), { method: 'DELETE' }); await load(); } catch (x) { error = x.message; draw(); }
  }
});
el.addEventListener('change', async e => {
  const id = e.target.dataset.status; if (!id) return;
  try { await api('/rest/v1/reviews?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify({ status: e.target.value }) }); await load(); } catch (x) { error = x.message; draw(); }
});
token ? load() : draw();
