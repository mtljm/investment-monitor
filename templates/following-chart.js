const followingChartOptions={KR:{range:10,averages:true,guides:true,volume:true},US:{range:60,averages:true,guides:true,volume:true}};
const followingChartBounds={left:84,right:625};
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
 return [...byDay.values()].sort((a,b)=>a.day.localeCompare(b.day)).slice(korea?-10:-60);
}
function followingChart(row,reading,market,asOf,rules){
 const options=followingChartOptions[market],available=followingChartPoints(row,market,asOf),points=available.slice(-options.range);
 const korea=market==='KR';
 const valid=points.filter(p=>p.close!==null);
 const start=valid[0]?.day,end=valid.at(-1)?.day;
 const current=reading.missing===false&&reading.day===asOf&&end===asOf;
 const format=(v,d=korea?0:2)=>Number.isFinite(v)?num(v,d):'—';
 const configured=korea?rules:null;
 const periods=[configured?.fast??20,configured?.medium??50,configured?.slow??200];
 const medium='SMA'+periods[1],breakout=configured?.breakout_days??60,exitDays=configured?.exit_low_days??20;
 const volumeDays=configured?.volume_days??20,volumeMultiple=configured?.volume_multiple??1.2;
 if(valid.length<2)return '<section class="following-chart"><h3>추세추종 근거 차트</h3><p>표시할 종가 이력이 부족합니다.</p></section>';
 const series=[['close','종가','#172e42'],['ma20','SMA20','#a55d13'],['medium',medium,'#7557a8'],['slow','SMA'+periods[2],'#127287']];
 if(periods[0]!==20)series.splice(2,0,['fast','SMA'+periods[0],'#5c702c']);
 const plotted=series.filter(([key])=>(options.averages||key==='close')&&points.some(p=>p[key]!==null));
 const levels=current&&options.guides?[[reading.high60,'직전 '+breakout+'일 고가','#197255'],[reading.exitLine,'이탈 관찰선','#b54e34']].filter(([v])=>Number.isFinite(v)&&v>0):[];
 const baseLows=current&&options.guides?[reading.basePreviousLow,reading.baseRecentLow].filter(v=>Number.isFinite(v)&&v>0):[];
 const values=points.flatMap(p=>[...plotted.map(([key])=>p[key]),p.high,p.low]).filter(Number.isFinite).concat(levels.map(([v])=>v),baseLows);
 const min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.06,max*.005);
 const {left,right}=followingChartBounds,top=16,bottom=184,step=(right-left)/points.length;
 const x=i=>left+(i+.5)*step,y=v=>bottom-(v-min+pad)/(max-min+2*pad)*(bottom-top);
 const grid=Array.from({length:4},(_,i)=>{
  const value=min-pad+(max-min+2*pad)*i/3,py=y(value);
  return '<line x1="'+left+'" x2="'+right+'" y1="'+py+'" y2="'+py+'" stroke="#dbe4ea"/><text x="'+(left-7)+'" y="'+(py+4)+'" text-anchor="end">'+format(value)+'</text>';
 }).join('');
 const ranges=points.map((p,i)=>p.high!==null&&p.low!==null&&p.high>=p.low?
  '<line x1="'+x(i)+'" x2="'+x(i)+'" y1="'+y(p.high)+'" y2="'+y(p.low)+'" stroke="#a8bac5"/>' :'').join('');
 const lowWindow=current&&options.guides&&Number.isFinite(reading.baseRecentLow)&&Number.isFinite(reading.basePreviousLow)&&points.length>=10?
  [[points.length-10,reading.basePreviousLow,'#687c8a'],[points.length-5,reading.baseRecentLow,'#657b2c']].map(([i,v,color])=>
   v<min-pad||v>max+pad?'':'<line x1="'+x(i)+'" x2="'+x(i+4)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="'+color+'" stroke-width="3" stroke-dasharray="3 3"/>').join(''):'';
 const lines=plotted.map(([key,,color])=>{
  let previous=false;
  const path=points.map((p,i)=>{
   const value=p[key],point=value===null?'':(previous?'L':'M')+x(i).toFixed(2)+' '+y(value).toFixed(2);
   previous=value!==null;
   return point;
  }).join(' ');
  return '<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="'+(key==='close'?2.6:1.8)+'" stroke-linejoin="round"/>';
 }).join('');
 const thresholds=levels.map(([value,,color])=>'<line x1="'+left+'" x2="'+right+'" y1="'+y(value)+'" y2="'+y(value)+'" stroke="'+color+'" stroke-width="2" stroke-dasharray="7 5"/>').join('');
 const recoveryIndex=current&&reading.sma20Recovery===true&&Number.isInteger(reading.sma20CrossAge)?points.length-1-reading.sma20CrossAge:-1;
 const recovery=points[recoveryIndex]?.close!=null?'<circle cx="'+x(recoveryIndex)+'" cy="'+y(points[recoveryIndex].close)+'" r="5" fill="#a55d13" stroke="#fff" stroke-width="2"/>':'';
 const maxVolume=!options.volume?0:Math.max(0,...points.map(p=>p.volume??0),korea&&points.some(p=>p.volume!==null)?volumeMultiple:0);
 const volumeTitle=korea?'거래량 / 직전 '+volumeDays+'일 평균':row.chartVolumeSymbol?'일별 거래량 · '+esc(row.chartVolumeSymbol)+' 대용':'일별 거래량';
 const volumeTop=221,volumeBottom=266,vy=v=>volumeBottom-v/maxVolume*(volumeBottom-volumeTop);
 const volumePane=maxVolume>0?'<text x="'+left+'" y="211">'+volumeTitle+'</text>'+points.map((p,i)=>p.volume!==null?
  '<rect x="'+(x(i)-step*.31)+'" y="'+vy(p.volume)+'" width="'+(step*.62)+'" height="'+(volumeBottom-vy(p.volume))+'" fill="#7797a7"/>' :'').join('')+(korea?'<line x1="'+left+'" x2="'+right+'" y1="'+vy(volumeMultiple)+'" y2="'+vy(volumeMultiple)+'" stroke="#197255" stroke-dasharray="5 4"/>':''):'';
 const dateY=maxVolume>0?286:205;
 const cursorBottom=maxVolume>0?volumeBottom:bottom;
 const dateLabels=[0,Math.floor((points.length-1)/2),points.length-1];
 const legend=[...plotted.map(([,label,color])=>[label,color]),...levels.map(([,label,color])=>[label+' · 기준일',color,true]),...(lowWindow?[['앞 5일 저점','#687c8a',true],['최근 5일 저점','#657b2c',true]]:[])];
 const recoveryWindow=followingRecoveryWindows[market];
 const base=reading.baseStable;
 const verdict=value=>value===true?'충족':value===false?'미충족':'확인 불가';
 const baseText=verdict(base)+' · 저점 '+format(reading.basePreviousLow)+' → '+format(reading.baseRecentLow)+' · 변동폭 '+format(reading.basePreviousRangePct,1)+'% → '+format(reading.baseRecentRangePct,1)+'%';
 const reclaim=verdict(recoveryWindow===1?reading.sma20Cross:reading.sma20Recovery)+' · 종가 '+format(reading.close)+' / SMA20 '+format(reading.sma20)+(recovery?' · 돌파일 '+points[recoveryIndex].day:'');
 const exit=verdict(Number.isFinite(reading.exitLine)?!reading.breached:null)+' · 관찰선 '+format(reading.exitLine)+' ('+medium+'와 직전 '+exitDays+'일 저가 중 높은 값)';
 const volume=verdict(Number.isFinite(reading.volumeRatio)?reading.checks[3]:null)+' · '+format(reading.volumeRatio,2)+'배 / 기준 '+volumeMultiple+'배'+(!korea&&reading.volumeSource?' · '+reading.volumeSource:'');
 const relative=verdict(Number.isFinite(reading.relative20)?reading.checks[4]:null)+' · '+format(reading.relative20,2)+'%p / 기준 '+configured?.relative_min_pct+'%p';
 const evidence=[['저점 안정',baseText], [recoveryWindow===1?'SMA20 당일 돌파':'SMA20 최근 3거래일 회복',reclaim],['직전 '+breakout+'일 고가 돌파',verdict(Number.isFinite(reading.high60)?reading.checks[2]:null)+' · 종가 '+format(reading.close)+' / 기준 고가 '+format(reading.high60)],['이탈 관찰선 유지',exit],['거래량 증가',volume]];
 if(korea)evidence.push(['소속 지수 대비 '+configured?.relative_days+'일',relative]);
 const rangesAvailable=[10,30,60].filter((n,i,all)=>i===0||available.length>all[i-1]);
 const selectedRange=rangesAvailable.find(n=>n>=options.range)??rangesAvailable.at(-1);
 const rangeTools=rangesAvailable.length>1?'<div class="following-chart-range" role="group" aria-label="차트 표시 기간">'+rangesAvailable.map(n=>'<button type="button" data-chart-range="'+n+'" aria-pressed="'+(n===selectedRange)+'">'+Math.min(n,available.length)+'일봉</button>').join('')+'</div>':'';
 const layers=[['averages','이동평균',true],['guides','판정선',current],['volume','거래량',available.some(p=>p.volume!==null)]].filter(([, ,exists])=>exists);
 const layerTools='<div class="following-chart-layers" role="group" aria-label="차트 표시 항목">'+layers.map(([key,label])=>'<label><input type="checkbox" data-chart-layer="'+key+'"'+(options[key]?' checked':'')+'>'+label+'</label>').join('')+'</div>';
 return '<section class="following-chart"><header class="following-chart-header"><h3>추세추종 근거 차트</h3>'+rangeTools+'</header><p class="research-meta">'+
  (current?'판정 기준일 '+esc(asOf):'판정 보류 · 아래는 '+esc(end)+'까지의 참고 이력')+
  ' · '+valid.length+'개 종가 · '+esc(row.unit||'')+(korea?' · 분석 스냅샷':' · 세로 막대는 일중 고가~저가')+
  '</p>'+layerTools+'<div class="following-chart-plot"><div class="following-chart-quote" data-chart-quote></div><svg viewBox="0 0 640 '+(dateY+10)+'" role="img" aria-label="'+esc(row.name)+' 종가와 이동평균, '+esc(start)+'부터 '+esc(end)+'까지">'+grid+ranges+thresholds+lowWindow+lines+recovery+volumePane+
  '<line data-chart-cursor x1="'+x(points.length-1)+'" x2="'+x(points.length-1)+'" y1="'+top+'" y2="'+cursorBottom+'" stroke="#597484" stroke-dasharray="4 4"/>'+
  dateLabels.filter((i,j)=>j===0||i!==dateLabels[j-1]).map(i=>'<text x="'+x(i)+'" y="'+dateY+'" text-anchor="middle">'+points[i].day.slice(5)+'</text>').join('')+'</svg>'+
  '<label class="following-chart-scrub">날짜 탐색 <input type="range" min="0" max="'+(points.length-1)+'" value="'+(points.length-1)+'" data-chart-scrub></label></div>'+
  '<ul class="following-chart-legend">'+legend.map(([label,color,dashed])=>'<li><span style="--series-color:'+color+';--series-style:'+(dashed?'dashed':'solid')+'"></span>'+label+'</li>').join('')+'</ul>'+
  (current?'<dl class="following-chart-explanation">'+evidence.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>':'')+'</section>';
}

function attachFollowingChart(row,reading,market,asOf,rules){
 const host=$('following-detail'),chart=host.querySelector('.following-chart'),svg=chart?.querySelector('svg');
 if(!svg)return;
 const options=followingChartOptions[market],points=followingChartPoints(row,market,asOf).slice(-options.range);
 const scrub=chart.querySelector('[data-chart-scrub]'),quote=chart.querySelector('[data-chart-quote]');
 const cursor=svg.querySelector('[data-chart-cursor]'),{left,right}=followingChartBounds;
 function select(index){
  const point=points[index],before=points[index-1],price=point.close;
  const change=price!==null&&before?.close>0?(price/before.close-1)*100:null;
  const values=[point.day,'종가 '+(price===null?'—':num(price,market==='KR'?0:2)+' '+(row.unit||''))];
  if(change!==null)values.push('전일 '+pct(change));
  if(point.volume!==null)values.push(market==='KR'?'거래량 '+num(point.volume,2)+'배':'거래량 '+num(point.volume,0)+'주');
  quote.textContent=values.join(' · ');
  scrub.value=String(index);
  scrub.setAttribute('aria-valuetext',quote.textContent);
  const x=left+(index+.5)*(right-left)/points.length;
  cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);
 }
 function pointAt(event){
  const rect=svg.getBoundingClientRect(),x=(event.clientX-rect.left)*svg.viewBox.baseVal.width/rect.width;
  if(x<left||x>right||!Number.isFinite(x))return;
  select(Math.min(points.length-1,Math.floor((x-left)/(right-left)*points.length)));
 }
 function redraw(focus){
  chart.outerHTML=followingChart(row,reading,market,asOf,rules);
  attachFollowingChart(row,reading,market,asOf,rules);
  host.querySelector(focus)?.focus({preventScroll:true});
 }
 scrub.addEventListener('input',()=>select(Number(scrub.value)));
 svg.addEventListener('pointermove',event=>{if(event.pointerType==='mouse')pointAt(event);});
 svg.addEventListener('pointerdown',pointAt);
 chart.addEventListener('click',event=>{
  const range=event.target.closest('button[data-chart-range]')?.dataset.chartRange;
  if(range&&Number(range)!==options.range){options.range=Number(range);redraw('[data-chart-range="'+range+'"]');}
 });
 chart.addEventListener('change',event=>{
  const layer=event.target.dataset.chartLayer;
  if(layer){options[layer]=event.target.checked;redraw('[data-chart-layer="'+layer+'"]');}
 });
 select(points.length-1);
}
