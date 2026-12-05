import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const source=await readFile(new URL('../templates/following-filters.js',import.meta.url),'utf8');
const targetSource=await readFile(new URL('../templates/following-targets.js',import.meta.url),'utf8');
const model=vm.runInNewContext(targetSource+'\n'+source+';({followingConditionDefinitions,followingConditionsPass,followingStateMatches,followingCheckValues,selectedFollowingConditions,followingConditionSelections,followingMinimumCounts,followingAlignmentSelections,followingRecoveryWindows,followingExtensionCaps,followingExtensionPass})');
test('Former close alignment and slope are both excluded from checkbox values and fulfilled counts',()=>{
 const pass=model.followingConditionsPass,reading={missing:false,checks:[false,false,true,false,true],sma20Cross:true,sma20Recovery:true,baseStable:true};assert.deepEqual([...model.followingCheckValues(reading)],[true,false,true,true]);assert.equal(pass(reading,[],3),true);assert.equal(pass({...reading,checks:[true,true,true,false,true]},[],4),false);assert.equal(pass(reading,[0,2],3),true);assert.equal(pass(reading,[1],3),false);
});
test('No constraints retain all rows; checkbox AND and inclusive count exclude missing readings',()=>{
 const pass=model.followingConditionsPass,reading={missing:false,checks:[true,true,true,false,true],sma20Cross:true,sma20Recovery:true,baseStable:true};assert.equal(pass({missing:true},[]),true);assert.equal(pass(reading,[0,2]),true);assert.equal(pass(reading,[0,1]),false);assert.equal(pass(reading,[],3),true);assert.equal(pass(reading,[],4),false);
 for(const input of [undefined,{missing:true,checks:[true,true,true]},{missing:false,checks:[true,true,null]},{missing:false,checks:[true,true,1]},{missing:false}])assert.equal(pass(input,[0]),false);for(const minimum of [-1,1.5,NaN])assert.equal(pass(reading,[],minimum),false);assert.equal(pass(reading,[4]),false);assert.equal(pass(reading,[-1]),false);assert.equal(pass({missing:true},[],1),false);
});
test('Labels omit slope and old close alignment; market selections, counts and array filters are independent',()=>{
 const labels=model.followingConditionDefinitions('KR',{breakout_days:55,volume_days:25,volume_multiple:1.7,relative_days:30,relative_min_pct:2});assert.equal(labels.length,4);assert.match(labels[0],/저점 안정/);assert.match(labels[1],/25일.*1.7배/);assert.match(labels[2],/30일 2%p/);assert.match(labels[3],/SMA20/);assert.ok(labels.every(s=>!s.includes('종가 >')&&!s.includes('전보다 상승')));assert.equal(model.followingConditionDefinitions('US').length,3);
 model.followingConditionSelections.KR.add(3);model.followingMinimumCounts.KR=3;model.followingAlignmentSelections.KR='inverse';assert.deepEqual([...model.selectedFollowingConditions('KR')],[3]);assert.equal(model.selectedFollowingConditions('US').length,0);assert.equal(model.followingMinimumCounts.US,0);assert.equal(model.followingAlignmentSelections.US,'all');
});
test('Count and checkbox constraints compose with market and search without mutating rows',()=>{
 const rows=[{symbol:'000001',market:'KOSPI',reading:{missing:false,checks:[false,false,true,true,true],sma20Cross:true,sma20Recovery:true,baseStable:true}},{symbol:'000002',market:'KOSDAQ',reading:{missing:false,checks:[true,true,true,false,true],sma20Cross:true,sma20Recovery:true,baseStable:true}},{symbol:'000003',market:'KOSDAQ',reading:{missing:true}}],before=structuredClone(rows);const result=rows.filter(r=>r.market==='KOSDAQ'&&r.symbol.includes('002')).filter(r=>model.followingConditionsPass(r.reading,[0],3));assert.equal(result.length,1);assert.equal(rows.filter(r=>model.followingConditionsPass(r.reading,[],4)).length,1);assert.deepEqual(rows,before);
});
test('SMA20 stays final and unknown values do not count',()=>{
 const pass=model.followingConditionsPass,base={missing:false,baseStable:true,checks:[true,true,true,true,true]};assert.equal(pass(base,[3]),false);assert.equal(pass({...base,sma20Cross:false,sma20Recovery:false,baseStable:true},[3]),false);assert.equal(pass({...base,sma20Cross:true,sma20Recovery:true,baseStable:true},[0,3]),true);assert.equal(pass({...base,checks:[true,true,true,true,true],sma20Cross:true,sma20Recovery:true,baseStable:false},[0,3]),false);assert.equal(pass(base,[],3),true);assert.equal(pass(base,[],4),false);assert.equal(pass({missing:false,checks:[false,false,true,true],sma20Cross:true,sma20Recovery:true,baseStable:true},[2],3),true);
});

test('Recovery period switches between the existing daily cross and the three-session recovery flag',()=>{
 const r={missing:false,baseStable:false,checks:[true,true,true,false,false],sma20Cross:false,sma20Recovery:true};assert.equal(model.followingConditionsPass(r,[3],1,3),true);assert.equal(model.followingConditionsPass(r,[3],1,1),false);assert.equal(model.followingRecoveryWindows.KR,3);assert.equal(model.followingRecoveryWindows.US,3);assert.equal(model.followingExtensionCaps.KR,'all');
});
test('SMA20 3% choice includes -2% through +3% for both markets and rejects either excessive gap',()=>{
 for(const market of ['KR','US']){
  const r={day:'2026-12-02',close:100,fast:100,sma20:100},pass=close=>model.followingExtensionPass({...r,close},market,{fast:20},'3');
  for(const close of [98,99,100,102,103])assert.equal(pass(close),true,market+' '+close);
  for(const close of [80,97.999999,103.000001,110])assert.equal(pass(close),false,market+' '+close);
  assert.equal(model.followingExtensionPass({missing:true},market,null,'3'),false);
  assert.equal(model.followingExtensionPass({...r,sma20:null,fast:null},market,{fast:20},'3'),false);
  assert.equal(model.followingExtensionPass({missing:true},market,null,'all'),true);
  assert.equal(model.followingExtensionPass({...r,close:105},market,{fast:20},'5'),true);
  assert.equal(model.followingExtensionPass({...r,close:106},market,{fast:20},'5'),false);
  assert.equal(model.followingExtensionPass({...r,close:90},market,{fast:20},'5'),true);
 }
});
