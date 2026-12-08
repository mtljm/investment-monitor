import {trendSignal,trendBars,parabolicSeries} from './trend-principles.mjs';
import {baseFormation,sma20Observation,observationStage} from './base-observation.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';import {resolve} from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
const root=fileURLToPath(new URL('../',import.meta.url));
export function validateKoreaConfig(c){
 if(c?.version!==1)throw Error('한국 스캐너 설정 버전 오류');const u=c.universe,r=c.rules;
 for(const [key,min,max] of [['limit',10,500],['liquidity_days',5,60],['minimum_history',65,300]])if(!Number.isInteger(u?.[key])||u[key]<min||u[key]>max)throw Error('대상 설정 오류: '+key);
 if(!Number.isFinite(u.minimum_coverage)||u.minimum_coverage<.9||u.minimum_coverage>1)throw Error('수집 커버리지 오류');
 for(const key of ['fast','medium','slow','slope_days','breakout_days','volume_days','exit_low_days','atr_days','relative_days'])if(!Number.isInteger(r?.[key])||r[key]<2||r[key]>250)throw Error('추세 기간 오류: '+key);
 if(!(r.fast<r.medium&&r.medium<r.slow)||r.slow+r.slope_days>300)throw Error('이평선 기간 순서 오류');
 for(const key of ['volume_multiple','extension_pct','atr_multiple'])if(!Number.isFinite(r[key])||r[key]<=0||r[key]>50)throw Error('추세 배수 오류: '+key);
 if(!Number.isFinite(r.relative_min_pct)||Math.abs(r.relative_min_pct)>100)throw Error('상대강도 기준 오류');return {version:1,universe:Object.fromEntries(['limit','liquidity_days','minimum_history','minimum_coverage'].map(k=>[k,u[k]])),rules:Object.fromEntries(['fast','medium','slow','slope_days','breakout_days','volume_days','volume_multiple','extension_pct','exit_low_days','atr_days','atr_multiple','relative_days','relative_min_pct'].map(k=>[k,r[k]]))};
}
export function closedKoreaDay(now=new Date()){
 const local=new Date(now.getTime()+9*3600000);if(local.getUTCHours()<16)local.setUTCDate(local.getUTCDate()-1);return local.toISOString().slice(0,10);
}
export function parseKoreaBars(xml,cutoff){
 const seen=new Set(),bars=[];
 for(const m of xml.matchAll(/<item\s+data="([^"]+)"/g)){
  const [d,...values]=m[1].split('|');if(!/^\d{8}$/.test(d)||values.length!==5)throw Error('한국 일봉 형식 오류');const day=d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6),[open,high,low,close,volume]=values.map(Number);
  if(day>cutoff)continue;if(volume===0&&open===0&&high===0&&low===0)continue;if(seen.has(day)||!Number.isFinite(Date.parse(day+'T06:30:00Z'))||new Date(day+'T06:30:00Z').toISOString().slice(0,10)!==day||![open,high,low,close,volume].every(Number.isFinite)||close<=0||open<=0||low<=0||high<Math.max(open,close)||low>Math.min(open,close)||!Number.isSafeInteger(volume)||volume<0)throw Error('한국 일봉 값·중복 오류');
  seen.add(day);bars.push({day,time:Date.parse(day+'T06:30:00Z')/1000,open,high,low,close,volume});
 }
 return bars.sort((a,b)=>a.day.localeCompare(b.day));
}
export function eligibleKoreaStock(row,market){
 return row?.stockEndType==='stock'&&row.stockExchangeType?.name===market&&/^[0-9A-Z]{6}$/.test(row.itemCode||'')&&typeof row.stockName==='string'&&!/(?:우(?:[BC])?(?:\(전환\))?$|우선주|스팩|리츠$|ETN)/.test(row.stockName)&&row.tradeStopType?.name==='TRADING'&&row.tradableStatus==='tradable';
}
const average=values=>values.reduce((s,v)=>s+v,0)/values.length;
export function liquidityEstimate(bars,n,day){const b=bars.filter(b=>b.day<=day).slice(-n);return b.length===n&&b.at(-1).day===day?average(b.map(b=>b.close*b.volume)):null;}
export function analyzeKorea(bars,benchmark,r,day,withPrinciples=true){
 const missing=reason=>({missing:true,state:'분석 보류',reason});const b=bars.filter(b=>b.day<=day),bench=benchmark.filter(b=>b.day<=day);const n=Math.max(65,r.slow+r.slope_days,r.breakout_days+1,r.volume_days+1,r.exit_low_days+1,r.atr_days+1,r.relative_days+1);
 if(b.length<n||b.at(-1)?.day!==day||bench.at(-1)?.day!==day)return missing('최근 한국 기준일·이력 부족');
 const days=new Set(b.map(b=>b.day));if(bench.slice(-65).some(b=>!days.has(b.day)))return missing('기준지수 거래일 대비 일봉 누락');
 const sma=(p,offset=0)=>average(b.slice(-p-offset,offset?-offset:undefined).map(b=>b.close));
 const last=b.at(-1),close=last.close,fast=sma(r.fast),medium=sma(r.medium),slow=sma(r.slow),high60=Math.max(...b.slice(-r.breakout_days-1,-1).map(b=>b.high)),low20=Math.min(...b.slice(-r.exit_low_days-1,-1).map(b=>b.low));
 const volumeAvg=average(b.slice(-r.volume_days-1,-1).map(b=>b.volume));if(volumeAvg<=0||last.volume<=0)return missing('거래량 부족·거래 상태 확인');
 const refDay=b.at(-r.relative_days-1).day,ref=bench.find(x=>x.day===refDay);if(!ref||ref.close<=0)return missing('상대강도 기준지수 날짜 부족');
 const relative20=(close/b.at(-r.relative_days-1).close-bench.at(-1).close/ref.close)*100,volumeRatio=last.volume/volumeAvg;
 // checks[0..1] are retained for snapshot compatibility only; old alignment and slope are excluded from active conditions.
 const checks=[close>medium&&medium>slow,medium>sma(r.medium,r.slope_days)&&slow>sma(r.slow,r.slope_days),close>high60,volumeRatio>=r.volume_multiple,relative20>=r.relative_min_pct];
 const exitLine=Math.max(medium,low20),breached=close<exitLine,extension=(close/fast-1)*100;
 const tr=b.slice(-r.atr_days).map((v,i)=>Math.max(v.high-v.low,Math.abs(v.high-b[b.length-r.atr_days-1+i].close),Math.abs(v.low-b[b.length-r.atr_days-1+i].close))),atr=average(tr);
 const state=breached?'이탈 점검':checks.slice(2).every(Boolean)?extension>r.extension_pct?'돌파 · 이격 주의':'돌파 확인':checks[2]?'돌파 · 추가 확인 대기':fast>medium&&medium>slow?'추세 유지':'추세 형성 대기';
 const observation={...baseFormation(b),...sma20Observation(b.slice(-4).map((v,i)=>({...v,sma20:sma(20,3-i)})))};observation.stage=observationStage(observation);
 const principleBars=withPrinciples?trendBars(b):[];
 return {...(withPrinciples?{entryPrinciples:trendSignal(principleBars),trendTrail:parabolicSeries(principleBars).slice(-30)}:{}),missing:false,day,state,close,checks,sma20:sma(20),...observation,high60,low20,fast,medium,slow,relative20,volumeRatio,exitLine,breached,extension,atr,atrLine:Math.max(0,close-r.atr_multiple*atr),riskPct:exitLine<close?(close-exitLine)/close*100:null};
}
async function get(url,json=false){const r=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('공개 시세 HTTP '+r.status);return json?r.json():r.text();}
async function listings(){
 const result=[];
 for(const market of ['KOSPI','KOSDAQ']){
  const unique=new Map();let expected=null;
  for(let pass=0;pass<2&&(expected===null||unique.size!==expected);pass++){
   let seen=0;for(let page=1;page<=40;page++){
    const d=await get('https://m.stock.naver.com/api/stocks/marketValue/'+market+'?page='+page+'&pageSize=100',true);
    if(!Array.isArray(d.stocks)||!Number.isInteger(d.totalCount)||d.totalCount<100)throw Error('한국 종목 목록 오류');
    if(expected!==null&&expected!==d.totalCount)throw Error('조회 중 전체 종목 수 변경');expected=d.totalCount;
    for(const row of d.stocks){if(!/^[0-9A-Z]{6}$/.test(row.itemCode||''))throw Error('종목 코드 오류');unique.set(row.itemCode,row);}seen+=d.stocks.length;
    if(seen>=expected)break;if(!d.stocks.length)throw Error('한국 목록 페이지 누락');await pause(80);
   }
  }
  if(unique.size!==expected)throw Error('한국 전체 목록 누락·변경: '+unique.size+'/'+expected);
  result.push(...[...unique.values()].filter(r=>eligibleKoreaStock(r,market)).map(r=>({symbol:r.itemCode,name:r.stockName,market})));
 }
 if(new Set(result.map(r=>r.symbol)).size!==result.length)throw Error('시장간 종목 코드 중복');return result;
}
async function bars(symbol,cutoff){return parseKoreaBars(await get('https://fchart.stock.naver.com/sise.nhn?symbol='+encodeURIComponent(symbol)+'&timeframe=day&count=300&requestType=0'),cutoff);}
export function selectKoreaScanItems(list,previous,mode,config){
 if(mode==='rebalance')return {items:list,rebuild:true};
 if(mode!=='daily')throw Error('한국 수집 모드 오류');
 if(!previous?.rows?.length)throw Error('초기 대상 없음: korea-rebalance를 먼저 실행하세요.');
 if(config&&JSON.stringify(validateKoreaConfig(previous.config).universe)!==JSON.stringify(config.universe))throw Error('대상 선정 기준 변경: korea-rebalance를 먼저 실행하세요.');
 const byCode=new Map(list.map(r=>[r.symbol,r]));return {items:previous.rows.map(r=>byCode.get(r.symbol)).filter(Boolean),rebuild:false};
}
export async function collectKorea(config,previous,mode='daily'){
 if(mode==='daily'&&!previous?.rows?.length)throw Error('초기 대상 없음: korea-rebalance를 먼저 실행하세요.');
 const c=validateKoreaConfig(config),cutoff=closedKoreaDay(),benchmarks={KOSPI:await bars('KOSPI',cutoff),KOSDAQ:await bars('KOSDAQ',cutoff)};
 const day=benchmarks.KOSPI.at(-1)?.day;if(!day||day!==benchmarks.KOSDAQ.at(-1)?.day||Date.parse(cutoff)-Date.parse(day)>7*86400000)throw Error('한국 기준지수 최신일 확인 필요');
 const list=mode==='rebalance'?await listings():previous.rows.map(({symbol,name,market})=>({symbol,name,market})),{items,rebuild}=selectKoreaScanItems(list,previous,mode,c);if(!items.length)throw Error('한국 분석 대상 없음');
 console.log('한국 '+mode+' 수집 대상 '+items.length+'개');
 const collected=new Map();let errors=0,index=0,done=0;const deadline=Date.now()+8*60000;
 await Promise.all(Array.from({length:4},async()=>{while(index<items.length){if(Date.now()>deadline)throw Error('한국 수집 시간 제한');const item=items[index++];try{const history=await bars(item.symbol,cutoff);collected.set(item.symbol,history);}catch(e){errors++;if(errors<=8)console.log('한국 제외 '+item.symbol+' · '+e.message);}done++;if(done%200===0)console.log('한국 일봉 '+done+'/'+items.length+' · 요청 실패 '+errors);await pause(100);}}));
 if(collected.size/items.length<c.universe.minimum_coverage)throw Error('한국 수집 커버리지 미달: '+collected.size+'/'+items.length);
 const eligible=items.map(item=>({item,history:collected.get(item.symbol)})).filter(x=>x.history?.length>=Math.max(c.universe.minimum_history,c.rules.slow+c.rules.slope_days)&&x.history.at(-1).day===day).map(x=>({...x,liquidity:liquidityEstimate(x.history,c.universe.liquidity_days,day)})).filter(x=>Number.isFinite(x.liquidity)&&x.liquidity>0).sort((a,b)=>b.liquidity-a.liquidity||a.item.symbol.localeCompare(b.item.symbol));
 const selected=rebuild?eligible.slice(0,c.universe.limit):eligible;
 if(selected.length<c.universe.limit*.95)throw Error('한국 유효 대상 부족: '+selected.length);
 const previousDay=benchmarks.KOSPI.at(-2)?.day;
 const etfBenchmarks={};
 await Promise.all(['069500','229200'].map(async symbol=>{
  try{
   const history=collected.get(symbol)||await bars(symbol,cutoff);
   const prior=history.find(b=>b.day===previousDay)?.close,latest=history.find(b=>b.day===day)?.close;
   if(prior>0&&latest>0)etfBenchmarks[symbol]={prior,latest};
  }catch(error){console.warn('ETF 벤치마크 수집 실패',symbol,error.message);}
 }));
 const rows=selected.map(({item,history,liquidity},i)=>({...item,unit:'KRW',status:'ok',liquidity_rank:i+1,liquidity_estimate_krw:liquidity,reading:analyzeKorea(history,benchmarks[item.market],c.rules,day),recent:history.slice(-10).map(b=>({day:b.day,open:b.open,high:b.high,low:b.low,close:b.close,...analyzeKorea(history,benchmarks[item.market],c.rules,b.day,false)}))}));
 return {version:1,status:'ok',collected_at_utc:new Date().toISOString(),day,previous_day:previousDay,etfBenchmarks,universe_at_utc:rebuild?new Date().toISOString():previous.universe_at_utc,config:c,listed_eligible:rebuild?list.length:previous.listed_eligible,scanned:items.length,request_errors:errors,liquidity_estimate:true,rows};
}
export async function main(){const config=JSON.parse(await readFile(resolve(root,'config/korea-screen.json'),'utf8'));const {readPublishedSnapshot}=await import('./reuse-pages.mjs');const previous=(await readPublishedSnapshot(process.env.PAGES_BASE_URL||'https://mtljm.github.io/investment-monitor/')).data.korea_screen;
 const data=await collectKorea(config,previous,process.env.KOREA_SCAN_MODE||'daily');await mkdir(resolve(root,'reports'),{recursive:true});await writeFile(resolve(root,'reports/korea-latest.json'),JSON.stringify(data));console.log('한국 스캐너 '+data.rows.length+'개 · '+data.day+' · 분석 유효 '+data.rows.filter(r=>!r.reading.missing).length);}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
