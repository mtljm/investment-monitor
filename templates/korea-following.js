function koreaScreenReady(screen,now=Date.now()){
 if(screen?.status!=='ok'||!screen.rows?.length)return false;const age=now-Date.parse(screen.collected_at_utc),local=new Date(now+9*3600000),weekend=[0,6].includes(local.getUTCDay())||local.getUTCDay()===1&&local.getUTCHours()<17;
 return Number.isFinite(age)&&age>=-300000&&age<=(weekend?96:36)*3600000;
}
function setPlanUnit(unit){
 const box=$('position-plan');if(box.dataset.currency===unit)return;box.dataset.currency=unit;
 for(const [id,title] of [['plan-capital','자본'],['plan-entry','가정 진입가'],['plan-stop','가정 이탈 기준']])$(id).parentElement.firstChild.textContent=title+' ('+unit+')';
 $('plan-capital').value=unit==='KRW'?'10000000':'10000';box.querySelector('p').textContent=unit+' 종목의 위험 예산과 가정 수량입니다. 자본·진입·이탈 기준을 직접 입력하며 주문과 연결되지 않습니다.';plannedSymbol=null;
}
function renderKoreanFollowing(){
 setPlanUnit('KRW');const screen=data.korea_screen,ready=koreaScreenReady(screen),q=$('following-search').value.trim().toLowerCase(),scope=$('following-scope').value,state=$('following-state').value;
 const rows=(screen?.rows||[]).map(row=>({...row,reading:ready?row.reading:{missing:true,state:'분석 보류',reason:'한국 데이터 수집 시각 확인 필요'}}));
 const filtered=rows.filter(row=>(scope==='all'||row.market===scope)&&(!q||(row.symbol+' '+row.name).toLowerCase().includes(q))&&(state==='all'||state==='ready'&&!row.reading.missing&&row.reading.checks[0]&&row.reading.checks[1]||state==='breakout'&&row.reading.state.startsWith('돌파')||state==='exit'&&row.reading.state==='이탈 점검'));
 $('view-eyebrow').textContent='WATCHLIST / KOREA LIQUIDITY';$('import-btn').title='GitHub Actions → Run workflow → market: asia로 한국 스캐너를 갱신합니다.';
 const notice=$('data-notice');notice.textContent=screen?'한국 스캐너 · 수집 '+localTime(screen.collected_at_utc)+' · 기준지수의 최근 완료 일봉 '+screen.day+' · '+(ready?'기준일 일치 종목 분석':'갱신 시각 확인 필요'):'한국 스캐너 수집 대기 · 아시아장 배치에서 갱신합니다.';notice.parentElement.setAttribute('role',ready?'status':'alert');notice.parentElement.classList.toggle('collection-warning',!ready);
 const c=screen?.config,r=c?.rules;
 $('following-summary').textContent=screen?'한국 마감 일봉 '+screen.day+' · 유효 '+rows.filter(r=>!r.reading.missing).length+' / '+rows.length+'개 · 후보 목록 선정 '+localTime(screen.universe_at_utc)+' · '+(ready?'수집 '+localTime(screen.collected_at_utc):'갱신 확인 필요'):'한국 스캐너 수집 대기 · 아시아장 갱신 실행 후 표시됩니다.';
 $('korea-screen-meta').textContent=screen?'네이버증권 일봉 · 목록 '+screen.listed_eligible+'개에서 선정 · '+c.universe.liquidity_days+'일 평균 추정 거래대금(종가×거래량) · 목록 재선정 '+c.universe.refresh_days+'일 주기 · 표시 순서는 선정 대상 내 유동성순 · 분석 제외는 상태로 구분':'구성지수 편입 여부와 무관한 유동성 기반 대상입니다.';
 const limit=Number($('following-limit').value);$('korea-screen-count').textContent='검색 결과 '+filtered.length+'개 · 표시 '+Math.min(limit,filtered.length)+'개';
 if(!followingSymbol||!filtered.some(r=>r.symbol===followingSymbol))followingSymbol=filtered[0]?.symbol;
 let shown=filtered.slice(0,limit);const selected=filtered.find(r=>r.symbol===followingSymbol);if(selected&&!shown.includes(selected))shown=[...shown.slice(0,limit-1),selected];
 $('following-cards').innerHTML=shown.map(row=>'<button type="button" class="research-choice '+(row.symbol===followingSymbol?'selected':'')+'" data-following-symbol="'+esc(row.symbol)+'" aria-pressed="'+(row.symbol===followingSymbol)+'"><strong>'+esc(row.symbol)+'</strong><span>'+esc(row.name)+' · '+esc(row.market)+'</span><b>'+esc(row.reading.state)+'</b><small>추정 거래대금 '+num(row.liquidity_estimate_krw/1e8,1)+'억 원</small></button>').join('')||'<p>조건에 맞는 한국 종목이 없습니다.</p>';
 if(!selected){$('following-detail').innerHTML='<p>한국 종목 수집 결과 또는 검색 조건을 확인하세요.</p>';$('position-plan').hidden=true;return;}
 const v=selected.reading;
 const labels=r?['종가 > SMA'+r.medium+' > SMA'+r.slow,'두 평균 모두 '+r.slope_days+'거래일 전보다 상승','오늘 제외 직전 '+r.breakout_days+'일 고가 돌파','직전 '+r.volume_days+'일 평균 거래량의 '+r.volume_multiple+'배 이상','해당 시장 지수 대비 '+r.relative_days+'일 수익률 '+r.relative_min_pct+'%p 이상']:[];
 $('following-detail').innerHTML='<header class="research-detail-head"><div><h2>'+esc(selected.symbol)+' · '+esc(selected.name)+'</h2><p>'+esc(v.state)+' · '+esc(screen.day)+' · KRW</p></div><a class="btn" href="https://m.stock.naver.com/domestic/stock/'+encodeURIComponent(selected.symbol)+'/total" target="_blank" rel="noopener noreferrer">가격 차트 ↗</a></header>'+(v.missing?'<p>'+esc(v.reason)+'</p>':'<ul class="research-checks">'+labels.map((label,i)=>'<li><b>'+(v.checks[i]?'충족':'대기')+'</b> '+esc(label)+'</li>').join('')+'</ul><dl class="research-metrics">'+researchMetric('기준 종가',num(v.close)+'원')+researchMetric(r.breakout_days+'일 돌파선',num(v.high60)+'원','오늘 일봉 제외')+researchMetric('이탈 관찰선',num(v.exitLine)+'원','SMA'+r.medium+'와 직전 '+r.exit_low_days+'일 저가 중 높은 값')+researchMetric('거래량 / 평균',num(v.volumeRatio)+'×')+researchMetric('지수 대비 '+r.relative_days+'일',num(v.relative20)+'%p',selected.market+' 가격지수 대비')+researchMetric('SMA'+r.fast+' 이격',pct(v.extension),r.extension_pct+'% 초과는 이격 주의')+researchMetric('ATR'+r.atr_days,num(v.atr),'단순 TR 평균 · '+r.atr_multiple+'ATR 참고선 '+num(v.atrLine)+'원')+researchMetric('관찰선까지 거리',num(v.riskPct)+'%')+'</dl><h3>최근 완료 10거래일 상태</h3><div class="following-history">'+(selected.recent||[]).map(h=>'<div><time>'+esc(h.day)+'</time><strong>'+esc(h.state)+'</strong></div>').join('')+'</div>');
 const eligible=!v.missing&&v.exitLine<v.close;if(plannedSymbol!==selected.symbol){$('plan-entry').value=eligible?v.close:'';$('plan-stop').value=eligible?v.exitLine:'';plannedSymbol=selected.symbol;}$('position-plan').hidden=!eligible;renderPositionPlan();
}
