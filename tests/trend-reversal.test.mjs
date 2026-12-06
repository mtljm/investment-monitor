import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';import {indicatorHistory} from '../scripts/chart-series.mjs';import {publicData} from '../scripts/prepare-pages.mjs';
const source=(await readFile(new URL('../templates/trend-reversal.js',import.meta.url),'utf8')).split('// REVERSAL_MODEL_START')[1].split('// REVERSAL_MODEL_END')[0];
const model=vm.runInNewContext(source+';({reversalAttempt,calculateReversal,reversalBars,completedReversalWeeks})');
const dates=[];for(let d=new Date('2026-07-06T14:30:00Z');dates.length<70;d.setUTCDate(d.getUTCDate()+1))if(d.getUTCDay()>0&&d.getUTCDay()<6)dates.push(d.getTime()/1000);
function bars(){return dates.map((time,i)=>({time,close:100,low:99,high:101,volume:100,sma20:100,sma50:100,sma200:100}));}
function attempt(day=4){const b=bars().slice(0,30);b[20]={...b[20],close:89,low:88};for(let i=21;i<b.length;i++)b[i]={...b[i],close:90+(i-21)*.2,low:89+(i-21)*.2,volume:100};const at=20+day;b[at]={...b[at],close:95,low:90,volume:200};for(let i=at+1;i<b.length;i++)b[i]={...b[i],close:95+(i-at)*.1,low:91,volume:100};return b;}
const row=(symbol,history,extra={})=>({symbol,status:'ok',history,...extra});

testCases("FTD 상승률·거래량·저점 유지 조건과 실패", [
  ['3일째 강한 반등은 조기 후보로만 표시하며 4일째 이후와 구분한다', ()=>{const b=attempt(3),r=model.reversalAttempt(b,b);assert.ok(r.early);assert.equal(r.ftd,null);const c=attempt(4),later=model.reversalAttempt(c,c);assert.ok(later.ftd);assert.equal(later.ftd.heldDays,5);}],
  ['거래량이 같거나 없으면 강한 상승만으로 확인하지 않는다', ()=>{const b=attempt(4);const proxy=b.map(p=>({...p,volume:100}));assert.equal(model.reversalAttempt(b,proxy).ftd,null);assert.equal(model.reversalAttempt(b,[]).ftd,null);}],
  ['상승 후보 후 3거래일을 기다리고 저점 이탈 시 후보를 취소한다', ()=>{const b=attempt(4);assert.equal(model.reversalAttempt(b.slice(0,26),b).ftd.heldDays,1);b[26]={...b[26],close:89,low:89};const r=model.reversalAttempt(b,b);assert.equal(r.ftd,null);assert.match(r.failed.reason,/상승일 저점/);b[27]={...b[27],close:85,low:84};assert.match(model.reversalAttempt(b,b).failed.reason,/기준 저점/);}],
  ['FTD 후보 상승률은 1% 이상이며 1% 미만은 제외한다', ()=>{for(const [pct,expected] of [[1,true],[1.2,true],[0.99,false]]){const b=attempt(4).slice(0,25);b[24]={...b[24],close:b[23].close*(1+pct/100)};const result=model.reversalAttempt(b,b);assert.equal(!!result.ftd,expected);}}],
]);

testCases("상승 확인표의 완료 봉과 공개 일봉 이력", [
  ['진행 중 일봉은 배제하며 동일 날짜 중복을 한 봉으로 처리한다', ()=>{const b=bars(),asOf=new Date(b.at(-2).time*1000).toISOString().slice(0,10);const closed=model.reversalBars(row('X',[...b,b.at(-2)]),asOf);assert.equal(closed.length,b.length-1);assert.equal(closed.at(-1).close,100);}],
  ['목요일 진행 주봉과 금요일 마감 전 주봉은 제외한다', ()=>{const b=bars();const out=model.completedReversalWeeks(b,'2026-10-08','2026-10-08');assert.ok(out.every(w=>w.day<'2026-10-08'));assert.ok(!model.completedReversalWeeks(b,'2026-10-08','2026-10-09').some(w=>w.day==='2026-10-09'));assert.ok(model.completedReversalWeeks(b,'2026-10-09','2026-10-09').some(w=>w.day==='2026-10-09'));}],
  ['수집 후 공개 데이터에 저가·고가·거래량 이력이 보존된다', ()=>{const h=indicatorHistory(bars());const result=publicData({rows:[row('SPY',h,{group:'지수 ETF'})]});assert.equal(result.rows[0].history.at(-1).low,99);assert.equal(result.rows[0].history.at(-1).volume,100);assert.equal(result.rows[0].history.at(-1).high,101);}],
]);

testCases("상승 전환의 근거 누적과 부족 데이터", [
  ['누락된 저가·거래량을 상승 근거로 만들지 않고 직접 추가 종목을 표본에서 뺀다', ()=>{const b=bars(),asOf=new Date(b.at(-1).time*1000).toISOString().slice(0,10);const rows=[row('^GSPC',b),row('^NDX',b),row('SPY',b.map(p=>({...p,volume:null}))),row('QQQ',b),row('^VIX',b.map(p=>({...p,close:20}))),...Array.from({length:14},(_,i)=>row('S'+i,b,{group:'대형주',snapshot_rank:i+1})),row('BRK-B',b,{group:'대형주',watchlist_pinned:true})];const r=model.calculateReversal(rows,asOf,'2026-10-10');assert.equal(r.indices[0].checks.find(c=>c.name==='대형주 확산').pass,null);assert.equal(r.indices[0].checks.find(c=>c.name==='거래량 동반 상승 유지').pass,null);rows[0].history=b.map(p=>({...p,low:undefined}));assert.equal(model.calculateReversal(rows,asOf,'2026-10-10').indices[0].missing,true);}],
  ['여러 날 유지된 상승 근거와 완료 주봉이 함께 맞을 때만 누적 상태가 된다', ()=>{const b=bars();b[46]={...b[46],close:88,low:87};for(let i=47;i<50;i++)b[i]={...b[i],close:89+i-47,low:88+i-47};b[50]={...b[50],close:95,low:94,volume:200};for(let i=51;i<b.length;i++)b[i]={...b[i],close:96+i-50,low:95+i-50};const h=indicatorHistory(b),vix=bars().map((p,i)=>({...p,close:i<64?30:25-(i-64)}));const rows=[row('^GSPC',h),row('^NDX',h),row('SPY',h),row('QQQ',h),row('^VIX',vix),...Array.from({length:20},(_,i)=>row('S'+i,h,{group:'대형주',snapshot_rank:i+1}))];const asOf=new Date(h.at(-1).time*1000).toISOString().slice(0,10);const result=model.calculateReversal(rows,asOf,'2026-10-10');assert.equal(result.indices[0].passed,6);assert.equal(result.indices[0].label,'상승 근거 누적');}],
]);
