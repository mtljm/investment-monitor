import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {readDashboardTemplate} from '../scripts/dashboard-template.mjs';
import {publicHtml} from '../scripts/prepare-pages.mjs';
const source=await readFile(new URL('../templates/next-session.js',import.meta.url),'utf8');
const model=vm.runInNewContext(source.split('// NEXT_SESSION_MODEL_START')[1].split('// NEXT_SESSION_MODEL_END')[0]+';({nextSessionProjection,nextSessionIndices,nextIndexSession})');
const dates=[];for(let d=new Date('2026-08-03T14:30:00Z');dates.length<60;d.setUTCDate(d.getUTCDate()+1))if(![0,6].includes(d.getUTCDay()))dates.push(d.getTime()/1000);
const bars=()=>dates.map((time,i)=>({time,close:100+i,high:101+i,low:99+i}));
const day=b=>new Date(b.time*1000).toISOString().slice(0,10);
const row=(history=bars(),extra={})=>({group:'지수',symbol:'^GSPC',name:'S&P 500',status:'ok',history,...extra});
const project=b=>model.nextSessionProjection(row(b),day(b.at(-1)));
test('다음 이동평균 경계는 오늘 평균이 아니라 남을 19·49개 평균으로 역산한다',()=>{
 const b=bars(),r=project(b);assert.equal(r.ma20,150);assert.equal(r.sma20,149.5);assert.equal(r.ma50,135);assert.equal(r.sma50,134.5);
 for(const [n,boundary] of [[20,r.ma20],[50,r.ma50]]){
  const rest=b.slice(-(n-1)).reduce((s,p)=>s+p.close,0);
  assert.ok(Math.abs((rest+boundary)/n-boundary)<1e-10);
  assert.ok(boundary+.01>(rest+boundary+.01)/n);
  assert.ok(boundary-.01<(rest+boundary-.01)/n);
 }
});
test('상하 후보 종가는 두 평균의 위치·기울기 및 20일 고저를 실제로 넘는다',()=>{
 const b=bars(),r=project(b);assert.ok(r.up>r.high20);assert.ok(r.down<r.low20);
 assert.ok(r.up>r.close&&r.down<r.close);assert.ok(r.up>r.upSma20&&r.up>r.upSma50);assert.ok(r.down<r.downSma20&&r.down<r.downSma50);
 assert.ok(r.upSma20>r.sma20&&r.upSma50>r.sma50);assert.ok(r.downSma20<r.sma20&&r.downSma50<r.sma50);
 assert.ok(Math.abs(r.upPct-(r.up/r.close-1)*100)<1e-10);assert.ok(r.downPct<0);
});
test('동일 가격·하락 이력에서도 등호를 넘는 후보와 엄격한 기울기를 계산한다',()=>{
 for(const b of [bars().map(p=>({...p,close:100,high:100,low:100})),bars().map((p,i)=>({...p,close:200-i,high:201-i,low:199-i}))]){
  const r=project(b);assert.equal(r.missing,false);assert.ok(r.upSma20>r.sma20&&r.upSma50>r.sma50);assert.ok(r.downSma20<r.sma20&&r.downSma50<r.sma50);
 }
});
test('장중 미래 봉을 제외하며 오래된 마지막 봉·부족·중복·고저가 오류는 보류한다',()=>{
 const b=bars(),asOf=day(b.at(-2));assert.equal(model.nextSessionProjection(row(b),asOf).close,b.at(-2).close);
 for(const h of [b.slice(0,49),b.slice(0,-1),[...b,b.at(-1)],b.map((p,i)=>i===59?{...p,high:null}:p),b.map((p,i)=>i===59?{...p,low:p.close+1}:p)])assert.equal(model.nextSessionProjection(row(h),day(b.at(-1))).missing,true);
 assert.equal(model.nextSessionProjection(row(b,{status:'error'}),day(b.at(-1))).missing,true);
});
test('시장개요 지수만 선택하고 주식·ETF·시장지표·아시아를 섞지 않는다',()=>{
 const rows=[row(),row(bars(),{group:'대형주',symbol:'AAPL'}),row(bars(),{group:'지수 ETF',symbol:'SPY'}),row(bars(),{group:'시장지표',symbol:'^VIX'})];
 const result=model.nextSessionIndices(rows,day(bars().at(-1)));assert.equal(result.length,1);assert.equal(result[0].symbol,'^GSPC');
});
test('다음 미국 거래일은 주말·휴일을 건너뛰며 달력 범위 밖 날짜를 추측하지 않는다',()=>{
 const h={2026:['11-26','12-25']};assert.equal(model.nextIndexSession('2026-11-25',h),'2026-11-27');assert.equal(model.nextIndexSession('2026-11-27',h),'2026-11-30');assert.equal(model.nextIndexSession('2026-12-24',h),'2026-12-28');assert.equal(model.nextIndexSession('2026-12-31',h),null);
});
test('렌더링은 오래된 수집을 보류하고 지수별 가격·등락률·봉 조건을 표시한다',()=>{
 const el={innerHTML:''},b=bars(),asOf=day(b.at(-1));let late=false;
 const ctx={$:()=>el,data:{rows:[row()]},collectionHealth:()=>({expectedDay:asOf,late,invalid:false}),marketHolidays:{2026:[]},esc:String,num:n=>n.toFixed(2),pct:n=>n.toFixed(2)+'%',Date};
 vm.runInNewContext(source+';renderNextSession();',ctx);assert.match(el.innerHTML,/160.01 pt 이상/);assert.match(el.innerHTML,/양봉 마감/);assert.match(el.innerHTML,/음봉 마감/);assert.match(el.innerHTML,/확률이나 목표가 예측은 아닙니다/);
 late=true;vm.runInNewContext('renderNextSession();',ctx);assert.match(el.innerHTML,/확인 보류/);assert.ok(!el.innerHTML.includes('160.01'));
});
test('단일 HTML에 새 패널과 모델을 포함하며 기존 화면 갱신에서 호출한다',async()=>{
 const html=publicHtml(await readDashboardTemplate(),{rows:[]});assert.ok(html.includes('id="next-session-monitor"'));assert.ok(html.includes('function renderNextSession()'));
 new vm.Script(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
 const js=await readFile(new URL('../templates/dashboard.js',import.meta.url),'utf8');assert.match(js,/renderParticipation\(\);renderNextSession\(\)/);
});
