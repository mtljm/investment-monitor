{
 const panel=document.getElementById('liquidity-monitor'),button=document.getElementById('liquidity-refresh');
 let loaded=false;
 async function refresh(){
  if(button.disabled)return;
  button.disabled=true;
  const paths={sofr:'rates/secured/sofr/last/1.json',effr:'rates/unsecured/effr/last/1.json',rrp:'rp/reverserepo/all/results/lastTwoWeeks.json'};
  const rates={};
  await Promise.all(Object.entries(paths).map(async ([key,path])=>{
   const target=document.getElementById('liquidity-'+key);
   target.textContent='조회 중…';
   try{
    const response=await fetch('https://markets.newyorkfed.org/api/'+path,{signal:AbortSignal.timeout(12000),cache:'no-store'});
    if(!response.ok)throw Error();
    const report=await response.json();
    const item=key==='rrp'?report.repo.operations.filter(r=>r.operationType==='Reverse Repo'&&r.term==='Overnight'&&r.auctionStatus==='Results').sort((a,b)=>b.operationDate.localeCompare(a.operationDate))[0]:report.refRates.find(r=>r.type===key.toUpperCase());
    const day=item.effectiveDate||item.operationDate,value=key==='rrp'?item.totalAmtAccepted:item.percentRate;
    if(!Number.isFinite(value)||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error();
    rates[key]={day,value};target.textContent=(key==='rrp'?(value/1e8).toLocaleString('ko-KR',{maximumFractionDigits:3})+'억 달러':value.toFixed(2)+'%')+' · '+day;
   }catch{target.textContent='자료 조회 실패 · 다시 조회하세요.';}
  }));
  document.getElementById('liquidity-spread').textContent=rates.sofr&&rates.effr&&rates.sofr.day===rates.effr.day?'담보부 − 무담보 금리차 '+Math.round((rates.sofr.value-rates.effr.value)*100)+' bp · '+rates.sofr.day:'같은 기준일의 두 금리가 필요합니다.';
  loaded=Object.keys(rates).length===3;button.disabled=false;
 }
 panel.addEventListener('toggle',()=>{if(panel.open&&!loaded)refresh();});
 button.addEventListener('click',refresh);
}
