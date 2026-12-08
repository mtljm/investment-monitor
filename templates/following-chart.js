const followingChartOptions={KR:{range:10,averages:true,bollinger:true,guides:true,volume:true},US:{range:60,averages:true,bollinger:true,guides:true,volume:true}};
const followingChartAxis=new Intl.NumberFormat('ko-KR',{notation:'compact',maximumFractionDigits:1});
let followingChartNavigation;
function followingChartPoints(row,market,asOf){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf||''))return [];
 const korea=market==='KR',byDay=new Map();
 const dayOf=time=>{
  const date=new Date(time*1000);
  return Number.isFinite(date.getTime())?date.toISOString().slice(0,10):null;
 };
 const trail=row.reading?.trendTrail;
 // The Korean chart shows ten dates, but the daily trend trail retains the earlier closes needed for SMA20.
 const koreaBands=korea&&Array.isArray(trail)?new Map(indicatorHistory(trail).map(bar=>[dayOf(bar.time),bar])):null;
 const price=value=>Number.isFinite(value)&&value>0?value:null;
 for(const bar of (korea?row.recent:row.history)||[]){
  const day=korea?bar?.day:dayOf(bar?.time);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||day>asOf)continue;
  const close=price(bar.close),bands=korea?koreaBands?.get(day):bar;
  const {bb_lower:lower,bb_middle:middle,bb_upper:upper}=bands??{};
  const hasBand=close!==null&&bands?.close===close&&[lower,middle,upper].every(Number.isFinite)&&lower<=middle&&middle<=upper;
  const volume=korea?bar.volumeRatio:bar.volume;
  byDay.set(day,{day,close,ma20:price(bar.sma20)??(hasBand?middle:null),fast:price(korea?bar.fast:bar.sma20),
   bb_lower:hasBand?lower:null,bb_middle:hasBand?middle:null,bb_upper:hasBand?upper:null,
   medium:price(korea?bar.medium:bar.sma50),slow:price(korea?bar.slow:bar.sma200),
   high:price(bar.high),low:price(bar.low),volume:Number.isFinite(volume)&&volume>=0?volume:null});
 }
 return [...byDay.values()].sort((a,b)=>a.day.localeCompare(b.day)).slice(korea?-10:-90);
}
function followingChartWindow(available,size,offset){
 const count=Math.min(available.length,Math.max(2,size)),lag=Math.max(0,Math.min(offset,available.length-count));
 const end=available.length-lag,start=end-count;
 return {points:available.slice(start,end),start,lag,count,remaining:start};
}
function followingChartView(row,market,asOf){
 const key=market+':'+row.symbol+':'+asOf;
 if(followingChartNavigation?.key!==key)followingChartNavigation={key,size:null,offset:0,selected:null};
 const options=followingChartOptions[market],navigation=followingChartNavigation,available=followingChartPoints(row,market,asOf);
 return {options,navigation,available,...followingChartWindow(available,navigation.size??options.range,navigation.offset)};
}
function followingChart(row,reading,market,asOf,rules){
 const {options,available,points,remaining,lag,count,navigation}=followingChartView(row,market,asOf);
 const korea=market==='KR';
 const valid=points.filter(p=>p.close!==null);
 const start=valid[0]?.day,end=valid.at(-1)?.day;
 const latest=available.findLast(point=>point.close!==null)?.day;
 const current=reading.missing===false&&reading.day===asOf&&latest===asOf,showGuides=current&&end===asOf&&options.guides;
 const format=(v,d=korea?0:2)=>Number.isFinite(v)?num(v,d):'—';
 const configured=korea?rules:null;
 const periods=[configured?.fast??20,configured?.medium??50,configured?.slow??200];
 const medium='SMA'+periods[1],breakout=configured?.breakout_days??60,exitDays=configured?.exit_low_days??20;
 const volumeDays=configured?.volume_days??20,volumeMultiple=configured?.volume_multiple??1.2;
 if(valid.length<2)return '<section class="following-chart"><h3>추세추종 근거 차트</h3><p>표시할 종가 이력이 부족합니다.</p></section>';
 const averages=options.averages?[{key:'ma20',label:'SMA20',color:priceChartColors.sma20},{key:'medium',label:medium,color:priceChartColors.sma50},{key:'slow',label:'SMA'+periods[2],color:priceChartColors.sma200}]:[];
 if(options.averages&&periods[0]!==20)averages.splice(1,0,{key:'fast',label:'SMA'+periods[0],color:'#697b28'});
 if(options.bollinger&&!options.averages)averages.push({key:'bb_middle',label:'볼린저 중심선 · SMA20',color:priceChartColors.band});
 const levels=showGuides?[{value:reading.high60,label:'직전 '+breakout+'일 고가 · 기준일',color:'#2b795a'},{value:reading.exitLine,label:'이탈 관찰선 · 기준일',color:'#ad5742'}].filter(l=>Number.isFinite(l.value)&&l.value>0):[];
 const lows=showGuides&&points.length>=10&&[reading.basePreviousLow,reading.baseRecentLow].every(Number.isFinite)?[
  {value:reading.basePreviousLow,name:'앞 5일 저점',from:count-10,to:count-6,color:'#6f7d8b',dash:'3 3'},
  {value:reading.baseRecentLow,name:'최근 5일 저점',from:count-5,to:count-1,color:'#697b28',dash:'3 3'}
 ]:[];
 const plot=buildPriceChart(points,{averages,bollinger:options.bollinger,levels:[...levels,...lows].map(l=>({...l,label:undefined})),ranges:true,format:korea?v=>followingChartAxis.format(v):format});
 const {width,left,right,top,bottom,lo,hi,x,y,step}=plot;
 const legend=[plot.closeStyle,...plot.overlays];
 if(plot.hasBand)legend.push({label:'볼린저밴드 · SMA20 ± 2표준편차',color:priceChartColors.band,dash:'2 4'});
 if(plot.hasRanges)legend.push({label:'고가–저가',color:'#91a6b9'});
 legend.push(...levels.map(l=>({...l,dash:'5 4'})),...lows.map(l=>({label:l.name,color:l.color,dash:l.dash})));
 const recoveryDay=current&&reading.sma20Recovery===true&&Number.isInteger(reading.sma20CrossAge)?available.at(-1-reading.sma20CrossAge)?.day:null;
 const recoveryIndex=showGuides?points.findIndex(p=>p.day===recoveryDay):-1;
 const recovery=points[recoveryIndex]?.close!=null?'<circle cx="'+x(recoveryIndex)+'" cy="'+y(points[recoveryIndex].close)+'" r="5" fill="'+priceChartColors.sma20+'" stroke="#fff" stroke-width="2"/>':'';
 const maxVolume=!options.volume?0:Math.max(0,...points.map(p=>p.volume??0),korea&&points.some(p=>p.volume!==null)?volumeMultiple:0);
 const volumeTitle=korea?'거래량 / 직전 '+volumeDays+'일 평균':row.chartVolumeSymbol?'일별 거래량 · '+esc(row.chartVolumeSymbol)+' 대용':'일별 거래량';
 const volumeTop=bottom+28,volumeBottom=bottom+72,vy=v=>volumeBottom-v/maxVolume*(volumeBottom-volumeTop);
 const volumePane=maxVolume>0?'<text x="'+left+'" y="'+(bottom+17)+'">'+volumeTitle+'</text>'+points.map((p,i)=>p.volume!==null?
  '<rect x="'+Math.min(right-step*.62,Math.max(left,x(i)-step*.31))+'" y="'+vy(p.volume)+'" width="'+(step*.62)+'" height="'+(volumeBottom-vy(p.volume))+'" rx="1" fill="'+(points[i-1]?.close>0&&p.close!==null?p.close>=points[i-1].close?'#b36f73':'#527da9':'#58748e')+'"/>' :'').join('')+(korea?'<line x1="'+left+'" x2="'+right+'" y1="'+vy(volumeMultiple)+'" y2="'+vy(volumeMultiple)+'" stroke="#80cfa1" stroke-dasharray="5 4"/>':''):'';
 const dateY=(maxVolume>0?volumeBottom:bottom)+18;
 const cursorBottom=maxVolume>0?volumeBottom:bottom;
 const dateLabels=[0,Math.floor((points.length-1)/2),points.length-1];
 const recoveryWindow=followingRecoveryWindows[market];
 const base=reading.baseStable;
 const verdict=value=>value===true?'충족':value===false?'미충족':'확인 불가';
 const baseText=verdict(base)+' · 저점 '+format(reading.basePreviousLow)+' → '+format(reading.baseRecentLow)+' · 변동폭 '+format(reading.basePreviousRangePct,1)+'% → '+format(reading.baseRecentRangePct,1)+'%';
 const reclaim=verdict(recoveryWindow===1?reading.sma20Cross:reading.sma20Recovery)+' · 종가 '+format(reading.close)+' / SMA20 '+format(reading.sma20)+(recoveryDay?' · 돌파일 '+recoveryDay:'');
 const exit=verdict(Number.isFinite(reading.exitLine)?!reading.breached:null)+' · 관찰선 '+format(reading.exitLine)+' ('+medium+'와 직전 '+exitDays+'일 저가 중 높은 값)';
 const volume=verdict(Number.isFinite(reading.volumeRatio)?reading.checks[3]:null)+' · '+format(reading.volumeRatio,2)+'배 / 기준 '+volumeMultiple+'배'+(!korea&&reading.volumeSource?' · '+reading.volumeSource:'');
 const relative=verdict(Number.isFinite(reading.relative20)?reading.checks[4]:null)+' · '+format(reading.relative20,2)+'%p / 기준 '+configured?.relative_min_pct+'%p';
 const evidence=[['저점 안정',baseText], [recoveryWindow===1?'SMA20 당일 돌파':'SMA20 최근 3거래일 회복 · 현재 ±0.5%',reclaim],['직전 '+breakout+'일 고가 돌파',verdict(Number.isFinite(reading.high60)?reading.checks[2]:null)+' · 종가 '+format(reading.close)+' / 기준 고가 '+format(reading.high60)],['이탈 관찰선 유지',exit],['거래량 증가',volume]];
 if(korea)evidence.push(['소속 지수 대비 '+configured?.relative_days+'일',relative]);
 const rangesAvailable=[10,30,60,90].filter((n,i,all)=>i===0||available.length>all[i-1]);
 const selectedRange=rangesAvailable.find(n=>n>=options.range)??rangesAvailable.at(-1);
 const customRange=navigation.size!==null||lag>0;
 const rangeTools=rangesAvailable.length>1?'<label>표시 범위 <select data-following-range aria-label="추세추종 차트 일봉 표시 범위">'+(customRange?'<option selected disabled>'+count+'개 일봉 · 탐색 중</option>':'')+rangesAvailable.map(n=>'<option value="'+n+'" '+(!customRange&&n===selectedRange?'selected':'')+'>'+Math.min(n,available.length)+'개 일봉</option>').join('')+'</select></label>':'';
 const minZoom=Math.min(available.length,5);
 const tools=[['older','←','이전 구간',remaining===0],['newer','→','다음 구간',lag===0],['in','+','확대',count<=minZoom],['out','−','축소',count>=available.length],['reset','초기화','차트 확대·이동 초기화',navigation.size===null&&lag===0]];
 const navigationTools='<div class="following-chart-navigation" role="group" aria-label="차트 확대와 이동">'+tools.map(([id,label,description,disabled])=>'<button type="button" data-chart-action="'+id+'" aria-label="'+description+'" title="'+description+'" aria-disabled="'+disabled+'">'+label+'</button>').join('')+'</div>';
 const layers=[['averages','이동평균',true],['guides','판정선',current],['volume','거래량',available.some(p=>p.volume!==null)]].filter(([, ,exists])=>exists);
 const bandsAvailable=available.some(p=>p.bb_middle!==null);
 layers.splice(1,0,['bollinger',bandsAvailable?'볼린저밴드':'볼린저밴드 (자료 부족)',bandsAvailable]);
 const layerTools='<div class="chart-controls following-chart-layers" role="group" aria-label="차트 표시 항목">'+rangeTools+layers.map(([key,label,enabled])=>'<label><input type="checkbox" data-chart-layer="'+key+'"'+(enabled?(options[key]?' checked':''):' disabled')+'>'+label+'</label>').join('')+'</div>';
 return '<section class="following-chart"><header class="following-chart-header"><h3>추세추종 근거 차트</h3></header><p class="research-meta">'+
  (current?'판정 기준일 '+esc(asOf):'판정 보류 · 아래는 '+esc(latest)+'까지의 참고 이력')+
  ' · '+valid.length+'개 종가'+(lag?' · 과거 구간':'')+
  '</p><div class="following-chart-tools">'+layerTools+navigationTools+'</div><div class="price-chart-plot following-chart-plot"><div class="following-chart-quote" data-chart-quote></div><svg data-price-min="'+lo+'" data-price-max="'+hi+'" viewBox="0 0 '+width+' '+(dateY+10)+'" role="img" aria-label="'+esc(row.name)+' 가격 차트, '+esc(start)+'부터 '+esc(end)+'까지">'+plot.markup+recovery+volumePane+
  '<line data-chart-cursor x1="'+x(points.length-1)+'" x2="'+x(points.length-1)+'" y1="'+top+'" y2="'+cursorBottom+'" stroke="#728699" stroke-dasharray="4 4"/>'+
  '<line data-chart-price-cursor x1="'+left+'" x2="'+right+'" stroke="#728699" stroke-dasharray="4 4" visibility="hidden"/><circle data-chart-point r="4" fill="'+plot.closeColor+'" stroke="#fff" stroke-width="1.5" visibility="hidden"/>'+
  dateLabels.filter((i,j)=>j===0||i!==dateLabels[j-1]).map(i=>'<text x="'+(i===0?left:i===points.length-1?right:x(i))+'" y="'+dateY+'" text-anchor="'+(i===0?'start':i===points.length-1?'end':'middle')+'">'+points[i].day.slice(5)+'</text>').join('')+'</svg>'+
  '<label class="following-chart-scrub">날짜 탐색 <input type="range" min="0" max="'+(points.length-1)+'" value="'+(points.length-1)+'" data-chart-scrub></label>'+
  priceChartLegend(legend)+'</div>'+
  (current&&end===asOf?'<details class="following-chart-rationale"><summary>차트 판정 근거 · '+esc(asOf)+'</summary><dl class="following-chart-explanation">'+evidence.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl></details>':'')+'</section>';
}

function attachFollowingChart(row,reading,market,asOf,rules){
 const host=$('following-detail'),chart=host.querySelector('.following-chart'),svg=chart?.querySelector('svg');
 if(!svg)return;
 const {options,navigation,available,points,start,lag,count}=followingChartView(row,market,asOf);
 const scrub=chart.querySelector('[data-chart-scrub]'),quote=chart.querySelector('[data-chart-quote]');
 const cursor=svg.querySelector('[data-chart-cursor]'),priceCursor=svg.querySelector('[data-chart-price-cursor]');
 const dot=svg.querySelector('[data-chart-point]'),{left,right,top,bottom}=priceChartBounds();
 const min=Number(svg.dataset.priceMin),max=Number(svg.dataset.priceMax);
 const format=value=>Number.isFinite(value)?num(value,market==='KR'?0:2):'—';
 let drag=null;
 function select(index){
  const point=points[index],before=available[start+index-1],price=point.close;
  const change=price!==null&&before?.close>0?(price/before.close-1)*100:null;
  const close=format(price)+(price!==null?' '+(row.unit||''):'');
  const volume=market==='KR'?num(point.volume,2)+'배':num(point.volume,0)+'주';
  const values=[['거래일',point.day],['종가',close]];
  if(point.high!==null||point.low!==null)values.push(['고가 / 저가',format(point.high)+' / '+format(point.low)]);
  if(point.ma20!==null)values.push(['SMA20',format(point.ma20)]);
  if(options.bollinger&&point.bb_middle!==null)values.push(['볼린저 상단 / 하단',format(point.bb_upper)+' / '+format(point.bb_lower)]);
  if(point.volume!==null)values.push([row.chartVolumeSymbol?'거래량 · '+row.chartVolumeSymbol:'거래량',volume]);
  quote.innerHTML=values.map(([label,value],i)=>'<span class="'+(i===0?'quote-date':i===1?'quote-price':'quote-stat')+'"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong>'+(i===1&&change!==null?'<b class="'+(change>0?'quote-up':change<0?'quote-down':'')+'">'+esc(pct(change))+'</b>':'')+'</span>').join('');
  scrub.value=String(index);
  scrub.setAttribute('aria-valuetext',values.map(pair=>pair.join(' ')).join(' · ')+(change===null?'':' · 전일 대비 '+pct(change)));
  navigation.selected=point.day;
  const x=left+index*(right-left)/(count-1),visibility=price===null?'hidden':'visible';
  cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);
  priceCursor.setAttribute('visibility',visibility);dot.setAttribute('visibility',visibility);
  if(price!==null){
   const y=bottom-(price-min)/(max-min)*(bottom-top);
   priceCursor.setAttribute('y1',y);priceCursor.setAttribute('y2',y);
   dot.setAttribute('cx',x);dot.setAttribute('cy',y);
  }
 }
 function plotX(event){
  const rect=svg.getBoundingClientRect();
  return (event.clientX-rect.left)*svg.viewBox.baseVal.width/rect.width;
 }
 function pointAt(x){
  if(x<left||x>right||!Number.isFinite(x))return;
  select(Math.min(count-1,Math.round((x-left)/(right-left)*(count-1))));
 }
 function redraw(focus){
  const rationaleOpen=chart.querySelector('.following-chart-rationale')?.open;
  chart.outerHTML=followingChart(row,reading,market,asOf,rules);
  attachFollowingChart(row,reading,market,asOf,rules);
  const rationale=host.querySelector('.following-chart-rationale');if(rationaleOpen&&rationale)rationale.open=true;
  if(focus)host.querySelector(focus)?.focus({preventScroll:true});
 }
 function reset(){
  navigation.size=null;navigation.offset=0;navigation.selected=null;
 }
 function pan(shift,focus){
  const next=followingChartWindow(available,count,lag+shift);
  if(next.lag!==lag){navigation.offset=next.lag;navigation.selected=null;redraw(focus);}
 }
 scrub.addEventListener('input',()=>select(Number(scrub.value)));
 svg.addEventListener('pointermove',event=>{
  if(event.pointerType==='mouse'&&!drag)pointAt(plotX(event));
 });
 svg.addEventListener('pointerdown',event=>{
  const x=plotX(event);
  pointAt(x);
  if(event.pointerType==='mouse'&&event.button===0&&x>=left&&x<=right){
   drag={id:event.pointerId,x};
   svg.setPointerCapture(event.pointerId);
  }
 });
 svg.addEventListener('pointerup',event=>{
  if(drag?.id!==event.pointerId)return;
  const distance=plotX(event)-drag.x;
  drag=null;
  if(Math.abs(distance)>12)pan(Math.round(distance/(right-left)*count));
 });
 svg.addEventListener('lostpointercapture',()=>{drag=null;});
 chart.addEventListener('click',event=>{
  const button=event.target.closest('button[data-chart-action]');
  if(!button||button.getAttribute('aria-disabled')==='true')return;
  const action=button.dataset.chartAction,focus='[data-chart-action="'+action+'"]';
  const movement=Math.max(1,Math.floor(count/2));
  if(action==='older'||action==='newer'){pan(action==='older'?movement:-movement,focus);return;}
  if(action==='reset')reset();
  else {
   navigation.size=action==='in'?Math.max(5,Math.floor(count*.67)):Math.min(available.length,Math.ceil(count*1.5));
   navigation.offset=followingChartWindow(available,navigation.size,lag).lag;
  }
  redraw(focus);
 });
 chart.addEventListener('change',event=>{
  if(event.target.hasAttribute('data-following-range')){options.range=Number(event.target.value);storeDisplayPreferences();reset();redraw('[data-following-range]');return;}
  const layer=event.target.dataset.chartLayer;
  if(layer){options[layer]=event.target.checked;storeDisplayPreferences();redraw('[data-chart-layer="'+layer+'"]');}
 });
 const selected=points.findIndex(point=>point.day===navigation.selected);
 select(selected>=0?selected:count-1);
}
