{
 const box=document.getElementById('stagflation-monitor'),section=box.closest('details'),button=document.getElementById('stag-refresh');
 const state=document.getElementById('stag-state'),detail=document.getElementById('stag-detail'),history=document.getElementById('stag-history');
 const charts=document.createElement('div');
 charts.className='grid';history.before(charts);
 let loaded=false;
 async function series(id){
  const response=await fetch('https://api.bls.gov/publicAPI/v2/timeseries/data/'+id,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error();const report=await response.json(),s=report.Results?.series?.[0];
  if(report.status!=='REQUEST_SUCCEEDED'||s?.seriesID!==id)throw Error();
  const values=new Map();
  for(const r of s.data){
   if(!/^M(0[1-9]|1[0-2])$/.test(r.period)||!/^\d{4}$/.test(r.year)||!/^\d+(\.\d+)?$/.test(r.value))continue;
   values.set(Number(r.year)*12+Number(r.period.slice(1))-1,Number(r.value));
  }return values;
 }
 const month=t=>Math.floor(t/12)+'-'+String(t%12+1).padStart(2,'0');
 function metrics(t,cpi,jobs){
  const rates=Array.from({length:6},(_,i)=>jobs.get(t-i));
  
  const inflation=cpi.get(t)>0&&cpi.get(t-12)>0?(cpi.get(t)/cpi.get(t-12)-1)*100:null,delta=rates.every(Number.isFinite)?(rates[0]+rates[1]+rates[2]-rates[3]-rates[4]-rates[5])/3:null;
  return {inflation,delta,label:inflation===null||delta===null?'동시 판정 보류 · 비교월 자료 부족':inflation>=3&&delta>=.3-1e-9?'물가 압력·고용 둔화 동시 경고':inflation>=3?'물가 압력 관찰':delta>=.3-1e-9?'고용 둔화 관찰':'두 경고 조건 미충족'};
 }
 function cached(id){
  const rows=typeof market==='undefined'?[]:market.fred[id]||[];
  return new Map(rows.map(r=>[Number(r.day.slice(0,4))*12+Number(r.day.slice(5,7))-1,r.value]));
 }
 async function refresh(event){
  if(button.disabled)return;button.disabled=true;state.textContent='미국 월별 자료 조회 중…';
  try{
   let cpi=cached('CPIAUCNS'),jobs=cached('UNRATE'),source='BLS · FRED 수집본';
   const commonMonth=(a,b)=>Math.max(...[...a.keys()].filter(k=>b.has(k)));
   const latest=commonMonth(cpi,jobs),now=new Date();
   const cachedAge=now.getUTCFullYear()*12+now.getUTCMonth()-latest;
   if(event?.type==='click'||cachedAge>2||cachedAge<0||metrics(latest,cpi,jobs).inflation===null||metrics(latest,cpi,jobs).delta===null){
    try{
     const [prices,labor]=await Promise.all([series('CUUR0000SA0'),series('LNS14000000')]);
     if(commonMonth(prices,labor)>=latest){cpi=prices;jobs=labor;source='BLS 직접 조회';}
    }catch{source='BLS 직접 조회 실패 · FRED 수집본';}
   }
   const t=commonMonth(cpi,jobs),r=metrics(t,cpi,jobs);
   const today=new Date(),age=today.getUTCFullYear()*12+today.getUTCMonth()-t;
   if(!r||age<0||age>2)throw Error();
   const monthly=Array.from({length:13},(_,i)=>{
    const k=t-12+i,m=metrics(k,cpi,jobs);
    return {day:month(k)+'-01',inflation:m.inflation,delta:m.delta,jobs:jobs.get(k)};
   });
   window.updateBrief?.('labor',monthly);
   state.textContent=month(t)+' · '+r.label+' · '+source;
   detail.textContent='소비자물가 전년비 '+(r.inflation===null?'비교월 미발표':r.inflation.toFixed(2)+'%')+' · 평균 실업률 변화 '+(r.delta===null?'자료 부족':r.delta.toFixed(2)+'%p')+' · 실업률 '+jobs.get(t).toFixed(1)+'%';
   detail.textContent+=' · '+(r.inflation===null||r.delta===null?'비교 자료 부족':r.inflation>=3&&r.delta>=.3-1e-9?'물가 부담과 고용 둔화가 겹쳐 성장과 금리 양쪽에 부담이 될 수 있습니다.':r.inflation>=3?'물가 압력이 지속되면 금리 인하 여력이 줄어들 수 있습니다.':r.delta>=.3-1e-9?'소비와 기업 매출의 둔화 가능성을 점검하세요.':'두 경고가 동시에 나타나지 않았습니다.');
   const months=Array.from({length:12},(_,i)=>t-11+i);
   charts.innerHTML=[['소비자물가 전년비','%',k=>metrics(k,cpi,jobs).inflation],['실업률','%',k=>jobs.get(k)],['평균 실업률 변화','%p',k=>metrics(k,cpi,jobs).delta]].map(([title,unit,get])=>{
    const series=[t-12,...months].map(k=>({day:month(k)+'-01',value:get(k)})).filter(r=>Number.isFinite(r.value));
    const windowRows=series.filter(r=>r.day>month(t-12)+'-01');
    return '<article><h4>'+title+'</h4>'+macroCurve(windowRows.map(r=>({...r,day:r.day.slice(0,7)})),unit)+(windowRows.length<12?'<small>12개월 중 '+windowRows.length+'개월 관측 · 결측 제외</small>':'')+changes(series.at(-1)?.day===month(t)+'-01'?series:[],'points')+'</article>';
   }).join('');
   const body=Array.from({length:12},(_,i)=>{const k=t-i,v=metrics(k,cpi,jobs);return '<tr><th scope="row">'+month(k)+'</th><td>'+(v.inflation!==null?v.inflation.toFixed(2)+'%':'—')+'</td><td>'+(v.delta!==null?v.delta.toFixed(2)+'%p':'—')+'</td><td>'+(v?v.label:'자료 부족')+'</td></tr>';}).join('');
   history.innerHTML='<table><thead><tr><th>기준월</th><th>물가 전년비</th><th>평균 실업률 변화</th><th>관찰 결과</th></tr></thead><tbody>'+body+'</tbody></table>';loaded=true;
  }catch{window.updateBrief?.('labor',[]);loaded=false;state.textContent='판정 보류 · 최신 공통월 또는 원자료 확인 필요';detail.textContent='';history.textContent='';charts.textContent='';}
  finally{button.disabled=false;}
 }
 window.addEventListener('brief-load',()=>{if(!loaded)refresh();});
 section?.addEventListener('toggle',()=>{if(section.open&&!loaded)refresh();});button.addEventListener('click',refresh);
 if(section?.open||!section)refresh();
}
