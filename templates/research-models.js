// RESEARCH_MODELS_START
function followingBarDay(bar){
 if(!Number.isFinite(bar?.time))return null;
 const stamp=new Date(bar.time*1000);
 return Number.isFinite(stamp.getTime())?stamp.toISOString().slice(0,10):null;
}
function followingProxyVolumes(proxy){
 const volumes=new Map();
 if(proxy?.status!=='ok')return volumes;
 for(const bar of proxy.history||[]){
  const day=followingBarDay(bar);
  if(!day)continue;
  const volume=Number.isFinite(bar.volume)&&bar.volume>=0?bar.volume:null;
  volumes.set(day,volumes.has(day)&&volumes.get(day)!==volume?null:volume);
 }
 return volumes;
}
function followingReading(row,asOf,holidays,proxy){
 const missing=reason=>({symbol:row?.symbol,name:row?.name,missing:true,state:'분석 보류',reason});
 if(row?.status!=='ok'||row.market_region==='ASIA')return missing('수집 상태 또는 대상 확인');
 const seen=new Set();let bars=[];
 for(const b of row.history||[]){const key=followingBarDay(b);if(!key)return missing('일봉 날짜 오류');if(key>asOf)continue;if(seen.has(key)||!Number.isFinite(b.close)||b.close<=0)return missing('중복 일봉 또는 종가 오류');seen.add(key);bars.push({...b,day:key});}
 bars.sort((a,b)=>a.time-b.time);if(bars.length<65||bars.at(-1).day!==asOf)return missing('최근 마감일까지 최소 65개 일봉 필요');
 const recent=bars.slice(-65),cursor=new Date(recent[0].day+'T12:00:00Z');
 for(let guard=0;cursor.toISOString().slice(0,10)<=asOf&&guard<150;guard++,cursor.setUTCDate(cursor.getUTCDate()+1)){
  const key=cursor.toISOString().slice(0,10),calendar=holidays[cursor.getUTCFullYear()];if(!calendar)return missing('거래일 달력 필요');
  if(![0,6].includes(cursor.getUTCDay())&&!calendar.includes(key.slice(5))&&!seen.has(key))return missing('중간 거래일 누락: '+key);
 }
 if(recent.some(b=>!Number.isFinite(b.high)||!Number.isFinite(b.low)||b.low<=0||b.high<b.close||b.low>b.close))return missing('고가·저가 이력 부족');
 const last=bars.at(-1),old=bars.at(-21),close=last.close;
 if(![last.sma20,last.sma50,last.sma200,old.sma50,old.sma200].every(n=>Number.isFinite(n)&&n>0))return missing('이평선 이력 부족');
 const high60=Math.max(...bars.slice(-61,-1).map(b=>b.high)),low20=Math.min(...bars.slice(-21,-1).map(b=>b.low));
 const volumeBars=bars.slice(-21);let volumes=volumeBars.map(b=>b.volume),volumeSource=row.symbol;
 if(row.group==='지수'){
  volumeSource=proxy?.symbol||'대용 ETF 없음';
  const byDay=followingProxyVolumes(proxy);
  volumes=volumeBars.map(b=>byDay.get(b.day));
 }
 const volumeKnown=volumes.length===21&&volumes.every(v=>Number.isFinite(v)&&v>=0);
 const average=volumeKnown?volumes.slice(0,-1).reduce((sum,v)=>sum+v,0)/20:0;
 const volumeRatio=average>0?volumes.at(-1)/average:null;
 // checks[0..1] are retained for snapshot compatibility only; old alignment and slope are excluded from active conditions.
 const checks=[close>last.sma50&&last.sma50>last.sma200,last.sma50>old.sma50&&last.sma200>old.sma200,close>high60,volumeRatio!==null&&volumeRatio>=1.2];
 const exitLine=Math.max(last.sma50,low20),breached=close<exitLine,extension=(close/last.sma20-1)*100;
 const state=breached?'이탈 점검':checks.slice(2).every(Boolean)?extension>10?'돌파 · 이격 주의':'돌파 확인':checks[2]?'돌파 · 거래량 대기':last.sma20>last.sma50&&last.sma50>last.sma200?close>=high60*.95?'돌파 대기':'추세 유지':'추세 형성 대기';
 const trueRanges=bars.slice(-14).map((b,i)=>{const previous=bars[bars.length-15+i].close;return Math.max(b.high-b.low,Math.abs(b.high-previous),Math.abs(b.low-previous));});
 const atr=trueRanges.reduce((a,b)=>a+b,0)/14;
 const observation={...baseFormation(bars),...sma20Observation(bars)};observation.stage=observationStage(observation);
 return {symbol:row.symbol,name:row.name,missing:false,day:asOf,close,checks,...observation,state,high60,low20,sma20:last.sma20,sma50:last.sma50,sma200:last.sma200,volumeRatio,volumeSource,extension,exitLine,breached,riskPct:!breached&&exitLine<close?(close-exitLine)/close*100:null,atr,atrLine:Math.max(0,close-2*atr)};
}
function positionPlan(capital,riskPercent,entry,stop){
 if(![capital,riskPercent,entry,stop].every(Number.isFinite)||capital<=0||riskPercent<=0||riskPercent>5||entry<=0||stop<=0||stop>=entry)return null;
 const riskBudget=capital*riskPercent/100,unitRisk=entry-stop,shares=Math.max(0,Math.min(Math.floor(riskBudget/unitRisk),Math.floor(capital/entry)));
 return {riskBudget,unitRisk,shares,cost:shares*entry,plannedRisk:shares*unitRisk};
}
// RESEARCH_MODELS_END
