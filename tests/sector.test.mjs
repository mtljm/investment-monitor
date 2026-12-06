import {testCases} from './helpers/test-cases.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {selectInstruments} from '../scripts/monitor.mjs';
const config=JSON.parse(await readFile(new URL('../config/monitor.json',import.meta.url),'utf8'));

testCases("수집 범위별 섹터·BTC 구성과 초과 차단", [
  ['대형주 범위와 별개로 섹터 11개를 수집한다', ()=>{
    for(const n of [20,50,100,200]){
      const rows=selectInstruments(config,n);
      assert.equal(rows.filter(r=>r.group==='섹터 ETF').length,11);
      assert.equal(rows.length,n+23+rows.filter(r=>r.watchlist_pinned).length);
      assert.equal(new Set(rows.map(r=>r.symbol)).size,rows.length);
    }
  }],
  ['섹터 초과와 잘못된 그룹은 거부한다', ()=>{
    const extra={group:'섹터 ETF',symbol:'TEST',name:'test',unit:'USD'};
    assert.throws(()=>selectInstruments({...config,instruments:[...config.instruments,extra]},20));
    assert.throws(()=>selectInstruments({...config,instruments:config.instruments.map((r,i)=>i? r:{...r,group:'unknown'})},20));
  }],
  ['BTC is included exactly once in every stock range and the macro cap stays enforced', ()=>{
   for(const limit of [20,50,100,200]){
    const rows=selectInstruments(config,limit);
    assert.equal(rows.filter(r=>r.symbol==='BTC-USD').length,1);
    assert.equal(rows.filter(r=>r.group==='시장지표').length,4);
    assert.equal(rows.find(r=>r.symbol==='BTC-USD').unit,'USD');
   }
   const extra={group:'시장지표',symbol:'EXTRA',name:'extra',unit:'USD'};
   assert.throws(()=>selectInstruments({...config,instruments:[...config.instruments,extra]},20));
  }],
]);
