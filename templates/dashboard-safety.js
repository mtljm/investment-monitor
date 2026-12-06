// BEGIN DASHBOARD SAFETY HELPERS
function verifiedMarketTime(value){
 if(typeof value!=='string')return NaN;
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
 if(!m)return NaN;
 const [year,month,day,hour,minute,second]=m.slice(1,7).map(Number);
 if(year<1900||year>=2100||month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate()||hour>23||minute>59||second>59)return NaN;
 if(m[7]!=='Z'){const h=Number(m[7].slice(1,3)),min=Number(m[7].slice(4));if(h>14||min>59||h===14&&min!==0)return NaN;}
 const time=Date.parse(value),utcYear=new Date(time).getUTCFullYear();return Number.isFinite(time)&&utcYear>=1900&&utcYear<2100?time:NaN;
}
// NYSE published full-day holidays, 2026–2028. Exceptional closures require a calendar update.
const marketHolidays={
 2026:['01-01','01-19','02-16','04-03','05-25','06-19','07-03','09-07','11-26','12-25'],
 2027:['01-01','01-18','02-15','03-26','05-31','06-18','07-05','09-06','11-25','12-24'],
 2028:['01-17','02-21','04-14','05-29','06-19','07-04','09-04','11-23','12-25']
};
const zoneFormats=new Map();
function dateParts(time,zone){
 if(!zoneFormats.has(zone))zoneFormats.set(zone,new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
 return Object.fromEntries(zoneFormats.get(zone).formatToParts(new Date(time)).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
}
function expectedMarketDay(now=Date.now()){
 const p=dateParts(now,'America/New_York');
 let d=new Date(Date.UTC(+p.year,+p.month-1,+p.day));
 // Wait until 17:00 ET to allow the regular-session daily bar to settle.
 if(+p.hour<17)d.setUTCDate(d.getUTCDate()-1);
 for(let i=0;i<14;i++,d.setUTCDate(d.getUTCDate()-1)){
  const year=d.getUTCFullYear(),key=d.toISOString().slice(0,10);
  if(!marketHolidays[year])return null;
  if(![0,6].includes(d.getUTCDay())&&!marketHolidays[year].includes(key.slice(5)))return key;
 }
 return null;
}
function collectionHealth(input,now=Date.now()){
 const p=dateParts(now,'Asia/Seoul');
 let due=Date.UTC(+p.year,+p.month-1,+p.day,7-9,37);
 if(now<due)due-=86400000;
 const collected=verifiedMarketTime(input.collected_at_utc);
 const valid=Number.isFinite(collected)&&collected<=now+300000;
 const behind=valid&&collected<due;
 return {invalid:!valid,late:behind&&now>=due+3600000,pending:behind&&now<due+3600000,due,expectedDay:expectedMarketDay(now)};
}
function asiaCollectionHealth(input,now=Date.now()){
 const p=dateParts(now,'Asia/Seoul');
 let due=Date.UTC(+p.year,+p.month-1,+p.day,8,30);
 if(now<due)due-=86400000;
 while([0,6].includes(new Date(due).getUTCDay()))due-=86400000;
 const collected=verifiedMarketTime(input?.collected_at_utc),valid=Number.isFinite(collected)&&collected<=now+300000,behind=valid&&collected<due;
 return {invalid:!valid,late:behind&&now>=due+3600000,pending:behind&&now<due+3600000,due};
}
function priceHealth(row,now=Date.now()){
 if(row.collection_state==='retained')return 'retained';
 if(row.status!=='ok')return 'error';
 const time=verifiedMarketTime(row.bar_time_utc);
 if(!Number.isFinite(time)||time>now+300000)return 'unknown';
 if(row.market_region==='ASIA')return now-time>4*86400000?'stale':'current';
 if(row.symbol==='BTC-USD')return now-time>36*3600000?'stale':'current';
 if(['지수','대형주','지수 ETF','섹터 ETF','거래량 ETF'].includes(row.group)){
  const expected=expectedMarketDay(now);
  if(!expected)return 'unknown';
  const p=dateParts(time,'America/New_York');
  const day=[p.year,p.month,p.day].join('-');return day===expected?'current':day<expected?'stale':'unknown';
 }
 // Rates, FX and volatility series have distinct calendars; use an age warning only.
 return now-time>4*86400000?'stale':'current';
}
function csvCell(value){
 if(typeof value==='number')return Number.isFinite(value)?String(value):'';
 let text=String(value??'');
 if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
}
function snapshotRows(input){
 const base=Array.isArray(input?.rows)?input.rows:[],report=input?.etf_watch;
 const extras=Array.isArray(report?.rows)?report.rows.slice(0,5).filter(r=>!base.some(b=>b.symbol===r.symbol)).map(r=>({...r,collection_state:report.status==='ok'?'fresh':'retained'})):[];
 return [...base,...extras];
}
function collectionStats(input,now=Date.now()){
 const rows=snapshotRows(input),counts={current:0,stale:0,unknown:0,error:0,retained:0,total:rows.length};
 for(const row of rows)counts[priceHealth(row,now)]++;
 return counts;
}
// END DASHBOARD SAFETY HELPERS


