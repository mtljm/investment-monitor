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
 const simulation=!direct&&$('following-mode').value==='previous';
 const signalDay=simulation?screen?.previous_day:screen?.day;
 const filtered=matches?rows.filter(row=>{
  if(!simulation){
   row.filterReading=row.reading;
   return !row.reading.missing&&matches(row,row.reading);
  }
  const prior=row.recent?.find(b=>b.day===screen.previous_day);
  if(!prior||prior.missing)return false;
  row.filterReading=followingObservationReading(prior,row,'KR');
  return matches(row,row.filterReading);
 }):rows;
 if(simulation)renderPreviousSession(screen,filtered);
 $('following-match-count').textContent=(simulation?'전일 시뮬레이션 · ':'당일 대상 선정 · ')+(signalDay||'기준일 대기')+' 종가 조건 일치 '+filtered.length+' / '+rows.length+'개';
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
  renderFollowingChoices(shown.map(row=>followingChoice(row,row.filterReading)).join('')||'<p>조건에 맞는 한국 종목이 없습니다.</p>');
 }
 if(!selected){$('following-detail').innerHTML=direct?'<p>'+esc(direct)+' 종목은 현재 한국 관찰 목록에서 확인할 수 없습니다.</p>':'<p>한국 종목 수집 결과 또는 검색 조건을 확인하세요.</p>';$('position-plan').hidden=true;clearPrincipleTrail();return;}
 const v=selected.reading,chartRow=targets.find(row=>row.symbol===selected.symbol);
 const labels=r?followingConditionDefinitions('KR',r,followingRecoveryWindows.KR):[];
 const mobile=navigator.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const chartUrl=(mobile?'https://m.stock.naver.com':'https://stock.naver.com')+'/domestic/stock/'+encodeURIComponent(selected.symbol)+(mobile?'/total':'/price');
 const headline='<header class="research-detail-head"><div><h2>'+esc(selected.name)+' · '+esc(selected.symbol)+'</h2><p class="following-detail-status">'+followingStateBadge(v)+'<span>'+esc(screen.day)+' · KRW</span></p></div><a class="btn" href="'+chartUrl+'" target="_blank" rel="noopener noreferrer">가격 차트 ↗</a></header>'+(direct?'':followingReviewNavigation(filtered,selected.symbol))+(simulation||direct?sessionReturnDetail(selected,screen):'')+followingRiskPanel(v,selected)+followingChart(chartRow,v,'KR',screen.day,r);
 const notes=v.missing?'<p>'+esc(v.reason)+'</p>':principleDetail(v)+followingAlignmentDisplay(v,'KR',r)+followingMaDetail(v,'KR',r,'KRW')+followingCheckList(v,labels,'KR')+followingBaseDetail(v,'KRW')+'<dl class="research-metrics">'+researchMetric('기준 종가',num(v.close,0)+'원')+researchMetric('이탈 관찰선',num(v.exitLine,0)+'원','SMA'+r.medium+'와 직전 '+r.exit_low_days+'일 저가 중 높은 값')+researchMetric('거래량 / 평균',num(v.volumeRatio)+'×')+researchMetric('지수 대비 '+r.relative_days+'일',num(v.relative20)+'%p',selected.market+' 가격지수 대비')+researchMetric('ATR'+r.atr_days,num(v.atr),'단순 TR 평균 · '+r.atr_multiple+'ATR 참고선 '+num(v.atrLine)+'원')+researchMetric('관찰선까지 거리',(Number.isFinite(v.riskPct)?num(v.riskPct)+'%':'—'))+'</dl><h3>최근 10거래일 관찰 이력</h3><div class="following-history">'+(selected.recent||[]).map(h=>'<div class="tone-'+followingStateTone(h)+'"><time>'+esc(h.day)+'</time><strong>'+esc(h.stage||'관찰 계산 대기')+'</strong></div>').join('')+'</div>';
 $('following-detail').innerHTML=headline+(v.missing?notes:followingNotes(selected.symbol,notes));
 attachFollowingChart(chartRow,v,'KR',screen.day,r);
 preparePrincipleTrail(v,selected,'KR');
 const eligible=!v.missing&&v.agreement?.entry&&v.entryPrinciples?.direction==='long'&&v.entryPrinciples?.stopLine<v.close;if(plannedSymbol!==selected.symbol){$('plan-entry').value=eligible?v.close:'';$('plan-stop').value=eligible?v.entryPrinciples.stopLine.toFixed(2):'';plannedSymbol=selected.symbol;}$('position-plan').hidden=!eligible;renderPositionPlan();
}

function sessionCloses(row,screen){
 const prior=row.recent?.find(b=>b.day===screen.previous_day)?.close;
 const latest=row.recent?.find(b=>b.day===screen.day)?.close;
 if(![prior,latest].every(n=>Number.isFinite(n)&&n>0))return null;
 return {prior,latest,change:(latest/prior-1)*100};
}
function sessionPercent(value){return (value>0?'+':'')+num(value,2)+'%';}
function sessionReturnDetail(row,screen){
 const prices=sessionCloses(row,screen);
 return '<dl class="research-metrics">'+researchMetric('종가 대비 종가 수익률',prices?sessionPercent(prices.change):'종가 자료 부족',prices?esc(screen.previous_day)+' 종가 '+num(prices.prior,0)+'원 → '+esc(screen.day)+' 종가 '+num(prices.latest,0)+'원 · 비용 전':'완료된 두 거래일의 종가가 필요합니다.')+'</dl>';
}
function renderPreviousSession(screen,filtered){
 const panel=$('following-session-results');
 if(!screen?.previous_day){panel.textContent='전 거래일 종가 수집 대기';return;}
 const prices=filtered.map(row=>sessionCloses(row,screen)).filter(Boolean);
 const count=prices.length,total=prices.reduce((sum,p)=>sum+p.change,0),amount=1000000;
 const after=Date.parse(screen.universe_at_utc)>Date.parse(screen.previous_day+'T15:30:00+09:00');
 panel.innerHTML='<p>'+esc(screen.previous_day)+' 종가 기준 필터 → '+esc(screen.day)+' 종가 평가 · 일치 '+filtered.length+'종목 · 평가 '+count+'종목</p>'+
  (count?'<dl class="research-metrics">'+researchMetric('종목 수익률 단순합',sessionPercent(total))+researchMetric('가정 총손익',num(amount*total/100,0)+'원','종목당 100만 원 · 총투자금 '+num(amount*count,0)+'원')+researchMetric('총투자금 수익률',sessionPercent(total/count))+'</dl>':'<p>합산할 종목이 없습니다.</p>')+
  '<h3>ETF 벤치마크</h3><dl class="research-metrics">'+[['069500','KODEX 200'],['229200','KODEX 코스닥150']].map(([symbol,label])=>{
   const quote=screen.etfBenchmarks?.[symbol];
   if(!quote)return researchMetric(label+' ('+symbol+')','종가 자료 부족');
   const change=(quote.latest/quote.prior-1)*100;
   const excess=count?total/count-change:null;
   return researchMetric(label+' ('+symbol+')',sessionPercent(change),num(quote.prior,0)+'원 → '+num(quote.latest,0)+'원'+(excess===null?'':' · 전략 초과수익률 '+(excess>0?'+':'')+num(excess,2)+'%p'));
  }).join('')+'</dl>'+
  '<p class="research-meta">전일 종가부터 최신 완료 거래일 종가까지의 가격 변화입니다. 수수료·세금 제외.'+(after?' 관찰목록이 신호일 종가 이후 선정되어 종목 선정 편향이 있을 수 있습니다.':'')+'</p>';
}
