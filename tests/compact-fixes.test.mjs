import {testCases} from './helpers/test-cases.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {changedMarket} from '../scripts/pages-mode.mjs';
import {assertCompleteAsia} from '../scripts/collect-asia.mjs';
import {mergeMarketSnapshots} from '../scripts/build-market-site.mjs';

const safety=await readFile(new URL('../templates/dashboard-safety.js',import.meta.url),'utf8');
const health=vm.runInNewContext(safety+';asiaCollectionHealth');

testCases("배포 대상 선택과 불완전한 아시아 수집 차단", [
  ['변경 파일을 미국·아시아·공통 수집으로 구분한다', ()=>{
   for(const p of ['config/asia.json','scripts/collect-asia.mjs'])assert.equal(changedMarket([p]),'asia');
   for(const p of ['config/monitor.json','scripts/dashboard-context.mjs'])assert.equal(changedMarket([p]),'us');
   for(const p of ['scripts/monitor.mjs','scripts/high52.mjs','scripts/data-normalization.mjs','scripts/chart-series.mjs','scripts/fetch-market.mjs','scripts/technical-indicators.mjs'])assert.equal(changedMarket([p]),'all');
   assert.equal(changedMarket(['config/asia.json','config/monitor.json']),'all');
   for(const path of ['templates/dashboard.js','tests/asia.test.mjs','scripts/render-dashboard.mjs','scripts/prepare-pages.mjs'])assert.equal(changedMarket([path]),'reuse');
  }],
  ['아시아 일부·전체 실패와 유효 가격 누락은 게시 전에 차단한다', ()=>{
   const valid={collected_at_utc:'2026-11-18T08:30:00Z',rows:[{symbol:'A',status:'ok',close:10}]};
   assert.doesNotThrow(()=>assertCompleteAsia(valid));
   const published={data:{collected_at_utc:'2026-11-17T22:15:00Z',rows:[],asia:{...valid,collected_at_utc:'2026-11-17T08:30:00Z'}},history:{version:1,days:[]}};
   for(const rows of [[],[{symbol:'A',status:'error'}],[valid.rows[0],{symbol:'B',status:'error'}],[{symbol:'A',status:'ok',close:null}]]){
    assert.throws(()=>assertCompleteAsia({...valid,rows}));
    assert.throws(()=>mergeMarketSnapshots('asia',published,{asia:{...valid,rows}}));
   }
   assert.equal(published.data.asia.collected_at_utc,'2026-11-17T08:30:00Z');
  }],
]);

testCases("대시보드 갱신 경고·브리핑·관찰 탭", [
  ['아시아 평일 17:30 예정·18:30 지연 경고와 주말·복구를 판단한다', ()=>{
   const old={collected_at_utc:'2026-11-17T08:31:00Z'};
   assert.equal(health(old,Date.parse('2026-11-18T08:29:00Z')).late,false);
   assert.equal(health(old,Date.parse('2026-11-18T08:30:00Z')).pending,true);
   assert.equal(health(old,Date.parse('2026-11-18T09:30:00Z')).late,true);
   assert.equal(health({collected_at_utc:'2026-11-18T08:31:00Z'},Date.parse('2026-11-18T09:30:00Z')).late,false);
   assert.equal(health({collected_at_utc:'2026-11-20T08:31:00Z'},Date.parse('2026-11-22T12:00:00Z')).late,false);
   assert.equal(health(old,Date.parse('2026-11-23T09:30:00Z')).late,true);
   assert.equal(health({collected_at_utc:'bad'},Date.parse('2026-11-18T09:30:00Z')).invalid,true);
   assert.equal(health({collected_at_utc:'2026-11-19T08:30:00Z'},Date.parse('2026-11-18T09:30:00Z')).invalid,true);
  }],
  ['주기적 갱신 검사에서 수집 상태를 갱신한다', async()=>{
   const js=await readFile(new URL('../templates/dashboard.js',import.meta.url),'utf8');
   const fn=js.slice(js.indexOf('function updateFreshness('),js.indexOf('function visibleRows(){'));
   let refreshed=0;const notice={};
   const ctx={followingDirectSymbol:null,setDataNotice(){},$:id=>['asia','readings','overview'].includes(id)?{hidden:true}:notice,data:{rows:[]},renderCollectionStatus:()=>refreshed++,collectionStats:()=>({stale:0,unknown:0,error:0,retained:0}),renderTemperature(){},collectionHealth:()=>({expectedDay:'2026-11-17'}),priceHealth(){},localTime:()=>''};
   vm.runInNewContext(fn+';updateFreshness();',ctx);assert.equal(refreshed,1);
  }],
  ['시장 브리핑은 온도와 지표 옆에 한 번 표시하고 지수 등락은 지수 카드에 맡긴다', async () => {
   const html = await readFile(new URL('../templates/dashboard.html', import.meta.url), 'utf8');
   const dashboard = await readFile(new URL('../templates/dashboard.js', import.meta.url), 'utf8');
   const section = html.slice(html.indexOf('<section id="market-conditions"'), html.indexOf('<details class="overview-section" id="overview-participation"'));
   for (const id of ['overview-briefing', 'market-temperature', 'macros']) {
    assert.ok(section.includes('id="' + id + '"'), id);
    assert.equal(html.split('id="' + id + '"').length, 2);
   }
   assert.ok(!html.includes('id="overview-pulse"'));
   assert.ok(!html.includes('id="technical-briefing"'));
   const nodes = {'overview-briefing': {}};
   const ctx = {
    $: id => nodes[id],
    data: {rows:[{changes:{baseline_day:'2026-11-27'}}],briefing:{rising:14,falling:6,tracked:20,compared:22,event_count:1,events:[{symbol:'NVDA',text:'상승 정렬 전환'}]}},
    num: String, esc: String, eventHtml: e => e.text
   };
   vm.runInNewContext(dashboard.slice(dashboard.indexOf('function renderBriefing()'), dashboard.indexOf('function detailChart(')) + ';renderBriefing();', ctx);
   const briefing = nodes['overview-briefing'].innerHTML;
   assert.match(briefing, /상승 14.*하락 6/);
   assert.match(briefing, /2026-11-27 대비/);
   assert.match(briefing, /NVDA · 상승 정렬 전환/);
   assert.doesNotMatch(briefing, /지수 방향|RSI 과열/);
  }],
  ['추세추종은 관찰 종목의 탭이며 목록과 CSV를 함께 전환한다', async () => {
   const html = await readFile(new URL('../templates/dashboard.html', import.meta.url), 'utf8');
   const js = await readFile(new URL('../templates/dashboard.js', import.meta.url), 'utf8');
   const watch = html.slice(html.indexOf('<section id="watchlist"'), html.indexOf('<div class="bottom-grid" id="data-status"'));
   assert.ok(watch.indexOf('id="watch-list"') < watch.indexOf('<section id="following"'));
   assert.match(watch, /aria-controls="following"/);
   assert.ok(watch.indexOf('id="watch-list"') < watch.indexOf('id="export-btn"'));
   assert.ok(watch.indexOf('id="export-btn"') < watch.indexOf('<section id="following"'));
   assert.doesNotMatch(html, /id="nav-technical"|id="nav-following"|id="analysis-rows"/);
   assert.match(html, /id="detail-stats"><\/div><details[^>]*id="detail-method"/);
   const nodes = {'watch-list': {}, following: {}};
   let freshness = 0;
   const tabs = ['watch-list','following'].map(mode => ({
    dataset:{watchMode:mode},
    setAttribute(name,value){this[name] = value;}
   }));
   const code = js.slice(js.indexOf('function selectWatchMode'), js.indexOf('const watchModeTabs'));
   const select = vm.runInNewContext(code + ';selectWatchMode', {
    $: id => nodes[id], watchModeTabs:tabs, updateFreshness:()=>freshness++
   });
   select('following');
   assert.equal(nodes['watch-list'].hidden,true);
   assert.equal(nodes.following.hidden,false);
   assert.equal(tabs[1]['aria-selected'],'true');
   assert.equal(freshness,1);
   select('watch-list');
   assert.equal(nodes.following.hidden,true);
   assert.equal(nodes['watch-list'].hidden,false);assert.equal(freshness,2);
  }],
]);
