import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';
import {marketNumber,marketUtc,marketKst,marketEpochSeconds,normalizeDailyBars} from '../scripts/data-normalization.mjs';

testCases("숫자·날짜·Unix 시각 정규화", [
  ['숫자 문자열은 정규화하고 결측·부울·부분 숫자는 0으로 만들지 않는다', ()=>{
   for(const [a,b] of [[' 1,234.50 ',1234.5],['-2.5',-2.5],['1e3',1000],['0',0],[0,0]])assert.equal(marketNumber(a),b);
   for(const v of ['',null,undefined,true,false,'1,23','12 USD','25%',Infinity,'Infinity',NaN,{},[]])assert.equal(marketNumber(v),null);
  }],
  ['명시한 시간대를 UTC로 통일하며 모호한 시각과 존재하지 않는 날짜를 거부한다', ()=>{
   assert.equal(marketUtc('2026-11-30T16:00:00+09:00'),'2026-11-30T07:00:00.000Z');assert.equal(marketUtc('2026-11-30T07:00:00Z'),'2026-11-30T07:00:00.000Z');
   assert.equal(marketKst('2026-11-30T07:00:00Z'),'2026-11-30 16:00:00 KST');
   for(const v of ['2026-11-30','2026-11-30T07:00:00','2026-02-30T07:00:00Z','2026-13-01T07:00:00Z','2026-11-30T24:00:00Z','2026-11-30T07:00:00+14:30','bad'])assert.equal(marketUtc(v),null);
   assert.ok(marketUtc('2028-02-29T07:00:00Z'));assert.equal(marketUtc('2027-02-29T07:00:00Z'),null);
  }],
  ['Unix초와 밀리초를 혼용하지 않는다', ()=>{
   assert.equal(marketEpochSeconds('1796000000'),1796000000);assert.equal(marketEpochSeconds(1796000000000),null);assert.equal(marketEpochSeconds(1.2),null);assert.equal(marketEpochSeconds(-1),null);
  }],
]);

testCases("일봉 정렬·중복·결측 처리", [
  ['일봉 정렬·동일 중복 제거·타입 변환은 멱등이며 상충 중복은 중단한다', ()=>{
   const input=[{time:86401,close:'11',volume:'0'},{time:'1',close:'10',volume:1},{time:1,close:10,volume:1}];const out=normalizeDailyBars(input);
   assert.equal(out.length,2);assert.equal(out[0].close,10);assert.equal(out[1].volume,0);assert.deepEqual(normalizeDailyBars(out),out);
   assert.throws(()=>normalizeDailyBars([{time:1,close:10},{time:2,close:11}]),/충돌/);
  }],
  ['잘못된 시각·종가를 제외하고 고저·거래량 오류를 결측으로 남긴다', ()=>{
   const out=normalizeDailyBars([{time:null,close:1},{time:1,close:null},{time:1,close:10,high:9,low:11,volume:-1},{time:86401,close:11,volume:1.5}]);
   assert.equal(out.length,2);assert.equal(out[0].high,null);assert.equal(out[0].low,null);assert.equal(out[0].volume,null);assert.equal(out[1].volume,null);
   const bar={time:1,close:10,low:8,high:12};
   assert.equal(normalizeDailyBars([{...bar,open:'9'}])[0].open,9);
   assert.equal(normalizeDailyBars([{...bar,open:13}])[0].open,null);
   assert.equal(normalizeDailyBars([bar])[0].open,undefined);
  }],
]);
