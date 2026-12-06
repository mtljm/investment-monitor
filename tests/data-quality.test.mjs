import {testCases} from './helpers/test-cases.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
import {publicData} from '../scripts/prepare-pages.mjs';import {marketUtc} from '../scripts/data-normalization.mjs';import {auditMarketSnapshot} from '../scripts/audit-market-data.mjs';import {changedMarket} from '../scripts/pages-mode.mjs';
const safety=vm.runInNewContext((await readFile(new URL('../templates/dashboard-safety.js',import.meta.url),'utf8'))+';({priceHealth,collectionHealth,verifiedMarketTime})');
const now=Date.parse('2026-11-30T07:00:00Z');
const row=()=>({group:'지수',symbol:'^TEST',status:'ok',close:100,sma20:99,bar_time_utc:'2026-11-27T14:30:00Z',quote_time_utc:'2026-11-27T18:00:00Z',history:[{time:Date.parse('2026-11-27T14:30:00Z')/1000,close:100,high:101,low:99,volume:0}]});

const configuredIndices=JSON.parse(await readFile(new URL('../config/monitor.json',import.meta.url),'utf8')).instruments.filter(r=>r.group==='지수');
const indexRows=()=>configuredIndices.map(r=>({...row(),symbol:r.symbol}));
const asiaConfig=JSON.parse(await readFile(new URL('../config/asia.json',import.meta.url),'utf8'));
const fridayAsia={collected_at_utc:'2026-11-27T08:31:00Z',rows:asiaConfig.instruments.map(r=>({...row(),...r,bar_time_utc:'2026-11-27T00:00:00Z',quote_time_utc:'2026-11-27T07:00:00Z'}))};
testCases("시세 공개 숫자·시각·가격 정규화", [
  ['형식 변환은 수집 시각을 새로 만들지 않고 숫자·UTC·KST를 멱등 처리한다', ()=>{
   const input={collected_at_utc:'2026-11-30T16:00:00+09:00',collected_at_kst:'incorrect',rows:[{...row(),close:'100',sma20:'99',volume:'0'}]};const out=publicData(input);
   assert.equal(out.data_format_version,2);assert.equal(out.collected_at_utc,'2026-11-30T07:00:00.000Z');assert.equal(out.collected_at_kst,'2026-11-30 16:00:00 KST');assert.equal(out.rows[0].close,100);assert.equal(out.rows[0].volume,0);assert.deepEqual(publicData(out),out);
  }],
  ['가격 오류는 수집 성공으로 남기지 않으며 null을 0으로 만들지 않는다', ()=>{
   const out=publicData({rows:[{...row(),close:'bad',sma20:null}]});assert.equal(out.rows[0].status,'error');assert.equal(out.rows[0].close,null);assert.equal(out.rows[0].sma20,null);assert.deepEqual(publicData(out),out);
  }],
]);

test('서버·브라우저는 시간대 누락·잘못된 달력 날짜·미래 수집을 거부한다',()=>{
 for(const value of ['2026-11-30','2026-11-30T07:00:00','2026-02-30T07:00:00Z','2026-11-30T07:00:00+14:30']){assert.equal(marketUtc(value),null);assert.ok(Number.isNaN(safety.verifiedMarketTime(value)));}
 assert.equal(safety.collectionHealth({collected_at_utc:'2026-11-30T08:00:00Z'},now).invalid,true);
});

testCases("진행 중 일봉과 수집 결과의 기준일 검증", [
  ['진행 중인 당일 봉은 직전 마감 봉보다 최신이라는 이유로 current가 되지 않는다', ()=>{
   const current=row();assert.equal(safety.priceHealth(current,now),'current');assert.equal(safety.priceHealth({...current,bar_time_utc:'2026-11-30T14:30:00Z'},Date.parse('2026-11-30T15:00:00Z')),'unknown');
   assert.equal(safety.priceHealth({...current,bar_time_utc:'2026-11-30T14:30:00Z'},Date.parse('2026-11-30T22:00:00Z')),'current');
  }],
  ['게시 점검은 숫자 형식·미래시각·일봉 기준일 불일치를 각각 찾는다', ()=>{
   const base={data:{collected_at_utc:'2026-11-30T07:00:00Z',rows:indexRows(),asia:fridayAsia}};assert.equal(auditMarketSnapshot(base,now).passed,true);
   const bad=structuredClone(base);bad.data.rows[0].sma20='bad';assert.equal(auditMarketSnapshot(bad,now).format.invalid_numbers,1);assert.equal(auditMarketSnapshot(bad,now).passed,false);
   const future=structuredClone(base);future.data.rows[0].quote_time_utc='2026-11-30T08:00:00Z';assert.equal(auditMarketSnapshot(future,now).format.future_times,1);
   const mismatch=structuredClone(base);mismatch.data.rows[0].history[0].time-=86400;assert.equal(auditMarketSnapshot(mismatch,now).bar_history_mismatches,1);
   const diverged=structuredClone(base);diverged.data.rows[0].close+=1;
   const audit=auditMarketSnapshot(diverged,now);assert.equal(audit.passed,false);assert.equal(audit.bar_history_mismatches,1);
   assert.equal(audit.indices[0].close_matches_history,false);
   const incomplete=structuredClone(base),removed=incomplete.data.rows.pop();
   const partial=auditMarketSnapshot(incomplete,now);assert.equal(partial.passed,false);assert.deepEqual(partial.us.missing_indices,[removed.symbol]);
   delete base.data.asia;const missingAsia=auditMarketSnapshot(base,now);assert.equal(missingAsia.passed,false);assert.equal(missingAsia.asia.collection_state,'missing');
  }],
]);

testCases("시장별 최신성·대상 누락 점검", [
  ['아시아 수집 지연도 전체 점검 통과로 처리하지 않는다', ()=>{
   const snapshot={data:{collected_at_utc:'2026-11-30T07:00:00Z',rows:[row()],asia:{collected_at_utc:'2026-11-27T08:30:00Z',rows:[]}}};
   const r=auditMarketSnapshot(snapshot,Date.parse('2026-11-30T10:00:00Z'));assert.equal(r.asia.collection_state,'late');assert.equal(r.passed,false);
  }],
  ['Fresh Asia timestamps cannot conceal a missing, failed or stale configured index', async()=>{
   const config=JSON.parse(await readFile(new URL('../config/asia.json',import.meta.url),'utf8'));
   const at=Date.parse('2026-11-30T10:00:00Z');
   const snapshot={data:{collected_at_utc:'2026-11-30T07:00:00Z',rows:indexRows(),asia:{collected_at_utc:'2026-11-30T08:31:00Z',rows:config.instruments.map(item=>({...item,status:'ok',close:100,bar_time_utc:'2026-11-30T00:00:00Z',quote_time_utc:'2026-11-30T08:00:00Z',history:[]}))}}};
   assert.equal(auditMarketSnapshot(snapshot,at).passed,true);
   const failed=structuredClone(snapshot);failed.data.asia.rows[0].status='error';assert.equal(auditMarketSnapshot(failed,at).passed,false);
   const missing=structuredClone(snapshot);missing.data.asia.rows.pop();const missingReport=auditMarketSnapshot(missing,at);assert.equal(missingReport.passed,false);assert.deepEqual(missingReport.asia.missing_symbols,[config.instruments.at(-1).symbol]);
   const empty=structuredClone(snapshot);empty.data.asia.rows=[];assert.equal(auditMarketSnapshot(empty,at).passed,false);
   const stale=structuredClone(snapshot);stale.data.asia.rows[0].bar_time_utc='2026-11-20T00:00:00Z';assert.equal(auditMarketSnapshot(stale,at).passed,false);
   const badPrice=structuredClone(snapshot);delete badPrice.data.asia.rows[0].close;assert.equal(auditMarketSnapshot(badPrice,at).passed,false);
   const extra=structuredClone(snapshot);extra.data.asia.rows[0].symbol='UNEXPECTED';assert.equal(auditMarketSnapshot(extra,at).passed,false);
  }],
  ['A current US timestamp cannot make an empty report or an absent quote pass', ()=>{
   const data={collected_at_utc:'2026-11-30T07:00:00Z',rows:[]};assert.equal(auditMarketSnapshot({data},now).passed,false);
   const quote=row();delete quote.close;const report=auditMarketSnapshot({data:{...data,rows:[quote]}},now);assert.equal(report.passed,false);assert.equal(report.us.freshness.error,1);assert.equal(report.indices[0].freshness,'error');
  }],
]);
