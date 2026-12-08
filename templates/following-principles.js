let principleTrailContext=null;
const inverseBaseRules={compressionPct:5,compressionBars:3,narrowingPct:0.2};
function inverseBaseObservation(samples,reading){
 const empty={status:'unknown',watch:false,spreadPct:null,narrowingPct:null};
 if(reading?.missing||typeof reading?.baseStable!=='boolean'||!Array.isArray(samples))return empty;
 const bars=samples.slice(-inverseBaseRules.compressionBars-1);
 if(bars.length!==inverseBaseRules.compressionBars+1||bars.at(-1)?.day!==reading.day||bars.some((b,i)=>b.missing||!/^\d{4}-\d{2}-\d{2}$/.test(b.day||'')||i>0&&b.day<=bars[i-1].day||![b.close,b.sma20,b.sma50,b.sma200].every(v=>Number.isFinite(v)&&v>0)))return empty;
 const spreads=bars.map(b=>(Math.max(b.sma20,b.sma50,b.sma200)-Math.min(b.sma20,b.sma50,b.sma200))/b.close*100),spreadPct=spreads.at(-1),narrowingPct=spreads[0]-spreadPct;
 const inverse=bars.every(b=>b.sma20<b.sma50&&b.sma50<b.sma200);
 const converging=inverse&&spreads.slice(1).every((v,i)=>v<spreads[i]-1e-9)&&spreadPct<=inverseBaseRules.compressionPct+1e-9&&narrowingPct>=inverseBaseRules.narrowingPct-1e-9;
 return {status:'ok',watch:converging&&reading.baseStable===true,converging,spreadPct,narrowingPct};
}
const timeframesByReport=new WeakMap();
function timeframeFor(report,key){
 if(!Array.isArray(report?.rows))return;
 let frames=timeframesByReport.get(report);
 if(!frames){
  frames=new Map(report.rows.map(frame=>[frame.key,frame]));
  timeframesByReport.set(report,frames);
 }
 return frames.get(key);
}
function principleReading(reading,row,market){
 if(reading?.missing)return reading;
 let daily=reading.entryPrinciples;
 if(market==='US'){
  const history=row.group==='지수'?followingChartRow(row).history:row.history;
  const bars=(history||[]).filter(b=>new Date(b.time*1000).toISOString().slice(0,10)<=reading.day);
  daily=trendSignal(bars);
 }
 const sample=timeframeFor(data.timeframes,market+':'+row.symbol),sourceAt=market==='KR'?data.korea_screen?.collected_at_utc:data.collected_at_utc;
 const fresh=sample?.day===reading.day&&Date.parse(sample.collected_at_utc)>=Date.parse(sourceAt)&&Date.parse(sample.collected_at_utc)<=Date.now()+300000;
 const frames=fresh?sample:null,agreement=timeframeAgreement(daily,frames?.hourly,frames?.fourHour);
 const samples=market==='KR'?(row.recent||[]).filter(b=>b.day<=reading.day).map(b=>({...b,sma20:b.fast,sma50:b.medium,sma200:b.slow})):(row.history||[]).filter(b=>Number.isFinite(b.time)&&new Date(b.time*1000).toISOString().slice(0,10)<=reading.day).map(b=>({...b,day:new Date(b.time*1000).toISOString().slice(0,10)}));
 if(market==='KR'){
  const observation=sma20Observation(samples.at(-1)?.day===reading.day?samples:[]);
  reading={...reading,...observation};
  reading.stage=observationStage(reading);
 }
 const inverseBase=inverseBaseObservation(samples,reading);
 return {...reading,entryPrinciples:daily,principleFrames:frames,agreement,inverseBase,state:inverseBase.watch&&!agreement.entry?'역배열 수렴 · 저점 안정 관찰':agreement.label};
}
function principleStatePass(reading,state){return state==='inverse-base'?reading.inverseBase?.watch===true:state==='entry'?reading.agreement?.entry===true:state==='long'?reading.agreement?.entry===true&&reading.entryPrinciples?.direction==='long':state==='short'?reading.agreement?.entry===true&&reading.entryPrinciples?.direction==='short':state==='mixed'?reading.entryPrinciples?.alignment==='mixed':false;}
function inverseBaseDetail(reading){
 const o=reading.inverseBase;
 if(o?.status!=='ok')return '<p class="research-meta">역배열 수렴 관찰: 완료 일봉의 이평선·저점 자료 확인 필요</p>';
 return '<section class="principle-panel"><h3>역배열 수렴 · 저점 안정 관찰</h3><p>'+ (o.watch?'관찰 대상 · 상승 전환 확인 대기':o.converging?'이평선 수렴 충족 · 저점 안정 대기':'이평선 수렴 조건 대기')+'</p><p>현재 이평선 폭 '+num(o.spreadPct)+'% · 최근 3봉 축소 '+num(o.narrowingPct)+'%p · 저점 안정 '+(reading.baseStable?'충족':'대기')+'</p><p class="research-meta">SMA20 &lt; SMA50 &lt; SMA200을 유지하며 최근 3봉 연속 폭 축소, 현재 폭 5% 이하, 총 0.2%p 이상 축소를 확인합니다. 최근 5일 저점 ≥ 이전 5일 저점과 변동폭 축소를 함께 봅니다. 상승 전환 관찰 단계이며, 손절·보상·위험은 현재 추세의 방향 기준입니다.</p></section>';
}
function principleRewardRiskMetrics(reading,unit){
 const s=reading.entryPrinciples||{},long=s.direction==='long',directed=long||s.direction==='short',close=reading.close;
 const unitLabel=unit==='KRW'?'원':unit==='USD'?'USD':unit==='pt'?'pt':'',money=n=>num(n,2)+(unitLabel?' '+unitLabel:'');
 const metric=(label,value,note)=>researchMetric(label,value,note);
 if(!directed)return metric('가정 보상','방향 미확정','정배열·역배열로 방향이 정해진 후 계산')+metric('가정 위험','방향 미확정','상승·하락 방향에 따라 지지·저항 역할이 달라집니다.')+metric('가정 보상 / 위험','계산 보류','가정 보상 ÷ 가정 위험');
 if(!Number.isFinite(close)||close<=0)return metric('가정 보상','계산 보류','기준 종가 미확인')+metric('가정 위험','계산 보류','기준 종가 미확인')+metric('가정 보상 / 위험','계산 보류','가정 보상 ÷ 가정 위험');
 const target=long?s.resistance:s.support,stop=s.stopLine,trend=s.trendExitLine;
 const buffer=s.stopBufferPct;
 const stopMetrics=metric('추세 이탈선',Number.isFinite(trend)?money(trend):'계산 보류',long?'max(SMA50, 직전 20봉 저가)':'min(SMA50, 직전 20봉 고가)')+metric('손절가',Number.isFinite(stop)?money(stop):'계산 보류',Number.isFinite(trend)&&Number.isFinite(stop)&&Number.isFinite(buffer)?'추세 이탈선 '+money(trend)+' × (1 '+(long?'−':'+')+' '+num(buffer)+'%) = '+money(stop):'추세 이탈선과 2% 여유 확인 필요');
 const reward=Number.isFinite(target)&&target>0&&(long?target>close:target<close)?Math.abs(target-close):null;
 const risk=Number.isFinite(stop)&&stop>0&&(long?stop<close:stop>close)?Math.abs(close-stop):null;
 const rewardFormula=long?'저항선 '+money(target)+' − 기준 종가 '+money(close):'기준 종가 '+money(close)+' − 지지선 '+money(target);
 const riskFormula=long?'기준 종가 '+money(close)+' − 손절가 '+money(stop):'손절가 '+money(stop)+' − 기준 종가 '+money(close);
 const ratio=reward!==null&&risk!==null?reward/risk:null;
 const basis=(long?'매수':'공매도')+' 가정 · 기준 종가 '+money(close)+' · 비용 전';
 const scenario=metric('목표 도달 수익률',reward===null?'목표선 미확정':'+'+num(100*reward/close,2)+'%',basis+(reward===null?'':' → 목표 '+money(target)))+metric('손절 도달 수익률',risk===null?'손절가 확인 필요':'−'+num(100*risk/close,2)+'%',basis+(risk===null?'':' → 손절 '+money(stop)));
 return scenario+stopMetrics+metric('가정 보상',reward===null?'목표선 미확정':money(reward),reward===null?(long?'저항선':'지지선')+' 미확인':rewardFormula+' = '+money(reward))+metric('가정 위험',risk===null?'손절가 확인 필요':money(risk),risk===null?'손절가가 위험 방향에 있는지 확인 필요':riskFormula+' = '+money(risk))+metric('가정 보상 / 위험',ratio===null?'계산 보류':num(ratio)+'배',ratio===null?'가정 보상 ÷ 가정 위험 · 선이 부족하면 계산하지 않습니다.':'보상 '+money(reward)+' ÷ 위험 '+money(risk)+' = '+num(ratio)+'배');
}
function followingRiskPanel(reading,row){
 const signal=reading.entryPrinciples;
 if(reading.missing||signal?.status!=='ok'||signal.version!==trendSignalVersion)return '';
 const {direction,stopLine}=signal;
 const directed=direction==='long'||direction==='short';
 const unit=row.unit==='KRW'?'원':row.unit||'';
 const preview=directed?(direction==='long'?'상승 방향':'하락 방향')+' · '+(Number.isFinite(stopLine)?'손절 '+num(stopLine,2)+' '+unit:'손절가 미확인'):'방향 미확정';
 const current=$('following-detail').querySelector('.following-risk-panel');
 const open=current?.dataset.riskSymbol===row.symbol&&current.open;
 return '<details class="following-risk-panel" data-risk-symbol="'+esc(row.symbol)+'"'+(open?' open':'')+'>'+
  '<summary><strong>손절가 · 가정 보상과 위험</strong><span>'+esc(preview)+'</span></summary>'+
  '<p class="research-meta">기준 종가 '+num(reading.close,2)+' '+esc(unit)+' · '+esc(reading.day||'기준일 미확인')+'</p>'+
  '<dl class="research-metrics">'+principleRewardRiskMetrics(reading,row.unit)+'</dl></details>';
}
function principleDetail(reading){
 const s=reading.entryPrinciples,frames=reading.principleFrames,labels={regular:'완전 정배열',inverse:'완전 역배열',mixed:'혼조 · 진입 보류',unknown:'미확인'};
 if(s?.status!=='ok'||s.version!==trendSignalVersion)return inverseBaseDetail(reading)+'<section class="principle-panel"><h3>6원칙 진입 판정</h3><p>새 판정 자료 미확인 · '+esc(s?.version!==trendSignalVersion?'손절 기준 갱신 대기':s?.reason||'시장 갱신 후 확인됩니다.')+'</p></section>';
 const yn=v=>v===true?'충족':v===false?'대기':'미확인';
 return inverseBaseDetail(reading)+'<section class="principle-panel"><h3>6원칙 진입 판정</h3><strong>'+esc(reading.agreement.label)+'</strong><p>'+esc(labels[s.alignment])+' · SMA20 / 50 / 200 · '+(s.direction==='long'?'상승 방향':s.direction==='short'?'하락 방향 · 공매도 주문 아님':'진입 보류')+'</p><dl class="research-metrics">'+researchMetric('이평선 수렴·확산',s.expansionAge===null?'초입 대기':'확산 '+s.expansionAge+'번째 봉','이평선 폭 '+num(s.spreadPct)+'%')+researchMetric('강한 가격',yn(s.priceStrong),'직전 봉 대비 '+pct(s.changePct))+researchMetric('강한 거래량',yn(s.volumeStrong),num(s.volumeRatio)+'× / 직전 20개 봉 평균')+researchMetric('지지·저항 여유',yn(s.levelClear),'지지 '+num(s.support)+' · 저항 '+num(s.resistance))+'</dl><table class="principle-timeframes"><caption>같은 거래일의 완료 봉 · 일치할수록 신호 강화</caption><thead><tr><th>시간축</th><th>판정</th><th>최신 봉 시작</th></tr></thead><tbody>'+[['일봉',s],['1시간',frames?.hourly],['4시간',frames?.fourHour]].map(([label,v])=>'<tr><th>'+label+'</th><td>'+esc(v?.status==='ok'?v.reason:v?.reason||'자료 미확인')+'</td><td>'+esc(v?.asOf?localTime(new Date(v.asOf*1000).toISOString()):'—')+'</td></tr>').join('')+'</tbody></table><p class="research-meta">4시간봉은 정규장 시작부터 연속된 실제 1시간봉 4개를 합칩니다. 장마감의 짧은 잔여 봉·미완료 봉은 제외합니다. 같은 기준일이 아니거나 수집에 실패한 시간축은 일치로 세지 않습니다. 아래 저점·회복 보조 체크 개수는 이 진입 판정을 대신하지 않습니다.</p></section>';
}
function preparePrincipleTrail(reading,row,market){
 const bars=market==='KR'?reading.trendTrail||[]:parabolicSeries((row.history||[]).filter(b=>new Date(b.time*1000).toISOString().slice(0,10)<=reading.day)).slice(-30);
 principleTrailContext={bars,symbol:market+':'+row.symbol,unit:market==='KR'?'KRW':row.unit,reading};
 const panel=$('principle-trailing');panel.hidden=reading.missing||!bars.length;
 if(panel.dataset.symbol!==principleTrailContext.symbol){panel.dataset.symbol=principleTrailContext.symbol;$('trail-entry').value='';$('trail-day').value='';$('trail-stop').value='';$('trail-side').value=reading.entryPrinciples?.direction==='short'?'short':'long';}
 $('trail-day').min=bars[0]?new Date(bars[0].time*1000).toISOString().slice(0,10):'';$('trail-day').max=reading.day||'';
 renderPrincipleTrail();
}
function clearPrincipleTrail(){principleTrailContext=null;if($('principle-trailing'))$('principle-trailing').hidden=true;}
function renderPrincipleTrail(){
 if(!principleTrailContext)return;
 const {bars,unit}=principleTrailContext,raw=$('trail-stop').value.trim(),result=trailingPosition(bars,researchInput('trail-entry'),$('trail-day').value,$('trail-side').value,raw===''?null:Number(raw));
 let html='<p><strong>'+esc(result.reason)+'</strong></p>';
 if(Number.isFinite(result.stop))html+='<p>'+(result.status==='exited'?'접촉한 이탈 기준 ':'다음 봉 추적 기준 ')+num(result.stop,unit==='KRW'?0:2)+' '+esc(unit)+(result.activatedAt?' · 파라볼릭 활성화 '+esc(localTime(new Date(result.activatedAt*1000).toISOString())):' · 초기 이탈선')+'</p>';
 if(result.exitAt)html+='<p>청산 점검 봉 '+esc(localTime(new Date(result.exitAt*1000).toISOString()))+' · 이 시점 이후 추적 종료</p>';
 if(Number.isFinite(result.profitPct))html+='<p>최신 완료 종가의 가정 평가손익 '+pct(result.profitPct)+'</p>';
 const points=result.points||[];
 if(points.length){const lo=Math.min(...points.flatMap(p=>[p.close,p.stop]))*.995,hi=Math.max(...points.flatMap(p=>[p.close,p.stop]))*1.005,x=i=>20+i*660/Math.max(1,points.length-1),y=v=>180-(v-lo)/(hi-lo)*160;
  html+='<svg class="principle-trail-chart" viewBox="0 0 700 200" role="img" aria-label="수익 발생 이후 종가와 파라볼릭 추적 이탈선"><path d="'+points.map((p,i)=>(i?'L':'M')+x(i)+','+y(p.close)).join(' ')+'" fill="none" stroke="#326d88" stroke-width="2"/>'+points.map((p,i)=>'<circle cx="'+x(i)+'" cy="'+y(p.stop)+'" r="3" fill="#bc6c25"/>').join('')+'</svg><p class="research-meta">실선: 완료 종가 · 점: 다음 봉에 적용할 추적선 · '+esc(new Date(points[0].time*1000).toISOString().slice(0,10))+' ~ '+esc(new Date(points.at(-1).time*1000).toISOString().slice(0,10))+'</p>';
 }$('trail-result').innerHTML=html;
}
