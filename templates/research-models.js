// RESEARCH_MODELS_START
function valuationReading(financial,price,asOf){
 const ratio=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&b>0?a/b:null;
 const periods=(financial?.periods||[]).filter(p=>p.currency==='USD'&&p.day<=asOf).slice().sort((a,b)=>a.day.localeCompare(b.day)||a.kind.localeCompare(b.kind));
 const annual=periods.filter(p=>p.kind==='12M').at(-1),v=annual?.values||{};
 const previous=periods.filter(p=>p.kind==='12M'&&p.day<annual?.day&&Date.parse(annual.day)-Date.parse(p.day)>=300*86400000&&Date.parse(annual.day)-Date.parse(p.day)<=430*86400000).at(-1);
 const epsPeriod=periods.filter(p=>Number.isFinite(p.values[p.kind==='TTM'?'trailingDilutedEPS':'annualDilutedEPS'])).at(-1);
 const eps=epsPeriod?.values[epsPeriod.kind==='TTM'?'trailingDilutedEPS':'annualDilutedEPS']??null;
 const age=epsPeriod?(Date.parse(asOf)-Date.parse(epsPeriod.day))/86400000:null;
 const outdated=age!==null&&age>(epsPeriod.kind==='TTM'?180:550),annualOutdated=!!annual&&(Date.parse(asOf)-Date.parse(annual.day))/86400000>550;
 const comparablePrice=Number.isFinite(price)&&price>0&&!outdated;
 const fcf=Number.isFinite(v.annualOperatingCashFlow)&&Number.isFinite(v.annualCapitalExpenditure)?v.annualOperatingCashFlow-Math.abs(v.annualCapitalExpenditure):null;
 const growth=previous?ratio(v.annualTotalRevenue,previous.values.annualTotalRevenue):null;
 const averageEquity=previous&&Number.isFinite(v.annualCommonStockEquity)&&Number.isFinite(previous.values.annualCommonStockEquity)&&v.annualCommonStockEquity>0&&previous.values.annualCommonStockEquity>0?(v.annualCommonStockEquity+previous.values.annualCommonStockEquity)/2:null;
 return {annual,previous,epsPeriod,eps,age,outdated,annualOutdated,price:comparablePrice?price:null,pe:comparablePrice&&eps>0?price/eps:null,earningsYield:comparablePrice&&eps>0?eps/price*100:null,revenue:v.annualTotalRevenue??null,revenueGrowth:growth===null?null:(growth-1)*100,netIncome:v.annualNetIncome??null,netMargin:ratio(v.annualNetIncome,v.annualTotalRevenue)===null?null:v.annualNetIncome/v.annualTotalRevenue*100,fcf,roe:ratio(v.annualNetIncomeCommonStockholders,averageEquity)===null?null:v.annualNetIncomeCommonStockholders/averageEquity*100,debtEquity:ratio(v.annualTotalDebt,v.annualStockholdersEquity),cash:v.annualCashCashEquivalentsAndShortTermInvestments??null,debt:v.annualTotalDebt??null,financialState:!periods.length?'자료 없음':outdated?'재무 기준일 오래됨':annualOutdated?'연간 재무 기준일 오래됨':financial?.status==='retained'?'이전 자료 유지':financial?.status==='error'?'수집 실패':'재무 자료 확인'};
}
function earningsScenario(eps,price,growth,multiple,margin){
 if(![eps,price,growth,multiple,margin].every(Number.isFinite)||eps<=0||price<=0||growth< -50||growth>50||multiple<5||multiple>60||margin<0||margin>60)return null;
 const nextEps=eps*(1+growth/100),value=nextEps*multiple,cushion=value*(1-margin/100);
 return {nextEps,value,cushion,gap:(value/price-1)*100};
}
function followingReading(row,asOf,holidays,proxy){
 const missing=reason=>({symbol:row?.symbol,name:row?.name,missing:true,state:'분석 보류',reason});
 if(row?.status!=='ok'||row.market_region==='ASIA')return missing('수집 상태 또는 대상 확인');
 const day=b=>new Date(b.time*1000).toISOString().slice(0,10),seen=new Set();let bars=[];
 for(const b of row.history||[]){if(!Number.isFinite(b?.time)||!Number.isFinite(new Date(b.time*1000).getTime()))return missing('일봉 날짜 오류');const key=day(b);if(key>asOf)continue;if(seen.has(key)||!Number.isFinite(b.close)||b.close<=0)return missing('중복 일봉 또는 종가 오류');seen.add(key);bars.push({...b,day:key});}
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
 let volumeBars=bars.slice(-21),volumeSource=row.symbol;
 if(row.group==='지수'){
  volumeSource=proxy?.symbol||'대용 ETF 없음';const byDay=new Map((proxy?.status==='ok'?proxy.history||[]:[]).filter(b=>Number.isFinite(b.time)).map(b=>[day(b),b]));volumeBars=volumeBars.map(b=>byDay.get(b.day));
 }
 const volumeKnown=volumeBars.length===21&&volumeBars.every(b=>Number.isFinite(b?.volume)&&b.volume>=0),average=volumeKnown?volumeBars.slice(0,-1).reduce((n,b)=>n+b.volume,0)/20:0;
 const volumeRatio=volumeKnown&&average>0?volumeBars.at(-1).volume/average:null;
 // checks[0..1] are retained for snapshot compatibility only; old alignment and slope are excluded from active conditions.
 const checks=[close>last.sma50&&last.sma50>last.sma200,last.sma50>old.sma50&&last.sma200>old.sma200,close>high60,volumeRatio!==null&&volumeRatio>=1.2];
 const exitLine=Math.max(last.sma50,low20),breached=close<exitLine,extension=(close/last.sma20-1)*100;
 const state=breached?'이탈 점검':checks.slice(2).every(Boolean)?extension>10?'돌파 · 이격 주의':'돌파 확인':checks[2]?'돌파 · 거래량 대기':last.sma20>last.sma50&&last.sma50>last.sma200?close>=high60*.95?'돌파 대기':'추세 유지':'추세 형성 대기';
 const trueRanges=bars.slice(-14).map((b,i)=>{const previous=bars[bars.length-15+i].close;return Math.max(b.high-b.low,Math.abs(b.high-previous),Math.abs(b.low-previous));});
 const atr=trueRanges.reduce((a,b)=>a+b,0)/14;
 const previous=bars.at(-2),sma20Cross=Number.isFinite(previous?.sma20)&&previous.sma20>0&&Number.isFinite(previous?.close)?previous.close<=previous.sma20&&close>last.sma20:null;
 return {symbol:row.symbol,name:row.name,missing:false,day:asOf,close,checks,sma20Cross,state,high60,low20,sma20:last.sma20,sma50:last.sma50,sma200:last.sma200,volumeRatio,volumeSource,extension,exitLine,breached,riskPct:!breached&&exitLine<close?(close-exitLine)/close*100:null,atr,atrLine:Math.max(0,close-2*atr)};
}
function positionPlan(capital,riskPercent,entry,stop){
 if(![capital,riskPercent,entry,stop].every(Number.isFinite)||capital<=0||riskPercent<=0||riskPercent>5||entry<=0||stop<=0||stop>=entry)return null;
 const riskBudget=capital*riskPercent/100,unitRisk=entry-stop,shares=Math.max(0,Math.min(Math.floor(riskBudget/unitRisk),Math.floor(capital/entry)));
 return {riskBudget,unitRisk,shares,cost:shares*entry,plannedRisk:shares*unitRisk};
}
// RESEARCH_MODELS_END
