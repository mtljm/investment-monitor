import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {fetchMarketJson} from './fetch-market.mjs';
import {readPublishedSnapshot} from './reuse-pages.mjs';
import {trendSignal,trendSignalVersion} from './trend-principles.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const sessionStarts=JSON.parse(readFileSync(new URL('../config/intraday-sessions.json',import.meta.url),'utf8')).starts;
const exchangeFormatters=new Map();
export function exchangeDay(time,timezone){if(!exchangeFormatters.has(timezone))exchangeFormatters.set(timezone,new Intl.DateTimeFormat('sv-SE',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}));return exchangeFormatters.get(timezone).format(new Date(time*1000));}
export function hourlyFrames(body,symbol,targetDay,now=Date.now()){
 const c=body?.chart?.result?.[0],q=c?.indicators?.quote?.[0];
 if(body?.chart?.error||c?.meta?.symbol!==symbol||!['60m','1h'].includes(c.meta.dataGranularity)||!q)throw Error('시간봉 종목·주기 응답 오류');
 const timezone=c.meta.exchangeTimezoneName,sessions=(Array.isArray(c.meta.tradingPeriods)?c.meta.tradingPeriods:[]).flat(Infinity).filter(s=>Number.isFinite(s?.start)&&Number.isFinite(s?.end)&&s.end>s.start).map(s=>{
  const override=sessionStarts.find(o=>o.timezone===timezone&&o.day===exchangeDay(s.start,timezone));if(!override)return s;
  const start=Date.parse(override.start_utc)/1000;if(!Number.isFinite(start)||start<s.start||start>=s.end)throw Error('특별 개장 시각 설정 오류');
  // Verified start correction only: do not invent prices or extend the provider's data coverage.
  return {...s,start};
 });
 if(!timezone||!sessions.length)throw Error('정규장 시간 자료 없음');
 const times=new Map(),hourly=[];
 for(let i=0;i<(c.timestamp||[]).length;i++){
  const time=c.timestamp[i],session=sessions.find(s=>time>=s.start&&time<s.end);if(!session||time+3600>Math.min(session.end,now/1000)||exchangeDay(time,timezone)>targetDay)continue;
  if(!Number.isFinite(time)||(time-session.start)%3600!==0||times.has(time))throw Error('시간봉 중복·정규장 시각 오류');
  const b={time,close:q.close?.[i],high:q.high?.[i],low:q.low?.[i],volume:q.volume?.[i]};
  if(![b.close,b.high,b.low].every(Number.isFinite)||b.close<=0||b.low<=0||b.high<b.close||b.low>b.close)continue;
  times.set(time,b);hourly.push(b);
 }
 hourly.sort((a,b)=>a.time-b.time);
 const fourHour=[],expectedHour=[],expectedFour=[];
 for(const s of sessions){
  if(exchangeDay(s.start,timezone)>targetDay)continue;
  for(let t=s.start;t+3600<=Math.min(s.end,now/1000);t+=3600)expectedHour.push(t);
  for(let t=s.start;t+14400<=Math.min(s.end,now/1000);t+=14400){expectedFour.push(t);const b=[0,1,2,3].map(i=>times.get(t+i*3600));if(b.every(Boolean))fourHour.push({time:t,close:b[3].close,high:Math.max(...b.map(v=>v.high)),low:Math.min(...b.map(v=>v.low)),volume:b.every(v=>Number.isFinite(v.volume)&&v.volume>=0)?b.reduce((sum,v)=>sum+v.volume,0):null});}
 }
 const complete=(bs,expected)=>{const seen=new Set(bs.map(b=>b.time));return expected.sort((a,b)=>a-b).slice(-65).every(t=>seen.has(t))&&bs.length>0&&exchangeDay(bs.at(-1).time,timezone)===targetDay;};
 return {hourly,fourHour,hourlyComplete:complete(hourly,expectedHour),fourHourComplete:complete(fourHour,expectedFour)};
}
function timeframeFailureReason(error){
 const status=/^HTTP (\d{3})$/.exec(error?.message||'');
 if(status)return '시간봉 요청 실패 · HTTP '+status[1];
 if(['TimeoutError','AbortError'].includes(error?.name))return '시간봉 요청 시간 초과';
 if(error instanceof SyntaxError)return '시간봉 응답 JSON 형식 오류';
 const known=['시간봉 수집 시간 제한','시간봉 종목·주기 응답 오류','정규장 시간 자료 없음','시간봉 중복·정규장 시각 오류','특별 개장 시각 설정 오류'];
 return known.includes(error?.message)?error.message:'시간봉 수집 실패 · 네트워크 또는 응답 확인 필요';
}
export async function collectTimeframes(items,{get=fetchMarketJson,now=Date.now()}={}){
 const raw=new Map(),output=[];let next=0;const deadline=Date.now()+7*60000;
 await Promise.all(Array.from({length:4},async()=>{while(next<items.length){const item=items[next++];try{if(Date.now()>deadline)throw Error('시간봉 수집 시간 제한');const body=await get('https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(item.providerSymbol)+'?range=1y&interval=60m&includePrePost=false');raw.set(item.key,{frames:hourlyFrames(body,item.providerSymbol,item.day,now)});}catch(error){raw.set(item.key,{error:timeframeFailureReason(error)});}}}));
 for(const item of items){
  const unknown=reason=>({version:trendSignalVersion,status:'unknown',alignment:'unknown',direction:'none',entry:false,reason});
  const found=raw.get(item.key),f=found?.frames;
  const evaluate=(name,complete)=>{if(!f)return unknown(found?.error||'시간봉 수집 결과 없음');if(!complete)return unknown('완료 시간봉 누락·기준일 불일치');let bars=f[name];
   if(item.proxyKey){const proxy=raw.get(item.proxyKey)?.frames?.[name],byTime=new Map((proxy||[]).map(b=>[b.time,b.volume]));bars=bars.map(b=>({...b,volume:byTime.get(b.time)??null}));}
   return trendSignal(bars);
  };
  output.push({key:item.key,day:item.day,collected_at_utc:new Date(now).toISOString(),hourly:evaluate('hourly',f?.hourlyComplete),fourHour:evaluate('fourHour',f?.fourHourComplete)});
 }
 return {version:1,rows:output};
}
export async function main(){
 const market=process.env.PUBLISH_MARKET;if(!['us','asia','all','korea-rebalance'].includes(market))throw Error('시간봉 수집 대상 오류');
 const published=await readPublishedSnapshot(process.env.PAGES_BASE_URL||'https://mtljm.github.io/investment-monitor/'),items=[],now=Date.now();
 if(['us','all'].includes(market)){
  const us=JSON.parse(await readFile(resolve(root,'reports/latest.json'),'utf8')),local=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',dateStyle:'short',timeStyle:'short'}).format(new Date(now)),today=local.slice(0,10),closed=local.slice(11)>='16:00',proxy={'^GSPC':'SPY','^NDX':'QQQ','^DJI':'DIA','^RUT':'IWM'};
  for(const row of us.rows.filter(r=>['대형주','지수 ETF','지수'].includes(r.group)&&r.status==='ok')){
   const day=(row.history||[]).map(b=>new Date(b.time*1000).toISOString().slice(0,10)).filter(d=>d<today||closed&&d===today).at(-1);if(day)items.push({key:'US:'+row.symbol,providerSymbol:row.symbol,day,...(proxy[row.symbol]?{proxyKey:'US:'+proxy[row.symbol]}:{})});
  }
 }
 if(['asia','all','korea-rebalance'].includes(market)){
  let kr;try{kr=JSON.parse(await readFile(resolve(root,'reports/korea-latest.json'),'utf8'));}catch{kr=published.data.korea_screen;}
  // A failed daily update must not be relabelled as a fresh Korean signal.
  if(process.env.KOREA_COLLECTION_OUTCOME==='success'&&kr?.status==='ok')for(const row of kr.rows)items.push({key:'KR:'+row.symbol,providerSymbol:row.symbol+(row.market==='KOSPI'?'.KS':'.KQ'),day:kr.day});
 }
 const result=await collectTimeframes(items,{now});await mkdir(resolve(root,'reports'),{recursive:true});await writeFile(resolve(root,'reports/timeframes-latest.json'),JSON.stringify(result));
 console.log('시간봉 '+result.rows.length+'개 · 1시간 확인 '+result.rows.filter(r=>r.hourly.status==='ok').length+' · 4시간 확인 '+result.rows.filter(r=>r.fourHour.status==='ok').length);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
