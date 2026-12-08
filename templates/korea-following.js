function koreaScreenReady(screen,now=Date.now()){
 if(screen?.status!=='ok'||!(screen.rows?.length??screen.total))return false;const age=now-Date.parse(screen.collected_at_utc),local=new Date(now+9*3600000),weekend=[0,6].includes(local.getUTCDay())||local.getUTCDay()===1&&local.getUTCHours()<17;
 return Number.isFinite(age)&&age>=-300000&&age<=(weekend?96:36)*3600000;
}
function setPlanUnit(unit){
 const box=$('position-plan');if(box.dataset.currency===unit)return;box.dataset.currency=unit;
 for(const [id,title] of [['plan-capital','자본'],['plan-entry','가정 진입가'],['plan-stop','가정 손절가']])$(id).parentElement.firstChild.textContent=title+' ('+unit+')';
 $('plan-capital').value=unit==='KRW'?'10000000':'10000';box.querySelector('p').textContent=unit+' 종목의 위험 예산과 가정 수량입니다. 자본·진입·이탈 기준을 직접 입력하며 주문과 연결되지 않습니다.';plannedSymbol=null;
}
function renderKoreanFollowing(direct=null){
 setPlanUnit('KRW');const screen=data.korea_screen,ready=koreaScreenReady(screen)&&data.korea_screen_update?.daily?.status!=='error';
 const targets=screen?.rows||[];
 const rows=(direct?targets.filter(row=>row.symbol===direct):targets).map(row=>({...row,reading:followingObservationReading(ready?row.reading:{missing:true,state:'분석 보류',reason:'한국 데이터 수집 시각 확인 필요'},row,'KR')}));
 const matches=direct?null:followingFilterPredicate('KR',screen?.config?.rules);
 if(!direct)renderPreviousSession(screen,matches);
 const filtered=matches?rows.filter(row=>matches(row,row.reading)):rows;
 $('following-match-count').textContent='조건 일치 '+filtered.length+' / '+rows.length+'개';
 $('import-btn').title='GitHub Actions → Run workflow → market: asia로 한국 스캐너를 갱신합니다.';
 const updates=data.korea_screen_update||{},weeklyFailed=updates.rebalance?.status==='error';
 let detail=screen?'한국 스캐너 · 수집 '+localTime(screen.collected_at_utc)+' · 기준지수의 최근 완료 일봉 '+screen.day+' · '+(ready?'기준일 일치 종목 분석':'갱신 시각 확인 필요'):'한국 스캐너 수집 대기 · 아시아장 배치에서 갱신합니다.';if(updates.daily?.status==='error')detail+=' · '+updates.daily.note;if(weeklyFailed)detail+=' · '+updates.rebalance.note;const delayed=!ready||weeklyFailed;setDataNotice('한국 · '+(screen?.day||'기준일 미확인')+' · '+(delayed?'수집 확인 필요':'수집 일정 정상'),detail,delayed);
 const c=screen?.config,r=c?.rules;
 $('following-summary').textContent=screen?screen.day+' · 분석 가능 '+rows.filter(r=>!r.reading.missing).length+' / '+rows.length+'개':'한국 일봉 수집 대기';
 $('korea-screen-meta').textContent=screen?'네이버증권 일봉 · 목록 '+screen.listed_eligible+'개에서 선정 · '+c.universe.liquidity_days+'일 평균 추정 거래대금(종가×거래량) · 목록 재선정 토요일 10:30 KST · 표시 순서는 선정 대상 내 유동성순 · 분석 제외는 상태로 구분':'구성지수 편입 여부와 무관한 유동성 기반 대상입니다.';
 const limit=Number($('following-limit').value);$('korea-screen-count').textContent='검색 결과 '+filtered.length+'개 · 표시 '+Math.min(limit,filtered.length)+'개';
 if(!direct&&(!followingSymbol||!filtered.some(r=>r.symbol===followingSymbol)))followingSymbol=filtered[0]?.symbol;
 const selected=filtered.find(row=>row.symbol===(direct||followingSymbol));
 if(!direct){
  let shown=filtered.slice(0,limit);
  if(selected&&!shown.includes(selected))shown=[...shown.slice(0,limit-1),selected];
  renderFollowingChoices(shown.map(row=>followingChoice(row,row.reading)).join('')||'<p>조건에 맞는 한국 종목이 없습니다.</p>');
 }
 if(!selected){$('following-detail').innerHTML=direct?'<p>'+esc(direct)+' 종목은 현재 한국 관찰 목록에서 확인할 수 없습니다.</p>':'<p>한국 종목 수집 결과 또는 검색 조건을 확인하세요.</p>';$('position-plan').hidden=true;clearPrincipleTrail();return;}
 const v=selected.reading,chartRow=targets.find(row=>row.symbol===selected.symbol);
 const labels=r?followingConditionDefinitions('KR',r,followingRecoveryWindows.KR):[];
 const mobile=navigator.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const chartUrl=(mobile?'https://m.stock.naver.com':'https://stock.naver.com')+'/domestic/stock/'+encodeURIComponent(selected.symbol)+(mobile?'/total':'/price');
 const headline='<header class="research-detail-head"><div><h2>'+esc(selected.name)+' · '+esc(selected.symbol)+'</h2><p class="following-detail-status">'+followingStateBadge(v)+'<span>'+esc(screen.day)+' · KRW</span></p></div><a class="btn" href="'+chartUrl+'" target="_blank" rel="noopener noreferrer">가격 차트 ↗</a></header>'+(direct?'':followingReviewNavigation(filtered,selected.symbol))+followingRiskPanel(v,selected)+followingChart(chartRow,v,'KR',screen.day,r);
 const notes=v.missing?'<p>'+esc(v.reason)+'</p>':principleDetail(v)+followingAlignmentDisplay(v,'KR',r)+followingMaDetail(v,'KR',r,'KRW')+followingCheckList(v,labels,'KR')+followingBaseDetail(v,'KRW')+'<dl class="research-metrics">'+researchMetric('기준 종가',num(v.close,0)+'원')+researchMetric('이탈 관찰선',num(v.exitLine,0)+'원','SMA'+r.medium+'와 직전 '+r.exit_low_days+'일 저가 중 높은 값')+researchMetric('거래량 / 평균',num(v.volumeRatio)+'×')+researchMetric('지수 대비 '+r.relative_days+'일',num(v.relative20)+'%p',selected.market+' 가격지수 대비')+researchMetric('ATR'+r.atr_days,num(v.atr),'단순 TR 평균 · '+r.atr_multiple+'ATR 참고선 '+num(v.atrLine)+'원')+researchMetric('관찰선까지 거리',(Number.isFinite(v.riskPct)?num(v.riskPct)+'%':'—'))+'</dl><h3>최근 10거래일 관찰 이력</h3><div class="following-history">'+(selected.recent||[]).map(h=>'<div class="tone-'+followingStateTone(h)+'"><time>'+esc(h.day)+'</time><strong>'+esc(h.stage||'관찰 계산 대기')+'</strong></div>').join('')+'</div>';
 $('following-detail').innerHTML=headline+(v.missing?notes:followingNotes(selected.symbol,notes));
 attachFollowingChart(chartRow,v,'KR',screen.day,r);
 preparePrincipleTrail(v,selected,'KR');
 const eligible=!v.missing&&v.agreement?.entry&&v.entryPrinciples?.direction==='long'&&v.entryPrinciples?.stopLine<v.close;if(plannedSymbol!==selected.symbol){$('plan-entry').value=eligible?v.close:'';$('plan-stop').value=eligible?v.entryPrinciples.stopLine.toFixed(2):'';plannedSymbol=selected.symbol;}$('position-plan').hidden=!eligible;renderPositionPlan();
}

function renderPreviousSession(screen,matches){
 const panel=$('following-session-results'),day=screen?.day,prior=screen?.previous_day;
 if(!day||!prior){panel.textContent='전일 신호와 다음 거래일 시세 수집 대기';return;}
 const rows=screen.rows.map(row=>{
  const signal=row.recent?.find(b=>b.day===prior),bar=row.recent?.find(b=>b.day===day);
  const matched=!!signal&&!signal.missing&&matches(row,followingObservationReading(signal,row,'KR'));
  const priced=bar&&[bar.open,bar.close,bar.high,bar.low].every(n=>Number.isFinite(n)&&n>0)&&bar.low<=Math.min(bar.open,bar.close)&&bar.high>=Math.max(bar.open,bar.close);
  if(!priced)return {row,matched,signal,hold:null,strategy:null};
  const stop=bar.open*.95,target=bar.open*1.10;
  const exit=bar.low<=stop?stop:bar.high>=target?target:bar.close;
  const net=price=>(price/bar.open*.9985/1.0015-1)*100;
  return {row,matched,signal,bar,hold:net(bar.close),strategy:net(exit)};
 });
 const picked=rows.filter(r=>r.matched),pct=n=>Number.isFinite(n)?(n>0?'+':'')+num(n,2)+'%':'—';
 function summary(label,list){
  const valid=list.filter(r=>r.hold!==null);
  const mean=key=>valid.length?valid.reduce((sum,r)=>sum+r[key],0)/valid.length:null;
  return '<p><strong>'+label+'</strong> · '+list.length+'종목 (평가 '+valid.length+') · 종가 청산 '+pct(mean('hold'))+' · 손절·익절 적용 '+pct(mean('strategy'))+'</p>';
 }
 function filteredTotals(list){
  const valid=list.filter(r=>Number.isFinite(r.hold)&&Number.isFinite(r.strategy));
  const amount=1000000,capital=valid.length*amount;
  const header='<h3>내 필터 합계</h3><p>일치 '+list.length+'종목 · 평가 '+valid.length+'종목 · 종목당 '+num(amount,0)+'원 · 총 가정 투자금 '+num(capital,0)+'원</p>';
  if(!valid.length)return header+'<p>합산할 종목이 없습니다.</p>';
  const lines=[['종가 청산','hold'],['손절·익절','strategy']].map(([label,key])=>{
   const total=valid.reduce((sum,r)=>sum+r[key],0);
   const profit=amount*total/100;
   return '<tr><th>'+label+'</th><td>'+pct(total)+'</td><td>'+(profit>0?'+':'')+num(profit,0)+'원</td><td>'+pct(total/valid.length)+'</td></tr>';
  });
  return header+'<div style="overflow-x:auto"><table class="principle-timeframes"><thead><tr><th>청산 기준</th><th>종목 수익률 단순합</th><th>총손익</th><th>총투자금 수익률</th></tr></thead><tbody>'+lines.join('')+'</tbody></table></div>';
 }
 function table(list){
  return '<div style="overflow-x:auto"><table class="principle-timeframes"><thead><tr><th>종목</th><th>전일 필터</th><th>매수 시가</th><th>종가</th><th>종가 청산</th><th>손절·익절</th></tr></thead><tbody>'+list.map(r=>'<tr><th>'+esc(r.row.name)+' '+esc(r.row.symbol)+'</th><td>'+(r.matched?'일치':!r.signal||r.signal.missing?'신호 자료 부족':'미일치')+'</td><td>'+(r.bar?num(r.bar.open,0):'—')+'</td><td>'+(r.bar?num(r.bar.close,0):'—')+'</td><td>'+pct(r.hold)+'</td><td>'+pct(r.strategy)+'</td></tr>').join('')+'</tbody></table></div>';
 }
 const selectionAfter=Date.parse(screen.universe_at_utc)>Date.parse(prior+'T15:30:00+09:00');
 panel.innerHTML='<p>'+esc(prior)+' 종가 신호 → '+esc(day)+' 시가 매수 · 당일 청산</p>'+filteredTotals(picked)+summary('전체 관찰종목',rows)+'<p class="research-meta">종목별 동일 금액, 매수·매도 비용 각각 0.15% 가정. 손절 −5%, 익절 +10% 중 당일 둘 다 도달하면 손절을 우선합니다. 표시 수는 평가에 영향을 주지 않습니다.'+(selectionAfter?' 관찰목록이 신호일 종가 이후 선정되어 종목 선정 편향이 있을 수 있습니다.':'')+'</p><details><summary>필터 일치 종목별 수익률 ('+picked.length+')</summary>'+table(picked)+'</details><details><summary>전체 종목별 수익률 ('+rows.length+')</summary>'+table(rows)+'</details>';
}
