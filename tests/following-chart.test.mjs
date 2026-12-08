import {testCases} from './helpers/test-cases.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {indicatorHistory} from '../scripts/chart-series.mjs';

const priceSource=await readFile(new URL('../templates/price-chart.js',import.meta.url),'utf8');
const source=await readFile(new URL('../templates/following-chart.js',import.meta.url),'utf8');
const {followingChartPoints,followingChart,followingChartView,followingChartWindow,buildPriceChart,priceChartLegend}=vm.runInNewContext(priceSource+'\n'+source+'\n({followingChartPoints,followingChart,followingChartView,followingChartWindow,buildPriceChart,priceChartLegend})',{
 num:(n,d=2)=>n.toFixed(d),esc:String,followingRecoveryWindows:{KR:3,US:1},indicatorHistory
});
const points=[
 {day:'2026-12-02',close:100,sma20:98,fast:98,medium:101,slow:105,volumeRatio:1.1},
 {day:'2026-12-03',close:103,sma20:99,fast:99,medium:101,slow:104,volumeRatio:1.25},
 {day:'2026-12-04',close:111,sma20:101,fast:101,medium:102,slow:103,volumeRatio:2}
];

testCases("추세추종 차트의 시장별 이력과 판정선 범위", [
  ['Korean chart uses recorded closes and ratios, preserving unavailable days and excluding future bars', ()=>{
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
  }],
  ['US chart retains older history without displaying current threshold lines for held analysis', ()=>{
   const history=points.map(p=>({...p,time:Date.parse(p.day)/1000,sma50:p.medium,sma200:p.slow,high:p.close+1,low:p.close-1,volume:500}));
   const result=followingChart({name:'US',unit:'USD',history},{missing:true,exitLine:101},'US','2026-12-05');
   assert.match(result,/2026-12-04까지의 참고 이력/);
   assert.match(result,/일별 거래량/);
   assert.doesNotMatch(result,/이탈 관찰선|NaN/);
  }],
  ['미국 차트는 수집된 밴드를 그리고 값이 불완전한 날짜를 건너뛴다', ()=>{
   const history=points.map((p,i)=>({...p,time:Date.parse(p.day)/1000,bb_middle:p.sma20,bb_lower:90+i,bb_upper:i===1?null:110+i}));
   const row={name:'US',history};
   const chartPoints=followingChartPoints(row,'US','2026-12-04');
   assert.equal(chartPoints[0].bb_lower,90);
   assert.equal(chartPoints[1].bb_lower,null);
   assert.equal(chartPoints[2].bb_upper,112);
   const result=followingChart(row,{missing:true},'US','2026-12-04');
   assert.match(result,/data-price-series="bb_upper"/);
   assert.match(result,/data-price-series="bb_lower"/);
   assert.match(result,/볼린저밴드 · SMA20 ± 2표준편차/);
   assert.doesNotMatch(result,/<polygon/);
  }],
  ['한국 차트는 앞선 종가를 포함해 20일 밴드를 날짜별로 계산한다', ()=>{
   const start=Date.parse('2026-11-01')/1000;
   const trendTrail=Array.from({length:29},(_,i)=>({time:start+i*86400+23400,close:100+i}));
   const recent=trendTrail.slice(-10).map(bar=>({day:new Date(bar.time*1000).toISOString().slice(0,10),close:bar.close}));
   const row={name:'KR',recent,reading:{trendTrail}};
   const chartPoints=followingChartPoints(row,'KR',recent.at(-2).day);
   assert.equal(chartPoints.length,9);
   assert.equal(chartPoints[0].bb_middle,109.5);
   assert.equal(chartPoints[0].bb_upper,109.5+2*Math.sqrt(33.25));
   assert.equal(chartPoints[0].bb_lower,109.5-2*Math.sqrt(33.25));
   assert.equal(chartPoints.at(-1).bb_middle,117.5);
   const unmatched=followingChartPoints({...row,recent:[...recent.slice(0,-1),{...recent.at(-1),close:200}]},'KR',recent.at(-1).day);
   assert.equal(unmatched.at(-1).bb_middle,null);
   const legacy=followingChart({...row,reading:{}},{missing:true},'KR',recent.at(-1).day);
   assert.match(legacy,/data-chart-layer="bollinger" disabled>볼린저밴드 \(자료 부족\)/);
   assert.doesNotMatch(legacy,/data-price-series="bb_upper"/);
  }],
  ['차트 탐색은 보유 이력 범위로 제한하고 과거 구간에 최신 판정선을 소급하지 않는다', ()=>{
   const first=Date.parse('2026-09-01'),history=Array.from({length:90},(_,i)=>({time:first/1000+i*86400,close:100+i,sma20:98+i,high:101+i,low:99+i,volume:200+i}));
   const day=new Date(history.at(-1).time*1000).toISOString().slice(0,10),row={symbol:'ZOOM',name:'Zoom Test',unit:'USD',history};
   const reading={missing:false,day,close:189,high60:188,exitLine:175,checks:[true,true,true,true]};
   const {available,navigation}=followingChartView(row,'US',day);
   assert.equal(available.length,90);
   assert.equal(followingChartWindow(available,30,999).start,0);
   assert.equal(followingChartWindow(available,30,-2).lag,0);
   assert.match(followingChart(row,reading,'US',day),/이탈 관찰선 · 기준일/);
   navigation.size=10;navigation.offset=20;
   const earlier=followingChart(row,reading,'US',day);
   assert.match(earlier,/10개 종가.*과거 구간/);
   assert.match(earlier,/판정 기준일/);
   assert.doesNotMatch(earlier,/이탈 관찰선 · 기준일|차트 판정 근거/);
   assert.match(followingChart({...row,symbol:'OTHER'},reading,'US',day),/60개 종가/);
  }],
]);

testCases("공통 가격 도면의 선 스타일과 볼린저 누락 구간", [
  ['공통 가격 도면에서 기간 등락 색상, 지표, 판정선을 함께 처리한다', ()=>{
   const points=[{close:100,sma20:98,bb_upper:102,bb_lower:96},{close:102,sma20:99,bb_upper:104,bb_lower:97}];
   const plot=buildPriceChart(points,{averages:[{key:'sma20',label:'SMA20',color:'#bc6c25'}],bollinger:true,levels:[{value:105,label:'기준선'}],currentLabel:true});
   assert.equal(plot.closeColor,'#c63d45');
   assert.equal(plot.overlays.length,1);
   assert.match(plot.markup,/<path data-price-series="sma20"[^>]*stroke-width="1\.2" stroke-dasharray="5 3"/);
   assert.match(plot.markup,/<path data-price-series="close"[^>]*stroke-width="2\.8" stroke-linejoin/);
   assert.match(priceChartLegend([plot.closeStyle,...plot.overlays]),/stroke-dasharray="5 3"/);
   assert.equal(plot.hasBand,true);
   assert.match(plot.markup,/<polygon/);
   assert.match(plot.markup,/기준선/);
   assert.match(plot.markup,/현재 102\.00/);
   assert.equal(buildPriceChart([...points].reverse()).closeColor,'#2867bd');
  }],
  ['Bollinger shading does not bridge missing indicator observations', ()=>{
   const point=(close,band=true)=>({close,bb_upper:band?close+2:null,bb_lower:band?close-2:null});
   const separated=buildPriceChart([point(100),point(101,false),point(102)],{bollinger:true});
   assert.doesNotMatch(separated.markup,/<polygon/);
   const runs=buildPriceChart([point(100),point(101),point(102,false),point(103),point(104)],{bollinger:true});
   assert.equal((runs.markup.match(/<polygon/g)||[]).length,2);
   assert.doesNotMatch(runs.markup,/NaN|Infinity/);
   const complete=buildPriceChart([point(100),point(101),point(102)],{bollinger:true});
   assert.equal((complete.markup.match(/<polygon/g)||[]).length,1);
  }],
]);

test('Date inspection aligns the cursor and price point with the plotted first, middle and final closes',()=>{
 for(const mobile of [false,true]){
  const handlers={},nodes=Object.fromEntries(['cursor','priceCursor','dot'].map(key=>[key,{attributes:{},setAttribute(name,value){this.attributes[name]=String(value);}}]));
  const quote={innerHTML:''},scrub={value:'',addEventListener(name,fn){handlers['scrub:'+name]=fn;},setAttribute(){}};
  const chart={querySelector(selector){return selector==='svg'?svg:selector==='[data-chart-scrub]'?scrub:selector==='[data-chart-quote]'?quote:null;},addEventListener(){}};
  const host={querySelector(){return chart;}};
  const svg={dataset:{priceMin:'90',priceMax:'120'},viewBox:{baseVal:{width:mobile?420:720}},getBoundingClientRect(){return {left:100,width:(mobile?420:720)/2};},querySelector(selector){return nodes[{'[data-chart-cursor]':'cursor','[data-chart-price-cursor]':'priceCursor','[data-chart-point]':'dot'}[selector]];},addEventListener(name,fn){handlers[name]=fn;}};
  const m=vm.runInNewContext(priceSource+'\n'+source+'\n({attachFollowingChart,priceChartBounds})',{
   $:()=>host,num:(n,d=2)=>n.toFixed(d),pct:n=>n.toFixed(2)+'%',esc:String,followingRecoveryWindows:{KR:3,US:1},matchMedia:()=>({matches:mobile}),indicatorHistory
  });
  const row={symbol:'INSPECT',unit:'KRW',recent:points};m.attachFollowingChart(row,{},'KR','2026-12-04');
  const {left,right}=m.priceChartBounds();
  for(const index of [0,1,2]){
   scrub.value=String(index);handlers['scrub:input']();const expected=left+index/(points.length-1)*(right-left);
   assert.equal(Number(nodes.cursor.attributes.x1),expected);assert.equal(Number(nodes.dot.attributes.cx),expected);
   const clientX=100+expected/2;handlers.pointermove({pointerType:'mouse',clientX});assert.equal(scrub.value,String(index));
  }
 }
});
