import {sma20Observation,observationStage} from '../scripts/base-observation.mjs';
import {testCases} from './helpers/test-cases.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {trendSignal,trendRiskPlan,trendSignalVersion,parabolicSeries,timeframeAgreement,trailingPosition} from '../scripts/trend-principles.mjs';
import {hourlyFrames,collectTimeframes} from '../scripts/collect-trend-timeframes.mjs';
import {publicTrendSignal,publicTimeframes,mergeTimeframes} from '../scripts/trend-public.mjs';
import {publicData} from '../scripts/prepare-pages.mjs';
const t=Date.parse('2026-01-01T00:00:00Z')/1000;
function setup(short=false){
 const bars=Array.from({length:80},(_,i)=>({time:t+i*86400,close:100,high:101,low:99,volume:100,sma20:104,sma50:100,sma200:96}));
 for(const [i,width] of [[76,4.8],[77,4.5],[78,4.2]])Object.assign(bars[i],{sma20:100+width/2,sma50:100,sma200:100-width/2});
 Object.assign(bars[79],{close:104,high:105,low:103,volume:130,sma20:103,sma50:101,sma200:98});
 return short?bars.map(b=>({...b,close:200-b.close,high:200-b.low,low:200-b.high,sma20:200-b.sma20,sma50:200-b.sma50,sma200:200-b.sma200})):bars;
}

const trail=(closes,stops)=>closes.map((close,i)=>({time:t+i*86400,close,high:close+.5,low:close-.5,sar:stops[i],sarSide:'long'}));

function payload(){const start=Date.parse('2026-12-03T14:30:00Z')/1000;return {chart:{result:[{meta:{symbol:'A',dataGranularity:'1h',exchangeTimezoneName:'America/New_York',tradingPeriods:[[{start,end:start+23400}]]},timestamp:Array.from({length:7},(_,i)=>start+i*3600),indicators:{quote:[{close:[100,101,102,103,104,105,106],high:[101,102,103,104,105,106,107],low:[99,100,101,102,103,104,105],volume:[10,10,10,10,10,10,5]}]}}]}};}

const report=(key)=>({version:1,rows:[{key,day:'2026-12-03',collected_at_utc:'2026-12-03T12:00:00Z',hourly:trendSignal(setup()),fourHour:trendSignal(setup())}]});

testCases("추세 신호의 수렴·확산·방향 일치와 예외", [
  ['An aligned compression then early expansion needs price, volume and room, in both directions', ()=>{
   for(const short of [false,true]){const s=trendSignal(setup(short));assert.equal(s.entry,true);assert.equal(s.direction,short?'short':'long');assert.equal(s.expansionAge,1);assert.equal(s.volumeStrong,true);assert.equal(s.levelClear,true);}
   const extended=setup();for(let i=0;i<2;i++){extended.push({...extended.at(-1),time:extended.at(-1).time+86400,close:106+2*i,high:107+2*i,low:105+2*i,sma20:104+2*i,sma200:97-i});assert.equal(trendSignal(extended).entry,true);assert.equal(trendSignal(extended).expansionAge,i+2);}
   const a=setup();a.at(-1).sma50=104;assert.equal(trendSignal(a).alignment,'mixed');assert.equal(trendSignal(a).entry,false);
   a.at(-1).sma50=a.at(-1).sma20;assert.equal(trendSignal(a).entry,false);
  }],
  ['A strong breakout without the ordered compression sequence is not an entry', ()=>{
   for(const mutate of [b=>b[75].sma50=110,b=>b[77].sma20=104,b=>b[78].sma200=null,b=>b.at(-1).volume=119,b=>b.at(-1).volume=null,b=>{b.at(-1).close=100.5;b.at(-1).low=100;},b=>b[70].high=104.5]){
    const b=setup();mutate(b);assert.equal(trendSignal(b).entry,false);
   }
   const flat=setup();for(let i=75;i<79;i++)Object.assign(flat[i],{sma20:102.1,sma50:100,sma200:97.9});assert.equal(trendSignal(flat).entry,false);
   const b=setup();for(let i=0;i<3;i++)b.push({...b.at(-1),time:b.at(-1).time+86400,close:105+i,high:106+i,low:104+i,sma20:104+i,sma200:97-i});assert.equal(trendSignal(b).entry,false);
  }],
  ['Invalid prices and shuffled or duplicate timestamps cannot yield a signal', ()=>{
   for(const mutate of [b=>b.at(-1).high=1,b=>b.at(-1).time=b.at(-2).time,b=>b.reverse()]){const b=setup();mutate(b);assert.equal(trendSignal(b).status,'unknown');}
   assert.equal(trendSignal([]).entry,false);
  }],
  ['Agreement counts actual directional entries, never missing data, mixed arrays or opposite signals', ()=>{
   const long=trendSignal(setup()),short=trendSignal(setup(true));
   assert.equal(timeframeAgreement(long,long,long).matches,3);assert.equal(timeframeAgreement(long,long,null).matches,2);
   assert.equal(timeframeAgreement(long,null,null).known,1);assert.equal(timeframeAgreement(long,short,long).entry,false);
   assert.equal(timeframeAgreement({...long,entry:false,alignment:'mixed'},long,long).matches,0);
  }],
]);

testCases("PSAR의 계산·활성화·추적·이탈", [
  ['Parabolic SAR clamps against the two prior lows and reverses without future bars', ()=>{
   const b=[[10,8,9],[12,9,11],[13,10,12],[14,11,13],[11,7,8]].map(([high,low,close],i)=>({time:t+i*86400,high,low,close}));
   const p=parabolicSeries(b);assert.equal(p[2].sar,8);assert.ok(Math.abs(p[3].sar-8.2)<1e-9);assert.equal(p[4].sarSide,'short');assert.equal(p[4].sar,14);
   assert.deepEqual(parabolicSeries(b.slice(0,4)),p.slice(0,4));
  }],
  ['PSAR activates only after profit, ratchets without loosening and applies the old stop first', ()=>{
   const b=trail([100,99,102,104,103],[95,95,98,97,99]);const day='2026-01-01';
   assert.equal(trailingPosition(b.slice(0,2),100,day).status,'waiting');
   const r=trailingPosition(b,100,day);assert.equal(r.activatedAt,b[2].time);assert.deepEqual(r.points.map(p=>p.stop),[98,98,99]);
   const hit=[...b,{time:t+5*86400,close:105,low:98,high:106,sar:104,sarSide:'long'}];assert.equal(trailingPosition(hit,100,day).status,'exited');assert.equal(trailingPosition(hit,100,day).stop,99);
   assert.equal(trailingPosition(b,100,'2025-12-01').status,'unknown');assert.equal(trailingPosition(b,100,day,'long',101).status,'unknown');
   const short=b.map(v=>({...v,close:200-v.close,high:200-v.low,low:200-v.high,sar:200-v.sar,sarSide:'short'}));assert.deepEqual(trailingPosition(short,100,day,'short').points.map(p=>p.stop),[102,102,101]);
  }],
]);

testCases("장중 수집과 4시간 봉의 장 운영·누락 처리", [
  ['Four-hour candles are four actual consecutive regular hours, never overnight or partial session bars', ()=>{
   const p=payload(),f=hourlyFrames(p,'A','2026-12-03',Date.parse('2026-12-03T22:00:00Z'));assert.equal(f.hourly.length,6);assert.equal(f.fourHour.length,1);assert.equal(f.fourHour[0].close,103);assert.equal(f.fourHour[0].volume,40);
   assert.equal(hourlyFrames(p,'A','2026-12-03',Date.parse('2026-12-03T17:29:59Z')).fourHour.length,0);
   assert.equal(hourlyFrames(p,'A','2026-12-02',Date.parse('2026-12-03T22:00:00Z')).hourly.length,0);
   const gap=payload();gap.chart.result[0].indicators.quote[0].close[1]=null;const out=hourlyFrames(gap,'A','2026-12-03',Date.parse('2026-12-03T22:00:00Z'));assert.equal(out.fourHour.length,0);assert.equal(out.hourlyComplete,false);
   assert.throws(()=>hourlyFrames(p,'B','2026-12-03'));delete p.chart.result[0].meta.tradingPeriods;assert.throws(()=>hourlyFrames(p,'A','2026-12-03'));
  }],
  ['An intraday fetch failure stays unknown and cannot break the daily report', async()=>{
   const r=await collectTimeframes([{key:'KR:005930',providerSymbol:'005930.KS',day:'2026-12-03'}],{get:async()=>{throw Error('HTTP 429');}});
   assert.equal(r.rows[0].hourly.status,'unknown');assert.equal(r.rows[0].fourHour.entry,false);
  }],
  ['A short session does not require a synthetic half-hour candle, while missing full hours still block it', ()=>{
   const p=payload(),c=p.chart.result[0];c.meta.tradingPeriods[0][0].end=c.timestamp[0]+12600;
   for(const key of ['close','high','low','volume'])c.indicators.quote[0][key][3]=null;
   let f=hourlyFrames(p,'A','2026-12-03',Date.parse('2026-12-03T22:00:00Z'));assert.equal(f.hourly.length,3);assert.equal(f.hourlyComplete,true);assert.equal(f.fourHourComplete,false);
   c.indicators.quote[0].close[1]=null;f=hourlyFrames(p,'A','2026-12-03',Date.parse('2026-12-03T22:00:00Z'));assert.equal(f.hourlyComplete,false);
  }],
  ['A verified late opening reanchors four-hour candles without inventing the missing first hour', ()=>{
   const p=payload(),c=p.chart.result[0],start=Date.parse('2026-11-19T00:00:00Z')/1000;c.meta.symbol='005930.KS';c.meta.exchangeTimezoneName='Asia/Seoul';c.meta.tradingPeriods=[[{start,end:start+21600}]];c.timestamp=Array.from({length:6},(_,i)=>start+i*3600);for(const key of ['close','high','low','volume'])c.indicators.quote[0][key]=c.indicators.quote[0][key].slice(0,6);for(const key of ['close','high','low','volume'])c.indicators.quote[0][key][0]=null;
   const f=hourlyFrames(p,'005930.KS','2026-11-19',Date.parse('2026-11-19T12:00:00Z'));assert.equal(f.fourHour.length,1);assert.equal(f.fourHour[0].time,start+3600);assert.equal(f.fourHourComplete,true);assert.equal(f.hourly.length,5);
  }],
  ['Unknown timeframes distinguish request failures, malformed responses and incomplete completed bars', async()=>{
   const item={key:'US:A',providerSymbol:'A',day:'2026-12-03'},now=Date.parse('2026-12-03T22:00:00Z');
   for(const [error,reason] of [
    [Error('HTTP 429'),'시간봉 요청 실패 · HTTP 429'],
    [Object.assign(Error('aborted'),{name:'TimeoutError'}),'시간봉 요청 시간 초과'],
    [new SyntaxError('invalid response'),'시간봉 응답 JSON 형식 오류'],
    [Error('do not expose raw provider text'),'시간봉 수집 실패 · 네트워크 또는 응답 확인 필요']
   ]){
    const result=await collectTimeframes([item],{get:async()=>{throw error;},now});
    for(const frame of ['hourly','fourHour']){assert.equal(result.rows[0][frame].reason,reason);assert.equal(result.rows[0][frame].entry,false);assert.equal(publicTimeframes(result).rows[0][frame].reason,reason);}
   }
   const missing=payload();missing.chart.result[0].indicators.quote[0].close[1]=null;
   const result=await collectTimeframes([item],{get:async()=>missing,now});assert.equal(result.rows[0].hourly.reason,'완료 시간봉 누락·기준일 불일치');
   const malformed=await collectTimeframes([{...item,providerSymbol:'WRONG'}],{get:async()=>payload(),now});assert.equal(malformed.rows[0].hourly.reason,'시간봉 종목·주기 응답 오류');
   const shortHistory=await collectTimeframes([item],{get:async()=>payload(),now});assert.equal(shortHistory.rows[0].hourly.reason,'완료 봉·지지저항 이력 부족');
  }],
]);

testCases("시간축 공개 데이터와 일봉 기준 시각 일치", [
  ['Publication keeps markets isolated and strips unknown nested fields and contradictory entries', ()=>{
   const us=report('US:A'),kr=report('KR:005930');assert.equal(mergeTimeframes(kr,us,'us').rows.length,2);assert.equal(mergeTimeframes(kr,null,'us').rows.length,1);assert.equal(mergeTimeframes(us,null,'us').rows.length,0);
   assert.throws(()=>mergeTimeframes(kr,kr,'us'));const dirty=report('US:A');dirty.rows[0].hourly.secret='SECRET';assert.ok(!JSON.stringify(publicTimeframes(dirty)).includes('SECRET'));
   assert.equal(publicTrendSignal({...trendSignal(setup()),alignment:'mixed'}).entry,false);assert.equal(publicData({rows:[],timeframes:us}).timeframes.rows[0].key,'US:A');
  }],
  ['The UI rejects same-day timeframes collected before the matching daily snapshot', async()=>{
   const source=await readFile(new URL('../templates/following-principles.js',import.meta.url),'utf8'),reading={missing:false,day:'2026-12-03',entryPrinciples:trendSignal(setup())},row={symbol:'005930'},sample=report('KR:005930').rows[0];
   const data={korea_screen:{collected_at_utc:'2026-12-03T12:01:00Z'},timeframes:{rows:[sample]}};
   const model=vm.runInNewContext(source+';principleReading',{sma20Observation,observationStage,data,timeframeAgreement,Date});assert.equal(model(reading,row,'KR').agreement.known,1);
   sample.collected_at_utc='2026-12-03T12:02:00Z';assert.equal(model(reading,row,'KR').agreement.matches,3);sample.day='2026-12-02';assert.equal(model(reading,row,'KR').agreement.matches,1);
  }],
]);

testCases("이탈선 완충·손익비·공개값과 화면 수식", [
  ['Risk uses the trend exit line plus a two-percent stop buffer in either direction', ()=>{
   const long=trendRiskPlan(100,98,95,110,'long'),short=trendRiskPlan(100,102,90,110,'short');
   assert.equal(long.trendExitLine,98);assert.ok(Math.abs(long.stopLine-96.04)<1e-9);assert.ok(Math.abs(long.risk-3.96)<1e-9);
   assert.equal(short.trendExitLine,102);assert.ok(Math.abs(short.stopLine-104.04)<1e-9);assert.ok(Math.abs(short.risk-4.04)<1e-9);
   assert.equal(trendRiskPlan(100,95,97,110,'long').trendExitLine,97);assert.equal(trendRiskPlan(100,105,90,103,'short').trendExitLine,103);
   assert.equal(trendRiskPlan(97,98,95,110,'long').trendIntact,false);assert.equal(trendRiskPlan(95,98,94,110,'long').risk,null);
   assert.equal(trendRiskPlan(103,102,90,110,'short').trendIntact,false);assert.equal(trendRiskPlan(105,102,90,110,'short').risk,null);
   for(const side of ['none','invalid'])assert.equal(trendRiskPlan(100,98,95,110,side).risk,null);assert.equal(trendRiskPlan(100,null,95,110,'long').stopLine,null);
  }],
  ['Entry reward/risk uses the buffered stop instead of the nearest support and includes the 1.5 boundary', ()=>{
   for(const short of [false,true]){
    const bars=setup(short);if(short)bars[70].low=90;else bars[70].high=110;
    const s=trendSignal(bars);assert.equal(s.entry,false);assert.ok(s.rewardRisk<1.5);assert.ok(s.risk>4);assert.equal(s.stopBufferPct,2);
   }
   const bars=setup(),base=trendSignal(bars),target=104+base.risk*1.5;bars[70].high=target;
   assert.equal(trendSignal(bars).entry,true);bars[70].high=target-.00001;assert.equal(trendSignal(bars).entry,false);
  }],
  ['Public stop fields survive serialization and legacy risk signals cannot count as current confirmations', ()=>{
   const s=trendSignal(setup()),published=publicTrendSignal(s);assert.equal(published.version,trendSignalVersion);
   for(const key of ['trendExitLine','stopLine','stopBufferPct','risk','reward','rewardRisk','trendIntact'])assert.equal(published[key],s[key]);
   const legacy={...s,version:1};assert.equal(publicTrendSignal(legacy).entry,false);assert.equal(publicTrendSignal(legacy).status,'unknown');
   assert.equal(timeframeAgreement(s,legacy,legacy).matches,1);assert.equal(timeframeAgreement(legacy,s,s).entry,false);
   assert.match(timeframeAgreement(legacy,s,s).label,/손절 기준 갱신 대기/);
  }],
  ['Displayed equations use the buffered stop, not the support, as their risk denominator', async()=>{
   const source=await readFile(new URL('../templates/following-principles.js',import.meta.url),'utf8');
   const render=vm.runInNewContext(source+';principleRewardRiskMetrics',{num:n=>Number.isFinite(n)?n.toFixed(2):'—',researchMetric:(label,value,note)=>JSON.stringify({label,value,note})});
   const long=render({close:100,entryPrinciples:{direction:'long',support:98,resistance:106,...trendRiskPlan(100,98,95,110,'long')}},'USD');
   assert.match(long,/98.00 USD × \(1 − 2.00%\) = 96.04 USD/);assert.match(long,/기준 종가 100.00 USD − 손절가 96.04 USD = 3.96 USD/);assert.match(long,/보상 6.00 USD ÷ 위험 3.96 USD = 1.52배/);
   const short=render({close:100,entryPrinciples:{direction:'short',support:94,resistance:102,...trendRiskPlan(100,102,90,110,'short')}},'KRW');
   assert.match(short,/102.00 원 × \(1 \+ 2.00%\) = 104.04 원/);assert.match(short,/손절가 104.04 원 − 기준 종가 100.00 원 = 4.04 원/);
  }],
]);
