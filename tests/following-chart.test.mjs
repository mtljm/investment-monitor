import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../templates/following-chart.js',import.meta.url),'utf8');
const {followingChartPoints,followingChart}=vm.runInNewContext(source+'\n({followingChartPoints,followingChart})',{
 num:(n,d=2)=>n.toFixed(d),esc:String,followingRecoveryWindows:{KR:3,US:1}
});
const points=[
 {day:'2026-12-02',close:100,sma20:98,fast:98,medium:101,slow:105,volumeRatio:1.1},
 {day:'2026-12-03',close:103,sma20:99,fast:99,medium:101,slow:104,volumeRatio:1.25},
 {day:'2026-12-04',close:111,sma20:101,fast:101,medium:102,slow:103,volumeRatio:2}
];

test('Korean chart uses recorded closes and ratios, preserving unavailable days and excluding future bars',()=>{
 const history=followingChartPoints({recent:[...points,{...points[0],day:'2026-12-01',close:null}]},'KR','2026-12-03');
 assert.equal(history.length,3);
 assert.equal(history[0].close,null);
 assert.equal(history.at(-1).volume,1.25);
 const result=followingChart({name:'KR',unit:'KRW',recent:points},
  {missing:false,day:'2026-12-03',...points[1],high60:102,exitLine:101,sma20Recovery:true,sma20CrossAge:0,checks:[false,false,true,true,false]},
  'KR','2026-12-03',{relative_days:20,relative_min_pct:0});
 assert.match(result,/판정 기준일 2026-12-03/);
 assert.match(result,/1\.25배/);
 assert.match(result,/돌파일 2026-12-03/);
 assert.doesNotMatch(result,/2026-12-04/);
});

test('US chart retains older history without displaying current threshold lines for held analysis',()=>{
 const history=points.map(p=>({...p,time:Date.parse(p.day)/1000,sma50:p.medium,sma200:p.slow,high:p.close+1,low:p.close-1,volume:500}));
 const result=followingChart({name:'US',unit:'USD',history},{missing:true,exitLine:101},'US','2026-12-05');
 assert.match(result,/2026-12-04까지의 참고 이력/);
 assert.match(result,/일별 거래량/);
 assert.doesNotMatch(result,/이탈 관찰선|NaN/);
});
