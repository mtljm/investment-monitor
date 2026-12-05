const followingChartOptions={KR:{range:10,averages:true,guides:true,volume:true},US:{range:60,averages:true,guides:true,volume:true}};
function followingChartBounds(){
 const compact=typeof matchMedia==='function'&&matchMedia('(max-width:760px)').matches;
 return compact?{width:400,left:13,right:337,top:15,bottom:214}:{width:640,left:15,right:568,top:17,bottom:198};
}
const followingChartAxis=new Intl.NumberFormat('ko-KR',{notation:'compact',maximumFractionDigits:1});
let followingChartNavigation;
function followingChartPoints(row,market,asOf){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf||''))return [];
 const korea=market==='KR',byDay=new Map();
 for(const bar of (korea?row.recent:row.history)||[]){
  const timestamp=new Date(bar?.time*1000);
  const day=korea?bar?.day:Number.isFinite(timestamp.getTime())?timestamp.toISOString().slice(0,10):null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||day>asOf)continue;
  const price=value=>Number.isFinite(value)&&value>0?value:null;
  const volume=korea?bar.volumeRatio:bar.volume;
  byDay.set(day,{day,close:price(bar.close),ma20:price(bar.sma20),fast:price(korea?bar.fast:bar.sma20),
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
 const series=[['close','종가','#71e3d2'],['ma20','SMA20','#ffbf77'],['medium',medium,'#b7a5f6'],['slow','SMA'+periods[2],'#83b8ff']];
 if(periods[0]!==20)series.splice(2,0,['fast','SMA'+periods[0],'#c1d98a']);
 const plotted=series.filter(([key])=>(options.averages||key==='close')&&points.some(p=>p[key]!==null));
 const levels=showGuides?[[reading.high60,'직전 '+breakout+'일 고가','#80cfa1'],[reading.exitLine,'이탈 관찰선','#fa9d95']].filter(([v])=>Number.isFinite(v)&&v>0):[];
 const baseLows=showGuides&&points.length>=10?[reading.basePreviousLow,reading.baseRecentLow].filter(v=>Number.isFinite(v)&&v>0):[];
 const values=points.flatMap(p=>[...plotted.map(([key])=>p[key]),p.high,p.low]).filter(Number.isFinite).concat(levels.map(([v])=>v),baseLows);
 const min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.06,max*.005);
 const {width,left,right,top,bottom}=followingChartBounds(),step=(right-left)/points.length;
 const x=i=>left+(i+.5)*step,y=v=>bottom-(v-min+pad)/(max-min+2*pad)*(bottom-top);
 const grid=Array.from({length:4},(_,i)=>{
  const value=min-pad+(max-min+2*pad)*i/3,py=y(value);
  return '<line x1="'+left+'" x2="'+right+'" y1="'+py+'" y2="'+py+'" stroke="#2b3a4c"/><text x="'+(right+8)+'" y="'+(py+4)+'">'+(korea?followingChartAxis.format(value):format(value))+'</text>';
 }).join('');
 const ranges=points.map((p,i)=>p.high!==null&&p.low!==null&&p.high>=p.low?
  '<line x1="'+x(i)+'" x2="'+x(i)+'" y1="'+y(p.high)+'" y2="'+y(p.low)+'" stroke="#6f879f" opacity=".48"/>' :'').join('');
 const lowWindow=showGuides&&Number.isFinite(reading.baseRecentLow)&&Number.isFinite(reading.basePreviousLow)&&points.length>=10?
  [[points.length-10,reading.basePreviousLow,'#a6b6c6'],[points.length-5,reading.baseRecentLow,'#c2d887']].map(([i,v,color])=>
   v<min-pad||v>max+pad?'':'<line x1="'+x(i)+'" x2="'+x(i+4)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="'+color+'" stroke-width="3" stroke-dasharray="3 3"/>').join(''):'';
 const fills=[];
 let segment=[];
 points.forEach((point,i)=>{
  if(point.close!==null)segment.push([x(i),y(point.close)]);
  if((point.close===null||i===points.length-1)&&segment.length){
   const area=segment.map(([px,py],j)=>(j?'L':'M')+px+' '+py).join(' ')+' L'+segment.at(-1)[0]+' '+bottom+' L'+segment[0][0]+' '+bottom+' Z';
   fills.push('<path d="'+area+'" fill="url(#following-price-fill)"/>');segment=[];
  }
 });
 const lines=plotted.map(([key,,color])=>{
  let previous=false;
  const path=points.map((p,i)=>{
   const value=p[key],point=value===null?'':(previous?'L':'M')+x(i).toFixed(2)+' '+y(value).toFixed(2);
   previous=value!==null;
   return point;
  }).join(' ');
  return '<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="'+(key==='close'?2.25:1.05)+'" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>';
 }).join('');
 const thresholds=levels.map(([value,,color])=>'<line x1="'+left+'" x2="'+right+'" y1="'+y(value)+'" y2="'+y(value)+'" stroke="'+color+'" stroke-width="2" stroke-dasharray="7 5"/>').join('');
 const recoveryDay=current&&reading.sma20Recovery===true&&Number.isInteger(reading.sma20CrossAge)?available.at(-1-reading.sma20CrossAge)?.day:null;
 const recoveryIndex=showGuides?points.findIndex(p=>p.day===recoveryDay):-1;
 const recovery=points[recoveryIndex]?.close!=null?'<circle cx="'+x(recoveryIndex)+'" cy="'+y(points[recoveryIndex].close)+'" r="5" fill="#ffbf77" stroke="#fff" stroke-width="2"/>':'';
 const maxVolume=!options.volume?0:Math.max(0,...points.map(p=>p.volume??0),korea&&points.some(p=>p.volume!==null)?volumeMultiple:0);
 const volumeTitle=korea?'거래량 / 직전 '+volumeDays+'일 평균':row.chartVolumeSymbol?'일별 거래량 · '+esc(row.chartVolumeSymbol)+' 대용':'일별 거래량';
 const volumeTop=bottom+28,volumeBottom=bottom+72,vy=v=>volumeBottom-v/maxVolume*(volumeBottom-volumeTop);
 const volumePane=maxVolume>0?'<text x="'+left+'" y="'+(bottom+17)+'">'+volumeTitle+'</text>'+points.map((p,i)=>p.volume!==null?
  '<rect x="'+(x(i)-step*.32)+'" y="'+vy(p.volume)+'" width="'+(step*.64)+'" height="'+(volumeBottom-vy(p.volume))+'" rx="1" fill="'+(points[i-1]?.close>0&&p.close!==null?p.close>=points[i-1].close?'#b36f73':'#527da9':'#58748e')+'"/>' :'').join('')+(korea?'<line x1="'+left+'" x2="'+right+'" y1="'+vy(volumeMultiple)+'" y2="'+vy(volumeMultiple)+'" stroke="#80cfa1" stroke-dasharray="5 4"/>':''):'';
 const dateY=(maxVolume>0?volumeBottom:bottom)+18;
 const cursorBottom=maxVolume>0?volumeBottom:bottom;
 const dateLabels=[0,Math.floor((points.length-1)/2),points.length-1];
 const legend=[...plotted.map(([,label,color])=>[label,color]),...(ranges?[['고가–저가','#91a6b9']]:[]),...levels.map(([,label,color])=>[label+' · 기준일',color,true]),...(lowWindow?[['앞 5일 저점','#a6b6c6',true],['최근 5일 저점','#c2d887',true]]:[])];
 const recoveryWindow=followingRecoveryWindows[market];
 const base=reading.baseStable;
 const verdict=value=>value===true?'충족':value===false?'미충족':'확인 불가';
 const baseText=verdict(base)+' · 저점 '+format(reading.basePreviousLow)+' → '+format(reading.baseRecentLow)+' · 변동폭 '+format(reading.basePreviousRangePct,1)+'% → '+format(reading.baseRecentRangePct,1)+'%';
 const reclaim=verdict(recoveryWindow===1?reading.sma20Cross:reading.sma20Recovery)+' · 종가 '+format(reading.close)+' / SMA20 '+format(reading.sma20)+(recoveryDay?' · 돌파일 '+recoveryDay:'');
 const exit=verdict(Number.isFinite(reading.exitLine)?!reading.breached:null)+' · 관찰선 '+format(reading.exitLine)+' ('+medium+'와 직전 '+exitDays+'일 저가 중 높은 값)';
 const volume=verdict(Number.isFinite(reading.volumeRatio)?reading.checks[3]:null)+' · '+format(reading.volumeRatio,2)+'배 / 기준 '+volumeMultiple+'배'+(!korea&&reading.volumeSource?' · '+reading.volumeSource:'');
 const relative=verdict(Number.isFinite(reading.relative20)?reading.checks[4]:null)+' · '+format(reading.relative20,2)+'%p / 기준 '+configured?.relative_min_pct+'%p';
 const evidence=[['저점 안정',baseText], [recoveryWindow===1?'SMA20 당일 돌파':'SMA20 최근 3거래일 회복',reclaim],['직전 '+breakout+'일 고가 돌파',verdict(Number.isFinite(reading.high60)?reading.checks[2]:null)+' · 종가 '+format(reading.close)+' / 기준 고가 '+format(reading.high60)],['이탈 관찰선 유지',exit],['거래량 증가',volume]];
 if(korea)evidence.push(['소속 지수 대비 '+configured?.relative_days+'일',relative]);
 const rangesAvailable=[10,30,60,90].filter((n,i,all)=>i===0||available.length>all[i-1]);
 const selectedRange=rangesAvailable.find(n=>n>=options.range)??rangesAvailable.at(-1);
 const rangeTools=rangesAvailable.length>1?'<div class="following-chart-range" role="group" aria-label="차트 표시 기간">'+rangesAvailable.map(n=>'<button type="button" data-chart-range="'+n+'" aria-pressed="'+(n===selectedRange&&navigation.size===null&&lag===0)+'">'+Math.min(n,available.length)+'일봉</button>').join('')+'</div>':'';
 const minZoom=Math.min(available.length,5);
 const tools=[['older','←','이전 구간',remaining===0],['newer','→','다음 구간',lag===0],['in','+','확대',count<=minZoom],['out','−','축소',count>=available.length],['reset','초기화','차트 확대·이동 초기화',navigation.size===null&&lag===0]];
 const navigationTools='<div class="following-chart-navigation" role="group" aria-label="차트 확대와 이동">'+tools.map(([id,label,description,disabled])=>'<button type="button" data-chart-action="'+id+'" aria-label="'+description+'" title="'+description+'" aria-disabled="'+disabled+'">'+label+'</button>').join('')+'</div>';
 const layers=[['averages','이동평균',true],['guides','판정선',current],['volume','거래량',available.some(p=>p.volume!==null)]].filter(([, ,exists])=>exists);
 const layerTools='<div class="following-chart-layers" role="group" aria-label="차트 표시 항목">'+layers.map(([key,label])=>'<label><input type="checkbox" data-chart-layer="'+key+'"'+(options[key]?' checked':'')+'>'+label+'</label>').join('')+'</div>';
 return '<section class="following-chart"><header class="following-chart-header"><h3>추세추종 근거 차트</h3>'+rangeTools+'</header><p class="research-meta">'+
  (current?'판정 기준일 '+esc(asOf):'판정 보류 · 아래는 '+esc(latest)+'까지의 참고 이력')+
  ' · '+valid.length+'개 종가'+(lag?' · 과거 구간':'')+
  '</p><div class="following-chart-tools">'+layerTools+navigationTools+'</div><div class="following-chart-plot"><div class="following-chart-quote" data-chart-quote></div><svg data-price-min="'+(min-pad)+'" data-price-max="'+(max+pad)+'" viewBox="0 0 '+width+' '+(dateY+10)+'" role="img" aria-label="'+esc(row.name)+' 가격 차트, '+esc(start)+'부터 '+esc(end)+'까지"><defs><linearGradient id="following-price-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#71e3d2" stop-opacity=".2"/><stop offset="1" stop-color="#71e3d2" stop-opacity=".015"/></linearGradient></defs>'+grid+fills.join('')+ranges+thresholds+lowWindow+lines+recovery+volumePane+
  '<line data-chart-cursor x1="'+x(points.length-1)+'" x2="'+x(points.length-1)+'" y1="'+top+'" y2="'+cursorBottom+'" stroke="#869db3" stroke-dasharray="4 4"/>'+
  '<line data-chart-price-cursor x1="'+left+'" x2="'+right+'" stroke="#869db3" stroke-dasharray="4 4" visibility="hidden"/><circle data-chart-point r="4" fill="#71e3d2" stroke="#142132" stroke-width="1.5" visibility="hidden"/>'+
  dateLabels.filter((i,j)=>j===0||i!==dateLabels[j-1]).map(i=>'<text x="'+(i===0?left:i===points.length-1?right:x(i))+'" y="'+dateY+'" text-anchor="'+(i===0?'start':i===points.length-1?'end':'middle')+'">'+points[i].day.slice(5)+'</text>').join('')+'</svg>'+
  '<label class="following-chart-scrub">날짜 탐색 <input type="range" min="0" max="'+(points.length-1)+'" value="'+(points.length-1)+'" data-chart-scrub></label>'+
  '<ul class="following-chart-legend">'+legend.map(([label,color,dashed])=>'<li><span style="--series-color:'+color+';--series-style:'+(dashed?'dashed':'solid')+'"></span>'+label+'</li>').join('')+'</ul></div>'+
  (current?'<details class="following-chart-rationale"><summary>차트 판정 근거</summary><dl class="following-chart-explanation">'+evidence.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl></details>':'')+'</section>';
}

function attachFollowingChart(row,reading,market,asOf,rules){
 const host=$('following-detail'),chart=host.querySelector('.following-chart'),svg=chart?.querySelector('svg');
 if(!svg)return;
 const {options,navigation,available,points,start,lag,count}=followingChartView(row,market,asOf);
 const scrub=chart.querySelector('[data-chart-scrub]'),quote=chart.querySelector('[data-chart-quote]');
 const cursor=svg.querySelector('[data-chart-cursor]'),priceCursor=svg.querySelector('[data-chart-price-cursor]');
 const dot=svg.querySelector('[data-chart-point]'),{left,right,top,bottom}=followingChartBounds();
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
  if(point.volume!==null)values.push([row.chartVolumeSymbol?'거래량 · '+row.chartVolumeSymbol:'거래량',volume]);
  quote.innerHTML=values.map(([label,value],i)=>'<span class="'+(i===0?'quote-date':i===1?'quote-price':'quote-stat')+'"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong>'+(i===1&&change!==null?'<b class="'+(change>0?'quote-up':change<0?'quote-down':'')+'">'+esc(pct(change))+'</b>':'')+'</span>').join('');
  scrub.value=String(index);
  scrub.setAttribute('aria-valuetext',values.map(pair=>pair.join(' ')).join(' · ')+(change===null?'':' · 전일 대비 '+pct(change)));
  navigation.selected=point.day;
  const x=left+(index+.5)*(right-left)/count,visibility=price===null?'hidden':'visible';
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
  select(Math.min(count-1,Math.floor((x-left)/(right-left)*count)));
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
  const range=event.target.closest('button[data-chart-range]')?.dataset.chartRange;
  if(range){options.range=Number(range);reset();redraw('[data-chart-range="'+range+'"]');return;}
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
  const layer=event.target.dataset.chartLayer;
  if(layer){options[layer]=event.target.checked;redraw('[data-chart-layer="'+layer+'"]');}
 });
 const selected=points.findIndex(point=>point.day===navigation.selected);
 select(selected>=0?selected:count-1);
}
