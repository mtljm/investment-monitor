import {testCases} from './helpers/test-cases.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {mergeMarketSnapshots} from '../scripts/build-market-site.mjs';
const oldAsia={collected_at_utc:'2026-11-17T08:30:00Z',rows:[{symbol:'^KS11',group:'지수',market_region:'ASIA',market:'한국',status:'ok',close:100}]};
const published={data:{collected_at_utc:'2026-11-16T22:15:00Z',rows:[{symbol:'A',group:'대형주',snapshot_rank:1,status:'ok',close:10}],briefing:{tracked:1},asia:oldAsia},history:{version:1,days:[]}};
const us={collected_at_utc:'2026-11-17T22:15:00Z',rows:[{symbol:'A',group:'대형주',snapshot_rank:1,status:'ok',close:12,bar_time_utc:'2026-11-17T14:30:00Z'}]};const asia={...oldAsia,collected_at_utc:'2026-11-18T08:30:00Z',rows:[{...oldAsia.rows[0],close:110}]};

testCases("시장별·화면 전용 배포의 기존 스냅샷 보존", [
  ['Asia-only preserves every US field and comparison history', ()=>{const out=mergeMarketSnapshots('asia',published,{asia});assert.deepEqual({...out.data,asia:oldAsia},published.data);assert.deepEqual(out.history,published.history);assert.equal(out.data.asia,asia);assert.equal(published.data.asia,oldAsia);}],
  ['US-only preserves the Asia snapshot without reading a local Asia report', ()=>{const out=mergeMarketSnapshots('us',published,{us,asia});assert.deepEqual(out.data.asia,oldAsia);assert.equal(out.data.rows[0].close,12);assert.equal(out.history.days.length,1);}],
  ['Both update only when requested, and render-only preserves both snapshots', ()=>{assert.equal(mergeMarketSnapshots('all',published,{us,asia}).data.asia,asia);assert.equal(mergeMarketSnapshots('reuse',published),published);}],
  ['Consecutive US then Asia publishes preserve the just-updated US snapshot', ()=>{const first=mergeMarketSnapshots('us',published,{us});const second=mergeMarketSnapshots('asia',first,{asia});assert.deepEqual(second.data.rows,first.data.rows);assert.equal(second.data.collected_at_utc,us.collected_at_utc);assert.deepEqual(second.history,first.history);assert.equal(second.data.asia.collected_at_utc,asia.collected_at_utc);}],
]);

test('Stale or missing selected-market reports stop publishing',()=>{assert.throws(()=>mergeMarketSnapshots('asia',published));assert.throws(()=>mergeMarketSnapshots('us',published,{us:{...us,collected_at_utc:'2020-01-01'}}));assert.throws(()=>mergeMarketSnapshots('all',published,{us}));assert.throws(()=>mergeMarketSnapshots('bad',published));});
