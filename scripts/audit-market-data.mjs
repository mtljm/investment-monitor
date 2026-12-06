import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';import {fileURLToPath} from 'node:url';import vm from 'node:vm';
import {publicData} from './prepare-pages.mjs';
import {marketNumber,marketUtc,marketEpochSeconds} from './data-normalization.mjs';
import {publishedSnapshotCharacterLimit} from './reuse-pages.mjs';
const safety=await readFile(new URL('../templates/dashboard-safety.js',import.meta.url),'utf8');
const health=vm.runInNewContext(safety+';({collectionHealth,asiaCollectionHealth,priceHealth,snapshotRows})');
const asiaSymbols=JSON.parse(await readFile(new URL('../config/asia.json',import.meta.url),'utf8')).instruments.map(row=>row.symbol);
const usIndexSymbols=JSON.parse(await readFile(new URL('../config/monitor.json',import.meta.url),'utf8')).instruments.filter(row=>row.group==='지수').map(row=>row.symbol);
export function auditMarketSnapshot(snapshot,now=Date.now()){
 const input=snapshot?.data;if(!Array.isArray(input?.rows))throw Error('게시 스냅샷 형식 오류');
 const format={numeric_strings:0,invalid_numbers:0,invalid_times:0,future_times:0,duplicate_days:0,invalid_bars:0,invalid_ohlc:0,missing_ohlc:0};
 const numeric=['close','previous_close','change','change_1d_pct','change_5d_pct','change_20d_pct','sma20','sma50','sma200','rsi14','volume','volume_ratio','obv','bb_upper','bb_lower'];
 const raw=[...input.rows,...(input.asia?.rows||[]),...(input.etf_watch?.rows||[]),...(input.three_low?.rows||[])];
 const checkTime=value=>{if(value===undefined||value===null)return;const iso=marketUtc(value);if(!iso)format.invalid_times++;else if(Date.parse(iso)>now+300000)format.future_times++;};
 checkTime(input.collected_at_utc);checkTime(input.asia?.collected_at_utc);
 for(const r of raw){
  checkTime(r.bar_time_utc);checkTime(r.quote_time_utc);
  for(const k of numeric)if(r[k]!==undefined&&r[k]!==null){const n=marketNumber(r[k]);if(n===null)format.invalid_numbers++;else if(typeof r[k]==='string')format.numeric_strings++;}
  const days=new Set();for(const b of Array.isArray(r.history)?r.history:[]){
   const time=marketEpochSeconds(b?.time),close=marketNumber(b?.close);
   if(time===null||close===null){format.invalid_bars++;continue;}
   if(time*1000>now+300000)format.future_times++;
   const day=new Date(time*1000).toISOString().slice(0,10);if(days.has(day))format.duplicate_days++;days.add(day);
   const hi=marketNumber(b.high),lo=marketNumber(b.low),vol=marketNumber(b.volume);if(hi===null||lo===null)format.missing_ohlc++;
   if(hi!==null&&hi<close||lo!==null&&lo>close||vol!==null&&(vol<0||!Number.isSafeInteger(vol)))format.invalid_ohlc++;
  }
 }
 let data,error=null;try{data=publicData(input);}catch(e){error=e.message;}
 const us=health.collectionHealth(data||input,now),asia=input.asia?health.asiaCollectionHealth(input.asia,now):null;
 const freshness=row=>{const state=health.priceHealth(row,now);return state==='current'&&marketNumber(row.close)===null?'error':state;};
 const states={};for(const r of health.snapshotRows(data||input)) {const key=freshness(r);states[key]=(states[key]||0)+1;}
 const asiaRows=data?.asia?.rows||input.asia?.rows||[],presentAsia=new Set(asiaRows.map(row=>row.symbol)),asiaStates={};
 for(const row of asiaRows){const state=freshness(row);asiaStates[state]=(asiaStates[state]||0)+1;}
 const missingAsia=asiaSymbols.filter(symbol=>!presentAsia.has(symbol)),unexpectedAsia=[...presentAsia].filter(symbol=>!asiaSymbols.includes(symbol));
 const asiaPassed=asia&&!asia.invalid&&!asia.late&&asiaRows.length===asiaSymbols.length&&!missingAsia.length&&!unexpectedAsia.length&&asiaStates.current===asiaRows.length;
 const indices=(data?.rows||[]).filter(r=>r.group==='지수').map(r=>({symbol:r.symbol,status:r.status,close_matches_history:Number.isFinite(r.close)&&r.close===r.history.at(-1)?.close,bar_day:r.bar_time_utc?.slice(0,10)||null,last_history_day:r.history.length?new Date(r.history.at(-1).time*1000).toISOString().slice(0,10):null,history_count:r.history.length,freshness:freshness(r)}));
 const seenIndices=new Set(indices.map(index=>index.symbol));
 const missingIndices=usIndexSymbols.filter(symbol=>!seenIndices.has(symbol));
 const mismatch=indices.filter(r=>r.bar_day!==r.last_history_day||!r.close_matches_history).length;
 return {checked_at_utc:new Date(now).toISOString(),passed:!!asiaPassed&&!missingIndices.length&&!error&&!us.invalid&&!us.late&&!!us.expectedDay&&!(states.stale||states.unknown||states.error||states.retained)&&format.invalid_numbers===0&&format.invalid_times===0&&format.future_times===0&&format.invalid_bars===0&&format.invalid_ohlc===0&&mismatch===0,format_version:input.data_format_version||1,format,normalization_error:error,us:{collected_at_utc:marketUtc(input.collected_at_utc),expected_day:us.expectedDay,collection_state:us.invalid?'invalid':us.late?'late':us.pending?'pending':'current',rows:input.rows.length,missing_indices:missingIndices,freshness:states},asia:asia?{collected_at_utc:marketUtc(input.asia.collected_at_utc),collection_state:asia.invalid?'invalid':asia.late?'late':asia.pending?'pending':'current',rows:input.asia.rows.length,expected_rows:asiaSymbols.length,missing_symbols:missingAsia,unexpected_symbols:unexpectedAsia,freshness:asiaStates,calendar_validation:'경과시간 기준 · 국가별 휴장일 정밀 판정 제외'}:{collection_state:'missing',rows:0,expected_rows:asiaSymbols.length,missing_symbols:missingAsia},indices,bar_history_mismatches:mismatch};
}
export async function readAuditInput(stream){
 stream.setEncoding('utf8');let text='';
 for await(const chunk of stream){text+=chunk;if(text.length>publishedSnapshotCharacterLimit)throw Error('게시 자료 크기 초과');}
 return text;
}
export async function main(){
 let text='';
 if(process.argv.includes('--stdin'))text=await readAuditInput(process.stdin);
 else{const response=await fetch('https://mtljm.github.io/investment-monitor/latest.json?audit='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(30000)});if(!response.ok)throw Error('게시 자료 HTTP '+response.status);text=await response.text();}
 if(text.length>publishedSnapshotCharacterLimit)throw Error('게시 자료 크기 초과');
 const result=auditMarketSnapshot(JSON.parse(text));const output=process.argv.indexOf('--output');if(output>=0){if(!process.argv[output+1])throw Error('점검 결과 경로 필요');await writeFile(resolve(process.argv[output+1]),JSON.stringify(result,null,2)+'\n');}
 console.log(JSON.stringify(result,null,2));if(!result.passed)process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
