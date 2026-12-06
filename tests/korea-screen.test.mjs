import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
import {validateKoreaConfig,closedKoreaDay,parseKoreaBars,eligibleKoreaStock,liquidityEstimate,analyzeKorea} from '../scripts/korea-screen.mjs';import {publicKoreaScreen} from '../scripts/korea-public.mjs';import {publicData} from '../scripts/prepare-pages.mjs';import {mergeMarketSnapshots} from '../scripts/build-market-site.mjs';import {changedMarket} from '../scripts/pages-mode.mjs';
const config=JSON.parse(await readFile(new URL('../config/korea-screen.json',import.meta.url),'utf8'));
const days=[];for(let i=0;days.length<300;i++){const d=new Date(Date.UTC(2025,0,1+i));if(![0,6].includes(d.getUTCDay()))days.push(d.toISOString().slice(0,10));}
const series=rate=>days.map((day,i)=>({day,time:Date.parse(day+'T06:30:00Z')/1000,open:100+i*rate,high:102+i*rate,low:99+i*rate,close:101+i*rate,volume:i===299?1200:1000}));

testCases("한국 종목 수집 설정·마감·유동성 대상", [
  ['Config is editable but rejects ambiguous periods and drops unrelated fields', ()=>{
   const c=validateKoreaConfig({...config,private_field:'sample'});assert.ok(!('private_field' in c));assert.equal(c.universe.limit,300);
   for(const change of [c=>c.rules.slow=20,c=>c.rules.volume_multiple=0,c=>c.universe.limit=10000,c=>c.rules.relative_min_pct=NaN]){const c=structuredClone(config);change(c);assert.throws(()=>validateKoreaConfig(c));}
   assert.equal(changedMarket(['config/korea-screen.json']),'asia');assert.equal(changedMarket(['scripts/korea-screen.mjs']),'asia');
  }],
  ['Korean day cutoff excludes intraday quotes; parser rejects duplicates and invalid OHLC', ()=>{
   assert.equal(closedKoreaDay(new Date('2026-12-03T06:30:00Z')),'2026-12-02');assert.equal(closedKoreaDay(new Date('2026-12-03T08:00:00Z')),'2026-12-03');
   const a='<item data="20261202|100|110|90|105|2000" />',b='<item data="20261203|100|110|90|105|9000" />';assert.equal(parseKoreaBars(a+b,'2026-12-02').length,1);assert.throws(()=>parseKoreaBars(a+a,'2026-12-02'));assert.throws(()=>parseKoreaBars('<item data="20261202|100|99|90|105|2000" />','2026-12-02'));assert.deepEqual(parseKoreaBars('<item data="20261202|0|0|0|105|0" />','2026-12-02'),[]);
  }],
  ['Liquidity uses completed history and excludes preferred names, SPACs and halted issues', ()=>{
   const row={stockEndType:'stock',stockExchangeType:{name:'KOSPI'},itemCode:'005930',stockName:'가상보통',tradeStopType:{name:'TRADING'},tradableStatus:'tradable'};assert.ok(eligibleKoreaStock(row,'KOSPI'));for(const stockName of ['가상우','가상우B','가상스팩'])assert.ok(!eligibleKoreaStock({...row,stockName},'KOSPI'));assert.ok(!eligibleKoreaStock({...row,tradableStatus:'halted'},'KOSPI'));
   const b=series(1),day=b.at(-1).day;assert.equal(liquidityEstimate(b,20,day),b.slice(-20).reduce((s,b)=>s+b.close*b.volume,0)/20);assert.equal(liquidityEstimate(b.slice(0,-1),20,day),null);
  }],
]);

testCases("한국 종목 기준일·돌파·SMA20 회복·이탈 판정", [
  ['Config thresholds, matched benchmark dates, missing sessions and exit priority affect readings', ()=>{
   const b=series(1),bench=series(.1),day=b.at(-1).day;const breakout=structuredClone(b);breakout.at(-1).close+=10;breakout.at(-1).high+=10;
   const r=analyzeKorea(breakout,bench,config.rules,day);assert.equal(r.missing,false);assert.equal(r.volumeRatio,1.2);assert.ok(r.checks.every(Boolean));assert.ok(!analyzeKorea(breakout,bench,{...config.rules,volume_multiple:1.5},day).checks[3]);
   assert.equal(analyzeKorea(b.slice(0,-1),bench,config.rules,day).missing,true);const gap=b.filter((_,i)=>i!==290);assert.equal(analyzeKorea(gap,bench,config.rules,day).missing,true);const falling=structuredClone(b);falling.at(-1).close=20;falling.at(-1).low=19;assert.equal(analyzeKorea(falling,bench,config.rules,day).state,'이탈 점검');
  }],
  ['SMA20 cross requires a new crossing, includes prior equality, excludes current equality and future bars', ()=>{
   const b=series(0),bench=series(0),day=b.at(-1).day;
   b.at(-2).close=100;b.at(-1).close=102;const crossed=analyzeKorea(b,bench,config.rules,day);assert.equal(crossed.sma20Cross,true);
   b.push({...b.at(-1),day:'2026-03-01',close:90});assert.equal(analyzeKorea(b,bench,config.rules,day).sma20Cross,true);b.pop();
   b.at(-2).close=101;assert.equal(analyzeKorea(b,bench,config.rules,day).sma20Cross,true);
   b.at(-1).close=101;assert.equal(analyzeKorea(b,bench,config.rules,day).sma20Cross,false);
   b.at(-2).close=102;b.at(-1).close=103;assert.equal(analyzeKorea(b,bench,config.rules,day).sma20Cross,false);
   assert.equal(crossed.checks.length,5);
  }],
  ['Korean state does not require the former close > medium > slow alignment', ()=>{
   const b=series(0).map((v,i)=>{const close=i>=220?100+i-220:i>=100?300:100;return {...v,close,open:close,high:close+1,low:close-1};});b.at(-1).close+=10;b.at(-1).high+=10;const reading=analyzeKorea(b,series(0),config.rules,b.at(-1).day);assert.equal(reading.missing,false);assert.equal(reading.checks[0],false);assert.equal(reading.checks[1],true);assert.equal(reading.state,'돌파 · 이격 주의');
  }],
  ['Korean breakout no longer requires the former SMA slope', ()=>{
   const b=series(0).map((v,i)=>{const close=i<290?200:150;return {...v,open:close,close,high:close+1,low:close-1};});b.at(-1).close=250;b.at(-1).high=251;const r=analyzeKorea(b,series(0),config.rules,b.at(-1).day);assert.equal(r.checks[1],false);assert.equal(r.state,'돌파 · 이격 주의');
  }],
]);

testCases("한국 공개 스냅샷과 독립적인 갱신 시각", [
  ['Korean public snapshot is bounded, preserves leading zeros and stays isolated from US updates', ()=>{
   const b=series(1),reading=analyzeKorea(b,series(.1),config.rules,b.at(-1).day);const screen={version:1,status:'ok',collected_at_utc:'2026-12-03T08:30:00Z',universe_at_utc:'2026-12-03T08:30:00Z',day:b.at(-1).day,config,listed_eligible:2000,scanned:2000,request_errors:0,rows:[{symbol:'005930',name:'가상보통',unit:'KRW',market:'KOSPI',liquidity_rank:1,liquidity_estimate_krw:10000000,reading,recent:[],unrelated:'drop'}]};
   const clean=publicKoreaScreen(screen);assert.equal(clean.rows[0].symbol,'005930');assert.equal(clean.rows[0].reading.baseStable,reading.baseStable);assert.equal(clean.rows[0].reading.sma20Recovery,reading.sma20Recovery);assert.equal(clean.rows[0].reading.stage,reading.stage);assert.equal(changedMarket(['scripts/base-observation.mjs']),'asia');assert.ok(!('unrelated' in clean.rows[0]));assert.throws(()=>publicKoreaScreen({...screen,rows:[...screen.rows,...screen.rows]}));assert.deepEqual(publicData({rows:[],korea_screen:screen}).korea_screen,clean);
   const published={data:{rows:[],korea_screen:clean},history:{version:1,days:[]}};const us={rows:[{symbol:'TEST',group:'대형주',status:'ok',close:100}],collected_at_utc:'2026-12-03T00:00:00Z'};assert.equal(mergeMarketSnapshots('us',published,{us}).data.korea_screen,clean);
  }],
  ['Korean UI freshness uses its own timestamp rather than US collection time', async()=>{
   const source=await readFile(new URL('../templates/korea-following.js',import.meta.url),'utf8');const ready=vm.runInNewContext(source+';koreaScreenReady');const screen={status:'ok',rows:[{}],collected_at_utc:'2026-12-03T08:30:00Z'};assert.ok(ready(screen,Date.parse('2026-12-03T09:00:00Z')));assert.ok(!ready(screen,Date.parse('2026-12-08T09:00:00Z')));assert.ok(!ready(screen,Date.parse('2026-12-03T00:00:00Z')));
  }],
]);
