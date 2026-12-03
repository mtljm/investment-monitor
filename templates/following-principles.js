let principleTrailContext=null;
function principleReading(reading,row,market){
 if(reading?.missing)return reading;
 let daily=reading.entryPrinciples;
 if(market==='US'){
  let bars=(row.history||[]).filter(b=>new Date(b.time*1000).toISOString().slice(0,10)<=reading.day);
  const proxy={'^GSPC':'SPY','^NDX':'QQQ','^DJI':'DIA','^RUT':'IWM'}[row.symbol];
  if(proxy){const volumes=new Map((data.rows.find(r=>r.symbol===proxy&&r.status==='ok')?.history||[]).map(b=>[new Date(b.time*1000).toISOString().slice(0,10),b.volume]));bars=bars.map(b=>({...b,volume:volumes.get(new Date(b.time*1000).toISOString().slice(0,10))??null}));}
  daily=trendSignal(bars);
 }
 const sample=data.timeframes?.rows?.find(r=>r.key===market+':'+row.symbol),sourceAt=market==='KR'?data.korea_screen?.collected_at_utc:data.collected_at_utc;
 const fresh=sample?.day===reading.day&&Date.parse(sample.collected_at_utc)>=Date.parse(sourceAt)&&Date.parse(sample.collected_at_utc)<=Date.now()+300000;
 const frames=fresh?sample:null,agreement=timeframeAgreement(daily,frames?.hourly,frames?.fourHour);
 return {...reading,entryPrinciples:daily,principleFrames:frames,agreement,state:agreement.label};
}
function principleStatePass(reading,state){return state==='entry'?reading.agreement?.entry===true:state==='long'?reading.agreement?.entry===true&&reading.entryPrinciples?.direction==='long':state==='short'?reading.agreement?.entry===true&&reading.entryPrinciples?.direction==='short':state==='mixed'?reading.entryPrinciples?.alignment==='mixed':false;}
function principleSummary(reading){return '<small class="principle-strength">'+(reading.entryPrinciples?.status==='ok'?'시간축 일치 '+(reading.agreement?.matches||0)+' / 3':'새 판정 자료 대기')+'</small>';}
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
 return stopMetrics+metric('가정 보상',reward===null?'목표선 미확정':money(reward),reward===null?(long?'저항선':'지지선')+' 미확인':rewardFormula+' = '+money(reward))+metric('가정 위험',risk===null?'손절가 확인 필요':money(risk),risk===null?'손절가가 위험 방향에 있는지 확인 필요':riskFormula+' = '+money(risk))+metric('가정 보상 / 위험',ratio===null?'계산 보류':num(ratio)+'배',ratio===null?'가정 보상 ÷ 가정 위험 · 선이 부족하면 계산하지 않습니다.':'보상 '+money(reward)+' ÷ 위험 '+money(risk)+' = '+num(ratio)+'배');
}
function principleDetail(reading,unit){
 const s=reading.entryPrinciples,frames=reading.principleFrames,labels={regular:'완전 정배열',inverse:'완전 역배열',mixed:'혼조 · 진입 보류',unknown:'미확인'};
 if(s?.status!=='ok'||s.version!==trendSignalVersion)return '<section class="principle-panel"><h3>6원칙 진입 판정</h3><p>새 판정 자료 미확인 · '+esc(s?.version!==trendSignalVersion?'손절 기준 갱신 대기':s?.reason||'시장 갱신 후 확인됩니다.')+'</p></section>';
 const yn=v=>v===true?'충족':v===false?'대기':'미확인';
 return '<section class="principle-panel"><h3>6원칙 진입 판정</h3><strong>'+esc(reading.agreement.label)+'</strong><p>'+esc(labels[s.alignment])+' · SMA20 / 50 / 200 · '+(s.direction==='long'?'상승 방향':s.direction==='short'?'하락 방향 · 공매도 주문 아님':'진입 보류')+'</p><dl class="research-metrics">'+researchMetric('이평선 수렴·확산',s.expansionAge===null?'초입 대기':'확산 '+s.expansionAge+'번째 봉','이평선 폭 '+num(s.spreadPct)+'%')+researchMetric('강한 가격',yn(s.priceStrong),'직전 봉 대비 '+pct(s.changePct))+researchMetric('강한 거래량',yn(s.volumeStrong),num(s.volumeRatio)+'× / 직전 20개 봉 평균')+researchMetric('지지·저항 여유',yn(s.levelClear),'지지 '+num(s.support)+' · 저항 '+num(s.resistance))+principleRewardRiskMetrics(reading,unit)+'</dl><table class="principle-timeframes"><caption>같은 거래일의 완료 봉 · 일치할수록 신호 강화</caption><thead><tr><th>시간축</th><th>판정</th><th>최신 봉 시작</th></tr></thead><tbody>'+[['일봉',s],['1시간',frames?.hourly],['4시간',frames?.fourHour]].map(([label,v])=>'<tr><th>'+label+'</th><td>'+esc(v?.status==='ok'?v.reason:v?.reason||'자료 미확인')+'</td><td>'+esc(v?.asOf?localTime(new Date(v.asOf*1000).toISOString()):'—')+'</td></tr>').join('')+'</tbody></table><p class="research-meta">4시간봉은 정규장 시작부터 연속된 실제 1시간봉 4개를 합칩니다. 장마감의 짧은 잔여 봉·미완료 봉은 제외합니다. 같은 기준일이 아니거나 수집에 실패한 시간축은 일치로 세지 않습니다. 아래 저점·회복 보조 체크 개수는 이 진입 판정을 대신하지 않습니다.</p></section>';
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
