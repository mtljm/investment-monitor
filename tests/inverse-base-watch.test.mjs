import {sma20Observation,observationStage} from '../scripts/base-observation.mjs';
import {testCases} from './helpers/test-cases.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {trendSignal,timeframeAgreement} from '../scripts/trend-principles.mjs';
const source=await readFile(new URL('../templates/following-principles.js',import.meta.url),'utf8');
const samples=()=>[4.6,4.4,4.2,4].map((width,i)=>({day:'2026-12-0'+(i+1),time:Date.parse('2026-12-0'+(i+1)+'T00:00:00Z')/1000,close:100,high:101,low:99,sma20:100-width/2,sma50:100,sma200:100+width/2}));
const reading=()=>({missing:false,day:'2026-12-04',baseStable:true,close:100});
const model=extra=>vm.runInNewContext(source+';({inverseBaseObservation,principleReading,principleStatePass,inverseBaseDetail})',{sma20Observation,observationStage,trendSignal,timeframeAgreement,Date,num:n=>Number.isFinite(n)?n.toFixed(2):'—',...extra});

testCases("역배열 수렴·저점 안정과 한국·미국 입력 경로", [
  ['Inverse convergence plus a stable base becomes a watch while expansion entry stays false', ()=>{
   const m=model(),bars=samples(),r=reading(),before=structuredClone(bars),o=m.inverseBaseObservation(bars,r);
   assert.equal(o.watch,true);assert.equal(o.spreadPct,4);assert.ok(Math.abs(o.narrowingPct-.6)<1e-9);assert.deepEqual(bars,before);
   const watch={...r,inverseBase:o,agreement:{entry:false,matches:0},entryPrinciples:{direction:'short'}};
   assert.equal(m.principleStatePass(watch,'inverse-base'),true);assert.equal(m.principleStatePass(watch,'entry'),false);assert.equal(m.principleStatePass(watch,'long'),false);assert.equal(m.principleStatePass(watch,'short'),false);
   assert.match(m.inverseBaseDetail(watch),/현재 추세의 방향 기준/);
  }],
  ['Meaningful contraction requires inverse alignment, three successive reductions and a stable base', ()=>{
   const check=(bars,r=reading())=>model().inverseBaseObservation(bars,r).watch;
   assert.equal(check(samples(),{...reading(),baseStable:false}),false);
   const mixed=samples();mixed[1].sma20=101;assert.equal(check(mixed),false);
   const wide=samples().map(b=>({...b,sma200:b.sma200+3}));assert.equal(check(wide),false);
   const flat=samples();flat[1]={...flat[0],day:flat[1].day};assert.equal(check(flat),false);
   const small=samples().map((b,i)=>({...b,sma20:98+i*.02,sma200:102-i*.02}));assert.equal(check(small),false);
   const rising=samples();rising[2].sma200=104;assert.equal(check(rising),false);
   const boundary=samples().map((b,i)=>({...b,sma20:100-(5.2-i*.2/3)/2,sma200:100+(5.2-i*.2/3)/2}));assert.equal(check(boundary),true);
  }],
  ['Missing, unordered and outdated observations cannot become confirmed watches', ()=>{
   const m=model(),check=(bars,r=reading())=>m.inverseBaseObservation(bars,r);
   assert.equal(check(samples().slice(1)).status,'unknown');assert.equal(check(samples(),{...reading(),baseStable:null}).watch,false);assert.equal(check(samples(),{...reading(),missing:true}).watch,false);
   for(const value of [null,NaN,0]){const b=samples();b[2].sma50=value;assert.equal(check(b).status,'unknown');}
   const b=samples();b[2].day=b[1].day;assert.equal(check(b).watch,false);
   assert.equal(check(samples(),{...reading(),day:'2026-12-05'}).status,'unknown');
  }],
  ['Both Korean serialized readings and US history feed the same daily watch without modifying trade signals', ()=>{
   const bars=samples(),daily={version:2,status:'ok',entry:false,alignment:'inverse',direction:'short',reason:'수렴 후 확산 초입 대기'},data={korea_screen:{collected_at_utc:'2026-12-05T01:35:00Z'},collected_at_utc:'2026-12-05T01:35:00Z'};
   const m=model({data,trendSignal:()=>daily});
   const kr=m.principleReading({...reading(),entryPrinciples:daily},{symbol:'000001',recent:bars.map(b=>({...b,fast:b.sma20,medium:b.sma50,slow:b.sma200}))},'KR');
   const us=m.principleReading(reading(),{symbol:'TEST',history:bars},'US');
   for(const r of [kr,us]){assert.equal(r.inverseBase.watch,true);assert.match(r.state,/역배열 수렴/);assert.equal(r.agreement.entry,false);assert.equal(r.agreement.matches,0);assert.equal(r.entryPrinciples.direction,'short');}
   assert.equal(m.principleReading({...reading(),missing:true},{},'KR').inverseBase,undefined);
  }],
]);
