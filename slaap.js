(function(){
const st=document.createElement('style');st.textContent='\n/* VOICE: rustig, nachtelijk, precies\n   IDEA: de hypnogram-strook van een slaaptracker, maar dan met een vinger als meetlat\n   PICTURE: vijf fasebanen met een verticale cursor die tijd en fase uitleest\n   COLOUR and TYPE: nachtblauw-zwart, roze/geel/lichtblauw/blauw/paars per fase; Figtree\n   LAYOUT: korte kop, uitleesregel, grafiek, kerncijfers, nachtkeuze */\n:root{color-scheme:dark;--bg:#16171a;--card:#0f1012;--track:#26272c;--ink:#ececec;--mut:#9c9ca3;--line:#5d606a;\n--AWAKE:#f472b6;--RESTLESS:#fbbf24;--REM:#bae6fd;--LIGHT:#93c5fd;--DEEP:#a78bfa}\n:root[data-theme=light],:root[data-theme=dark]{color-scheme:dark}\n*{box-sizing:border-box;min-width:0}\nbody{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Figtree,system-ui,sans-serif;overflow-x:clip}\nmain{max-width:720px;margin:0 auto;padding:20px max(4vw,14px) 40px}\nh1{font-size:clamp(26px,6vw,34px);line-height:1.08;margin:4px 0 4px;font-weight:700;text-wrap:balance}\n.sub{color:var(--mut);margin:0 0 16px;font-size:15px}\n.nights{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}\n.nights button{font:inherit;font-size:14px;color:var(--ink);background:var(--track);border:0;border-radius:999px;padding:10px 16px;min-height:44px;cursor:pointer}\n.nights button[aria-pressed=true]{background:var(--LIGHT);color:#0b1a33;font-weight:500}\n.nights button:focus-visible{outline:2px solid var(--REM);outline-offset:2px}\n.card{background:var(--card);border-radius:22px;padding:16px 14px 12px}\n.read{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;min-height:58px;padding:2px 4px 10px}\n.read .t{font-size:30px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}\n.read .p{display:inline-flex;align-items:center;gap:7px;font-size:17px;font-weight:500}\n.read .p i{width:11px;height:11px;border-radius:3px;display:inline-block}\n.read .d{color:var(--mut);font-size:14px;white-space:nowrap;width:100%}\n.fig{position:relative;height:330px;touch-action:pan-y;cursor:crosshair;user-select:none;-webkit-user-select:none}\n.fig svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}\n.hint{color:var(--mut);font-size:13px;margin:8px 4px 0}\n.stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:14px}\n.stat{background:var(--card);border-radius:16px;padding:12px 14px}\n.stat b{display:block;font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}\n.stat span{color:var(--mut);font-size:13px}\n.err{background:var(--card);border-radius:16px;padding:16px;color:var(--mut)}\n@media(min-width:600px){.stats{grid-template-columns:repeat(4,minmax(0,1fr))}.fig{height:360px}}\n';document.head.appendChild(st);
const fl=document.createElement('link');fl.rel='stylesheet';fl.href='https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;700&display=swap';document.head.appendChild(fl);
const wrap=document.createElement('div');wrap.innerHTML='<main>\n  <h1 id="title">Slaap vannacht</h1>\n  <p class="sub" id="sub">Gegevens laden…</p>\n  <div class="nights" id="nights" role="group" aria-label="Kies een nacht"></div>\n  <section class="card">\n    <div class="read" id="read" aria-live="polite"></div>\n    <div class="fig" id="fig"><svg id="svg" role="img" aria-label="Slaapfases door de nacht"></svg></div>\n    <p class="hint">Sleep met je vinger over de grafiek om tijd en fase te zien.</p>\n  </section>\n  <div class="stats" id="stats"></div>\n</main>';document.body.insertBefore(wrap.firstElementChild,document.body.firstChild);

function compactNaarRuw(n){const off=(n.offset||3600)+'s';return {sleep:{interval:{startTime:n.start,endTime:n.end,startUtcOffset:off},
 stages:(n.stages||[]).map(s=>({type:s[0],startTime:s[1],endTime:s[2]})),shortAwakenings:(n.short||[]).map(s=>({startTime:s[0],endTime:s[1]})),
 summary:{minutesAsleep:n.asleep,minutesAwake:n.awake},metadata:{mainSleep:true}}}}
function laadData(){const el=document.getElementById('slaapdata');let d=JSON.parse(el.textContent);
 if(d&&d.nachten)d=d.nachten;
 if(Array.isArray(d))return {dataPoints:d.map(x=>Array.isArray((x.stages||[])[0])?compactNaarRuw(x):x)};return d}

const LANES=[["Wakker","AWAKE"],["Onrustig","RESTLESS"],["REM","REM"],["Licht","LIGHT"],["Diep","DEEP"]];
const NAME=Object.fromEntries(LANES.map(([n,k])=>[k,n]));
const css=k=>getComputedStyle(document.documentElement).getPropertyValue('--'+k).trim();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>{n=Math.round(n);return n<60?n+' min':Math.floor(n/60)+' u '+(n%60)+' m'};
const DAYS=['zo','ma','di','wo','do','vr','za'],MON=['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];
const svg=document.getElementById('svg'),fig=document.getElementById('fig'),read=document.getElementById('read');
let nights=[],cur=null,cursor=null;

function parse(p){
  const s=p.sleep||p, off=parseInt((s.interval.startUtcOffset||'0s'))*1000;
  const loc=x=>new Date(Date.parse(x)+off);
  const t0=loc(s.interval.startTime),t1=loc(s.interval.endTime),T=(t1-t0)/60000;
  const mn=x=>(loc(x)-t0)/60000;
  const segs=(s.stages||[]).map(g=>({k:g.type,a:mn(g.startTime),b:mn(g.endTime)}));
  const rest=(s.shortAwakenings||[]).map(g=>({k:'RESTLESS',a:mn(g.startTime),b:mn(g.endTime)}));
  const tot={};for(const [,k] of LANES)tot[k]=[...segs,...rest].filter(x=>x.k===k).reduce((m,x)=>m+x.b-x.a,0);
  const sm=s.summary||{};
  const asleep=(+sm.minutesAsleep)||Math.round(tot.LIGHT+tot.DEEP+tot.REM);
  return {t0,t1,T,segs,rest,tot,asleep,awake:(+sm.minutesAwake)||Math.round(tot.AWAKE),main:s.metadata?.mainSleep!==false};
}
const hm=(n,m)=>{const d=new Date(n.t0.getTime()+m*60000);return String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0')};
const dayLabel=n=>{const d=n.t1;return DAYS[d.getUTCDay()]+' '+d.getUTCDate()+' '+MON[d.getUTCMonth()]};

function draw(){
  if(!cur)return;
  const W=fig.clientWidth,H=fig.clientHeight,n=cur,L=4,R=W-4,lh=(H-46)/5,bh=Math.min(18,lh*0.34);
  const X=m=>L+m/n.T*(R-L), yc={};
  let o='';
  LANES.forEach(([nm,k],i)=>{const y=i*lh+lh*0.62;yc[k]=y;
    o+=`<text x="${L}" y="${y-bh/2-8}" fill="${css('ink')}" font-size="14">${esc(nm)} • ${esc(fmt(n.tot[k]))}</text>`;
    o+=`<rect x="${L}" y="${y-bh/2}" width="${R-L}" height="${bh}" rx="${bh/2}" fill="${css('track')}"/>`;});
  let prev=null;
  for(const s of n.segs){if(prev&&yc[prev]!=null&&yc[s.k]!=null)o+=`<line x1="${X(s.a)}" x2="${X(s.a)}" y1="${yc[prev]}" y2="${yc[s.k]}" stroke="${css('line')}" stroke-width="0.8" opacity=".7"/>`;prev=s.k}
  for(const s of [...n.segs,...n.rest]){if(yc[s.k]==null)continue;const w=Math.max(X(s.b)-X(s.a),1.4);
    o+=`<rect x="${X(s.a)}" y="${yc[s.k]-bh/2}" width="${w}" height="${bh}" rx="${Math.min(5,w/2)}" fill="${css(s.k)}"/>`;}
  const yb=H-30;
  o+=`<text x="${L}" y="${yb}" fill="${css('ink')}" font-size="14">${hm(n,0)}</text>`;
  if(W>340)o+=`<text x="${(L+R)/2}" y="${yb}" fill="${css('ink')}" font-size="14" text-anchor="middle">${hm(n,n.T/2)}</text>`;
  o+=`<text x="${R}" y="${yb}" fill="${css('ink')}" font-size="14" text-anchor="end">${hm(n,n.T)}</text>`;
  o+=`<text x="${L}" y="${yb+18}" fill="${css('mut')}" font-size="13">Naar bed</text><text x="${R}" y="${yb+18}" fill="${css('mut')}" font-size="13" text-anchor="end">Opgestaan</text>`;
  o+=`<g id="cur" style="display:none"><line id="cl" y1="0" y2="${yb-18}" stroke="${css('ink')}" stroke-width="1.5"/><circle id="cc" r="6" fill="${css('ink')}" stroke="${css('card')}" stroke-width="2"/></g>`;
  svg.innerHTML=o;
  svg._X=X;svg._yc=yc;svg._L=L;svg._R=R;
  if(cursor!=null)show(cursor);
}

function show(m){
  const n=cur;m=Math.max(0,Math.min(n.T-0.01,m));cursor=m;
  const seg=n.segs.find(s=>m>=s.a&&m<s.b)||n.segs[n.segs.length-1];
  const rs=n.rest.find(s=>m>=s.a-0.5&&m<s.b+0.5);
  const k=seg?seg.k:'LIGHT';
  const g=document.getElementById('cur');
  if(g){const x=svg._X(m);g.style.display='';document.getElementById('cl').setAttribute('x1',x);document.getElementById('cl').setAttribute('x2',x);
    const c=document.getElementById('cc');c.setAttribute('cx',x);c.setAttribute('cy',svg._yc[k]);}
  let d=seg?`fase ${hm(n,seg.a)}–${hm(n,seg.b)} · ${fmt(seg.b-seg.a)}`:'';
  if(rs)d+=` · onrustig moment ${hm(n,rs.a)}`;
  read.innerHTML=`<span class="t">${hm(n,m)}</span><span class="p"><i style="background:${css(k)}"></i>${esc(NAME[k]||k)}</span><span class="d">${esc(d)}</span>`;
}

function pick(i){
  cur=nights[i];cursor=null;
  document.querySelectorAll('#nights button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
  document.getElementById('title').textContent=i===0?'Slaap vannacht':'Slaap '+dayLabel(cur);
  document.getElementById('sub').textContent=`${dayLabel(cur)} · ${hm(cur,0)} tot ${hm(cur,cur.T)}`;
  const pct=v=>cur.asleep>0?Math.round(v/cur.asleep*100)+'%':'–';
  const st=[[fmt(cur.asleep),'Geslapen'],[fmt(cur.tot.DEEP),'Diep · '+pct(cur.tot.DEEP)],[fmt(cur.tot.REM),'REM · '+pct(cur.tot.REM)],[fmt(cur.awake),'Wakker']];
  document.getElementById('stats').innerHTML=st.map(([v,l])=>`<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  draw();show(cur.T/2);
}

function pos(e){const r=fig.getBoundingClientRect();return (e.clientX-r.left-svg._L)/(svg._R-svg._L)*cur.T}
fig.addEventListener('pointerdown',e=>{if(cur){show(pos(e))}});
fig.addEventListener('pointermove',e=>{if(cur)show(pos(e))});
fig.tabIndex=0;
fig.addEventListener('keydown',e=>{if(!cur)return;if(e.key==='ArrowRight'){show((cursor||0)+5);e.preventDefault()}if(e.key==='ArrowLeft'){show((cursor||0)-5);e.preventDefault()}});
const ro=new ResizeObserver(draw);ro.observe(fig);

Promise.resolve(laadData()).then(d=>{
  const pts=(d.data||d).dataPoints||[];
  nights=pts.map(parse).filter(n=>n.main&&n.segs.length).sort((a,b)=>b.t0-a.t0).slice(0,7);
  if(!nights.length)throw new Error('leeg');
  document.getElementById('nights').innerHTML=nights.map((n,i)=>`<button type="button" aria-pressed="false" data-i="${i}">${esc(i===0?'Vannacht':dayLabel(n))}</button>`).join('');
  document.querySelectorAll('#nights button').forEach(b=>b.addEventListener('click',()=>pick(+b.dataset.i)));
  pick(0);
}).catch(()=>{
  document.getElementById('sub').textContent='';
  document.querySelector('.card').outerHTML='<div class="err">Er zijn nog geen slaapgegevens voor deze pagina. De volgende ochtendrun vult ze aan.</div>';
});

})();
