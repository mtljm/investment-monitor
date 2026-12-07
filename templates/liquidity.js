{
 const el=id=>document.getElementById(id);
 const panel=el('liquidity-monitor'),button=el('liquidity-refresh'),slider=el('liq-day');
 const colors=['#176897','#b15b25'];
 const annual=[
  [2020,354.58,4227.79,105.49,9.651],[2021,395.77,4668.93,86.77,1904.582],
  [2022,314.22,4664.31,112.43,2553.716],[2023,322.36,5795.76,123.65,1018.483],
  [2024,352.83,6716.63,135.86,473.460],[2025,363.77,7595.42,150.93,105.993]
 ];
 el('liq-years').innerHTML=['하이일드 / MMF','연준 익일 역레포 / MMF'].map((name,k)=>{
  const pct=annual.map(([,hy,tax,exempt,repo])=>100*(k?repo:hy)/(tax+exempt));
  return '<article><h4>'+name+'</h4>'+annual.map(([year],i)=>'<div style="display:grid;grid-template-columns:3em 1fr 4em;align-items:center;gap:.7em"><span>'+year+'</span><span style="background:'+colors[k]+';height:.55em;width:'+100*pct[i]/Math.max(...pct)+'%"></span><span>'+pct[i].toFixed(2)+'%</span></div>').join('')+'</article>';
 }).join('');
 const defs=[['단기금리 (%) · 파랑 SOFR / 주황 EFFR',['sofr','effr']],['SOFR − EFFR (bp)',['spread']],['연준 익일 역레포 (십억 달러)',['rrp']]];
 let rows=[],loaded=false;
 const left=58,right=625,top=10,bottom=98;
 const x=i=>left+(right-left)*i/Math.max(1,rows.length-1);
 function plot([name,keys]){
  const vals=rows.flatMap(row=>keys.map(k=>row[k])).filter(Number.isFinite);
  if(!vals.length)return '<p>'+name+' · 자료 없음</p>';
  const bar=keys.length===1;
  let lo=Math.min(...vals),hi=Math.max(...vals);
  if(bar){lo=Math.min(0,lo);hi=Math.max(0,hi);}
  if(lo===hi){hi+=bar?1:.01;if(!bar)lo-=.01;}
  const y=v=>bottom-(v-lo)*(bottom-top)/(hi-lo);
  const grid=[lo,(lo+hi)/2,hi].map(v=>'<line x1="'+left+'" x2="'+right+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#dce4e9"/><text x="52" y="'+(y(v)+4)+'" text-anchor="end">'+Number(v.toFixed(3))+'</text>').join('');
  const shapes=keys.map((key,k)=>{
   let active=false,path='';
   return rows.map((r,i)=>{
    const v=r[key];if(!Number.isFinite(v)){active=false;return '';}
    if(bar)return '<rect x="'+(x(i)-2)+'" width="4" y="'+Math.min(y(0),y(v))+'" height="'+Math.max(1,Math.abs(y(0)-y(v)))+'" fill="'+(v<0?colors[1]:colors[0])+'"/>';
    path+=(active?' L':' M')+x(i)+' '+y(v);active=true;return '';
   }).join('')+(bar?'':'<path d="'+path+'" fill="none" stroke="'+colors[k]+'" stroke-width="2"/>');
  }).join('');
  return '<h4>'+name+'</h4><svg data-liq-plot viewBox="0 0 650 122" style="width:100%;display:block" role="img" aria-label="'+name+'">'+grid+shapes+'<line data-liq-cursor y1="'+top+'" y2="'+bottom+'" stroke="#596975" stroke-dasharray="3 3"/><text x="'+left+'" y="118">'+rows[0].day+'</text><text x="'+right+'" y="118" text-anchor="end">'+rows.at(-1).day+'</text></svg>';
 }
 function select(i){
  const r=rows[i];if(!r)return;
  slider.value=i;slider.setAttribute('aria-valuetext',r.day);
  const fmt=(v,unit)=>Number.isFinite(v)?Number(v.toFixed(3))+unit:'자료 없음';
  el('liq-quote').textContent=[r.day,'SOFR '+fmt(r.sofr,'%'),'EFFR '+fmt(r.effr,'%'),'금리차 '+fmt(r.spread,' bp'),'역레포 '+fmt(r.rrp,'십억 달러')].join(' · ');
  for(const line of panel.querySelectorAll('[data-liq-cursor]')){line.setAttribute('x1',x(i));line.setAttribute('x2',x(i));}
 }
 slider.addEventListener('input',()=>select(Number(slider.value)));
 function inspect(e){
  const svg=e.target.closest('[data-liq-plot]');if(!svg)return;
  const px=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()).x;
  select(Math.round(Math.max(0,Math.min(1,(px-left)/(right-left)))*(rows.length-1)));
 }
 el('liq-plots').addEventListener('click',inspect);
 el('liq-plots').addEventListener('pointermove',e=>{if(e.pointerType==='mouse')inspect(e);});
 async function refresh(){
  if(button.disabled)return;button.disabled=true;
  const status=el('liq-status');status.textContent='자료 조회 중…';
  const paths={sofr:'rates/secured/sofr/last/90.json',effr:'rates/unsecured/effr/last/90.json',rrp:'rp/reverserepo/all/results/last/90.json'};
  const days=new Map(),failed=[];
  const now=new Date(),cutoff=new Date(now);cutoff.setUTCDate(1);cutoff.setUTCMonth(cutoff.getUTCMonth()-3);cutoff.setUTCDate(Math.min(now.getUTCDate(),new Date(Date.UTC(cutoff.getUTCFullYear(),cutoff.getUTCMonth()+1,0)).getUTCDate()));const start=cutoff.toISOString().slice(0,10),end=now.toISOString().slice(0,10);
  await Promise.all(Object.entries(paths).map(async ([key,path])=>{
   try{
    const response=await fetch('https://markets.newyorkfed.org/api/'+path,{signal:AbortSignal.timeout(15000),cache:'no-store'});
    if(!response.ok)throw Error();const data=await response.json();
    const repo=key==='rrp',list=repo?data.repo.operations.filter(r=>r.operationType==='Reverse Repo'&&r.term==='Overnight'&&r.auctionStatus==='Results'):data.refRates.filter(r=>r.type===key.toUpperCase());
    let count=0;
    for(const r of list){const day=repo?r.operationDate:r.effectiveDate,v=repo?r.totalAmtAccepted:r.percentRate;
     if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<start||day>end||!Number.isFinite(v))continue;
     if(!days.has(day))days.set(day,{day});days.get(day)[key]=repo?v/1e9:v;count++;
    }if(!count)throw Error();
   }catch{failed.push(key.toUpperCase());}
  }));
  if(days.size){
   rows=[...days.values()].sort((a,b)=>a.day.localeCompare(b.day));
   for(const r of rows)if(Number.isFinite(r.sofr)&&Number.isFinite(r.effr))r.spread=Math.round((r.sofr-r.effr)*100);
   el('liq-plots').innerHTML=defs.map(plot).join('');slider.disabled=false;slider.max=rows.length-1;select(rows.length-1);
  }
  status.textContent=failed.length?'조회 실패 · '+failed.join(', ')+(days.size?'':' · 새 자료 없음'):rows.length+'개 관측일 · 뉴욕 연은';
  loaded=!failed.length;button.disabled=false;
 }
 panel.addEventListener('toggle',()=>{if(panel.open&&!loaded)refresh();});button.addEventListener('click',refresh);
}
