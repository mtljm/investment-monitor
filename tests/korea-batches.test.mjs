import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {selectKoreaScanItems} from '../scripts/korea-screen.mjs';import {applyKoreaCollection} from '../scripts/korea-update.mjs';import {publicKoreaUpdate} from '../scripts/korea-public.mjs';import {mergeMarketSnapshots} from '../scripts/build-market-site.mjs';import {scheduledMarket,publishMarket} from '../scripts/pages-mode.mjs';
const config=JSON.parse(await readFile(new URL('../config/korea-screen.json',import.meta.url),'utf8'));
const stock={symbol:'000001',name:'가상보통',market:'KOSPI',unit:'KRW',status:'ok',liquidity_rank:1,liquidity_estimate_krw:10000,reading:{missing:true,state:'분석 보류',reason:'테스트 이력 부족'},recent:[]};
const previous={version:1,status:'ok',day:'2026-12-02',collected_at_utc:'2026-12-02T08:30:00Z',universe_at_utc:'2020-01-01T00:00:00Z',config,listed_eligible:1000,scanned:1,request_errors:0,rows:[stock]};
const incoming={...previous,day:'2026-12-03',collected_at_utc:'2026-12-03T08:30:00Z'};

testCases("한국 일일 갱신·주간 재선정과 배포 연결", [
  ['Daily selection never expands the universe, even when the previous list is years old', ()=>{
   const list=[stock,{...stock,symbol:'000002'}];const daily=selectKoreaScanItems(list,previous,'daily');assert.equal(daily.rebuild,false);assert.deepEqual(daily.items,[stock]);assert.throws(()=>selectKoreaScanItems(list,undefined,'daily'));
   const weekly=selectKoreaScanItems(list,previous,'rebalance');assert.equal(weekly.rebuild,true);assert.equal(weekly.items.length,2);assert.equal(selectKoreaScanItems(list,undefined,'rebalance').items.length,2);assert.throws(()=>selectKoreaScanItems(list,previous,'bad'));assert.throws(()=>selectKoreaScanItems(list,previous,'daily',{...config,universe:{...config.universe,limit:400}}));
  }],
  ['Weekly cron and manual routing do not select US or Asia collection', ()=>{
   assert.equal(scheduledMarket('30 1 * * 6'),'korea-rebalance');assert.equal(publishMarket('workflow_dispatch',[],'korea-rebalance'),'korea-rebalance');
   const published={data:{collected_at_utc:'2026-12-02T22:37:00Z',rows:[{symbol:'TEST'}],asia:{rows:[]},korea_screen:previous},history:{days:[]}};
   const merged=mergeMarketSnapshots('korea-rebalance',published);assert.deepEqual(merged,published);assert.notEqual(merged.data,published.data);assert.equal(merged.history,published.history);
  }],
  ['Workflow isolates Korean failure and carries the actual step outcome into publishing', async()=>{
   const yaml=await readFile(new URL('../.github/workflows/publish-market.yml',import.meta.url),'utf8');assert.match(yaml,/id: korea/);assert.match(yaml,/continue-on-error: true/);assert.match(yaml,/KOREA_COLLECTION_OUTCOME: \$\{\{ steps.korea.outcome \}\}/);assert.match(yaml,/KOREA_SCAN_MODE:.*korea-rebalance.*rebalance.*daily/);
  }],
]);

testCases("한국 수집 실패·지연 시 기존 자료와 아시아 게시 보존", [
  ['Failed weekly refresh preserves original rows and timestamps; daily success retains weekly warning', ()=>{
   const now=new Date('2026-12-03T09:00:00Z');const failed=applyKoreaCollection(previous,undefined,undefined,'failure','rebalance',now);assert.equal(failed.screen,previous);assert.equal(failed.screen.universe_at_utc,previous.universe_at_utc);assert.equal(failed.update.rebalance.status,'error');
   const daily=applyKoreaCollection(previous,failed.update,incoming,'success','daily',now);assert.equal(daily.failed,false);assert.equal(daily.update.daily.status,'ok');assert.equal(daily.update.rebalance.status,'error');assert.equal(failed.update.daily,undefined);
  }],
  ['Korean collection failure does not undo a successful Asia update or modify US history', ()=>{
   const oldAsia={rows:[{symbol:'^KS11',status:'ok',close:100}],collected_at_utc:'2026-12-02T08:30:00Z'};
   const published={data:{collected_at_utc:'2026-12-02T22:37:00Z',rows:[{symbol:'TEST'}],asia:oldAsia,korea_screen:previous},history:{days:[]}};
   const asia={...oldAsia,collected_at_utc:'2026-12-03T08:30:00Z',rows:[{symbol:'^KS11',status:'ok',close:110}]};const merged=mergeMarketSnapshots('asia',published,{asia});const failed=applyKoreaCollection(previous,undefined,null,'failure','daily');
   merged.data.korea_screen=failed.screen;merged.data.korea_screen_update=failed.update;assert.equal(merged.data.asia,asia);assert.equal(merged.data.korea_screen,previous);assert.equal(merged.data.rows,published.data.rows);assert.equal(merged.history,published.history);assert.equal(merged.data.korea_screen_update.daily.status,'error');
  }],
  ['Invalid, missing and backward results fall back; successful rebalance clears daily failure', ()=>{
   for(const input of [undefined,{...incoming,rows:[]},{...incoming,day:'2026-12-01'},{...incoming,collected_at_utc:'2020-01-01T00:00:00Z'}]){const out=applyKoreaCollection(previous,undefined,input,'success','daily');assert.equal(out.failed,true);assert.equal(out.screen,previous);}
   const empty=applyKoreaCollection(undefined,undefined,undefined,'failure','daily');assert.equal(empty.screen,undefined);assert.equal(empty.update.daily.status,'error');
   const recovered=applyKoreaCollection(previous,{daily:{status:'error'}},incoming,'success','rebalance');assert.equal(recovered.update.daily.status,'ok');assert.equal(recovered.update.rebalance.status,'ok');
   const safe=publicKoreaUpdate({daily:{...recovered.update.daily,unrelated:'drop'},unrelated:'drop'});assert.deepEqual(Object.keys(safe),['daily']);assert.equal(safe.daily.unrelated,undefined);
  }],
]);
