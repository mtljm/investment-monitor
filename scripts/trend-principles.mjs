// Shared by collection and the browser. Numeric thresholds are explicit working assumptions.
export const trendSignalVersion=2;
export const trendRules={fast:20,medium:50,slow:200,compressionPct:5,compressionBars:3,expansionBars:3,expansionGrowthPct:0.2,priceMovePct:1,volumeMultiple:1.2,levelBufferPct:1,minRewardRisk:1.5,levelLookback:60,exitLookback:20,stopBufferPct:2};
export function trendRiskPlan(close,medium,priorLow,priorHigh,direction,bufferPct=2){
 const empty={trendExitLine:null,stopLine:null,risk:null,trendIntact:null,stopBufferPct:bufferPct};
 if(!['long','short'].includes(direction)||![close,medium,priorLow,priorHigh,bufferPct].every(Number.isFinite)||[close,medium,priorLow,priorHigh].some(v=>v<=0)||priorLow>priorHigh||bufferPct<=0||bufferPct>=100)return empty;
 const long=direction==='long',trendExitLine=long?Math.max(medium,priorLow):Math.min(medium,priorHigh),stopLine=trendExitLine*(1+(long?-bufferPct:bufferPct)/100);
 const distance=long?close-stopLine:stopLine-close;
 return {trendExitLine,stopLine,risk:distance>0?distance:null,trendIntact:long?close>=trendExitLine:close<=trendExitLine,stopBufferPct:bufferPct};
}
export function trendBars(input,rules=trendRules){
 const sums=[0];return input.map((b,i)=>{sums.push(sums.at(-1)+b.close);const out={...b};for(const p of [rules.fast,rules.medium,rules.slow]){const key='sma'+p;if(!Number.isFinite(out[key]))out[key]=i+1>=p?(sums[i+1]-sums[i+1-p])/p:null;}return out;});
}
export function parabolicSeries(bars,step=.02,max=.2){
 if(bars.length<3||bars.some(b=>![b.high,b.low,b.close].every(Number.isFinite)||b.low<=0||b.high<b.close||b.low>b.close))return [];
 let up=bars[1].close>bars[0].close,sar=up?Math.min(bars[0].low,bars[1].low):Math.max(bars[0].high,bars[1].high),ep=up?Math.max(bars[0].high,bars[1].high):Math.min(bars[0].low,bars[1].low),af=step;
 const out=[{...bars[0],sar:null,sarSide:null},{...bars[1],sar,sarSide:up?'long':'short'}];
 for(let i=2;i<bars.length;i++){
  const b=bars[i];let next=sar+af*(ep-sar);
  next=up?Math.min(next,bars[i-1].low,bars[i-2].low):Math.max(next,bars[i-1].high,bars[i-2].high);
  if(up?b.low<=next:b.high>=next){sar=ep;up=!up;ep=up?b.high:b.low;af=step;}
  else{sar=next;if(up?b.high>ep:b.low<ep){ep=up?b.high:b.low;af=Math.min(max,af+step);}}
  out.push({...b,sar,sarSide:up?'long':'short'});
 }return out;
}
export function trendSignal(input,rules=trendRules){
 const unknown=reason=>({version:trendSignalVersion,status:'unknown',alignment:'unknown',direction:'none',entry:false,reason});
 if(!Array.isArray(input)||input.length<rules.levelLookback+1)return unknown('완료 봉·지지저항 이력 부족');
 if(input.some((b,i)=>!Number.isFinite(b.time)||i>0&&b.time<=input[i-1].time||![b.close,b.high,b.low].every(Number.isFinite)||b.close<=0||b.low<=0||b.high<b.close||b.low>b.close))return unknown('봉 순서·가격 자료 오류');
 const bars=trendBars(input,rules),last=bars.at(-1),keys=[rules.fast,rules.medium,rules.slow].map(p=>'sma'+p);
 const align=b=>keys.every(k=>Number.isFinite(b?.[k])&&b[k]>0)?b[keys[0]]>b[keys[1]]&&b[keys[1]]>b[keys[2]]?'regular':b[keys[0]]<b[keys[1]]&&b[keys[1]]<b[keys[2]]?'inverse':'mixed':'unknown';
 const spread=b=>keys.every(k=>Number.isFinite(b?.[k])&&b[k]>0)?(Math.max(...keys.map(k=>b[k]))-Math.min(...keys.map(k=>b[k])))/b.close*100:null;
 const alignment=align(last),direction=alignment==='regular'?'long':alignment==='inverse'?'short':'none',spreadPct=spread(last);
 if(alignment==='unknown')return unknown('SMA20·50·200 이력 부족');
 let expansionAge=null;
 for(let age=1;age<=rules.expansionBars;age++){
  const end=bars.length-age,compressed=bars.slice(end-rules.compressionBars,end),expanded=bars.slice(end),prior=bars[end-rules.compressionBars-1];
  if(compressed.length!==rules.compressionBars||align(prior)!==alignment||direction==='none')continue;
  if(![...compressed,...expanded].every(b=>align(b)===alignment))continue;
  if(!compressed.every((b,i)=>spread(b)<=rules.compressionPct&&spread(b)<=spread(i?compressed[i-1]:prior)+1e-9)||spread(compressed.at(-1))>=spread(prior)-1e-9)continue;
  if(!expanded.every((b,i)=>spread(b)>spread(i?expanded[i-1]:compressed.at(-1))+1e-9))continue;
  if(spread(last)-spread(compressed.at(-1))>=rules.expansionGrowthPct-1e-9){expansionAge=age;break;}
 }
 const changePct=(last.close/bars.at(-2).close-1)*100,sign=direction==='long'?1:direction==='short'?-1:0;
 const priceStrong=!!sign&&changePct*sign>=rules.priceMovePct-1e-9&&(sign>0?last.close>last[keys[0]]:last.close<last[keys[0]]);
 const vb=bars.slice(-21),known=vb.every(b=>Number.isFinite(b.volume)&&b.volume>=0),avg=known?vb.slice(0,-1).reduce((s,b)=>s+b.volume,0)/20:0,volumeRatio=avg>0?last.volume/avg:null,volumeStrong=volumeRatio===null?null:volumeRatio>=rules.volumeMultiple-1e-9;
 const prior=bars.slice(-rules.levelLookback-1,-1),levels=[Math.min(...prior.map(b=>b.low)),Math.max(...prior.map(b=>b.high)),...keys.map(k=>last[k])];
 const support=Math.max(...levels.filter(x=>x<last.close)),resistance=Math.min(...levels.filter(x=>x>last.close));
 const s=Number.isFinite(support)?support:null,r=Number.isFinite(resistance)?resistance:null;
 const exitBars=bars.slice(-rules.exitLookback-1,-1),riskPlan=trendRiskPlan(last.close,last[keys[1]],Math.min(...exitBars.map(b=>b.low)),Math.max(...exitBars.map(b=>b.high)),direction,rules.stopBufferPct);
 const obstacle=sign>0?r:s,reward=sign&&obstacle!==null?Math.abs(obstacle-last.close):null,rewardRisk=riskPlan.risk>0&&reward!==null?reward/riskPlan.risk:null;
 const levelClear=!!sign&&riskPlan.trendIntact===true&&riskPlan.risk>0&&!levels.some(x=>Math.abs(x-last.close)/last.close*100<1e-9)&&(obstacle===null||reward/last.close*100>=rules.levelBufferPct)&&(rewardRisk===null||rewardRisk>=rules.minRewardRisk-1e-9);
 const entry=!!sign&&expansionAge!==null&&priceStrong&&volumeStrong===true&&levelClear;
 const reason=direction==='none'?'혼조 배열 · 진입 보류':expansionAge===null?'수렴 후 확산 초입 대기':!priceStrong?'강한 방향성 가격 대기':volumeStrong!==true?volumeStrong===null?'거래량 미확인':'거래량 확인 대기':!levelClear?'지지저항 여유 부족 · 진입 보류':sign>0?'상승 진입 후보':'하락 방향 후보';
 return {version:trendSignalVersion,status:'ok',alignment,direction,entry,reason,asOf:last.time,spreadPct,expansionAge,priceStrong,volumeStrong,volumeRatio,changePct,support:s,resistance:r,...riskPlan,reward,rewardRisk,levelClear};
}
export function timeframeAgreement(daily,hourly,fourHour){
 const current=s=>s?.version===trendSignalVersion&&s.status==='ok',signals=[daily,hourly,fourHour],known=signals.filter(current).length,base=current(daily)?daily:null;
 const matches=base?.entry?signals.filter(s=>current(s)&&s.entry&&s.direction===base.direction).length:0;
 const conflict=!!base?.entry&&signals.slice(1).some(s=>current(s)&&s.entry&&s.direction!==base.direction);
 return {matches,known,conflict,entry:!!base?.entry&&!conflict,label:!base?daily?.version===trendSignalVersion?daily.reason||'판정 자료 미확인':'손절 기준 갱신 대기':conflict?'시간봉 방향 충돌 · 진입 보류':!base.entry?base.reason:matches===3?'3개 시간축 일치 · 강한 후보':matches===2?'2개 시간축 일치 · 강화 후보':'일봉 후보 · 시간봉 '+(known<3?'미확인':'확인 대기')};
}
export function trailingPosition(series,entry,entryDay,side='long',initialStop=null){
 if(!['long','short'].includes(side)||!Number.isFinite(entry)||entry<=0||!/^\d{4}-\d{2}-\d{2}$/.test(entryDay||'')||!Array.isArray(series)||!series.length)return {status:'unknown',reason:'진입가·진입일·방향을 입력하세요.'};
 const day=b=>new Date(b.time*1000).toISOString().slice(0,10);
 if(series.some((b,i)=>!Number.isFinite(b.time)||i>0&&b.time<=series[i-1].time||![b.close,b.high,b.low].every(Number.isFinite)||b.low<=0||b.high<b.close||b.low>b.close)||!series.some(b=>day(b)===entryDay))return {status:'unknown',reason:'진입일이 보존된 완료 일봉 범위에 있어야 합니다.'};
 if(initialStop!==null&&(!Number.isFinite(initialStop)||initialStop<=0||(side==='long'?initialStop>=entry:initialStop<=entry)))return {status:'unknown',reason:'초기 이탈선은 상승 보유는 진입가 아래, 하락 보유는 위여야 합니다.'};
 const sign=side==='long'?1:-1,after=series.filter(b=>day(b)>entryDay);let stop=initialStop,activatedAt=null;const points=[];
 for(const b of after){
  if(stop!==null&&(sign>0?b.low<=stop:b.high>=stop))return {status:'exited',stop,activatedAt,exitAt:b.time,points,reason:'이전 완료 봉에서 정한 추적선 접촉 · 청산 점검'};
  if(activatedAt===null&&(b.close-entry)*sign>0)activatedAt=b.time;
  if(activatedAt!==null&&b.sarSide===side&&Number.isFinite(b.sar)&&b.sar>0&&(sign>0?b.sar<b.close:b.sar>b.close)){
   stop=stop===null?b.sar:sign>0?Math.max(stop,b.sar):Math.min(stop,b.sar);points.push({time:b.time,close:b.close,stop});
  }else if(activatedAt!==null&&stop!==null)points.push({time:b.time,close:b.close,stop});
 }
 return {status:activatedAt===null?'waiting':stop===null?'pending':'active',stop,activatedAt,points,profitPct:after.length?(series.at(-1).close/entry-1)*100*sign:null,reason:activatedAt===null?'수익 발생 전 · 파라볼릭 대기':stop===null?'수익 발생 · 같은 방향 파라볼릭 확인 대기':'파라볼릭 추적선 관리 · 이탈선 후퇴 금지'};
}
