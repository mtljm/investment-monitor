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
 const korea=market==='KR',points=followingChartPoints(row,market,asOf);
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
 const plotted=series.filter(([key])=>points.some(p=>p[key]!==null));
 const levels=current?[[reading.high60,'직전 '+breakout+'일 고가','#197255'],[reading.exitLine,'이탈 관찰선','#b54e34']].filter(([v])=>Number.isFinite(v)&&v>0):[];
 const baseLows=current?[reading.basePreviousLow,reading.baseRecentLow].filter(v=>Number.isFinite(v)&&v>0):[];
 const values=points.flatMap(p=>[...plotted.map(([key])=>p[key]),p.high,p.low]).filter(Number.isFinite).concat(levels.map(([v])=>v),baseLows);
 const min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.06,max*.005);
 const left=84,right=625,top=16,bottom=184,step=(right-left)/points.length;
 const x=i=>left+(i+.5)*step,y=v=>bottom-(v-min+pad)/(max-min+2*pad)*(bottom-top);
 const grid=Array.from({length:4},(_,i)=>{
  const value=min-pad+(max-min+2*pad)*i/3,py=y(value);
  return '<line x1="'+left+'" x2="'+right+'" y1="'+py+'" y2="'+py+'" stroke="#dbe4ea"/><text x="'+(left-7)+'" y="'+(py+4)+'" text-anchor="end">'+format(value)+'</text>';
 }).join('');
 const ranges=points.map((p,i)=>p.high!==null&&p.low!==null&&p.high>=p.low?
  '<line x1="'+x(i)+'" x2="'+x(i)+'" y1="'+y(p.high)+'" y2="'+y(p.low)+'" stroke="#a8bac5"/>' :'').join('');
 const lowWindow=current&&Number.isFinite(reading.baseRecentLow)&&Number.isFinite(reading.basePreviousLow)&&points.length>=10?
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
 const maxVolume=Math.max(0,...points.map(p=>p.volume??0),korea&&points.some(p=>p.volume!==null)?volumeMultiple:0);
 const volumeTitle=korea?'거래량 / 직전 '+volumeDays+'일 평균':row.chartVolumeSymbol?'일별 거래량 · '+esc(row.chartVolumeSymbol)+' 대용':'일별 거래량';
 const volumeTop=221,volumeBottom=266,vy=v=>volumeBottom-v/maxVolume*(volumeBottom-volumeTop);
 const volumePane=maxVolume>0?'<text x="'+left+'" y="211">'+volumeTitle+'</text>'+points.map((p,i)=>p.volume!==null?
  '<rect x="'+(x(i)-step*.31)+'" y="'+vy(p.volume)+'" width="'+(step*.62)+'" height="'+(volumeBottom-vy(p.volume))+'" fill="#7797a7"/>' :'').join('')+(korea?'<line x1="'+left+'" x2="'+right+'" y1="'+vy(volumeMultiple)+'" y2="'+vy(volumeMultiple)+'" stroke="#197255" stroke-dasharray="5 4"/>':''):'';
 const dateY=maxVolume>0?286:205;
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
 return '<section class="following-chart"><h3>추세추종 근거 차트</h3><p class="research-meta">'+
  (current?'판정 기준일 '+esc(asOf):'판정 보류 · 아래는 '+esc(end)+'까지의 참고 이력')+
  ' · '+valid.length+'개 종가 · '+esc(row.unit||'')+(korea?' · 분석 스냅샷':' · 세로 막대는 일중 고가~저가')+
  '</p><svg viewBox="0 0 640 '+(dateY+10)+'" role="img" aria-label="'+esc(row.name)+' 종가와 이동평균, '+esc(start)+'부터 '+esc(end)+'까지">'+grid+ranges+thresholds+lowWindow+lines+recovery+volumePane+
  '<text x="'+left+'" y="'+dateY+'">'+start.slice(5)+'</text><text x="'+right+'" y="'+dateY+'" text-anchor="end">'+end.slice(5)+'</text></svg>'+
  '<ul class="following-chart-legend">'+legend.map(([label,color,dashed])=>'<li><span style="--series-color:'+color+';--series-style:'+(dashed?'dashed':'solid')+'"></span>'+label+'</li>').join('')+'</ul>'+
  (current?'<dl class="following-chart-explanation">'+evidence.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>':'')+'</section>';
}

