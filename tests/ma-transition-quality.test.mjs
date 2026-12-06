import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const source=await readFile(new URL('../templates/ma-alignment.js',import.meta.url),'utf8');
const m=vm.runInNewContext(source+';({maAlignmentTransition,indexMaAlignment,maSessionDays,maAlignmentEvents,maTransitionEvidenceHtml})',{
 esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;'),num:(n,d=2)=>n.toFixed(d),pct:n=>n.toFixed(2)+'%'
});
const calendar={2026:['01-01','01-19','02-16','04-03','05-25','06-19','07-03','09-07','11-26','12-25']};
function bars(n=60){return m.maSessionDays('2026-11-27',n,calendar).slice().reverse().map(day=>({day,time:Date.parse(day+'T14:30:00Z')/1000,close:110,sma20:80,sma50:90,sma200:100}));}
const set=(b,i,sma20,sma50,sma200=100)=>Object.assign(b.at(i),{sma20,sma50,sma200});
const calc=b=>m.maAlignmentTransition(b),row=history=>({group:'대형주',symbol:'TEST',status:'ok',history});

testCases("이평선 회복은 하루 급등과 기간·거래일 누락을 구분한다", [
  ['하루 급등만으로는 준비·진행을 붙이지 않고 지속 확인 후보로 남긴다', ()=>{
   const b=bars();set(b,-1,98,96);const r=calc(b);assert.equal(r.label,'전환 후보 · 지속 확인');assert.equal(r.checks.at(-1).pass,false);assert.equal(r.gaps[0].improvingDays,1);
  }],
  ['20거래일보다 오래된 역배열 출발점을 유지하고 90개 밖에서는 주장하지 않는다', ()=>{
   const b=bars();for(let i=15;i<b.length;i++)set(b,i,92,91);set(b,-3,94,94);set(b,-2,97,95);set(b,-1,99,96);
   const r=calc(b);assert.equal(r.label,'정배열 전환 진행');assert.equal(r.anchorDay,b[14].day);assert.equal(r.observed,60);
   const long=bars(100);for(let i=5;i<long.length;i++)set(long,i,98,96);assert.equal(calc(long).label,'역배열 출발 기록 없음');
  }],
  ['자료 공백 이전 역배열을 연결하지 않으며 충분한 이후 자료로 복구한다', ()=>{
   const b=bars();b[20].sma200=null;for(let i=21;i<b.length;i++)set(b,i,110,105);
   assert.equal(calc(b).label,'정배열 유지');assert.equal(calc(b).observed,39);assert.equal(calc(b).anchorDay,null);
   b.at(-4).sma50=null;assert.equal(calc(b).label,'전환 판단 보류');assert.equal(calc(b).observed,3);
  }],
  ['휴장일은 누락으로 세지 않고 실제 빠진 거래일은 전환·기울기에 반영한다', ()=>{
   const b=bars(),asOf=b.at(-1).day;
   assert.ok(!b.some(p=>p.day==='2026-11-26'));
   assert.equal(m.indexMaAlignment(row(b),asOf,calendar).transition.observed,60);
   const expected=b.at(-6).day,missing=b.filter(p=>p.day!==expected),r=m.indexMaAlignment(row(missing),asOf,calendar);
   assert.equal(r.missing,false);assert.equal(r.slopeLabel,'기울기 이력 부족');assert.equal(r.transition.label,'전환 판단 보류');
  }],
  ['서로 다른 기준일의 행 평균값과 장중 봉으로 최신 마감이나 유지일을 만들지 않는다', ()=>{
   const b=bars();set(b,-1,110,105);const asOf=b.at(-1).day;
   const future={...b.at(-1),day:'2026-11-30',time:Date.parse('2026-11-30T14:30:00Z')/1000};
   assert.equal(m.indexMaAlignment(row([...b,future]),asOf,calendar).transition.held,1);
   const broken=row(b.map((p,i)=>i===59?{...p,sma200:undefined}:p));broken.bar_time_utc='2026-11-30T14:30:00Z';broken.sma200=100;assert.equal(m.indexMaAlignment(broken,asOf,calendar).missing,true);
  }],
]);

testCases("이평선 이탈·후퇴 경고의 지속과 만료", [
  ['정배열 이탈 경고는 발생 당일 포함 5거래일 지속하고 복귀 시 해제한다', ()=>{
   const b=bars();for(let i=20;i<b.length;i++)set(b,i,110,105);set(b,-1,103,105);
   assert.equal(calc(b).label,'정배열 이탈 · 재확인');
   for(let i=1;i<=5;i++){
    b.push({...b.at(-1),day:'future-'+i});
    assert.equal(calc(b).state==='warning',i<5);
   }
   const recovered=bars();for(let i=20;i<58;i++)set(recovered,i,110,105);set(recovered,-2,103,105);set(recovered,-1,111,106);assert.notEqual(calc(recovered).state,'warning');assert.equal(calc(recovered).held,1);
  }],
  ['회복 뒤 역배열 후퇴도 며칠 유지되며 오래된 경고는 만료한다', ()=>{
   const b=bars();set(b,-2,98,96);assert.equal(calc(b).label,'전환 후퇴 · 역배열');
   for(let i=1;i<=5;i++){b.push({...b.at(-1),day:'future-'+i});assert.equal(calc(b).label==='전환 후퇴 · 역배열',i<5);}
  }],
]);

testCases("이평선 교차와 사용자에게 보이는 전환 근거", [
  ['접점만으로 교차를 만들지 않고 이전 엄격한 순서가 바뀔 때 교차를 기록한다', ()=>{
   const b=bars(20);set(b,-3,90,90);set(b,-2,90,90);assert.ok(!m.maAlignmentEvents(b.slice(0,-1)).some(e=>e.kind==='cross'));
   set(b,-1,92,91);const events=m.maAlignmentEvents(b);assert.equal(events.filter(e=>e.text==='SMA20 / SMA50 상향 교차').length,1);assert.equal(events.at(-1).day,b.at(-1).day);
  }],
  ['근거 화면은 미충족 조건·현재 간격·변화 단위와 실제 발생일을 함께 제공한다', ()=>{
   const b=bars();set(b,-1,98,96);const r=calc(b),html=m.maTransitionEvidenceHtml(r);
   assert.match(html,/전환 판단 근거와 최근 변화/);assert.match(html,/미충족/);assert.match(html,/%p/);assert.ok(html.includes(b.at(-1).day));assert.ok(!html.includes('확률'));
   assert.equal(m.maTransitionEvidenceHtml(calc(b.slice(-5))),'');
  }],
]);
