export function baseFormation(bars){
 const empty={baseStable:null,baseRecentLow:null,basePreviousLow:null,baseRecentRangePct:null,basePreviousRangePct:null};
 if(!Array.isArray(bars)||bars.length<10)return empty;
 const recent=bars.slice(-5),previous=bars.slice(-10,-5),all=[...previous,...recent];
 if(all.some(b=>![b.close,b.high,b.low].every(Number.isFinite)||b.close<=0||b.low<=0||b.high<b.low||b.close>b.high||b.close<b.low))return empty;
 const low=bs=>Math.min(...bs.map(b=>b.low)),range=bs=>(Math.max(...bs.map(b=>b.high))-low(bs))/(bs.reduce((s,b)=>s+b.close,0)/bs.length)*100;
 const baseRecentLow=low(recent),basePreviousLow=low(previous),baseRecentRangePct=range(recent),basePreviousRangePct=range(previous);
 return {baseStable:baseRecentLow>=basePreviousLow&&baseRecentRangePct<=basePreviousRangePct+1e-9,baseRecentLow,basePreviousLow,baseRecentRangePct,basePreviousRangePct};
}
export function sma20Observation(bars){
 const valid=b=>Number.isFinite(b?.close)&&b.close>0&&Number.isFinite(b?.sma20)&&b.sma20>0,cross=i=>valid(bars[i])&&valid(bars[i-1])?bars[i-1].close<=bars[i-1].sma20&&bars[i].close>bars[i].sma20:null;
 const n=bars.length,sma20Above=valid(bars[n-1])?bars[n-1].close>bars[n-1].sma20:null,sma20Cross=n>=2?cross(n-1):null;
 const candidates=Array.from({length:Math.min(3,n)},(_,age)=>({age,value:cross(n-1-age)})),found=candidates.find(v=>v.value===true);
 const last=bars[n-1];
 const gap=b=>(b.close-b.sma20)/b.sma20;
 const withinBand=valid(last)&&Math.abs(gap(last))<=0.005+1e-12;
 let sma20Recovery=null;
 if(valid(last)){
  if(!withinBand)sma20Recovery=false;
  else if(found){
   const sinceCross=bars.slice(n-1-found.age);
   sma20Recovery=sinceCross.some(b=>valid(b)&&gap(b)<-0.005-1e-12)?false:sinceCross.every(valid)?true:null;
  }else if(candidates.length===3&&candidates.every(v=>v.value!==null))sma20Recovery=false;
 }
 return {sma20Cross,sma20Above,sma20Recovery,sma20CrossAge:found?found.age:null};
}
export function observationStage(reading){
 if(reading.missing)return '분석 보류';
 if(typeof reading.baseStable!=='boolean'||typeof reading.sma20Recovery!=='boolean')return '관찰 계산 대기';
 const stage=reading.sma20Recovery?reading.baseStable?'저점 안정 · 20일선 회복':'20일선 회복':reading.baseStable?'저점 안정 후보':reading.sma20Above?'20일선 위 유지':'관찰 대기';
 return stage;
}
