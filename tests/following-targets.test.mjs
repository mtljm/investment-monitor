import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const source=await readFile(new URL('../templates/following-targets.js',import.meta.url),'utf8');
const {movingAverageTarget,followingMaPlan}=vm.runInNewContext(source+';({movingAverageTarget,followingMaPlan})');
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
