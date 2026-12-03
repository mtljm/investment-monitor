import {trendSignalVersion} from './trend-principles.mjs';
export function publicTrendSignal(s){
 if(![1,trendSignalVersion].includes(s?.version)||!['ok','unknown'].includes(s.status))return null;
 const current=s.version===trendSignalVersion;
 const result={version:s.version,status:current?s.status:'unknown',alignment:['regular','inverse','mixed'].includes(s.alignment)?s.alignment:'unknown',direction:['long','short'].includes(s.direction)?s.direction:'none',reason:current?String(s.reason||'판정 자료 미확인').slice(0,120):'손절 기준 갱신 대기'};
 for(const k of ['asOf','spreadPct','expansionAge','volumeRatio','changePct','support','resistance','rewardRisk','trendExitLine','stopLine','risk','reward','stopBufferPct'])result[k]=Number.isFinite(s[k])?s[k]:null;
 for(const k of ['priceStrong','volumeStrong','levelClear','trendIntact'])result[k]=typeof s[k]==='boolean'?s[k]:null;
 result.entry=current&&s.entry===true&&result.status==='ok'&&((result.alignment==='regular'&&result.direction==='long')||(result.alignment==='inverse'&&result.direction==='short'))&&Number.isInteger(result.expansionAge)&&result.expansionAge>=1&&result.expansionAge<=3&&result.priceStrong===true&&result.volumeStrong===true&&result.levelClear===true&&result.trendIntact===true&&result.stopLine>0&&result.risk>0;
 return result;
}
export function publicTrendTrail(input){
 if(!Array.isArray(input))return [];
 return input.slice(-30).map(b=>({time:b.time,close:b.close,high:b.high,low:b.low,sar:Number.isFinite(b.sar)&&b.sar>0?b.sar:null,sarSide:['long','short'].includes(b.sarSide)?b.sarSide:null})).filter((b,i,all)=>Number.isFinite(b.time)&&b.time>0&&[b.close,b.high,b.low].every(Number.isFinite)&&b.close>0&&b.low>0&&b.high>=b.close&&b.low<=b.close&&(i===0||b.time>all[i-1].time));
}
export function publicTimeframes(report){
 if(report?.version!==1||!Array.isArray(report.rows)||report.rows.length>743)throw Error('시간봉 보고서 형식 오류');
 const seen=new Set();return {version:1,rows:report.rows.map(row=>{
  if(!/^(?:US:[A-Z0-9^.=\-]{1,24}|KR:[0-9A-Z]{6})$/.test(row.key)||seen.has(row.key)||!/^\d{4}-\d{2}-\d{2}$/.test(row.day)||!Number.isFinite(Date.parse(row.collected_at_utc)))throw Error('시간봉 키·시각 오류');seen.add(row.key);
  return {key:row.key,day:row.day,collected_at_utc:new Date(row.collected_at_utc).toISOString(),hourly:publicTrendSignal(row.hourly),fourHour:publicTrendSignal(row.fourHour)};
 })};
}
export function mergeTimeframes(previous,incoming,market){
 const old=previous?publicTimeframes(previous):{version:1,rows:[]};
 if(market==='reuse')return old;
 const selected=key=>market==='us'?key.startsWith('US:'):market==='all'?true:key.startsWith('KR:');
 if(!incoming)return {version:1,rows:old.rows.filter(r=>!selected(r.key))};
 const next=publicTimeframes(incoming);if(next.rows.some(r=>!selected(r.key)))throw Error('시간봉 수집 범위 불일치');
 return {version:1,rows:[...old.rows.filter(r=>!selected(r.key)),...next.rows]};
}
