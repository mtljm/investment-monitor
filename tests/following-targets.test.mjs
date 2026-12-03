import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const source=await readFile(new URL('../templates/following-targets.js',import.meta.url),'utf8');
const {movingAverageTarget,followingMaPlan,movingAverageDistance,followingDistance,followingMaAlignment,followingAlignmentPass}=vm.runInNewContext(source+';({movingAverageTarget,followingMaPlan,movingAverageDistance,followingDistance,followingMaAlignment,followingAlignmentPass})');
const levels=[{period:20,price:100},{period:50,price:120},{period:200,price:150}];
test('Nearest higher MA determines the target; MA gaps use the lower MA rather than current price',()=>{
 const before=structuredClone(levels),plan=movingAverageTarget(105,levels);
 assert.equal(plan.target.price,120);assert.deepEqual([...plan.target.periods],[50]);assert.ok(Math.abs(plan.target.returnPct-100/7)<1e-10);
 assert.equal(plan.gaps[0].amount,20);assert.ok(Math.abs(plan.gaps[0].pct-20)<1e-10);assert.ok(Math.abs(plan.gaps[1].pct-25)<1e-10);assert.deepEqual(levels,before);
});
test('MA price order, equality, overlapping levels and an absent higher MA are explicit',()=>{
 const reversed=[{period:20,price:150},{period:50,price:120},{period:200,price:100}];
 assert.deepEqual([...movingAverageTarget(90,reversed).target.periods],[200]);assert.deepEqual([...movingAverageTarget(100,reversed).target.periods],[50]);
 for(const close of [150,160])assert.equal(movingAverageTarget(close,reversed).target,null);
 const overlap=movingAverageTarget(100,[{period:20,price:120},{period:50,price:120},{period:200,price:150}]);assert.deepEqual([...overlap.target.periods],[20,50]);assert.equal(overlap.gaps[0].amount,0);assert.equal(overlap.gaps[0].pct,0);
});
test('Missing or invalid input never creates a target; Korean configured periods and US SMA20 stay separate',()=>{
 for(const close of [null,undefined,0,-1,NaN,Infinity])assert.equal(movingAverageTarget(close,levels),null);
 for(const bad of [[],levels.slice(1),[...levels.slice(0,2),{period:200,price:null}],[...levels.slice(0,2),{period:20,price:150}]])assert.equal(movingAverageTarget(105,bad),null);
 assert.equal(followingMaPlan({missing:true,close:105},'KR'),null);
 const kr=followingMaPlan({close:105,fast:100,medium:120,slow:150},'KR',{fast:10,medium:40,slow:150});assert.deepEqual([...kr.target.periods],[40]);
 const us=followingMaPlan({close:90,sma20:100,sma50:120,sma200:150},'US');assert.deepEqual([...us.target.periods],[20]);assert.equal(followingMaPlan({close:90,sma50:120,sma200:150},'US'),null);
});

test('Close-to-MA distance is signed and uses the MA denominator, independently of the target return',()=>{
 assert.ok(Math.abs(movingAverageDistance(120,100)-20)<1e-10);assert.ok(Math.abs(movingAverageDistance(80,100)+20)<1e-10);assert.equal(movingAverageDistance(100,100),0);
 const plan=movingAverageTarget(120,[{period:20,price:100},{period:50,price:130},{period:200,price:140}]);assert.ok(Math.abs(plan.levels[0].returnPct+100/6)<1e-10);assert.ok(Math.abs(movingAverageDistance(120,plan.levels[0].price)-20)<1e-10);
 for(const [close,ma] of [[null,100],[100,null],[0,100],[100,0],[-1,100],[100,NaN],[Infinity,100]])assert.equal(movingAverageDistance(close,ma),null);
});
test('SMA20 distance uses the completed bar date and matching MA, without mutating the reading',()=>{
 const reading={day:'2026-12-02',close:120,fast:100,extension:999,state:'이탈 점검'},before=structuredClone(reading),kr=followingDistance(reading,'KR',{fast:20,extension_pct:15});assert.equal(kr.day,'2026-12-02');assert.ok(Math.abs(kr.value-20)<1e-10);assert.equal(kr.expanded,true);assert.deepEqual(reading,before);
 assert.equal(followingDistance(reading,'KR',{fast:10}),null);assert.ok(Math.abs(followingDistance({...reading,sma20:100},'KR',{fast:10}).value-20)<1e-10);assert.equal(followingDistance({...reading,missing:true},'KR'),null);assert.equal(followingDistance({...reading,day:undefined},'KR'),null);
 const us=followingDistance({day:'2026-12-01',close:90,sma20:100,fast:50},'US');assert.equal(us.day,'2026-12-01');assert.ok(Math.abs(us.value+10)<1e-10);assert.equal(us.expanded,false);
});
test('Expansion flag respects the existing threshold, equality and ordinary positive distances',()=>{
 const reading={day:'2026-12-02',close:110,sma20:100};assert.equal(followingDistance(reading,'US').expanded,false);assert.equal(followingDistance({...reading,close:111},'US').expanded,true);assert.equal(followingDistance({...reading,close:105},'US').expanded,false);
 assert.equal(followingDistance({day:'2026-12-02',close:115,fast:100},'KR',{fast:20,extension_pct:15}).expanded,false);
});

test('MA alignment uses SMA prices rather than close or old slope flags; equal lines are mixed',()=>{
 const base={close:80,day:'2026-12-02',checks:[false,false],sma20:120,sma50:110,sma200:100};assert.equal(followingMaAlignment(base,'US'),'regular');assert.equal(followingMaAlignment({...base,sma20:90},'US'),'mixed');assert.equal(followingMaAlignment({...base,sma20:90,sma50:95},'US'),'inverse');assert.equal(followingMaAlignment({...base,sma20:110},'US'),'mixed');assert.equal(followingMaAlignment({...base,close:200},'US'),'regular');
});
test('Alignment missing data is explicit; Korean configured periods and US values stay separate',()=>{
 assert.equal(followingMaAlignment({missing:true},'KR'),'unknown');assert.equal(followingMaAlignment({close:100,sma20:120,sma50:110},'US'),'unknown');assert.equal(followingMaAlignment({close:100,fast:120,medium:110,slow:100},'KR',{fast:10,medium:40,slow:150}),'regular');
});
test('Alignment choices compose with count filters and all includes unavailable readings',()=>{
 const r={close:100,sma20:90,sma50:95,sma200:110};assert.equal(followingAlignmentPass(r,'US',null,'inverse'),true);assert.equal(followingAlignmentPass(r,'US',null,'regular'),false);assert.equal(followingAlignmentPass({missing:true},'US',null,'all'),true);assert.equal(followingAlignmentPass({missing:true},'US',null,'unknown'),true);assert.equal(followingAlignmentPass({missing:true},'US',null,'regular'),false);
});
