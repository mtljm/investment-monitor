import {publicTrendSignal,publicTrendTrail} from './trend-public.mjs';
import {validateKoreaConfig} from './korea-screen.mjs';
const observationBooleans=['baseStable','sma20Above','sma20Recovery'];
const observationNumbers=['baseRecentLow','basePreviousLow','baseRecentRangePct','basePreviousRangePct'];
const nums=['close','high60','low20','fast','medium','slow','relative20','volumeRatio','exitLine','extension','atr','atrLine','riskPct'];
function reading(r){if(!r||typeof r.state!=='string')throw Error('한국 추세 결과 오류');if(r.missing)return {missing:true,state:'분석 보류',reason:String(r.reason||'자료 확인').slice(0,150)};if(!/^\d{4}-\d{2}-\d{2}$/.test(r.day)||!Array.isArray(r.checks)||r.checks.length!==5||r.checks.some(v=>typeof v!=='boolean')||nums.some(k=>r[k]!==null&&!Number.isFinite(r[k])))throw Error('한국 추세 수치 오류');return {...(r.entryPrinciples?{entryPrinciples:publicTrendSignal(r.entryPrinciples),trendTrail:publicTrendTrail(r.trendTrail)}:{}),missing:false,state:r.state.slice(0,50),day:r.day,checks:[...r.checks],sma20:Number.isFinite(r.sma20)&&r.sma20>0?r.sma20:null,sma20Cross:typeof r.sma20Cross==='boolean'?r.sma20Cross:null,...Object.fromEntries(observationBooleans.map(k=>[k,typeof r[k]==='boolean'?r[k]:null])),...Object.fromEntries(observationNumbers.map(k=>[k,Number.isFinite(r[k])&&r[k]>=0?r[k]:null])),sma20CrossAge:Number.isInteger(r.sma20CrossAge)&&r.sma20CrossAge>=0&&r.sma20CrossAge<=2?r.sma20CrossAge:null,stage:typeof r.stage==='string'?r.stage.slice(0,50):null,breached:r.breached===true,...Object.fromEntries(nums.map(k=>[k,r[k]]))};}
export function publicKoreaScreen(input){
 if(input?.version!==1||input.status!=='ok'||!Number.isFinite(Date.parse(input.collected_at_utc))||!Number.isFinite(Date.parse(input.universe_at_utc))||!/^\d{4}-\d{2}-\d{2}$/.test(input.day)||!Array.isArray(input.rows)||input.rows.length<1||input.rows.length>500)throw Error('한국 스캐너 형식 오류');
 const config=validateKoreaConfig(input.config),seen=new Set();
 const rows=input.rows.map(r=>{if(!/^[0-9A-Z]{6}$/.test(r.symbol)||seen.has(r.symbol)||!['KOSPI','KOSDAQ'].includes(r.market)||r.unit!=='KRW'||typeof r.name!=='string'||!Number.isFinite(r.liquidity_estimate_krw)||r.liquidity_estimate_krw<=0||!Number.isInteger(r.liquidity_rank)||r.liquidity_rank<1||r.liquidity_rank>500)throw Error('한국 종목 형식 오류');seen.add(r.symbol);return {symbol:r.symbol,name:r.name.slice(0,120),market:r.market,unit:'KRW',status:'ok',liquidity_rank:r.liquidity_rank,liquidity_estimate_krw:r.liquidity_estimate_krw,reading:reading(r.reading),recent:(r.recent||[]).slice(-10).map(r=>({day:String(r.day).slice(0,10),...Object.fromEntries(['open','high','low','close'].filter(k=>Number.isFinite(r[k])&&r[k]>0).map(k=>[k,r[k]])),...reading(r)}))};});
 const etfBenchmarks={};
 for(const symbol of ['069500','229200']){
  const quote=input.etfBenchmarks?.[symbol];
  if(quote&&[quote.prior,quote.latest].every(n=>Number.isFinite(n)&&n>0))etfBenchmarks[symbol]={prior:quote.prior,latest:quote.latest};
 }
 const counts={};for(const k of ['listed_eligible','scanned','request_errors']){if(!Number.isInteger(input[k])||input[k]<0||input[k]>10000)throw Error('한국 수집 구성 오류');counts[k]=input[k];}
 return {version:1,status:'ok',collected_at_utc:new Date(input.collected_at_utc).toISOString(),universe_at_utc:new Date(input.universe_at_utc).toISOString(),day:input.day,...(/^\d{4}-\d{2}-\d{2}$/.test(input.previous_day)&&input.previous_day<input.day?{previous_day:input.previous_day}:{}),config,...(Object.keys(etfBenchmarks).length?{etfBenchmarks}:{}),liquidity_estimate:true,...counts,rows};
}

export function publicKoreaUpdate(input){
 const output={};for(const mode of ['daily','rebalance']){const entry=input?.[mode];if(!entry)continue;
 if(!['ok','error'].includes(entry.status)||!Number.isFinite(Date.parse(entry.checked_at_utc)))throw Error('한국 갱신 상태 오류');
 output[mode]={status:entry.status,checked_at_utc:new Date(entry.checked_at_utc).toISOString(),note:String(entry.note||'').slice(0,120)};
 }return output;
}
