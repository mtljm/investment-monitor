import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const source=await readFile(new URL('../templates/following-filters.js',import.meta.url),'utf8');
const model=vm.runInNewContext(source+';({followingConditionDefinitions,followingConditionsPass,followingCheckValues,selectedFollowingConditions,followingConditionSelections,followingMinimumCounts})');
test('Removed alignment is excluded from both checkbox values and fulfilled counts',()=>{
 const pass=model.followingConditionsPass,reading={missing:false,checks:[false,true,false,true,false],sma20Cross:true};
 assert.deepEqual([...model.followingCheckValues(reading)],[true,false,true,false,true]);assert.equal(pass(reading,[],3),true);assert.equal(pass({...reading,checks:[true,true,false,true,false]},[],4),false);assert.equal(pass(reading,[0,2],3),true);assert.equal(pass(reading,[1],3),false);
});
test('No constraints retain all rows; selected checkboxes use AND and count threshold is inclusive',()=>{
 const pass=model.followingConditionsPass,reading={missing:false,checks:[true,true,false,true,true],sma20Cross:false};assert.equal(pass({missing:true},[]),true);assert.equal(pass(reading,[0,2]),true);assert.equal(pass(reading,[0,1]),false);assert.equal(pass(reading,[],3),true);assert.equal(pass(reading,[],4),false);
 for(const input of [undefined,{missing:true,checks:[true,true]},{missing:false,checks:[true,null]},{missing:false,checks:[true,1]},{missing:false}])assert.equal(pass(input,[0]),false);
 for(const minimum of [-1,1.5,NaN])assert.equal(pass(reading,[],minimum),false);assert.equal(pass(reading,[5]),false);assert.equal(pass(reading,[-1]),false);assert.equal(pass({missing:true},[],1),false);
});
test('Labels follow applied periods without alignment and markets keep independent selections and minimums',()=>{
 const labels=model.followingConditionDefinitions('KR',{medium:40,slow:150,slope_days:15,breakout_days:55,volume_days:25,volume_multiple:1.7,relative_days:30,relative_min_pct:2});assert.equal(labels.length,5);assert.match(labels[0],/SMA40.*150.*15거래일 전보다/);assert.match(labels[1],/55일/);assert.match(labels[2],/25일.*1.7배/);assert.match(labels[3],/30일 2%p/);assert.match(labels[4],/SMA20/);assert.ok(labels.every(s=>!s.includes('종가 >')));
 assert.equal(model.followingConditionDefinitions('US').length,4);model.followingConditionSelections.KR.add(4);model.followingMinimumCounts.KR=3;assert.deepEqual([...model.selectedFollowingConditions('KR')],[4]);assert.equal(model.selectedFollowingConditions('US').length,0);assert.equal(model.followingMinimumCounts.US,0);
});
test('Count and checkbox constraints compose with market and search without mutating source rows',()=>{
 const rows=[{symbol:'000001',market:'KOSPI',reading:{missing:false,checks:[false,true,true,true,true],sma20Cross:true}},{symbol:'000002',market:'KOSDAQ',reading:{missing:false,checks:[true,true,false,true,false],sma20Cross:true}},{symbol:'000003',market:'KOSDAQ',reading:{missing:true}}],before=structuredClone(rows);
 const result=rows.filter(r=>r.market==='KOSDAQ'&&r.symbol.includes('002')).filter(r=>model.followingConditionsPass(r.reading,[0],3));assert.equal(result.length,1);assert.equal(rows.filter(r=>model.followingConditionsPass(r.reading,[],4)).length,1);assert.deepEqual(rows,before);
});
test('SMA20 stays the final checkbox; unknown values are not counted as met',()=>{
 const pass=model.followingConditionsPass,base={missing:false,checks:[true,true,true,true,true]};assert.equal(pass(base,[4]),false);assert.equal(pass({...base,sma20Cross:false},[4]),false);assert.equal(pass({...base,sma20Cross:true},[0,4]),true);assert.equal(pass({...base,checks:[true,false,true,true,true],sma20Cross:true},[0,4]),false);assert.equal(pass(base,[],4),true);assert.equal(pass(base,[],5),false);assert.equal(pass({missing:false,checks:[false,true,true,true],sma20Cross:true},[3],4),true);
});
