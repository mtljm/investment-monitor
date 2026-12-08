import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';
import {baseFormation,sma20Observation,observationStage} from '../scripts/base-observation.mjs';
const bar=(close,low=close-1,high=close+1)=>({close,low,high});

testCases("5거래일 저점·변동폭 비교와 데이터 부족", [
  ['Base flag compares two disjoint five-session windows with normalized ranges and includes equality', ()=>{
   const b=[...Array.from({length:5},()=>bar(10,8,12)),...Array.from({length:5},()=>bar(11,10,12))],before=structuredClone(b),r=baseFormation(b);assert.equal(r.baseStable,true);assert.equal(r.basePreviousLow,8);assert.equal(r.baseRecentLow,10);assert.ok(Math.abs(r.baseRecentRangePct-200/11)<1e-10);assert.deepEqual(b,before);
   assert.equal(baseFormation(Array.from({length:10},()=>bar(10,8,12))).baseStable,true);
   b.at(-1).low=7;assert.equal(baseFormation(b).baseStable,false);b.at(-1).low=10;b.at(-1).high=20;assert.equal(baseFormation(b).baseStable,false);
   const normalized=[...Array.from({length:5},()=>bar(10,8,12)),...Array.from({length:5},()=>bar(20,17,23))];assert.equal(baseFormation(normalized).baseStable,true);
  }],
  ['Incomplete and invalid base inputs remain unknown rather than false', ()=>{
   assert.equal(baseFormation([]).baseStable,null);assert.equal(baseFormation(Array.from({length:9},()=>bar(10))).baseStable,null);assert.equal(baseFormation(Array.from({length:10},()=>bar(0))).baseStable,null);
  }],
]);

testCases("SMA20 회복과 저점 관찰 상태", [
  ['SMA20 recovery includes crosses zero through two sessions ago and requires the latest close within the inclusive half-percent band', ()=>{
   const bars=closes=>closes.map(close=>({close,sma20:100}));
   assert.equal(sma20Observation(bars([99,101,102,103])).sma20Cross,false);assert.equal(sma20Observation(bars([99,101,102,103])).sma20Recovery,false);assert.equal(sma20Observation(bars([99,101,102,103])).sma20CrossAge,2);
   assert.equal(sma20Observation(bars([99,101,102,103,104])).sma20Recovery,false);assert.equal(sma20Observation(bars([99,101,102,99])).sma20Recovery,false);assert.equal(sma20Observation(bars([99,101,102,100])).sma20Recovery,true);
   for(const price of [99.5,100,100.5])assert.equal(sma20Observation(bars([99,101,102,price])).sma20Recovery,true);
   for(const price of [99.49,100.51])assert.equal(sma20Observation(bars([99,101,102,price])).sma20Recovery,false);
   assert.equal(sma20Observation(bars([99,101,99,99.9])).sma20Recovery,false);
   assert.equal(sma20Observation(bars([99,101,102,103,100])).sma20Recovery,false);
   assert.equal(sma20Observation(bars([100,101])).sma20Cross,true);assert.equal(sma20Observation(bars([99,100])).sma20Cross,false);assert.equal(sma20Observation([{close:99},{close:101,sma20:100}]).sma20Cross,null);
  }],
  ['Observation stages depend on base/recovery flags, independently of volume, old breakouts and exit warning', ()=>{
   const r={baseStable:true,sma20Recovery:false,sma20Above:false,breached:true,checks:[false,false,false,false]};assert.equal(observationStage(r),'저점 안정 후보');assert.equal(observationStage({...r,sma20Recovery:true}),'저점 안정 · 20일선 회복');assert.equal(observationStage({...r,baseStable:false,sma20Recovery:true}),'20일선 회복');assert.equal(observationStage({...r,baseStable:false}),'관찰 대기');assert.equal(observationStage({}),'관찰 계산 대기');
  }],
]);
