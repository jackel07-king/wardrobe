// Wardrobe, stylist, planner, import and profile (the original Atelier features).
const CATS=['Shirts','T-shirts','Tops','Trousers','Jeans','Shorts','Skirts','Dresses','Jackets','Hoodies','Sweatshirts','Sweaters','Shoes','Accessories','Watches'];
const STYLES=['Casual','Streetwear','Classy','Formal','Old money','Korean-inspired','Minimalist','Sporty','Vintage','Smart casual'];
const OCC=['Everyday','Work','Date night','Party','Wedding','Travel','Gym'];
const PAL=[['black','#1a1a1a'],['charcoal','#444'],['grey','#888'],['white','#f4f4f0'],['cream','#efe6d2'],['beige','#c9b79c'],['tan','#a67c52'],['brown','#5b3a29'],['navy','#1f2a44'],['blue','#3a6ea5'],['light blue','#a9c7e6'],['green','#3f6b4f'],['olive','#6b6b3a'],['burgundy','#6d1f2f'],['red','#b3262d'],['pink','#e3a5b4'],['orange','#d9772b'],['yellow','#e2c24a'],['purple','#6a4c93']];
let S={p:null,items:[],plans:{},cart:[],saved:[],history:[],outfits:[],feeds:[],stores:[]},assets=null,busy='',st={style:'Casual',occ:'Everyday',weather:'',outs:null,err:''},cur=new Date(),pickDay=null;
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const hx=(r,g,b)=>'#'+[r,g,b].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
function rgb(h){return[1,3,5].map(i=>parseInt(h.substr(i,2),16))}
function cname(h){const a=lab(...rgb(h));let best='grey',d=1e9;for(const[n,x]of PAL){const b=lab(...rgb(x.length==4?'#'+[...x.slice(1)].map(v=>v+v).join(''):x)),e=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);if(e<d){d=e;best=n}}return best}
function hsl(h){let[r,g,b]=rgb(h).map(v=>v/255),M=Math.max(r,g,b),m=Math.min(r,g,b),l=(M+m)/2,s=0,H=0;if(M!=m){const d=M-m;s=l>.5?d/(2-M-m):d/(M+m);H=M==r?(g-b)/d+(g<b?6:0):M==g?(b-r)/d+2:(r-g)/d+4;H*=60}return[H,s,l]}
function fromHsl(H,s,l){H=((H%360)+360)%360;const k=n=>(n+H/30)%12,a=s*Math.min(l,1-l),f=n=>l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));return hx(f(0)*255,f(8)*255,f(4)*255)}
function harmonies(h){const[H,s,l]=hsl(h);const s2=Math.max(s,.2);return[
['Complementary','Opposite on the wheel: maximum contrast, so keep one colour dominant and use the other as an accent.',[h,fromHsl(H+180,s2*.8,.45)]],
['Analogous','Neighbours on the wheel: a calm, tonal look with natural harmony.',[fromHsl(H-30,s2,l),h,fromHsl(H+30,s2,l)]],
['Monochromatic','One hue in different depths: elongating and quietly luxurious.',[fromHsl(H,s,Math.max(.15,l-.25)),h,fromHsl(H,s,Math.min(.9,l+.25))]],
['Triadic accent','Three evenly spaced hues, softened. Works best with neutrals doing most of the work.',[h,fromHsl(H+120,s2*.6,.5),fromHsl(H+240,s2*.6,.5)]]]}
function sw(a){return a.map(c=>`<span class="sw" style="background:${esc(c)}" title="${esc(c)}"></span>`).join('')}
const dataBlob=u=>{const b=atob(u.split(',')[1]);return new Blob([Uint8Array.from(b,c=>c.charCodeAt(0))],{type:'image/jpeg'})};
// ---------- storage ----------
// Existing database name and keys are unchanged, so saved wardrobes, plans and profiles carry over.
let cfg={key:'',model:'claude-sonnet-4-6'};
const IDB=new Promise((res,rej)=>{const r=indexedDB.open('atelier',1);r.onupgradeneeded=()=>r.result.createObjectStore('d',{keyPath:'_id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const tx=async(m,f)=>{const db=await IDB;return new Promise((res,rej)=>{const t=db.transaction('d',m),q=f(t.objectStore('d'));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error)})};
async function save(id,o){try{await tx('readwrite',s=>s.put({...o,_id:id}))}catch(e){toast('Could not save: '+(e.message||e))}}
async function saveCfg(){cfg.key=$('#k').value.trim();cfg.model=$('#mo').value.trim()||'claude-sonnet-4-6';await save('settings',cfg);st.err='';render()}
function toast(t){st.err=t;render()}
async function init(){
 render();
 try{const all=await tx('readonly',s=>s.getAll());(all||[]).forEach(d=>{const{_id,...v}=d;if(_id==='profile')S.p=v;else if(_id==='settings')cfg={...cfg,...v};else if(['cart','saved','history','outfits','feeds','stores'].includes(_id))S[_id]=v.list||[];else if(_id.startsWith('plan_'))S.plans[_id.slice(5)]=v;else if(_id.startsWith('i_'))S.items.push({id:_id,...v})})}catch(e){st.err='Storage unavailable: '+e.message}
 S.items.sort((a,b)=>(b.added||0)-(a.added||0));
 const q=new URLSearchParams(location.search),sh=[q.get('url'),q.get('text'),q.get('title')].join(' ').match(/https?:\/\/\S+/);
 if(sh){st.url=sh[0];history.replaceState(null,'',location.pathname+'#discover');render();importUrl();return}
 if(!S.p&&!location.hash)history.replaceState(null,'','#profile');
 render();loadCatalogue()}
// ---------- AI ----------
async function ai(prompt,imgs,web){if(!cfg.key)throw Error('Add your Claude API key in Profile to use AI.');
 const content=[];for(const b of imgs||[]){const d=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(b)});content.push({type:'image',source:{type:'base64',media_type:'image/jpeg',data:d}})}
 content.push({type:'text',text:prompt});const body={model:cfg.model,max_tokens:2000,messages:[{role:'user',content}]};if(web)body.tools=[{type:'web_search_20250305',name:'web_search',max_uses:3}];
 const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':cfg.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(body)});
 const j=await r.json();if(!r.ok)throw Error(j.error&&j.error.message||'API error '+r.status);
 const t=j.content.filter(c=>c.type==='text').map(c=>c.text).join(''),m=t.match(/\{[\s\S]*\}/);if(!m)throw Error('No JSON in reply');return JSON.parse(m[0])}
function ruleGen(){const by=c=>S.items.filter(i=>c.includes(i.cat)),T=by(['Shirts','T-shirts','Tops','Sweaters','Hoodies','Sweatshirts']),B=by(['Trousers','Jeans','Shorts','Skirts']),F=by(['Shoes']),J=by(['Jackets']),A=by(['Accessories','Watches']);
 if(!T.length||!B.length){st.err='Add at least one top and one bottom (trousers, jeans or shorts) first.';return render()}
 const neutral=h=>{const x=hsl(h);return x[1]<.18||x[2]<.15||x[2]>.88},hd=(a,b)=>{const x=Math.abs(hsl(a)[0]-hsl(b)[0]);return Math.min(x,360-x)};
 const sc=(a,b)=>neutral(a.hex)||neutral(b.hex)?3:hd(a.hex,b.hex)<35||Math.abs(hd(a.hex,b.hex)-180)<30?2:0,pairs=[];
 T.forEach(t=>B.forEach(b=>pairs.push({t,b,s:sc(t,b)+Math.random()})));pairs.sort((x,y)=>y.s-x.s);
 st.err='';st.outs=pairs.slice(0,3).map((p,k)=>{const it=[p.t,p.b];[F,J,A].forEach(g=>{if(g.length)it.push(g[Math.floor(Math.random()*g.length)])});
  const why=neutral(p.t.hex)||neutral(p.b.hex)?'A neutral piece lets the other colour lead, so the outfit stays balanced and easy to wear.':'These colours sit close on the colour wheel or opposite each other, giving a deliberate, harmonious contrast.';
  return{name:st.style+' look '+(k+1),items:it.map(i=>i.id),why:why+' Add an API key in Profile for personalised advice using your fit, height and weather.'}});render()}
function wl(){return S.items.map(i=>({id:i.id,name:i.name,category:i.cat,colour:i.colour,pattern:i.pattern,fabric:i.fabric,style:i.style}))}
async function addFiles(files){
 busy='Removing backgrounds from '+files.length+' photo(s)… The first time downloads the cut-out engine (about 55 MB).';render();let bad=0,kept=0;navigator.storage&&navigator.storage.persist&&navigator.storage.persist();
 for(const f of files){try{
  const r=await proc(f);let meta={name:'New item',cat:'T-shirts',pattern:'solid',fabric:'',style:''};
  try{const j=await ai('Identify this single clothing item. Reply ONLY JSON: {"name":short name,"cat":one of '+JSON.stringify(CATS)+',"pattern":"solid|striped|checked|graphic|floral|other","fabric":best guess,"style":one aesthetic word}',[r.blob]);meta={...meta,...j}}catch(e){}
  const id='i_'+Date.now()+Math.random().toString(36).slice(2,6);let img=r.dataUrl,aid='';
  if(assets){try{const a=await assets.upload(r.blob);img=a.url;aid=a.id}catch(e){}}
  const it={size:'',tags:'',name:meta.name,cat:CATS.includes(meta.cat)?meta.cat:'T-shirts',pattern:meta.pattern||'',fabric:meta.fabric||'',style:meta.style||'',colour:cname(r.dom),hex:r.dom,img,aid:aid||'',brand:'',price:'',bought:'',worn:0,cleaned:r.removed,added:Date.now()};
  await savePhoto(id,r);if(!r.removed){kept++;st.lastWhy=r.why}
  S.items.unshift({id,...it});await save(id,it)}catch(e){bad++;st.lastErr=e.message}}
 busy='';st.err=bad?bad+' file(s) could not be read ('+st.lastErr+'). Try JPG or PNG photos.':kept?'Background kept on '+kept+' photo(s): '+st.lastWhy+'. Open the item and tap Edit photo.':'';render()}
async function gen(){if(!cfg.key)return ruleGen();
 if(S.items.length<3){st.err='Add at least 3 items first.';return render()}
 busy='Styling…';st.err='';render();
 try{const j=await ai('You are a premium personal stylist. Build 3 complete outfits ONLY from this wardrobe: '+JSON.stringify(wl())+'. Client profile: '+JSON.stringify(S.p)+'. Aesthetic: '+st.style+'. Occasion: '+st.occ+'. Weather: '+(st.weather||'unspecified')+'. Use colour harmony, proportions for their height and preferred fit, fabric and weather. Never judge the body or face; talk only about clothes. Avoid repeating the same item in all outfits. Reply ONLY JSON: {"outfits":[{"name":str,"items":[ids],"why":"2-3 sentences on colour harmony, fit, proportions, styling","tip":"optional accessory/hair/neckline tip","missing":"optional item they could add"}]}');
  st.outs=(j.outfits||[]).map(o=>({...o,items:(o.items||[]).filter(id=>S.items.some(i=>i.id===id))}))}catch(e){st.err='Could not generate outfits: '+(e.message||e.code||'try again')}
 busy='';render()}
async function wearToday(o){const d=iso(new Date());S.plans[d]={name:o.name,items:o.items,worn:true};await save('plan_'+d,S.plans[d]);for(const id of o.items){const it=S.items.find(i=>i.id===id);if(it){it.worn=(it.worn||0)+1;const{id:_,...r}=it;await save(id,r)}}render()}
async function plan(o,d){S.plans[d]={name:o.name,items:o.items,worn:d<=iso(new Date())};await save('plan_'+d,S.plans[d]);render()}
function guess(u){let segs=[];try{segs=new URL(u).pathname.split('/').filter(Boolean).map(s=>decodeURIComponent(s))}catch(e){}
 const clean=s=>s.replace(/[-+_]+/g,' ').replace(/\s+/g,' ').trim().toLowerCase().replace(/(^|\s)\S/g,m=>m.toUpperCase()),
 cand=segs.map((s,i)=>({s,i})).filter(o=>!/^\d+$/.test(o.s)&&!/^(buy|dp|p|product|products|pd)$/i.test(o.s)&&o.s.length>8&&/[-+]/.test(o.s)).sort((a,b)=>b.s.length-a.s.length)[0];
 const name=cand?clean(cand.s):'';let brand='';
 if(cand&&cand.i>0){const pv=clean(segs[cand.i-1]);if(/myntra/i.test(u)||name.startsWith(pv))brand=pv}
 const n=' '+name.toLowerCase()+' ',R=[[/t ?shirt|\btee\b/,'T-shirts'],[/hoodie/,'Hoodies'],[/sweatshirt/,'Sweatshirts'],[/\bdress\b(?! shirt)/,'Dresses'],[/skirt/,'Skirts'],[/sweater|cardigan|pullover/,'Sweaters'],[/jacket|blazer|coat|bomber|parka/,'Jackets'],[/jeans|denim pant/,'Jeans'],[/trouser|chino|pant|jogger/,'Trousers'],[/short/,'Shorts'],[/shirt/,'Shirts'],[/shoe|sneaker|loafer|boot|sandal|slipper/,'Shoes'],[/watch/,'Watches'],[/belt|\bcap\b|wallet|bag|scarf|sunglass|tie/,'Accessories']];
 const hit=R.find(r=>r[0].test(n));
 return{name,brand,cat:hit?hit[1]:'T-shirts',colours:PAL.map(p=>p[0]).filter(c=>n.includes(' '+c+' '))}}
async function importUrl(){
 const u=$('#url').value.trim();if(!/^https?:\/\/.+\..+/.test(u)){st.err='That doesn\'t look like a valid product link.';return render()}
 busy='Reading product…';st.err='';render();
 try{if(!cfg.key)throw Error('no key');const j=await ai('Find the product at this URL (use web search): '+u+'. Reply ONLY JSON: {"name":,"brand":,"price":,"colours":[],"cat":one of '+JSON.stringify(CATS)+'} or {"error":"not found"}',null,true);
  if(j.error)throw Error('Product not found');st.imp={...guess(u),...j,url:u}}catch(e){st.imp={...guess(u),price:'',url:u};st.err='This store can\'t be read automatically, so I filled in what the link itself shows. Please check the details, add the price, and upload a product photo.'}
 busy='';render()}
// ---------- views ----------
function money(v){const n=Catalog.inr(v);return n?rupee(n):v?esc(v)+' <small>(not ₹)</small>':'<span class="mute">Price not added</span>'}
function item(i){return`<div class="it" onclick="openItem('${i.id}')"><img loading="lazy" decoding="async" src="${esc(i.img)}" alt="${esc(i.name)}"><div><b>${esc(i.name)}</b><br><span class="sw sm" style="background:${esc(i.hex)}"></span><span class="mute">${esc(i.colour)} · ${esc(i.cat)}${i.size?' · '+esc(i.size):''}</span><br><span class="pr">${money(i.price)}</span></div></div>`}
function openItem(id){st.open=S.items.find(x=>x.id===id);render();scrollTo(0,0)}
function planner(){const n=S.items.length,today=iso(new Date()),t=S.plans[today],worn=[...S.items].sort((a,b)=>(b.worn||0)-(a.worn||0));
 const cc={};S.items.forEach(i=>cc[i.colour]=(cc[i.colour]||0)+1);const top=Object.entries(cc).sort((a,b)=>b[1]-a[1]).slice(0,4);
 const have=c=>S.items.some(i=>i.cat===c),ess=[['Jeans','Jeans'],['White shirt','Shirts'],['Jackets','Jackets'],['Shoes','Shoes'],['T-shirts','T-shirts'],['Watches','Watches']].filter(e=>!have(e[1])).map(e=>e[0]);
 const y=cur.getFullYear(),mo=cur.getMonth(),first=new Date(y,mo,1).getDay(),dim=new Date(y,mo+1,0).getDate();let cells='';for(let k=0;k<first;k++)cells+='<span></span>';
 for(let d=1;d<=dim;d++){const k=iso(new Date(y,mo,d));cells+=`<b class="${S.plans[k]?'p ':''}${k===today?'t':''}" onclick="pickDay='${k}';render()">${d}</b>`}
 const pd=pickDay&&S.plans[pickDay];
 return`<h1>Planner</h1><p class="mute">Your wardrobe at a glance.</p>
 <div class="card"><h3>Today's outfit</h3>${t?`<div class="mini">${t.items.map(id=>{const i=S.items.find(x=>x.id===id);return i?`<img src="${esc(i.img)}" alt="">`:''}).join('')}</div><p>${esc(t.name)}</p>`:'<p class="mute">Nothing planned. Ask the AI Stylist for ideas.</p><button onclick="go(\'stylist\')">Create an outfit</button>'}</div>
 <div class="grid" style="grid-template-columns:repeat(3,1fr)"><div class="card"><h2 style="margin:0">${n}</h2><span class="mute">items</span></div><div class="card"><h2 style="margin:0">${Object.keys(S.plans).length}</h2><span class="mute">outfits planned</span></div><div class="card"><h2 style="margin:0">${S.items.reduce((a,i)=>a+(i.worn||0),0)}</h2><span class="mute">wears</span></div></div>
 ${n?`<div class="card"><h3>Most worn</h3><div class="mini">${worn.slice(0,4).map(i=>`<div><img src="${esc(i.img)}" alt=""><div class="mute">${i.worn||0}×</div></div>`).join('')}</div><h3 style="margin-top:14px">Least worn</h3><div class="mini">${worn.slice(-4).reverse().map(i=>`<div><img src="${esc(i.img)}" alt=""><div class="mute">${i.worn||0}×</div></div>`).join('')}</div></div>
 <div class="card"><h3>Colour profile</h3>${top.map(([c,v])=>`<div class="row" style="margin:6px 0"><span style="width:90px">${esc(c)}</span><div class="bar" style="flex:1"><i style="width:${v/n*100}%"></i></div></div>`).join('')}</div>`:''}
 ${ess.length?`<div class="card"><h3>Missing essentials</h3><div class="chips">${ess.map(e=>`<span class="chip">${esc(e)}</span>`).join('')}</div></div>`:''}
 <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${cur.toLocaleString('en',{month:'long',year:'numeric'})}</h3><span><button class="ghost" onclick="cur=new Date(cur.getFullYear(),cur.getMonth()-1,1);render()">‹</button> <button class="ghost" onclick="cur=new Date(cur.getFullYear(),cur.getMonth()+1,1);render()">›</button></span></div>
 <div class="cal" style="margin-top:10px">${['S','M','T','W','T','F','S'].map(d=>`<span class="mute">${d}</span>`).join('')}${cells}</div>
 ${pickDay?`<p class="mute">${pickDay}</p>${pd?`<div class="mini">${pd.items.map(id=>{const i=S.items.find(x=>x.id===id);return i?`<img src="${esc(i.img)}" alt="">`:''}).join('')}</div><p>${esc(pd.name)}</p>`:'<p class="mute">Nothing planned. Generate an outfit and tap “Plan for this day”.</p>'}`:'<p class="mute">Tap a day to view or plan.</p>'}</div>`}
function wardrobe(){const f=st.cat||'All';const list=S.items.filter(i=>f==='All'||i.cat===f);
 const own=S.items.filter(i=>!i.wishlist),priced=own.filter(i=>Catalog.inr(i.price)),value=priced.reduce((a,i)=>a+Catalog.inr(i.price),0);
 return`<h1>My Wardrobe</h1><div class="card stat"><div><span class="mute">Wardrobe value</span><b>${rupee(value)}</b><span class="mute">${priced.length} of ${own.length} owned items priced</span></div><div class="row"><a class="btn ghost" href="#planner">Planner</a><a class="btn ghost" href="#layer">Layering studio</a></div></div><div class="row"><label class="btn">＋ Upload photos<input type="file" accept="image/*" multiple hidden onchange="addFiles([...this.files]);this.value=''"></label><button class="ghost" onclick="st.manual=!st.manual;render()">Add manually</button></div>
 <p class="mute">Backgrounds are removed on your phone. Colours are kept as photographed; only very dark photos are brightened, and you can undo that.</p>
 ${st.manual?`<div class="card"><label>Name</label><input id="mn"><label>Category</label><select id="mc">${CATS.map(c=>`<option>${c}</option>`).join('')}</select><label>Colour</label><select id="mh">${PAL.map(p=>`<option value="${p[1]}">${p[0]}</option>`).join('')}</select><label>Brand</label><input id="mb"><label>Size</label><input id="ms"><label>Purchase price (₹)</label><input id="mp" inputmode="decimal"><label>Style tags</label><input id="mt" placeholder="casual, streetwear, gym"><label>Purchase date</label><input id="md" type="date"><label>Photo</label><input id="mf" type="file" accept="image/*"><button onclick="addManual()">Save item</button></div>`:''}
 <div class="chips" style="margin:12px 0">${['All',...CATS].map(c=>`<span class="chip ${f===c?'on':''}" onclick="st.cat='${c}';render()">${c}</span>`).join('')}</div>
 ${list.length?`<div class="grid">${list.map(item).join('')}</div>`:'<div class="card mute">No items here yet. Upload a few photos of clothes laid flat or hung against a plain background.</div>'}`}
async function addManual(){const hex=$('#mh').value,id='i_'+Date.now(),file=$('#mf').files[0];
 const it={name:$('#mn').value||'Item',cat:$('#mc').value,hex,colour:cname(hex),img:ph(hex),brand:$('#mb').value,size:$('#ms').value,price:$('#mp').value,tags:$('#mt').value,bought:$('#md').value,worn:0,pattern:'',fabric:'',style:'',added:Date.now()};
 if(file){try{busy='Processing photo…';render();const r=await proc(file);await savePhoto(id,r);it.img=r.dataUrl;it.cleaned=r.removed}catch(e){st.err='Could not read that photo; the item was saved without it.'}busy=''}
 S.items.unshift({id,...it});await save(id,it);st.manual=false;render()}
function stylist(){return`<h1>AI Stylist</h1><label>Aesthetic</label><div class="chips">${STYLES.map(s=>`<span class="chip ${st.style===s?'on':''}" onclick="st.style='${s}';render()">${s}</span>`).join('')}</div>
 <label>Occasion</label><div class="chips">${OCC.map(s=>`<span class="chip ${st.occ===s?'on':''}" onclick="st.occ='${s}';render()">${s}</span>`).join('')}</div>
 <label>Weather</label><input id="wx" placeholder="e.g. 12°C, light rain" value="${esc(st.weather)}" oninput="st.weather=this.value"><p><button onclick="gen()" ${busy?'disabled':''}>Generate outfits</button></p>
 ${(st.outs||[]).map(o=>({...o,items:o.items.filter(id=>S.items.some(i=>i.id===id))})).map((o,k)=>`<div class="card"><h3>${esc(o.name)}</h3><div class="mini" style="overflow-x:auto">${o.items.map(id=>{const i=S.items.find(x=>x.id===id);return`<div><img src="${esc(i.img)}" alt=""><div class="mute">${esc(i.name)}</div></div>`}).join('')}</div>
 <p>${sw(o.items.map(id=>S.items.find(x=>x.id===id).hex))}</p><p class="pr">${cost(o.items.map(id=>S.items.find(x=>x.id===id).price))}</p><p>${esc(o.why)}</p>${o.tip?`<p class="mute">Tip: ${esc(o.tip)}</p>`:''}${o.missing?`<p class="mute">Could complete it: ${esc(o.missing)}</p>`:''}
 <div class="row"><button onclick="wearToday(st.outs[${k}])">Wearing today</button><button class="ghost" onclick="plan(st.outs[${k}],pickDay||iso(new Date(Date.now()+864e5)))">Plan for ${pickDay||'tomorrow'}</button></div></div>`).join('')}
 <p class="mute">Virtual try-on needs an image-generation model, which isn't available in this build. Outfit boards above show your real, cleaned item photos instead.</p>`}
function discover(){const sel=S.items.find(i=>i.id===st.col)||S.items[0];
 return`<h1>Colour lab &amp; import</h1><h2>Colour combinations</h2>${sel?`<div class="chips" style="overflow-x:auto;flex-wrap:nowrap">${S.items.map(i=>`<img src="${esc(i.img)}" style="width:56px;height:68px;object-fit:contain;background:var(--beige);border-radius:10px;border:2px solid ${i.id===sel.id?'var(--ink)':'transparent'}" onclick="st.col='${i.id}';render()" alt="">`).join('')}</div>
 <p>Dominant colour: ${sw([sel.hex])}<b>${esc(sel.colour)}</b> <span class="mute">${esc(sel.hex)}</span></p>${harmonies(sel.hex).map(h=>`<div class="card"><b>${h[0]}</b><p>${sw(h[2])}</p><p class="mute">${h[1]}</p></div>`).join('')}`:'<p class="mute">Add clothes to see combinations based on their real colours.</p>'}
 <h2>Import from a shop</h2><div class="card"><input id="url" placeholder="Paste a product link" value="${esc(st.url||'')}"><p><button onclick="st.url=$('#url').value;importUrl()" ${busy?'disabled':''}>Look up product</button> <button class="ghost" onclick="pasteLink()">Paste link</button></p>
 ${st.imp?`<label>Name</label><input id="in" value="${esc(st.imp.name)}"><label>Brand</label><input id="ib" value="${esc(st.imp.brand)}"><label>Price (₹)</label><input id="ip" value="${esc(st.imp.price)}"><label>Colour</label><select id="ih">${PAL.map(p=>`<option value="${p[1]}" ${(st.imp.colours||[]).join(' ').toLowerCase().includes(p[0])?'selected':''}>${p[0]}</option>`).join('')}</select><label>Category</label><select id="ic">${CATS.map(c=>`<option ${st.imp.cat===c?'selected':''}>${c}</option>`).join('')}</select><p><label class="btn" style="background:transparent;color:var(--ink);border:1px solid var(--line)">${st.impImg?'Photo added ✓':'Upload product photo / screenshot'}<input type="file" accept="image/*" hidden onchange="impPhoto(this.files[0])"></label></p><button onclick="addImp()">Add to wardrobe</button>`:'<p class="mute">Reads what it can from the link (name, brand, category). Prices and photos usually need adding by you: save the product image from the store and upload it here.</p>'}</div>`}
function profile(){const p=S.p||{},v=k=>esc(p[k]||''),sel=(k,a)=>`<select id="p_${k}"><option value="">—</option>${a.map(o=>`<option ${p[k]===o?'selected':''}>${o}</option>`).join('')}</select>`,ch=(k,a)=>`<div class="chips" id="p_${k}">${a.map(o=>`<span class="chip ${(p[k]||[]).includes(o)?'on':''}" onclick="this.classList.toggle('on')">${o}</span>`).join('')}</div>`;
 return`<h1>${S.p?'Profile':'Welcome'}</h1><p class="mute">Used only to tailor clothing recommendations: fit, proportions, colour and style. Nothing is ranked or judged.</p><div class="card">
 <label>Name</label><input id="p_name" value="${v('name')}"><label>Height (cm)</label><input id="p_height" type="number" value="${v('height')}">
 <label>Measurements (optional)</label><input id="p_meas" placeholder="chest / waist / hips" value="${v('meas')}"><label>Body shape (self-selected, optional)</label>${sel('shape',['Rectangle','Triangle','Inverted triangle','Hourglass','Oval','Athletic','Prefer not to say'])}
 <label>Preferred fit</label>${sel('fit',['Slim','Regular','Relaxed','Oversized'])}<label>Face shape (optional)</label>${sel('face',['Oval','Round','Square','Heart','Oblong','Not sure'])}
 <label>Hair (type, length, style)</label><input id="p_hair" value="${v('hair')}"><label>Skin undertone (optional)</label>${sel('tone',['Warm','Cool','Neutral','Not sure'])}
 <label>Favourite colours</label><input id="p_colours" placeholder="navy, cream, olive" value="${v('colours')}"><label>Aesthetics</label>${ch('styles',STYLES)}<label>Occasions</label>${ch('occs',OCC)}
 <label>Shop for</label><select id="p_gender">${[['all','Everything'],['men','Men'],['women','Women']].map(o=>`<option value="${o[0]}" ${p.gender===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select>
 <label>Favourite brands</label><input id="p_brands" placeholder="Nike, Puma" value="${v('brands')}"><label>Categories you shop</label>${ch('cats',SHOP_CATS)}<label>Budget range</label><input id="p_budget" placeholder="e.g. ₹800–3000 per item" value="${v('budget')}"><p><button onclick="saveP()">Save profile</button></p></div>
 <div class="card"><b>AI (optional)</b><p class="mute">Add your own Claude API key for photo tagging, personalised outfits and web product lookup. It is stored only on this phone and sent only to Anthropic. Without it the app still works with manual tagging and rule-based outfits.</p><label>API key</label><input id="k" type="password" value="${esc(cfg.key)}" placeholder="sk-ant-…"><label>Model</label><input id="mo" value="${esc(cfg.model)}"><p><button onclick="saveCfg()">Save</button></p></div>
 <div class="card"><b>Theme</b><div class="row" style="margin-top:8px"><button class="ghost" onclick="setTheme('light')">Light</button><button class="ghost" onclick="setTheme('dark')">Dark</button></div></div>`}
async function saveP(){const g=k=>$('#p_'+k).value,c=k=>[...$('#p_'+k).querySelectorAll('.on')].map(e=>e.textContent);
 S.p={name:g('name'),height:g('height'),meas:g('meas'),shape:g('shape'),fit:g('fit'),face:g('face'),hair:g('hair'),tone:g('tone'),colours:g('colours'),styles:c('styles'),occs:c('occs'),budget:g('budget'),gender:g('gender'),brands:g('brands'),cats:c('cats')};await save('profile',S.p);go('home')}
async function delItem(id){S.items=S.items.filter(i=>i.id!==id);try{await tx('readwrite',s=>s.delete(id));await tx('readwrite',s=>s.delete('o'+id))}catch(e){}st.open=null;render()}
function detail(o){const opt=(a,v)=>a.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('');
 return`<button class="ghost" onclick="st.open=null;render()">‹ Back</button><div class="card"><img src="${esc(o.img)}" style="width:100%;border-radius:14px;background:var(--beige)" alt=""><h3 style="margin-top:12px">${esc(o.name)}</h3><p>${sw([o.hex])}${esc(o.colour)} · ${esc(o.cat)}${o.pattern?' · '+esc(o.pattern):''}${o.fabric?' · '+esc(o.fabric):''}</p><p class="pr big">${money(o.price)}</p>${o.wishlist?`<p class="row"><button onclick="cartWish('${o.id}')">Add to cart</button>${Catalog.safeUrl(o.url)?`<a class="btn ghost" target="_blank" rel="noopener" href="${esc(o.url)}">View product</a>`:''}<button class="ghost" onclick="markOwned('${o.id}')">I own this now</button></p>`:''}<p class="mute">${[o.brand,o.size&&'Size '+o.size,o.bought].filter(Boolean).map(esc).join(' · ')||'No brand or size yet'}<br>Worn ${o.worn||0}×${o.cleaned===false?'<br>Background not removed. Tap Edit photo to erase it, or replace the photo.':''}${o.wishlist?'<br>Wishlist item':''}</p>
 <div class="row"><button onclick="editPhoto('${o.id}')">Edit photo</button><button class="ghost" onclick="restorePhoto('${o.id}')">Use original photo</button><label class="btn" style="margin:0;background:transparent;color:var(--ink);border:1px solid var(--line);font-size:15px">Replace photo<input type="file" accept="image/*" hidden onchange="replacePhoto('${o.id}',this.files[0])"></label></div>
 <label>Name</label><input id="en" value="${esc(o.name)}"><label>Category</label><select id="ec">${opt(CATS,o.cat)}</select><label>Colour name</label><select id="eh">${opt(PAL.map(p=>p[0]),o.colour)}</select><label>Brand</label><input id="eb" value="${esc(o.brand)}"><label>Size</label><input id="es" value="${esc(o.size)}"><label>Purchase price (₹)</label><input id="ep" inputmode="decimal" value="${esc(o.price)}"><label>Date added (optional)</label><input id="ed" type="date" value="${esc(o.bought)}"><label>Style tags</label><input id="et" value="${esc(o.tags||o.style)}">
 <p class="row"><button onclick="saveEdit('${o.id}')">Save details</button><button class="ghost" onclick="if(confirm('Delete this item?'))delItem('${o.id}')">Delete</button></p></div>`}
const getPhoto=id=>tx('readonly',s=>s.get('o'+id));
async function savePhoto(id,r){await save('o'+id,{original:r.original,mask:r.mask,tone:r.tone})}
async function update(id,patch){const i=S.items.find(x=>x.id===id);Object.assign(i,patch);const{id:_,...v}=i;await save(id,v)}
async function saveEdit(id){const colour=$('#eh').value,old=S.items.find(x=>x.id===id),patch={name:$('#en').value.trim()||old.name,cat:$('#ec').value,brand:$('#eb').value,price:$('#ep').value,size:$('#es').value,bought:$('#ed').value,tags:$('#et').value};
 if(colour!==old.colour){patch.colour=colour;patch.hex=PAL.find(p=>p[0]===colour)[1]}st.err='';await update(id,patch);render()}
async function editPhoto(id){const i=S.items.find(x=>x.id===id),p=await getPhoto(id);
 try{await openEditor(p?p.original:await(await fetch(i.img)).blob(),p&&p.mask,p&&p.tone,async r=>{
  await save('o'+id,{original:p?p.original:await(await fetch(i.img)).blob(),mask:r.mask,tone:r.tone});
  await update(id,{img:r.dataUrl,hex:r.dom,colour:cname(r.dom),cleaned:r.removed});render()})}catch(e){toast('Could not open the photo: '+e.message)}}
async function restorePhoto(id){const p=await getPhoto(id);
 if(!p)return toast('This item was added before originals were kept. Use Replace photo to upload it again.');
 const base=await decode(p.original);st.err='';await update(id,{img:base.toDataURL('image/jpeg',.92),cleaned:false});
 await save('o'+id,{original:p.original,mask:null,tone:{...NEUTRAL}});render()}
async function replacePhoto(id,f){if(!f)return;busy='Processing photo…';st.err='';render();
 try{const r=await proc(f);await savePhoto(id,r);await update(id,{img:r.dataUrl,hex:r.dom,colour:cname(r.dom),cleaned:r.removed});if(!r.removed)st.err='Background kept: '+r.why}catch(e){st.err='Could not read that image.'}
 busy='';st.open=S.items.find(x=>x.id===id);render()}
function ph(hex){const c=document.createElement('canvas');c.width=480;c.height=576;const x=c.getContext('2d'),g=x.createRadialGradient(240,260,40,240,288,420);g.addColorStop(0,'#F1ECE2');g.addColorStop(1,'#E6DFD1');x.fillStyle=g;x.fillRect(0,0,480,576);
 x.fillStyle=hex;x.beginPath();[[170,130],[310,130],[400,200],[360,260],[330,240],[330,450],[150,450],[150,240],[120,260],[80,200]].forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.closePath();x.fill();
 x.fillStyle='#8a8478';x.font='20px sans-serif';x.textAlign='center';x.fillText('No photo yet',240,515);return c.toDataURL('image/jpeg',.85)}
function keepImp(){if($('#in'))st.imp={...st.imp,name:$('#in').value,brand:$('#ib').value,price:$('#ip').value,cat:$('#ic').value,colours:[PAL.find(p=>p[1]===$('#ih').value)[0]]}}
async function impPhoto(f){if(!f)return;keepImp();busy='Processing photo…';render();try{st.impImg=await proc(f)}catch(e){st.err='Could not read that image.'}busy='';render()}
async function addImp(){keepImp();const j=st.imp,r=st.impImg,hex=r?r.dom:$('#ih').value,id='i_'+Date.now();let img;
 if(r){img=r.dataUrl;await savePhoto(id,r);if(assets){try{img=(await assets.upload(r.blob)).url}catch(e){}}}else{const c=document.createElement('canvas');c.width=240;c.height=288;const x=c.getContext('2d');x.fillStyle='#EEE8DD';x.fillRect(0,0,240,288);x.fillStyle=hex;x.fillRect(60,70,120,150);img=ph(hex)}
 const it={size:'',tags:'',name:j.name||'Imported item',cat:CATS.includes(j.cat)?j.cat:'T-shirts',hex,colour:cname(hex),img,brand:j.brand||'',price:j.price||'',url:j.url||'',wishlist:true,cleaned:r?r.removed:true,bought:'',worn:0,pattern:'',fabric:'',style:'',added:Date.now()};
 S.items.unshift({id,...it});await save(id,it);st.imp=null;st.impImg=null;st.url='';go('wardrobe')}
async function pasteLink(){try{const t=await navigator.clipboard.readText(),m=t.match(/https?:\/\/\S+/);if(!m){st.err='No link found on your clipboard. Copy the product link or use the share menu in the store app first.';return render()}st.url=m[0];render();importUrl()}catch(e){st.err='Your browser blocked clipboard access. Paste the link into the box instead.';render()}}
document.addEventListener('paste',e=>{const tab=route().page;const f=[...(e.clipboardData&&e.clipboardData.files||[])].find(f=>f.type.startsWith('image/'));if(f&&tab==='wardrobe'){e.preventDefault();addFiles([f])}});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
