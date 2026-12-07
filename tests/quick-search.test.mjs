import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../templates/quick-search.js',import.meta.url),'utf8');
const {searchMarketRows}=runInNewContext(source+';({searchMarketRows})');

test('통합 검색은 정확한 티커를 우선하고, 시장과 검색어를 함께 적용한다',()=>{
 const rows=[
  {row:{symbol:'NVDA',name:'NVIDIA'},market:'US'},
  {row:{symbol:'NVDA2',name:'NVIDIA ETF'},market:'US'},
  {row:{symbol:'005930',name:'삼성전자'},market:'KR'},
  {row:{symbol:'009999',name:'삼성전자 테스트'},market:'KR'},
  {row:{symbol:'^KS11',name:'KOSPI'},market:'ASIA'},
 ];
 const symbols=(query,market,limit)=>Array.from(searchMarketRows(rows,query,market,limit),hit=>hit.row.symbol);
 assert.deepEqual(symbols('ｎｖｄａ'),['NVDA','NVDA2']);
 assert.deepEqual(symbols('nvidia etf','US'),['NVDA2']);
 assert.deepEqual(symbols('삼성전자','KR',1),['005930']);
 assert.deepEqual(symbols('005930 삼성전자'),['005930']);
 assert.deepEqual(symbols('KOSPI','US'),[]);
 assert.deepEqual(symbols('  '),[]);
});
