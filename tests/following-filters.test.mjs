import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const source=await readFile(new URL('../templates/following-filters.js',import.meta.url),'utf8');
const model=vm.runInNewContext(source+';({followingConditionDefinitions,followingConditionsPass,selectedFollowingConditions,followingConditionSelections})');
test('No condition keeps the whole list; selected conditions use AND and require actual true values',()=>{
 const pass=model.followingConditionsPass;assert.equal(pass({missing:true},[]),true);assert.equal(pass({missing:false,checks:[true,false,true]},[0,2]),true);assert.equal(pass({missing:false,checks:[true,false,true]},[0,1]),false);
 for(const reading of [undefined,{missing:true,checks:[true]},{missing:false,checks:[null]},{missing:false,checks:[1]},{missing:false}])assert.equal(pass(reading,[0]),false);
 assert.equal(pass({missing:false,checks:[true]},[5]),false);assert.equal(pass({missing:false,checks:[true]},[-1]),false);
});
test('Korean labels use the applied snapshot rules and US definitions remain separate',()=>{
 const labels=model.followingConditionDefinitions('KR',{medium:40,slow:150,slope_days:15,breakout_days:55,volume_days:25,volume_multiple:1.7,relative_days:30,relative_min_pct:2});assert.equal(labels.length,6);assert.match(labels[0],/SMA40.*SMA150/);assert.match(labels[1],/15거래일 전보다/);assert.match(labels[2],/55일/);assert.match(labels[3],/25일.*1.7배/);assert.match(labels[4],/30일 2%p/);
 const us=model.followingConditionDefinitions('US');assert.equal(us.length,5);assert.match(us[0],/SMA50.*SMA200/);
 model.followingConditionSelections.KR.add(4);assert.deepEqual([...model.selectedFollowingConditions('KR')],[4]);assert.equal(model.selectedFollowingConditions('US').length,0);
});
test('Condition filters compose with market and search filters without changing the source records',()=>{
 const rows=[{symbol:'000001',market:'KOSPI',reading:{missing:false,checks:[true,true]}},{symbol:'000002',market:'KOSDAQ',reading:{missing:false,checks:[true,false]}},{symbol:'000003',market:'KOSDAQ',reading:{missing:true}}];const before=structuredClone(rows);
 const selected=rows.filter(r=>r.market==='KOSDAQ'&&r.symbol.includes('002')).filter(r=>model.followingConditionsPass(r.reading,[0]));assert.equal(selected.length,1);assert.equal(selected[0].symbol,'000002');assert.equal(rows.filter(r=>model.followingConditionsPass(r.reading,[0,1])).length,1);assert.deepEqual(rows,before);
});

test('SMA20 checkbox is separate from base conditions and unknown legacy readings do not match',()=>{
 const pass=model.followingConditionsPass,base={missing:false,checks:[true,true,true,true,true]};
 assert.equal(pass(base,[5]),false);assert.equal(pass({...base,sma20Cross:false},[5]),false);assert.equal(pass({...base,sma20Cross:true},[0,5]),true);assert.equal(pass({...base,checks:[false,true,true,true,true],sma20Cross:true},[0,5]),false);
 assert.equal(pass({missing:false,checks:[true,true,true,true],sma20Cross:true},[4]),true);
});
