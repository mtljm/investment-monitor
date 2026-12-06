// Shared by the collector, public serializer and browser safety helpers.
export function marketNumber(value){
 if(typeof value==='number')return Number.isFinite(value)?value:null;
 if(typeof value!=='string'||!value.trim())return null;
 const text=value.trim();
 if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)&&!(/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text)))return null;
 const n=Number(text.replaceAll(',',''));return Number.isFinite(n)?n:null;
}
export function marketEpochSeconds(value){
 const n=marketNumber(value);
 return n!==null&&Number.isInteger(n)&&n>=0&&n<4102444800?n:null;
}
export function marketUtc(value){
 if(typeof value==='number'){const seconds=marketEpochSeconds(value);return seconds===null?null:new Date(seconds*1000).toISOString();}
 if(typeof value!=='string')return null;
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/.exec(value.trim());
 if(!m)return null;
 const [year,month,day,hour,minute,second]=m.slice(1,7).map(Number);
 if(year<1900||year>=2100||month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate()||hour>23||minute>59||second>59)return null;
 if(m[8]!=='Z'){const h=Number(m[8].slice(1,3)),min=Number(m[8].slice(4));if(h>14||min>59||h===14&&min!==0)return null;}
 const time=Date.parse(value.trim()),utcYear=new Date(time).getUTCFullYear();return Number.isFinite(time)&&utcYear>=1900&&utcYear<2100?new Date(time).toISOString():null;
}
export function marketKst(value){
 const iso=marketUtc(value);return iso?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'medium'}).format(new Date(iso))+' KST':null;
}
export function normalizeDailyBars(input){
 if(!Array.isArray(input))return [];
 const rows=[];
 for(const b of input){
  if(!b||typeof b!=='object')continue;
  const time=marketEpochSeconds(b.time),close=marketNumber(b.close);if(time===null||close===null)continue;
  const row={time,close};
  for(const key of ['open','high','low','volume','sma20','sma50','sma200','bb_middle','bb_upper','bb_lower'])if(b[key]!==undefined)row[key]=marketNumber(b[key]);
  if(row.volume!==undefined&&(row.volume<0||!Number.isSafeInteger(row.volume)))row.volume=null;
  if(row.high!==undefined&&row.high!==null&&row.high<close)row.high=null;
  if(row.low!==undefined&&row.low!==null&&row.low>close)row.low=null;
  if(row.open!=null&&(row.open<=0||row.high!=null&&row.open>row.high||row.low!=null&&row.open<row.low))row.open=null;
  rows.push(row);
 }
 rows.sort((a,b)=>a.time-b.time);const byDay=new Map();
 for(const row of rows){
  const day=new Date(row.time*1000).toISOString().slice(0,10),prior=byDay.get(day);
  if(prior){
   const keys=['close','open','high','low','volume','sma20','sma50','sma200','bb_middle','bb_upper','bb_lower'];
   if(keys.some(k=>(prior[k]??null)!==(row[k]??null)))throw Error('동일 거래일의 일봉 값 충돌: '+day);
   continue;
  }
  byDay.set(day,row);
 }
 return [...byDay.values()];
}
