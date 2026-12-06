import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {assessRally,publicRally} from '../scripts/rally-quality.mjs';
import {collectRally,parseSp500,parseNasdaq100} from '../scripts/collect-rally-quality.mjs';
import {mergeMarketSnapshots} from '../scripts/build-market-site.mjs';
import {publicData} from '../scripts/prepare-pages.mjs';

const source=await readFile(new URL('../templates/rally-quality.js',import.meta.url),'utf8');
const {rallyBreadth}=vm.runInNewContext(source+';({rallyBreadth})');
const start=Date.parse('2025-01-01T14:30:00Z')/1000;
const dates=Array.from({length:500},(_,i)=>start+i*86400).filter(time=>![0,6].includes(new Date(time*1000).getUTCDay())).slice(0,345);
const iso=time=>new Date(time*1000).toISOString().slice(0,10);
const bar=(time,close)=>({time,open:close-.25,high:close+.5,low:close-.5,close});
const history=dates.map((time,i)=>bar(time,100+i/50));
const last=iso(dates.at(-1));

test('Constituent evidence uses separate membership and 252 prior sessions',()=>{
  const rising=dates.map((time,i)=>bar(time,i<dates.length-5?100:110+i/50));
  const falling=dates.map((time,i)=>bar(time,i<dates.length-5?100:90-i/50));
  const quotes=new Map([['^GSPC',history],['^NDX',history],['AAA',rising],['BBB',falling],['OTHER',rising],['CIBR',history]]);
  const params={quotes,cutoff:last,localDay:'2027-01-01'};
  const sp=assessRally({...params,index:'^GSPC',members:[{symbol:'AAA',sector:'Information Technology'}]});
  const ndx=assessRally({...params,index:'^NDX',members:[{symbol:'BBB'}]});
  assert.deepEqual(sp.breadth.at(-1),{day:last,ready:true,valid:1,highs:1,lows:0});
  assert.deepEqual(ndx.breadth.at(-1),{day:last,ready:true,valid:1,highs:0,lows:1});
  assert.equal(sp.checks.breakouts.status,'met');
  assert.equal(sp.checks.cibr.status,'met');
  assert.equal(sp.checks.smh.status,'unknown');
  const partial=assessRally({...params,index:'^GSPC',members:[{symbol:'AAA'},{symbol:'MISSING'}]});
  assert.equal(partial.breadth.at(-1).ready,false);
  assert.equal(partial.checks.breakouts.status,'unknown');
  assert.equal(assessRally({...params,index:'^GSPC',cutoff:iso(dates.at(-2)),members:[{symbol:'AAA'}]}).asOf,iso(dates.at(-2)));
});

test('FTD comparisons wait for post-candidate bars and withhold incomplete coverage',()=>{
  const ftd={day:'2026-03-02',heldDays:2};
  const item={expected:100,breadth:[
    {day:'2026-03-02',highs:100,lows:0,ready:true},
    {day:'2026-03-03',highs:4,lows:1,ready:true,valid:100},
    {day:'2026-03-04',highs:1,lows:2,ready:true,valid:100},
  ]};
  const index={attempt:{ftd},checks:[{}, {}, {pass:true}]};
  assert.equal(rallyBreadth(item,index).status,'forming');
  item.breadth.at(-1).ready=false;
  assert.equal(rallyBreadth(item,index).status,'unknown');
  assert.equal(rallyBreadth({expected:100,breadth:[]},{...index,attempt:{ftd:{...ftd,heldDays:0}}}).status,'forming');
});

test('Provider lists handle share classes, omit no constituents silently, and deduplicate overlap during collection',async()=>{
  const symbols=Array.from({length:503},(_,i)=>'TEST'+i);
  symbols[0]='BRK.B';
  const spHtml='<table id="constituents">'+symbols.map(s=>'<tr><td><a>'+s+'</a></td><td>Name</td><td>Information Technology</td><td>Industry</td></tr>').join('')+'</table>';
  const nasdaq={data:{totalrecords:101,data:{rows:symbols.slice(0,101).map(symbol=>({symbol}))}}};
  assert.equal(parseSp500(spHtml)[0].symbol,'BRK-B');
  assert.equal(parseNasdaq100(nasdaq,parseSp500(spHtml)).length,101);
  assert.throws(()=>parseNasdaq100({...nasdaq,data:{...nasdaq.data,totalrecords:99}},[]));
  const collected=[];
  await collectRally({now:new Date(last+'T23:00:00Z'),source:async(url)=>url.includes('wikipedia')?spHtml:nasdaq,collect:async symbol=>{collected.push(symbol);return [];}});
  assert.equal(collected.length,507);
  assert.equal(collected.filter(s=>s==='BRK-B').length,1);
});

test('Publication retains rally analyses across Asia and screen-only publishing',()=>{
  const rally_quality=publicRally({version:1,indices:{'^GSPC':{asOf:last,expected:503,classified:503,breadth:[],checks:{gap:{status:'met',detail:'비교'}}}}});
  const data={collected_at_utc:last+'T22:00:00Z',rows:[{group:'지수',symbol:'^GSPC',status:'ok',close:100}],rally_quality};
  const published={data,history:{version:1,days:[]}};
  const asia={collected_at_utc:last+'T22:00:00Z',rows:[{group:'지수',market:'한국',market_region:'ASIA',symbol:'^KS11',status:'ok',close:100}]};
  assert.deepEqual(publicData(mergeMarketSnapshots('asia',published,{asia}).data).rally_quality,rally_quality);
  assert.deepEqual(publicData(mergeMarketSnapshots('reuse',published).data).rally_quality,rally_quality);
});
