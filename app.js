{
const SB_URL='https://zsoyduyzeiinlgllqwfk.supabase.co';
const SB_KEY='sb_publishable__vhlTtxTG-Ugukpwt0SwAg_VhVTkVs6';
const BUCKET='bilder';

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

function toast(t){const el=$('toast');el.textContent=t;el.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('on'),2800)}
function status(t){$('status').textContent=t||'';$('status').classList.toggle('on',!!t)}

/* ---------- Databas ---------- */
const sb=window.supabase?window.supabase.createClient(SB_URL,SB_KEY):null;
const db={grenar:[],regler:[],hist:[],folk:[]};
const Q={
  grenar:()=>sb.from('grenar').select('*').order('sort'),
  regler:()=>sb.from('regler').select('*').order('sort'),
  snurr:()=>sb.from('snurr').select('*').order('skapad',{ascending:false}).limit(20),
  folk:()=>sb.from('folk').select('*').order('sort')
};
const KEYOF={snurr:'hist'};
async function load(t){
  const {data,error}=await Q[t]();
  if(error)throw error;
  db[KEYOF[t]||t]=data;
}
function renderAll(){renderLists();drawWheel();renderCards()}
let pend=new Set(),pt;
function queue(t){if(!Q[t])return;pend.add(t);clearTimeout(pt);pt=setTimeout(async()=>{const ts=[...pend];pend.clear();
  try{await Promise.all(ts.map(load));renderAll()}catch(e){console.error(e)}},250)}
async function start(){
  if(!sb){status('Kunde inte ladda databaskopplingen. Kolla nätet och ladda om sidan.');return}
  const timer=setTimeout(()=>status('Databasen svarar inte. Kolla nätet och ladda om sidan.'),10000);
  try{await Promise.all(Object.keys(Q).map(load));clearTimeout(timer);status('');renderAll()}
  catch(e){clearTimeout(timer);console.error(e);status('Kunde inte läsa från databasen: '+(e.message||e))}
  sb.channel('alla').on('postgres_changes',{event:'*',schema:'public'},p=>queue(p.table)).subscribe();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)Object.keys(Q).forEach(queue)});
}

/* ---------- Arrangörsläge ---------- */
let kod='';try{kod=sessionStorage.getItem('c940kod')||''}catch(e){}
let admin=!!kod;
function setAdmin(v,k){admin=v;kod=v?(k||kod):'';try{v?sessionStorage.setItem('c940kod',kod):sessionStorage.removeItem('c940kod')}catch(e){}
  document.body.classList.toggle('admin',v);$('adminBtn').classList.toggle('on',v);$('adminBtn').textContent=v?'Arrangör ✓':'Arrangör';}
$('adminBtn').onclick=()=>{if(admin){setAdmin(false);toast('Utloggad som arrangör');return}$('msg').textContent='';$('code').value='';$('dlg').showModal();$('code').focus()};
$('cancel').onclick=()=>$('dlg').close();
$('dlgForm').onsubmit=async e=>{e.preventDefault();const k=$('code').value.trim();$('msg').textContent='Kollar…';
  const {data,error}=await sb.rpc('admin_check',{kod:k});
  if(error){$('msg').textContent='Kunde inte kolla koden: '+error.message;return}
  if(data){setAdmin(true,k);$('dlg').close();toast('Inloggad som arrangör')}else $('msg').textContent='Fel kod. Försök igen.'};
async function spara(tabell,rad){const {error}=await sb.rpc('admin_spara',{kod,tabell,rad});
  if(error){if(/arrangörskod/.test(error.message))setAdmin(false);toast('Kunde inte spara: '+error.message);throw error}}
async function radera(tabell,id){const {error}=await sb.rpc('admin_radera',{kod,tabell,rad_id:id});
  if(error){if(/arrangörskod/.test(error.message))setAdmin(false);toast('Kunde inte ta bort: '+error.message);throw error}}
const nextSort=a=>a.reduce((m,x)=>Math.max(m,x.sort||0),0)+1;

/* ---------- Navigering ---------- */
const ico={
 hjulet:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 3v7M12 14v7M3 12h7M14 12h7"/>',
 forare:'<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M7 18c1-3 9-3 10 0"/>',
 tavlan:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
 tippning:'<path d="M4 6h16v12H4z"/><path d="M8 10h8M8 14h5"/>',
 shame:'<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>'};
const tabs=[['hjulet','Hjulet'],['forare','Förare'],['tavlan','Tavlan'],['tippning','Tippning'],['shame','Shame']];
$('nav').innerHTML=tabs.map(([k,t])=>`<a href="#${k}" data-k="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ico[k]}</svg>${t}</a>`).join('');
function route(){
  const k=tabs.some(t=>t[0]===location.hash.slice(1))?location.hash.slice(1):'hjulet';
  document.querySelectorAll('[data-view]').forEach(s=>s.classList.toggle('show',s.dataset.view===k));
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('cur',a.dataset.k===k));
  if(k==='hjulet')drawWheel();
}
addEventListener('hashchange',route);

/* ---------- Listor ---------- */
const fmtTid=iso=>{const d=new Date(iso);return d.toLocaleDateString('sv-SE',{day:'numeric',month:'short'})+' '+d.toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'})};
function renderLists(){
  $('gList').innerHTML=db.grenar.map(g=>`<li><span>${esc(g.namn)}<em>${esc(g.besk)}</em></span><button class="del" data-g="${esc(g.id)}" aria-label="Ta bort ${esc(g.namn)}">×</button></li>`).join('');
  $('rList').innerHTML=db.regler.map(r=>`<li><span>${esc(r.text)}</span><button class="del" data-r="${esc(r.id)}" aria-label="Ta bort regel">×</button></li>`).join('');
  $('hist').innerHTML=db.hist.slice(0,5).map(h=>`<li>${esc(h.gren)}, ${esc(h.regel)} <span style="opacity:.7">(${esc(fmtTid(h.skapad))})</span></li>`).join('')||'<li style="list-style:none;margin-left:-18px">Inga snurrar än.</li>';
  if(!spinning)$('spin').disabled=db.grenar.length<2;
}
$('lists').onclick=async e=>{const b=e.target.closest('.del');if(!b||!admin)return;
  try{
    if(b.dataset.g){if(db.grenar.length<=2)return toast('Hjulet behöver minst två utmaningar.');await radera('grenar',b.dataset.g);await load('grenar')}
    else{await radera('regler',b.dataset.r);await load('regler')}
    renderAll();
  }catch(e){}};
$('gAdd').onsubmit=async e=>{e.preventDefault();if(!admin)return;
  try{await spara('grenar',{id:uuid(),namn:$('gName').value.trim(),besk:$('gDesc').value.trim(),sort:nextSort(db.grenar)});
    $('gName').value=$('gDesc').value='';await load('grenar');renderAll()}catch(e){}};
$('rAdd').onsubmit=async e=>{e.preventDefault();if(!admin)return;
  try{await spara('regler',{id:uuid(),text:$('rName').value.trim(),sort:nextSort(db.regler)});
    $('rName').value='';await load('regler');renderAll()}catch(e){}};

/* ---------- Hjulet ---------- */
const cv=$('wheel'),cx=cv.getContext('2d');
let rot=0,spinning=false;
const cols=['#d9531e','#2a2e34','#7fb8e6','#3a3f47','#b8431a','#cfe9ff'];
const txt=['#fff','#eef1f4','#0c1620','#eef1f4','#fff','#0c1620'];
let wheelSet=null;
function drawWheel(){
  const w=cv.clientWidth;if(!w)return;
  const list=wheelSet||db.grenar;
  const dpr=devicePixelRatio||1;cv.width=cv.height=w*dpr;
  cx.setTransform(dpr,0,0,dpr,0,0);
  const r=w/2,n=list.length;
  cx.clearRect(0,0,w,w);
  cx.save();cx.translate(r,r);cx.rotate(rot);
  if(!n){cx.beginPath();cx.arc(0,0,r-8,0,7);cx.fillStyle='#2a2e34';cx.fill()}
  const a=2*Math.PI/Math.max(n,1);
  list.forEach((g,i)=>{
    const c=n%cols.length===1&&i===n-1&&n>1?2:i%cols.length;
    cx.beginPath();cx.moveTo(0,0);cx.arc(0,0,r-8,i*a-Math.PI/2,(i+1)*a-Math.PI/2);cx.closePath();
    cx.fillStyle=cols[c];cx.fill();cx.strokeStyle='#111';cx.lineWidth=3;cx.stroke();
    cx.save();cx.rotate(i*a+a/2-Math.PI/2);
    cx.fillStyle=txt[c];cx.textAlign='right';cx.textBaseline='middle';
    let fs=Math.max(13,Math.min(24,w/17));cx.font=`800 ${fs}px "Saira Condensed",Impact,sans-serif`;
    const max=r*.62;while(cx.measureText(g.namn).width>max&&fs>11){fs--;cx.font=`800 ${fs}px "Saira Condensed",Impact,sans-serif`}
    cx.fillText(g.namn,r-22,0);cx.restore();
  });
  cx.beginPath();cx.arc(0,0,r-6,0,2*Math.PI);cx.lineWidth=8;cx.strokeStyle='#111';cx.stroke();
  const dots=Math.max(n,4)*2;
  for(let i=0;i<dots;i++){const t=i*2*Math.PI/dots;cx.beginPath();cx.arc(Math.cos(t)*(r-6),Math.sin(t)*(r-6),3,0,7);cx.fillStyle='#cfd4da';cx.fill()}
  cx.restore();
}
const ease=t=>1-(1-t)**4;
$('spin').onclick=()=>{
  if(spinning||db.grenar.length<2)return;spinning=true;$('spin').disabled=true;
  wheelSet=db.grenar.slice();
  const n=wheelSet.length,a=2*Math.PI/n,pick=Math.floor(Math.random()*n);
  const jitter=(Math.random()-.5)*a*.7;
  const base=rot%(2*Math.PI);
  const target=-(pick*a+a/2)+jitter;
  const delta=((target-base)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)+2*Math.PI*(reduce?0:5);
  const st=rot,dur=reduce?10:4600,t0=performance.now();
  $('result').classList.add('hide');
  (function step(now){const t=Math.min(1,(now-t0)/dur);rot=st+delta*ease(t);drawWheel();
    if(t<1)requestAnimationFrame(step);else done(wheelSet[pick]);})(t0);
};
function done(g){
  $('rg').textContent=g.namn;$('rd').textContent=g.besk||'';$('rr').textContent='';
  $('result').classList.remove('hide');try{navigator.vibrate&&navigator.vibrate(60)}catch(e){}
  const rs=db.regler.length?db.regler:[{text:'Ingen extraregel'}];
  const final=rs[Math.floor(Math.random()*rs.length)];
  let i=0;const steps=reduce?0:16;
  (function roll(){
    if(i<steps){$('rr').textContent=rs[(i+Math.floor(Math.random()*rs.length))%rs.length].text;i++;setTimeout(roll,40+i*i*1.6)}
    else{$('rr').textContent=final.text;spinning=false;wheelSet=null;renderLists();
      sb.from('snurr').insert({gren:g.namn,regel:final.text}).then(({error})=>{if(error)toast('Snurren sparades inte: '+error.message);else queue('snurr')});}
  })();
}
const ro=new ResizeObserver(drawWheel);ro.observe(cv);
document.fonts&&document.fonts.ready.then(drawWheel);

/* ---------- Förarkort ---------- */
let flt='alla',editId=null,newImg=null;
const clamp=v=>Math.max(0,Math.min(100,+v||0));
const okImg=u=>typeof u==='string'&&u.startsWith(SB_URL+'/storage/v1/object/public/');
const isAsk=p=>p.typ==='askadare';
function avatar(p){const ini=esc((p.namn||'?').split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase());
  const bg=isAsk(p)?'#2a4f70':'#5e1f08';
  return `<svg viewBox="0 0 120 102" aria-hidden="true"><rect width="120" height="102" fill="${bg}"/><path d="M10 78h100v-14l-8-4-14-16H38L26 58l-16 6z" fill="#0d0f12" opacity=".55"/><circle cx="32" cy="80" r="9" fill="#0d0f12" opacity=".55"/><circle cx="88" cy="80" r="9" fill="#0d0f12" opacity=".55"/><text x="60" y="52" text-anchor="middle" font-family="Saira Condensed,Impact,sans-serif" font-weight="800" font-size="38" fill="#fff">${ini}</text></svg>`}
const ovr=p=>isAsk(p)?clamp(p.mod):Math.round((clamp(p.vinkel)+clamp(p.rost)+clamp(p.mod))/3);
function cardHTML(p,big){
  const ask=isAsk(p);
  const stats=ask?[['Självförtr.',p.mod]]:[['Sladdvinkel',p.vinkel],['Rostnivå',p.rost],['Självförtr.',p.mod]];
  return `<div class="in"><div class="ph">${okImg(p.bild)?`<img src="${esc(p.bild)}" alt="" loading="lazy">`:avatar(p)}
    <div class="ovr">${ovr(p)}<small>${ask?'ÅSK':'OVR'}</small></div>${ask||!p.ar?'':`<div class="tag">${esc(p.ar)}</div>`}</div>
    <div class="tx"><div class="nk">${esc(p.smek||p.namn)}</div><div class="nm">${esc(p.namn)}${ask?'':` · ${esc(p.bil)}`}</div>
    ${ask?'<span class="role">Åskådare</span>':''}
    <div class="st">${stats.map(([k,v])=>`<div>${k}<i><b style="width:${clamp(v)}%"></b></i><span>${clamp(v)}</span></div>`).join('')}</div>
    ${big&&p.meriter?`<div class="mer">${esc(p.meriter)}</div>`:''}</div></div>`}
function renderCards(){
  const list=db.folk.filter(p=>flt==='alla'||p.typ===flt);
  $('cards').innerHTML=list.map(p=>`<button class="card${isAsk(p)?' ask':''}" data-id="${esc(p.id)}" aria-label="${esc(p.namn)}">${cardHTML(p)}</button>`).join('')||'<p class="lead">Inga kort här än.</p>';
}
$('flt').onclick=e=>{const b=e.target.closest('button');if(!b)return;flt=b.dataset.f;
  $('flt').querySelectorAll('button').forEach(x=>x.classList.toggle('cur',x===b));renderCards()};
$('cards').onclick=e=>{const b=e.target.closest('.card');if(!b)return;openBig(b.dataset.id)};
function openBig(id){const p=db.folk.find(x=>x.id===id);if(!p)return;
  $('big').innerHTML=`<div class="card${isAsk(p)?' ask':''}">${cardHTML(p,true)}</div>
   <div class="row">${admin?'<button class="btn ghost" data-a="del" style="color:#fff">Ta bort</button><button class="btn" data-a="edit">Ändra</button>':''}<button class="btn ghost" data-a="x" style="color:#fff;background:#222">Stäng</button></div>`;
  $('big').dataset.id=id;$('big').showModal()}
$('big').onclick=async e=>{const b=e.target.closest('[data-a]'),a=b?.dataset.a;
  if(e.target===$('big')||a==='x'){$('big').close();return}
  const id=$('big').dataset.id;
  if(a==='edit'&&admin){$('big').close();openEd(id)}
  if(a==='del'&&admin){if(b.dataset.sure){try{await radera('folk',id);await load('folk');renderCards();$('big').close()}catch(e){}}else{b.dataset.sure=1;b.textContent='Säker? Tryck igen'}}};
const rng=[['fV','vV'],['fR','vR'],['fM','vM']];
rng.forEach(([i,o])=>$(i).oninput=()=>$(o).textContent=$(i).value);
function syncTyp(){const c=$('fTyp').value==='askadare';document.querySelectorAll('#ed .drv').forEach(x=>x.style.display=c?'none':'')}
$('fTyp').onchange=syncTyp;
function openEd(id){editId=id;newImg=null;const p=db.folk.find(x=>x.id===id)||{typ:'forare',vinkel:50,rost:50,mod:50};
  $('edT').textContent=id?'Ändra kort':'Nytt kort';
  $('fTyp').value=p.typ;$('fNamn').value=p.namn||'';$('fSmek').value=p.smek||'';$('fBil').value=p.bil||'';$('fAr').value=p.ar||'';
  $('fMer').value=p.meriter||'';$('fBild').value='';
  $('fV').value=clamp(p.vinkel??50);$('fR').value=clamp(p.rost??50);$('fM').value=clamp(p.mod??50);
  rng.forEach(([i,o])=>$(o).textContent=$(i).value);syncTyp();$('ed').showModal()}
$('newCard').onclick=()=>admin&&openEd(null);
$('edX').onclick=()=>$('ed').close();
async function shrink(f,max){const bmp=await createImageBitmap(f);const k=Math.min(1,max/Math.max(bmp.width,bmp.height));
  const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);
  c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);return new Promise(r=>c.toBlob(r,'image/jpeg',.8))}
async function upload(blob,dir){const path=`${dir}/${uuid()}.jpg`;
  const {error}=await sb.storage.from(BUCKET).upload(path,blob,{contentType:'image/jpeg'});
  if(error)throw error;return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl}
$('fBild').onchange=async()=>{const f=$('fBild').files[0];newImg=null;if(!f)return;
  try{newImg=await shrink(f,600)}catch(e){toast('Kunde inte läsa bilden')}};
$('edForm').onsubmit=async e=>{e.preventDefault();if(!admin)return;
  const btn=e.submitter||$('edForm').querySelector('.go');btn.disabled=true;btn.textContent='Sparar…';
  try{
    const old=db.folk.find(x=>x.id===editId);
    let bild=old?.bild||null;
    if(newImg)bild=await upload(newImg,'folk');
    const ask=$('fTyp').value==='askadare';
    const p={id:editId||uuid(),typ:$('fTyp').value,namn:$('fNamn').value.trim(),smek:$('fSmek').value.trim(),meriter:$('fMer').value.trim(),
      bild,mod:clamp($('fM').value),bil:ask?null:$('fBil').value.trim(),ar:ask?null:$('fAr').value.trim(),
      vinkel:ask?null:clamp($('fV').value),rost:ask?null:clamp($('fR').value),sort:old?old.sort:nextSort(db.folk)};
    await spara('folk',p);await load('folk');renderCards();$('ed').close();
  }catch(err){if(!String(err.message).includes('spara'))toast('Något gick fel: '+(err.message||err))}
  finally{btn.disabled=false;btn.textContent='Spara'}};

/* ---------- Snö ---------- */
if(!reduce){
  const s=$('snow'),c=s.getContext('2d');let fl=[];
  const fit=()=>{s.width=innerWidth;s.height=innerHeight;fl=Array.from({length:Math.min(90,innerWidth/8)},()=>({x:Math.random()*s.width,y:Math.random()*s.height,r:Math.random()*2.2+.6,v:Math.random()*.6+.3,d:Math.random()*6}))};
  fit();addEventListener('resize',fit);
  (function f(){c.clearRect(0,0,s.width,s.height);c.fillStyle='rgba(230,242,255,.75)';
    for(const p of fl){p.y+=p.v;p.d+=.01;p.x+=Math.sin(p.d)*.4;if(p.y>s.height){p.y=-4;p.x=Math.random()*s.width}
      c.beginPath();c.arc(p.x,p.y,p.r,0,7);c.fill()}
    requestAnimationFrame(f)})();
}

setAdmin(admin);renderAll();route();start();
}
