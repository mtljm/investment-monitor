import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const source=await readFile(new URL('../templates/ma-alignment.js',import.meta.url),'utf8');
const {maAlignmentTransition:calc,indexMaAlignment}=vm.runInNewContext(source+';({maAlignmentTransition,indexMaAlignment})');
function bars(){return Array.from({length:20},(_,i)=>({day:'2026-11-'+String(i+1).padStart(2,'0'),sma20:80,sma50:90,sma200:100}));}
const set=(b,i,a,m,l=100)=>Object.assign(b[i],{sma20:a,sma50:m,sma200:l});
test('이전 역배열과 단중기선 상승·간격 축소를 함께 확인해 준비를 표시한다',()=>{
 const b=bars();set(b,17,84,92);set(b,18,87,93);set(b,19,90,95);assert.equal(calc(b).label,'역배열 완화 · 전환 준비');
 set(b,19,70,85);assert.equal(calc(b).label,'역배열 유지');
});
test('일부 비교가 정배열 방향이고 두 간격·단중기선이 개선되어야 진행이다',()=>{
 const b=bars();set(b,17,92,93);set(b,18,95,94);set(b,19,98,96);assert.equal(calc(b).label,'정배열 전환 진행');assert.equal(calc(b).upPairs,1);
 set(b,14,99,97);assert.equal(calc(b).label,'전환 둔화 · 재확인');
});
test('정배열 진입 직후와 3거래일 유지·기울기 상승을 구분한다',()=>{
 const b=bars();set(b,19,110,105);assert.equal(calc(b).label,'정배열 진입 · 유지 확인 중');
 set(b,18,109,104);assert.equal(calc(b).held,2);set(b,17,108,103);assert.equal(calc(b).label,'역배열→정배열 전환 확인');
 set(b,14,120,110);assert.equal(calc(b).label,'정배열 진입 · 기울기 재확인');
});
test('일부 회복 뒤 다시 역배열이면 후퇴를 표시하며 단순 기존 역배열과 구분한다',()=>{
 const b=bars();set(b,18,98,96);assert.equal(calc(b).label,'전환 후퇴 · 역배열');assert.equal(calc(bars()).label,'역배열 유지');
});
test('출발 역배열이 없으면 전환을 주장하지 않으며 접점과 부족한 이력은 확정하지 않는다',()=>{
 const b=bars().map(p=>({...p,sma20:110,sma50:105}));assert.equal(calc(b).label,'정배열 유지');
 const mixed=b.map(p=>({...p,sma20:98,sma50:96}));assert.equal(calc(mixed).label,'역배열 출발 기록 없음');
 const tied=bars();set(tied,19,100,100);assert.notEqual(calc(tied).label,'역배열→정배열 전환 확인');
 assert.equal(calc(b.slice(1)).label,'전환 판단 보류');b[5].sma200=null;assert.equal(calc(b).label,'전환 판단 보류');
});
test('장중 미래 일봉으로 전환 유지일을 늘리지 않는다',()=>{
 const b=bars();set(b,19,110,105);const history=b.map((p,i)=>({...p,time:Date.parse('2026-10-01T14:30:00Z')/1000+i*86400,close:120}));
 const asOf=new Date(history.at(-1).time*1000).toISOString().slice(0,10);
 history.push({...history.at(-1),time:history.at(-1).time+86400});
 const r=indexMaAlignment({group:'대형주',status:'ok',history},asOf);assert.equal(r.transition.held,1);
});
