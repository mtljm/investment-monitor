import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';import {selectInstruments} from '../scripts/monitor.mjs';import {publicData} from '../scripts/prepare-pages.mjs';
const config=JSON.parse(await readFile(new URL('../config/monitor.json',import.meta.url),'utf8'));

testCases("버크셔·직접 추가 종목 수집과 상위 20개 표시 범위", [
  ['버크셔 B는 모든 대형주 선택 범위에 순위 변경 없이 한 번 포함된다', ()=>{for(const n of [20,50,100,200]){const rows=selectInstruments(config,n);const brk=rows.filter(r=>r.symbol==='BRK-B');assert.equal(brk.length,1);assert.equal(brk[0].watchlist_pinned,true);assert.equal(brk[0].snapshot_rank,undefined);assert.equal(rows.filter(r=>r.group==='대형주'&&!r.watchlist_pinned).length,n);assert.equal(publicData({rows}).rows.find(r=>r.symbol==='BRK-B').watchlist_pinned,true);}}],
  ['순위 목록에 들어온 직접 추가 종목은 중복 수집하지 않는다', ()=>{const base=structuredClone(config);const row=base.instruments.find(r=>r.group==='대형주'&&r.snapshot_rank===20);row.symbol='BRK-B';const rows=selectInstruments(base,20);assert.equal(rows.filter(r=>r.symbol==='BRK-B').length,1);assert.equal(rows.find(r=>r.symbol==='BRK-B').snapshot_rank,20);assert.equal(rows.find(r=>r.symbol==='BRK-B').watchlist_pinned,undefined);}],
  ['직접 추가 종목의 중복과 잘못된 그룹을 차단한다', ()=>{for(const extras of [[...config.watchlist_additions,...config.watchlist_additions],[{...config.watchlist_additions[0],group:'지수'}]])assert.throws(()=>selectInstruments({...config,watchlist_additions:extras},20));}],
  ['종목 목록과 검색은 순위 상위 20개 주식으로 제한한다', async()=>{
   const js=await readFile(new URL('../templates/dashboard.js',import.meta.url),'utf8');
   const fn=js.slice(js.indexOf('function visibleRows(){'),js.indexOf('function renderTable(){'));
   const stocks=Array.from({length:21},(_,i)=>({symbol:'S'+(i+1),name:'Stock '+(i+1),group:'대형주',snapshot_rank:i+1}));
   const rows=[...stocks,{symbol:'SPY',name:'SPY',group:'지수 ETF',snapshot_rank:1},
    {symbol:'BRK-B',name:'Berkshire',group:'대형주',watchlist_pinned:true}];
   const search={value:''};
   const visible=vm.runInNewContext(fn+';visibleRows',{$:id=>id==='search'?search:{value:'all'},data:{rows},sortKey:'snapshot_rank',ascending:true});
   assert.deepEqual(Array.from(visible(),r=>r.symbol),stocks.slice(0,20).map(r=>r.symbol));
   for(const symbol of ['SPY','BRK-B','S21']){
    search.value=symbol;
    assert.equal(visible().length,0);
   }
   search.value='Stock 20';
   assert.equal(visible()[0].symbol,'S20');
  }],
]);
