const CATS=['Shirts','T-shirts','Trousers','Jeans','Shorts','Jackets','Hoodies','Sweaters','Shoes','Accessories','Watches','Other'];
const STYLES=['Casual','Streetwear','Classy','Formal','Old money','Korean-inspired','Minimalist','Sporty','Vintage','Smart casual'];
const OCC=['Everyday','Work','Date night','Party','Wedding','Travel','Gym'];
const PAL=[['black','#1a1a1a'],['charcoal','#444'],['grey','#888'],['white','#f4f4f0'],['cream','#efe6d2'],['beige','#c9b79c'],['tan','#a67c52'],['brown','#5b3a29'],['navy','#1f2a44'],['blue','#3a6ea5'],['light blue','#a9c7e6'],['green','#3f6b4f'],['olive','#6b6b3a'],['burgundy','#6d1f2f'],['red','#b3262d'],['pink','#e3a5b4'],['orange','#d9772b'],['yellow','#e2c24a'],['purple','#6a4c93']];
let S={p:null,items:[],plans:{},fits:{}},tab='home',assets=null,busy='',st={style:'Casual',occ:'Everyday',weather:'',outs:null,err:''},cur=new Date(),pickDay=null;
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
let cfg={key:'',model:'claude-sonnet-4-6'};
const IDB=new Promise((res,rej)=>{const r=indexedDB.open('atelier',1);r.onupgradeneeded=()=>r.result.createObjectStore('d',{keyPath:'_id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
const tx=async(m,f)=>{const db=await IDB;return new Promise((res,rej)=>{const t=db.transaction('d',m),q=f(t.objectStore('d'));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error)})};
async function save(id,o){try{await tx('readwrite',s=>s.put({...o,_id:id}))}catch(e){toast('Could not save: '+(e.message||e))}}
async function saveCfg(){cfg.key=$('#k').value.trim();cfg.model=$('#mo').value.trim()||'claude-sonnet-4-6';await save('settings',cfg);st.err='';render()}
function toast(t){st.err=t;render()}
async function init(){
 render();
 try{const all=await tx('readonly',s=>s.getAll());(all||[]).forEach(d=>{const{_id,...v}=d;if(_id==='profile')S.p=v;else if(_id==='settings')cfg={...cfg,...v};else if(_id.startsWith('fit_'))S.fits[_id]=v;else if(_id.startsWith('plan_'))S.plans[_id.slice(5)]=v;else if(_id.startsWith('i_'))S.items.push({id:_id,...v})})}catch(e){st.err='Storage unavailable: '+e.message}
 S.items.forEach(i=>{if(!i.list)i.list=i.wishlist?'want':'wardrobe'});S.items.sort((a,b)=>(b.added||0)-(a.added||0));
 const q=new URLSearchParams(location.search),sh=[q.get('url'),q.get('text'),q.get('title')].join(' ').match(/https?:\/\/\S+/);
 
 if(sh){tab='discover';st.url=sh[0];history.replaceState(null,'',location.pathname);render();importUrl();return}
 render()}
// ---------- AI ----------
async function ai(prompt,imgs,web){if(!cfg.key)throw Error('Add your Claude API key in Profile to use AI.');
 const content=[];for(const b of imgs||[]){const d=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(b)});content.push({type:'image',source:{type:'base64',media_type:'image/jpeg',data:d}})}
 content.push({type:'text',text:prompt});const body={model:cfg.model,max_tokens:2000,messages:[{role:'user',content}]};if(web)body.tools=[{type:'web_search_20250305',name:'web_search',max_uses:3}];
 const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':cfg.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(body)});
 const j=await r.json();if(!r.ok)throw Error(j.error&&j.error.message||'API error '+r.status);
 const t=j.content.filter(c=>c.type==='text').map(c=>c.text).join(''),m=t.match(/\{[\s\S]*\}/);if(!m)throw Error('No JSON in reply');return JSON.parse(m[0])}
function ruleGen(){const by=c=>owned().filter(i=>c.includes(i.cat)),T=by(['Shirts','T-shirts','Sweaters','Hoodies']),B=by(['Trousers','Jeans','Shorts']),F=by(['Shoes']),J=by(['Jackets']),A=by(['Accessories','Watches']);
 if(!T.length||!B.length){st.err='Add at least one top and one bottom (trousers, jeans or shorts) first.';return render()}
 const neutral=h=>{const x=hsl(h);return x[1]<.18||x[2]<.15||x[2]>.88},hd=(a,b)=>{const x=Math.abs(hsl(a)[0]-hsl(b)[0]);return Math.min(x,360-x)};
 const sc=(a,b)=>neutral(a.hex)||neutral(b.hex)?3:hd(a.hex,b.hex)<35||Math.abs(hd(a.hex,b.hex)-180)<30?2:0,pairs=[];
 T.forEach(t=>B.forEach(b=>pairs.push({t,b,s:sc(t,b)+Math.random()})));pairs.sort((x,y)=>y.s-x.s);
 st.err='';st.outs=pairs.slice(0,3).map((p,k)=>{const it=[p.t,p.b];[F,J,A].forEach(g=>{if(g.length)it.push(g[Math.floor(Math.random()*g.length)])});
  const why=neutral(p.t.hex)||neutral(p.b.hex)?'A neutral piece lets the other colour lead, so the outfit stays balanced and easy to wear.':'These colours sit close on the colour wheel or opposite each other, giving a deliberate, harmonious contrast.';
  return{name:st.style+' look '+(k+1),items:it.map(i=>i.id),why:why+' Add an API key in Profile for personalised advice using your fit, height and weather.'}});render()}
function wl(){return owned().map(i=>({id:i.id,name:i.name,category:i.cat,colour:i.colour,pattern:i.pattern,fabric:i.fabric,style:i.style}))}
async function addFiles(files,list){
 files=[...files];if(!files.length)return;if(!list)return ask(files);
 let dup=0;
 busy='Removing backgrounds from '+files.length+' photo(s)… The first time downloads the cut-out engine (about 55 MB).';render();let bad=0,kept=0;navigator.storage&&navigator.storage.persist&&navigator.storage.persist();
 for(const f of files){try{
  const sig=await signature(f);if(S.items.some(i=>i.sig===sig&&i.list===list)){dup++;continue}
  const r=await proc(f);let meta={name:'New item',cat:'T-shirts',pattern:'solid',fabric:'',style:''};
  try{const j=await ai('Identify this single clothing item. Reply ONLY JSON: {"name":short name,"cat":one of '+JSON.stringify(CATS)+',"pattern":"solid|striped|checked|graphic|floral|other","fabric":best guess,"style":one aesthetic word}',[r.blob]);meta={...meta,...j}}catch(e){}
  const id='i_'+Date.now()+Math.random().toString(36).slice(2,6);let img=r.dataUrl,aid='';
  if(assets){try{const a=await assets.upload(r.blob);img=a.url;aid=a.id}catch(e){}}
  const it={name:meta.name,cat:CATS.includes(meta.cat)?meta.cat:'T-shirts',pattern:meta.pattern||'',fabric:meta.fabric||'',style:meta.style||'',colour:cname(r.dom),hex:r.dom,img,aid:aid||'',brand:'',price:'',bought:'',worn:0,cleaned:r.removed,list,sig,qty:1,added:Date.now()};
  await savePhoto(id,r);if(!r.removed){kept++;st.lastWhy=r.why}
  S.items.unshift({id,...it});await save(id,it)}catch(e){bad++;st.lastErr=e.message}}
 busy='';st.err=bad?bad+' file(s) could not be read ('+st.lastErr+'). Try JPG or PNG photos.':kept?'Background kept on '+kept+' photo(s): '+st.lastWhy+'. Open the item and tap Edit photo.':dup?dup+' photo(s) already in '+LISTS[list]+', so not added again.':'';render()}
async function gen(){if(!cfg.key)return ruleGen();
 if(owned().length<3){st.err='Add at least 3 items first.';return render()}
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
 const n=' '+name.toLowerCase()+' ',R=[[/t ?shirt|\btee\b/,'T-shirts'],[/hoodie|sweatshirt/,'Hoodies'],[/sweater|cardigan|pullover/,'Sweaters'],[/jacket|blazer|coat|bomber|parka/,'Jackets'],[/jeans|denim pant/,'Jeans'],[/trouser|chino|pant|jogger/,'Trousers'],[/short/,'Shorts'],[/shirt/,'Shirts'],[/shoe|sneaker|loafer|boot|sandal|slipper/,'Shoes'],[/watch/,'Watches'],[/belt|\bcap\b|wallet|bag|scarf|sunglass|tie/,'Accessories']];
 const hit=R.find(r=>r[0].test(n));
 return{name,brand,cat:hit?hit[1]:'T-shirts',colours:PAL.map(p=>p[0]).filter(c=>n.includes(' '+c+' '))}}
async function importUrl(){
 const u=$('#url').value.trim();if(!/^https?:\/\/.+\..+/.test(u)){st.err='That doesn\'t look like a valid product link.';return render()}
 busy='Reading product…';st.err='';render();
 try{if(!cfg.key)throw Error('no key');const j=await ai('Find the product at this URL (use web search): '+u+'. Reply ONLY JSON: {"name":,"brand":,"price":,"colours":[],"cat":one of '+JSON.stringify(CATS)+'} or {"error":"not found"}',null,true);
  if(j.error)throw Error('Product not found');st.imp={...guess(u),...j,url:u}}catch(e){st.imp={...guess(u),price:'',url:u};st.err='This store can\'t be read automatically, so I filled in what the link itself shows. Please check the details, add the price, and upload a product photo.'}
 busy='';render()}
async function saveP(){const g=k=>$('#p_'+k).value,c=k=>[...$('#p_'+k).querySelectorAll('.on')].map(e=>e.textContent);
 S.p={name:g('name'),height:g('height'),meas:g('meas'),shape:g('shape'),fit:g('fit'),face:g('face'),hair:g('hair'),tone:g('tone'),colours:g('colours'),styles:c('styles'),occs:c('occs'),budget:g('budget')};await save('profile',S.p);go('home')}
async function delItem(id){S.items=S.items.filter(i=>i.id!==id);try{await tx('readwrite',s=>s.delete(id));await tx('readwrite',s=>s.delete('o'+id))}catch(e){}st.open=null;render()}
const getPhoto=id=>tx('readonly',s=>s.get('o'+id));
async function savePhoto(id,r){await save('o'+id,{original:r.original,mask:r.mask,tone:r.tone})}
async function update(id,patch){const i=S.items.find(x=>x.id===id);Object.assign(i,patch);const{id:_,...v}=i;await save(id,v)}
async function saveEdit(id){const colour=$('#eh').value,old=S.items.find(x=>x.id===id),patch={name:$('#en').value.trim()||old.name,cat:$('#ec').value,brand:$('#eb').value,price:$('#ep').value};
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
 busy='';st.open=id;render()}
function ph(hex){const c=document.createElement('canvas');c.width=480;c.height=576;const x=c.getContext('2d'),g=x.createRadialGradient(240,260,40,240,288,420);g.addColorStop(0,'#F1ECE2');g.addColorStop(1,'#E6DFD1');x.fillStyle=g;x.fillRect(0,0,480,576);
 x.fillStyle=hex;x.beginPath();[[170,130],[310,130],[400,200],[360,260],[330,240],[330,450],[150,450],[150,240],[120,260],[80,200]].forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.closePath();x.fill();
 x.fillStyle='#8a8478';x.font='20px sans-serif';x.textAlign='center';x.fillText('No photo yet',240,515);return c.toDataURL('image/jpeg',.85)}
async function pasteLink(){try{const t=await navigator.clipboard.readText(),m=t.match(/https?:\/\/\S+/);if(!m){st.err='No link found on your clipboard. Copy the product link or use the share menu in the store app first.';return render()}st.url=m[0];render();importUrl()}catch(e){st.err='Your browser blocked clipboard access. Paste the link into the box instead.';render()}}
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
