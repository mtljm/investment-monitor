import {marketUtc} from './data-normalization.mjs';
const fields=['annualDilutedEPS','trailingDilutedEPS','annualTotalRevenue','annualNetIncome','annualNetIncomeCommonStockholders','annualCommonStockEquity','annualOperatingCashFlow','annualCapitalExpenditure','annualTotalDebt','annualStockholdersEquity','annualCashCashEquivalentsAndShortTermInvestments'];
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function parseFinancialSeries(payload,symbol,now=new Date()){
 const result=payload?.timeseries?.result;
 if(!Array.isArray(result)||payload.timeseries.error)throw Error('재무 응답 형식 오류');
 const periods=new Map(),cutoff=now.toISOString().slice(0,10);
 for(const group of result){
  const type=group?.meta?.type?.[0];if(!fields.includes(type)||!group.meta.symbol?.includes(symbol))continue;
  for(const item of Array.isArray(group[type])?group[type]:[]){
   const day=item?.asOfDate,kind=type.startsWith('trailing')?'TTM':'12M',value=item?.reportedValue?.raw;
   if(!validDay(day)||day>cutoff||item.periodType!==kind||item.currencyCode!=='USD'||!Number.isFinite(value))continue;
   const key=day+'/'+kind,row=periods.get(key)||{day,kind,currency:'USD',values:{}};
   if(row.values[type]!==undefined&&row.values[type]!==value)throw Error('같은 재무 기간의 값 충돌');
   row.values[type]=value;periods.set(key,row);
  }
 }
 const out=[...periods.values()].sort((a,b)=>a.day.localeCompare(b.day)||a.kind.localeCompare(b.kind)).slice(-10);
 if(!out.length)throw Error('사용 가능한 USD 재무 자료 없음');
 return out;
}
export function publicValuation(input){
 if(!Array.isArray(input?.rows)||input.rows.length>220)throw Error('가치분석 자료 형식 오류');
 const seen=new Set();
 return {schema_version:1,source:'Yahoo Finance · 재무 시계열',checked_at_utc:marketUtc(input.checked_at_utc),rows:input.rows.map(r=>{
  if(!/^[A-Z][A-Z0-9.-]{0,14}$/.test(r.symbol||'')||seen.has(r.symbol))throw Error('가치분석 티커 오류');seen.add(r.symbol);
  const periods=(Array.isArray(r.periods)?r.periods:[]).slice(-10).filter(p=>validDay(p.day)&&['12M','TTM'].includes(p.kind)&&p.currency==='USD').map(p=>({day:p.day,kind:p.kind,currency:'USD',values:Object.fromEntries(fields.filter(k=>Number.isFinite(p.values?.[k])).map(k=>[k,p.values[k]]))}));
  return {symbol:r.symbol,status:['ok','cached','retained','error'].includes(r.status)?r.status:'error',collected_at_utc:marketUtc(r.collected_at_utc),periods,...(r.status==='error'||r.status==='retained'?{error:'재무 수집 실패 · 원문 확인 필요'}:{})};
 })};
}
export async function collectValuation(rows,previous,options={}){
 const now=options.now||new Date(),get=options.get||fetch;
 const targets=rows.filter(r=>r.group==='대형주'),old=new Map((previous?.rows||[]).map(r=>[r.symbol,r]));
 let cursor=0;const results=new Array(targets.length);
 await Promise.all(Array.from({length:Math.min(2,targets.length)},async()=>{
  while(cursor<targets.length){const i=cursor++,symbol=targets[i].symbol,prior=old.get(symbol),age=now-Date.parse(prior?.collected_at_utc);
   if(prior?.periods?.length&&['ok','cached'].includes(prior.status)&&age>=0&&age<86400000){results[i]={...prior,status:'cached'};continue;}
   try{
    const url=new URL('https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/'+encodeURIComponent(symbol));
    url.search=new URLSearchParams({type:fields.join(','),period1:String(Math.floor(now/1000)-5*366*86400),period2:String(Math.floor(now/1000))});
    const response=await get(url,{headers:{'User-Agent':'investment-monitor'},signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('HTTP '+response.status);const text=await response.text();if(text.length>1000000)throw Error('재무 자료 크기 초과');
    results[i]={symbol,status:'ok',collected_at_utc:now.toISOString(),periods:parseFinancialSeries(JSON.parse(text),symbol,now)};
   }catch{results[i]=prior?.periods?.length?{...prior,status:'retained'}:{symbol,status:'error',collected_at_utc:null,periods:[]};}
  }
 }));
 return publicValuation({checked_at_utc:now.toISOString(),rows:results});
}
