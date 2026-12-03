import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFile} from 'node:fs/promises';
import {parseFinancialSeries,collectValuation,publicValuation} from '../scripts/valuation-data.mjs';import {buildReleaseNotes,publicReleaseNotes} from '../scripts/release-notes.mjs';import {publicData} from '../scripts/prepare-pages.mjs';import {changedMarket} from '../scripts/pages-mode.mjs';
const source=(await readFile(new URL('../templates/research-models.js',import.meta.url),'utf8')).split('// RESEARCH_MODELS_START')[1].split('// RESEARCH_MODELS_END')[0];
const observationSource=(await readFile(new URL('../scripts/base-observation.mjs',import.meta.url),'utf8')).replaceAll('export function','function');
const model=vm.runInNewContext(observationSource+'\n'+source+';({valuationReading,earningsScenario,followingReading,positionPlan})');
const period=(day,values,kind='12M')=>({day,kind,currency:'USD',values});
const finances={status:'ok',symbol:'A',collected_at_utc:'2026-11-30T08:00:00Z',periods:[period('2025-09-30',{annualTotalRevenue:100,annualStockholdersEquity:40,annualCommonStockEquity:40,annualDilutedEPS:2}),period('2026-09-30',{annualTotalRevenue:120,annualNetIncome:12,annualNetIncomeCommonStockholders:12,annualStockholdersEquity:60,annualCommonStockEquity:60,annualTotalDebt:30,annualOperatingCashFlow:20,annualCapitalExpenditure:-5,annualDilutedEPS:3})]};
test('같은 연간 기간·평균 자본·설비투자 부호를 맞추고 EPS 기간을 구분한다',()=>{
 const r=model.valuationReading(finances,60,'2026-11-27');assert.equal(r.pe,20);assert.equal(r.earningsYield,5);assert.ok(Math.abs(r.revenueGrowth-20)<1e-9);assert.equal(r.fcf,15);assert.equal(r.roe,24);assert.equal(r.debtEquity,.5);assert.equal(r.netMargin,10);assert.equal(r.epsPeriod.kind,'12M');
});
test('더 최신인 연간 EPS를 오래된 TTM으로 덮지 않고 같은 날짜면 TTM을 우선한다',()=>{
 const f={...finances,periods:[...finances.periods,period('2026-06-30',{trailingDilutedEPS:2.5},'TTM')]};assert.equal(model.valuationReading(f,60,'2026-11-27').eps,3);
 f.periods.push(period('2026-09-30',{trailingDilutedEPS:4},'TTM'));assert.equal(model.valuationReading(f,60,'2026-11-27').pe,15);
 f.periods.push(period('2026-12-31',{trailingDilutedEPS:100},'TTM'));assert.equal(model.valuationReading(f,60,'2026-11-27').eps,4);
});
test('적자·0 EPS·오래된 재무·가격 누락은 PER와 가격 시나리오에서 제외한다',()=>{
 for(const eps of [-3,0]){const f={...finances,periods:[period('2026-09-30',{annualDilutedEPS:eps})]};assert.equal(model.valuationReading(f,60,'2026-11-27').pe,null);assert.equal(model.earningsScenario(eps,60,0,20,20),null);}
 assert.equal(model.valuationReading(finances,null,'2026-11-27').pe,null);const old={...finances,periods:[period('2025-01-01',{trailingDilutedEPS:3},'TTM')]};assert.equal(model.valuationReading(old,60,'2026-11-27').outdated,true);assert.equal(model.valuationReading(old,60,'2026-11-27').pe,null);
});
test('음의 자본과 누락된 CAPEX를 정상 비율·0 지출로 만들지 않는다',()=>{
 const f={...finances,periods:[period('2026-09-30',{annualNetIncome:10,annualStockholdersEquity:-5,annualTotalDebt:5,annualOperatingCashFlow:100})]};const r=model.valuationReading(f,60,'2026-11-27');assert.equal(r.debtEquity,null);assert.equal(r.roe,null);assert.equal(r.fcf,null);assert.equal(r.revenueGrowth,null);
});
test('EPS·PER 입력 가정과 여유율의 산식·범위를 검증한다',()=>{const r=model.earningsScenario(3,60,10,20,20);assert.ok(Math.abs(r.value-66)<1e-9);assert.ok(Math.abs(r.cushion-52.8)<1e-9);for(const args of [[3,60,51,20,20],[3,60,10,61,20],[3,60,10,20,-1],[null,60,0,20,20]])assert.equal(model.earningsScenario(...args),null);});
const payload=(symbol='A')=>({timeseries:{result:[{meta:{symbol:[symbol],type:['annualDilutedEPS']},annualDilutedEPS:[{asOfDate:'2026-09-30',periodType:'12M',currencyCode:'USD',reportedValue:{raw:3}}]}]}});
test('공급자 티커·기간·통화·미래 기간·숫자를 검증한다',()=>{assert.equal(parseFinancialSeries(payload(),'A',new Date('2026-11-30')).length,1);for(const mutate of [p=>p.timeseries.result[0].meta.symbol=['B'],p=>p.timeseries.result[0].annualDilutedEPS[0].currencyCode='KRW',p=>p.timeseries.result[0].annualDilutedEPS[0].asOfDate='2027-01-01',p=>p.timeseries.result[0].annualDilutedEPS[0].reportedValue.raw='3',p=>p.timeseries.result[0].annualDilutedEPS[0].periodType='3M']){const p=payload();mutate(p);assert.throws(()=>parseFinancialSeries(p,'A',new Date('2026-11-30')));}});
test('재무 24시간 캐시·개별 실패 보존·ETF 제외를 검증한다',async()=>{
 const rows=[{symbol:'A',group:'대형주'},{symbol:'BRK-B',group:'대형주'},{symbol:'SPY',group:'지수 ETF'}],now=new Date('2026-11-30T09:00:00Z');let calls=0;
 const result=await collectValuation(rows,{rows:[finances]},{now,get:async()=>{calls++;return {ok:false,status:503};}});assert.equal(calls,1);assert.equal(result.rows.length,2);assert.equal(result.rows[0].status,'cached');assert.equal(result.rows[1].status,'error');
 const retained=await collectValuation(rows.slice(0,1),{rows:[{...finances,collected_at_utc:'2026-11-20T08:00:00Z'}]},{now,get:async()=>{throw Error('network');}});assert.equal(retained.rows[0].status,'retained');assert.equal(Date.parse(retained.rows[0].collected_at_utc),Date.parse('2026-11-20T08:00:00Z'));assert.equal(retained.rows[0].periods.length,2);
});
test('재무·Git 공개 데이터는 임의 중첩 필드를 제거한다',()=>{
 const f=publicValuation({rows:[{...finances,secret:'SECRET',periods:[{...finances.periods[0],values:{...finances.periods[0].values,token:'SECRET'}}]}]});assert.ok(!JSON.stringify(f).includes('SECRET'));
 const git=publicReleaseNotes({status:'ok',sha:'a'.repeat(40),commits:[{sha:'a'.repeat(40),date:'2026-11-30T09:00:00Z',title:'Normalize timestamps',files:['templates/a.js'],token:'SECRET'}]});assert.equal(git.commits[0].category,'데이터 품질');assert.ok(!JSON.stringify(publicData({rows:[],valuation:f,release_notes:git})).includes('SECRET'));
});
const holidays={2026:['09-07','11-26']};
function stock(){const h=[];for(let d=new Date('2026-07-01T14:30:00Z');d<=new Date('2026-11-27T14:30:00Z');d.setUTCDate(d.getUTCDate()+1)){const day=d.toISOString().slice(0,10);if([0,6].includes(d.getUTCDay())||holidays[2026].includes(day.slice(5)))continue;const close=100+h.length;h.push({time:d.getTime()/1000,close,high:close+1,low:close-1,volume:100,sma20:close-5,sma50:close-15,sma200:close-30});}const b=h.at(-1);b.close+=2;b.high=b.close+1;b.volume=120;return {symbol:'A',name:'Test',group:'대형주',unit:'USD',status:'ok',history:h.slice(-90)};}
test('추세추종은 오늘 제외 60일 돌파·20일 거래량 경계를 사용한다',()=>{const row=stock(),r=model.followingReading(row,'2026-11-27',holidays);assert.equal(r.missing,false);assert.equal(r.state,'돌파 확인');assert.equal(r.volumeRatio,1.2);assert.ok(r.close>r.high60);row.history.at(-1).volume=119;assert.equal(model.followingReading(row,'2026-11-27',holidays).state,'돌파 · 거래량 대기');});
test('장중 봉을 제외하고 날짜 중복·중간 누락·오래된 마지막 봉을 보류한다',()=>{const row=stock(),base=model.followingReading(row,'2026-11-27',holidays);row.history.push({...row.history.at(-1),time:Date.parse('2026-11-30T14:30:00Z')/1000,close:999});assert.equal(model.followingReading(row,'2026-11-27',holidays).close,base.close);const missing=stock();missing.history.splice(-10,1);assert.equal(model.followingReading(missing,'2026-11-27',holidays).missing,true);const dup=stock();dup.history.push(dup.history.at(-1));assert.equal(model.followingReading(dup,'2026-11-27',holidays).missing,true);assert.equal(model.followingReading(stock(),'2026-11-30',holidays).missing,true);});
test('고저·MA·거래량 누락을 돌파 확인으로 만들지 않고 이탈을 우선한다',()=>{for(const key of ['high','sma200']){const row=stock();row.history.at(-1)[key]=null;assert.equal(model.followingReading(row,'2026-11-27',holidays).missing,true);}const row=stock();row.history.at(-1).volume=null;assert.notEqual(model.followingReading(row,'2026-11-27',holidays).state,'돌파 확인');const exit=stock();exit.history.at(-1).close=100;exit.history.at(-1).low=99;const r=model.followingReading(exit,'2026-11-27',holidays);assert.equal(r.state,'이탈 점검');assert.equal(r.riskPct,null);});
test('지수 거래량은 날짜가 맞는 대용 ETF가 필요하다',()=>{const row={...stock(),group:'지수',symbol:'^GSPC'},proxy={...stock(),symbol:'SPY'};assert.equal(model.followingReading(row,'2026-11-27',holidays).volumeRatio,null);assert.equal(model.followingReading(row,'2026-11-27',holidays,proxy).state,'돌파 확인');proxy.history.pop();assert.equal(model.followingReading(row,'2026-11-27',holidays,proxy).volumeRatio,null);});
test('수량은 위험 예산과 현금 한도를 지키며 잘못된 이탈 기준을 거부한다',()=>{let r=model.positionPlan(10000,.5,100,95);assert.equal(r.shares,10);assert.equal(r.plannedRisk,50);r=model.positionPlan(10000,5,100,99.99);assert.equal(r.shares,100);for(const args of [[10000,.5,100,100],[10000,.5,100,101],[0,.5,100,95],[10000,6,100,95]])assert.equal(model.positionPlan(...args),null);});
test('돌파선과 같으면 돌파가 아니며 과도한 이격을 함께 드러낸다',()=>{
 const row=stock(),prior=model.followingReading(row,'2026-11-27',holidays);row.history.at(-1).close=prior.high60;assert.notEqual(model.followingReading(row,'2026-11-27',holidays).state,'돌파 확인');
 const extended=stock();extended.history.at(-1).sma20=100;assert.equal(model.followingReading(extended,'2026-11-27',holidays).state,'돌파 · 이격 주의');
});
test('이평선 배열이 같아도 기울기 하락과 달력 미지원은 확인으로 승격하지 않는다',()=>{
 const row=stock();row.history.at(-21).sma200=row.history.at(-1).sma200+1;assert.equal(model.followingReading(row,'2026-11-27',holidays).checks[1],false);
 assert.equal(model.followingReading(stock(),'2026-11-27',{}).missing,true);
});
test('최신 TTM과 오래된 연간 재무를 함께 제공하면 연간 기준일 경고를 유지한다',()=>{
 const f={symbol:'A',status:'ok',periods:[period('2024-09-30',{annualTotalRevenue:100}),period('2026-09-30',{trailingDilutedEPS:5},'TTM')]};
 const r=model.valuationReading(f,100,'2026-11-27');assert.equal(r.pe,20);assert.equal(r.annualOutdated,true);assert.equal(r.financialState,'연간 재무 기준일 오래됨');
});
test('입력란 공백을 숫자 0으로 처리하지 않는다',async()=>{
 const source=await readFile(new URL('../templates/research-views.js',import.meta.url),'utf8'),fn=source.slice(source.indexOf('function researchInput('),source.indexOf('function focusResearch('));
 const values={blank:'',zero:'0',negative:'-5'};const input=vm.runInNewContext(fn+';researchInput',{$:id=>({value:values[id]})});
 assert.ok(Number.isNaN(input('blank')));assert.equal(input('zero'),0);assert.equal(input('negative'),-5);
});
test('가치분석 검색 결과가 없으면 이전 종목 시나리오를 숨긴다',async()=>{
 const source=await readFile(new URL('../templates/research-views.js',import.meta.url),'utf8'),fn=source.slice(source.indexOf('function renderValue(){'),source.indexOf('function renderValueScenario(){'));
 const nodes=Object.fromEntries(['value-search','value-sort','value-coverage','value-cards','value-detail','value-scenario'].map(id=>[id,{value:id==='value-search'?'ZZZZZZ':'symbol',innerHTML:'previous',hidden:false}]));
 const context={$:id=>nodes[id],data:{rows:[{symbol:'A',name:'A',group:'대형주'}]},valueSymbol:'A',expectedMarketDay:()=> '2026-11-27',collectionHealth:()=>({}),valuationReading:model.valuationReading,researchPrice:()=>null,localTime:()=>'',esc:String};
 vm.runInNewContext(fn+';renderValue();',context);assert.match(nodes['value-detail'].innerHTML,/검색 조건/);assert.equal(nodes['value-scenario'].hidden,true);
});
test('Git 이력은 배포 SHA·실제 파일 목록을 적재하고 Git 없는 환경을 구분한다',()=>{const sha='a'.repeat(40),notes=buildReleaseNotes({now:new Date('2026-11-30T09:00:00Z'),run:args=>args[0]==='log'?sha+'\t2026-11-30T08:00:00Z\tAdd valuation\n':'templates/a.js\nscripts/b.mjs\n'});assert.equal(notes.sha,sha);assert.equal(notes.commits[0].files.length,2);assert.equal(notes.commits[0].category,'가치 분석');assert.equal(buildReleaseNotes({run:()=>{throw Error();}}).status,'unavailable');assert.equal(changedMarket(['scripts/valuation-data.mjs']),'us');});

test('US SMA20 cross is separate from the existing state and rejects missing prior SMA20',()=>{
 const row=stock(),base=model.followingReading(row,'2026-11-27',holidays);assert.equal(base.sma20Cross,false);
 row.history.at(-2).sma20=row.history.at(-2).close;let r=model.followingReading(row,'2026-11-27',holidays);assert.equal(r.sma20Cross,true);assert.equal(r.state,base.state);assert.deepEqual(r.checks,base.checks);
 row.history.at(-1).sma20=row.history.at(-1).close;assert.equal(model.followingReading(row,'2026-11-27',holidays).sma20Cross,false);
 delete row.history.at(-2).sma20;assert.equal(model.followingReading(row,'2026-11-27',holidays).sma20Cross,null);
});

test('US state and readiness do not require close > SMA50 > SMA200 alignment',()=>{
 const row=stock(),last=row.history.at(-1);last.sma200=last.close+50;row.history.at(-21).sma200=last.sma200-1;const r=model.followingReading(row,'2026-11-27',holidays);assert.equal(r.checks[0],false);assert.equal(r.checks[1],true);assert.equal(r.state,'돌파 확인');
});

test('US breakout no longer requires the former 20-session SMA slope',()=>{
 const row=stock();row.history.at(-21).sma50=row.history.at(-1).sma50+1;const reading=model.followingReading(row,'2026-11-27',holidays);assert.equal(reading.checks[1],false);assert.equal(reading.state,'돌파 확인');
});

test('US base/recovery fields are independent of volume and survive observation history calculations',()=>{
 const row=stock();row.history.at(-1).close-=2;row.history.at(-1).high=row.history.at(-1).close+1;const r=model.followingReading(row,'2026-11-27',holidays);assert.equal(r.baseStable,true);assert.equal(r.sma20Recovery,false);assert.equal(r.stage,'저점 안정 후보');row.history.at(-1).volume=1;const quiet=model.followingReading(row,'2026-11-27',holidays);assert.equal(quiet.checks[3],false);assert.equal(quiet.baseStable,true);assert.equal(quiet.stage,r.stage);
});
