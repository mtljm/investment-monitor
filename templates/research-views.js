let valueSymbol=null,followingSymbol=null,plannedSymbol=null;
function researchInput(id){const value=$(id).value.trim();return value===''?NaN:Number(value);}
function focusResearch(id){const el=$(id);el.scrollIntoView({block:'start',behavior:'smooth'});el.focus({preventScroll:true});}
function researchPrice(row,asOf){const b=(row?.history||[]).filter(b=>Number.isFinite(b.time)&&new Date(b.time*1000).toISOString().slice(0,10)<=asOf).at(-1);return b&&row.status==='ok'&&new Date(b.time*1000).toISOString().slice(0,10)===asOf&&row.unit==='USD'?b.close:null;}
function researchMetric(label,value,note=''){return '<div class="research-metric"><dt>'+esc(label)+'</dt><dd>'+value+'</dd>'+(note?'<small>'+esc(note)+'</small>':'')+'</div>';}
function researchMoney(value){return Number.isFinite(value)?num(value/1e9)+'B USD':'—';}
function renderValue(){
 const asOf=expectedMarketDay(),health=collectionHealth(data),priceReady=asOf&&!health.invalid&&!health.late;
 const stockRows=data.rows.filter(r=>r.group==='대형주'),financials=new Map((data.valuation?.rows||[]).map(r=>[r.symbol,r]));
 const all=stockRows.map(row=>({row,financial:financials.get(row.symbol),reading:valuationReading(financials.get(row.symbol),priceReady?researchPrice(row,asOf):null,asOf||'0000-00-00')}));
 const q=$('value-search').value.toLowerCase().trim(),sort=$('value-sort').value;
 const filtered=all.filter(x=>(x.row.symbol+' '+x.row.name).toLowerCase().includes(q));
 if(sort!=='symbol'){const key=sort==='pe'?'pe':'revenueGrowth';filtered.sort((a,b)=>{const av=a.reading[key],bv=b.reading[key];return av===null?bv===null?0:1:bv===null?-1:(av-bv)*(sort==='pe'?1:-1);});}
 $('value-coverage').textContent='관찰 대형주 '+all.length+'개 · 재무 자료 '+all.filter(x=>x.reading.annual||x.reading.epsPeriod).length+'개 · 가격 기준 '+(asOf||'확인 필요')+' · 재무 확인 '+localTime(data.valuation?.checked_at_utc);
 if(!valueSymbol||!filtered.some(x=>x.row.symbol===valueSymbol))valueSymbol=filtered[0]?.row.symbol;
 $('value-cards').innerHTML=filtered.map(({row,reading:r})=>'<button type="button" class="research-choice '+(valueSymbol===row.symbol?'selected':'')+'" data-value-symbol="'+esc(row.symbol)+'" aria-label="'+esc(row.symbol)+' 가치 상세" aria-pressed="'+(valueSymbol===row.symbol)+'"><strong>'+esc(row.symbol)+'</strong><span>'+esc(row.name)+'</span><b>PER '+num(r.pe)+'배</b><small>'+esc(r.epsPeriod?r.financialState+' · '+r.epsPeriod.kind+' EPS · '+r.epsPeriod.day:r.financialState)+'</small></button>').join('')||'<p>검색 결과가 없습니다.</p>';
 const selected=all.find(x=>x.row.symbol===valueSymbol);if(!selected){$('value-detail').innerHTML='<p>검색 조건에 맞는 종목이 없습니다.</p>';$('value-scenario').hidden=true;return;}
 $('value-scenario').hidden=false;
 const {row,reading:r,financial}=selected;
 $('value-detail').innerHTML='<header class="research-detail-head"><div><h2>'+esc(row.name)+' · '+esc(row.symbol)+'</h2><p>'+esc(r.financialState)+' · 재무 수집 '+esc(localTime(financial?.collected_at_utc))+'</p></div><a href="https://finance.yahoo.com/quote/'+encodeURIComponent(row.symbol)+'/financials/" target="_blank" rel="noopener noreferrer">재무 원문</a></header>'+(row.symbol==='BRK-B'?'<p class="research-note">버크셔의 순이익·EPS에는 투자자산 평가손익이 크게 반영될 수 있습니다. 보험·금융업의 현금흐름과 부채비율은 일반 제조업과 직접 비교하기 어렵습니다.</p>':'')+'<dl class="research-metrics">'+researchMetric('기준 종가',num(r.price)+' USD',asOf||'가격 확인 필요')+researchMetric('희석 EPS',num(r.eps)+' USD',r.epsPeriod?r.epsPeriod.kind+' · '+r.epsPeriod.day:'자료 없음')+researchMetric('가격 / EPS',num(r.pe)+'배',r.eps!==null&&r.eps<=0?'적자·0 EPS는 PER 산출 제외':'EPS 기간과 같은 기준')+researchMetric('이익수익률',num(r.earningsYield)+'%', 'EPS ÷ 기준 종가')+researchMetric('연간 매출',researchMoney(r.revenue),r.annual?.day||'자료 없음')+researchMetric('매출 전년 대비',pct(r.revenueGrowth),'비교 가능한 직전 연간 기간')+researchMetric('순이익률',num(r.netMargin)+'%','같은 연간 기간')+researchMetric('잉여현금흐름',researchMoney(r.fcf),'영업현금흐름 − 설비투자 지출')+researchMetric('보통주 평균자본 ROE',num(r.roe)+'%','보통주 귀속 순이익 ÷ 양의 기초·기말 평균 보통주 자본')+researchMetric('부채 / 자기자본',num(r.debtEquity)+'배','총부채가 아닌 이자부 부채 기준')+researchMetric('현금·단기투자',researchMoney(r.cash),r.annual?.day||'자료 없음')+researchMetric('순현금 참고',researchMoney(Number.isFinite(r.cash)&&Number.isFinite(r.debt)?r.cash-r.debt:null),'현금·단기투자 − 이자부 부채')+'</dl><details><summary>연간 재무 이력과 원자료</summary><div class="research-table-wrap"><table class="research-history"><thead><tr><th>기간말</th><th>매출</th><th>순이익</th><th>영업현금흐름</th><th>설비투자</th><th>이자부 부채</th><th>자기자본</th></tr></thead><tbody>'+(financial?.periods||[]).filter(p=>p.kind==='12M').map(p=>'<tr><th>'+esc(p.day)+'</th>'+['annualTotalRevenue','annualNetIncome','annualOperatingCashFlow','annualCapitalExpenditure','annualTotalDebt','annualStockholdersEquity'].map(k=>'<td>'+researchMoney(p.values[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>';
 renderValueScenario();
}
function renderValueScenario(){
 const row=data.rows.find(r=>r.symbol===valueSymbol),fin=data.valuation?.rows?.find(r=>r.symbol===valueSymbol),asOf=expectedMarketDay(),health=collectionHealth(data),r=valuationReading(fin,asOf&&!health.invalid&&!health.late?researchPrice(row,asOf):null,asOf||'0000-00-00');
 const result=earningsScenario(r.eps,r.price,researchInput('value-growth'),researchInput('value-multiple'),researchInput('value-margin'));
 $('value-scenario-result').innerHTML=result?'<p><strong>'+esc(valueSymbol)+' 가정 가격 '+num(result.value)+' USD</strong> · 기준 종가 대비 '+pct(result.gap)+'</p><p>가정 EPS '+num(result.nextEps)+' × PER '+num(researchInput('value-multiple'),1)+' · 여유율 적용 가격 '+num(result.cushion)+' USD</p><p>기준 EPS '+esc(r.epsPeriod.kind)+' · '+esc(r.epsPeriod.day)+' · 입력값에 따른 민감도이며 목표가·적정가 판정이 아닙니다.</p>':'<p>양의 최신 EPS와 유효한 기준 종가가 있어야 계산합니다. 성장률 −50~50%, PER 5~60배, 여유율 0~60% 범위로 입력하세요.</p>';
}
function followingTargets(){return data.rows.filter(r=>['대형주','지수 ETF','지수'].includes(r.group));}
const followingVolumeProxies={'^GSPC':'SPY','^NDX':'QQQ','^DJI':'DIA','^RUT':'IWM'};
function followingVolumeProxy(row){return data.rows.find(r=>r.symbol===followingVolumeProxies[row.symbol]);}
function followingFor(row,asOf){return followingReading(row,asOf,marketHolidays,followingVolumeProxy(row));}
function followingChartRow(row){
 if(row.group!=='지수')return row;
 const proxy=followingVolumeProxy(row);
 const volumes=new Map((proxy?.status==='ok'?proxy.history||[]:[]).map(b=>[new Date(b.time*1000).toISOString().slice(0,10),b.volume]));
 return {...row,chartVolumeSymbol:proxy?.symbol,history:(row.history||[]).map(b=>({...b,volume:volumes.get(new Date(b.time*1000).toISOString().slice(0,10))??null}))};
}
function followingChoice(row,reading){
 const selected=followingSymbol===row.symbol;
 return '<button type="button" class="research-choice'+(selected?' selected':'')+'" data-following-symbol="'+esc(row.symbol)+'" aria-pressed="'+selected+'"><strong class="following-name">'+esc(row.name)+'</strong><span class="following-symbol">'+esc(row.symbol)+(row.market?' · '+esc(row.market):'')+'</span>'+followingStateBadge(reading)+'</button>';
}
let followingChoiceMarkup;
function renderFollowingChoices(markup){
 const list=$('following-cards'),{scrollTop,scrollLeft}=list;
 if(followingChoiceMarkup===markup)return;
 list.innerHTML=markup;followingChoiceMarkup=markup;
 list.scrollTop=scrollTop;list.scrollLeft=scrollLeft;
}
function followingNotes(symbol,content){
 const current=$('following-detail').querySelector('.following-notes');
 const open=current?.dataset.symbol===symbol&&current.open;
 return '<details class="following-notes" data-symbol="'+esc(symbol)+'"'+(open?' open':'')+'><summary>세부 판정 및 관찰 이력</summary>'+content+'</details>';
}
let researchRequest=null,researchLoadFailed=false;
function researchReady(){
 const root=$('following');
 root.setAttribute('aria-busy',String(!!data.research_revision&&!researchLoadFailed));
 if(!data.research_revision)return true;
 const message=researchLoadFailed?'추세추종 데이터를 불러오지 못했습니다.':'추세추종 데이터를 불러오는 중입니다.';
 $('following-summary').textContent=message;
 $('following-match-count').textContent='';
 $('following-cards').innerHTML='';
 const retry=researchLoadFailed?'<button class="btn" type="button" data-research-retry>다시 불러오기</button>':'';
 $('following-detail').innerHTML='<p>'+message+'</p>'+retry;
 $('position-plan').hidden=true;clearPrincipleTrail();
 setDataNotice(message,researchLoadFailed?'페이지를 새로고침한 뒤 다시 시도할 수 있습니다.':'한국 종목과 시간축 분석 자료를 불러오고 있습니다.',researchLoadFailed);
 if(!researchRequest&&!researchLoadFailed){
  const url=new URL('research.json',location.href);url.searchParams.set('v',data.research_revision);
  researchRequest=fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(20000)}).then(response=>{
   if(!response.ok)throw Error('추세추종 데이터 HTTP '+response.status);
   return response.json();
  }).then(envelope=>{data=attachDashboardResearch(data,envelope);})
   .catch(()=>{researchLoadFailed=true;})
   .finally(()=>{
    researchRequest=null;
    if(!$('watchlist').hidden&&!root.hidden)updateFreshness();
   });
 }
 return false;
}
function renderFollowing(){
 if(!researchReady())return;
 const korea=$('following-market').value==='KR';$('korea-screen-tools').hidden=!korea;$('following-limit-field').hidden=!korea;
 const control=$('following-scope');if(control.dataset.market!==(korea?'KR':'US')){control.dataset.market=korea?'KR':'US';control.innerHTML=korea?'<option value="all">한국 전체 대상</option><option value="KOSPI">KOSPI</option><option value="KOSDAQ">KOSDAQ</option>':'<option value="대형주">관찰 대형주</option><option value="지수 ETF">지수 ETF</option><option value="지수">시장 지수</option><option value="all">미국 전체 대상</option>';followingSymbol=null;}
 renderFollowingFilters(korea?'KR':'US',data.korea_screen?.config?.rules);
 if(korea){renderKoreanFollowing();return;}setPlanUnit('USD');
 const asOf=expectedMarketDay(),health=collectionHealth(data);
 const all=followingTargets().map(row=>({row,reading:followingObservationReading(asOf&&!health.invalid&&!health.late?followingFor(row,asOf):{missing:true,state:'분석 보류',reason:'수집 시각과 최근 마감 거래일 확인 필요'},row,'US')}));
 const matches=followingFilterPredicate('US',null);
 const filtered=all.filter(({row,reading})=>matches(row,reading));
 $('following-match-count').textContent='조건 일치 '+filtered.length+' / '+all.length+'개';
 $('following-summary').textContent=(asOf||'기준일 미확인')+' · 분석 가능 '+all.filter(x=>!x.reading.missing).length+' / '+all.length+'개';
 if(!followingSymbol||!filtered.some(x=>x.row.symbol===followingSymbol))followingSymbol=filtered[0]?.row.symbol;
 renderFollowingChoices(filtered.map(({row,reading})=>followingChoice(row,reading)).join('')||'<p>조건에 맞는 종목이 없습니다.</p>');
 const selected=all.find(x=>x.row.symbol===followingSymbol);if(!selected){$('following-detail').innerHTML='<p>검색·필터 조건에 맞는 종목이 없습니다.</p>';$('position-plan').hidden=true;clearPrincipleTrail();return;}
 const {row,reading:r}=selected,chartRow=followingChartRow(row);
 const headline='<header class="research-detail-head"><div><h2>'+esc(row.symbol)+' · '+esc(row.name)+'</h2><p class="following-detail-status">'+followingStateBadge(r)+'<span>'+esc(asOf||'기준일 확인 필요')+'</span></p></div><button type="button" class="btn" data-symbol="'+esc(row.symbol)+'">가격 차트 보기</button></header>'+followingChart(chartRow,r,'US',asOf);
 let notes=r.missing?'<p>'+esc(r.reason)+'</p>':principleDetail(r,row.unit)+followingAlignmentDisplay(r,'US',null,true)+followingMaDetail(r,'US',null,row.unit)+followingCheckList(r,followingConditionDefinitions('US',null,followingRecoveryWindows.US),'US')+followingBaseDetail(r,row.unit)+'<dl class="research-metrics">'+researchMetric('기준 종가',num(r.close)+' '+esc(row.unit))+researchMetric('직전 20일 저가',num(r.low20),'오늘 일봉 제외')+researchMetric('이탈 관찰선',num(r.exitLine),'SMA50과 직전 20일 저가 중 높은 값')+researchMetric('관찰선까지 거리',(Number.isFinite(r.riskPct)?num(r.riskPct)+'%':'—'),r.breached?'현재 종가가 관찰선 아래':'보유를 가정한 기준 · 체결가 아님')+researchMetric('거래량 / 평균',num(r.volumeRatio)+'×',r.volumeSource+' · 직전 20일 평균')+researchMetric('ATR14 · 단순평균',num(r.atr),'현재가 − 2ATR 참고선 '+num(r.atrLine))+'</dl>';
 if(!r.missing){const dates=(row.history||[]).filter(b=>Number.isFinite(b.time)).map(b=>new Date(b.time*1000).toISOString().slice(0,10)).filter(day=>day<=asOf).slice(-10);const readings=dates.map(day=>({day,...followingFor(row,day)}));const previous=readings.at(-2);notes+='<h3>최근 10거래일 관찰 이력</h3><p>'+(previous&&!previous.missing?'직전 거래일 '+esc(previous.day)+' · '+esc(previous.stage||'관찰 계산 대기')+' → '+esc(r.state):'직전 거래일 비교 이력 부족')+'</p><div class="following-history">'+readings.map(h=>'<div class="tone-'+followingStateTone(h)+'"><time>'+esc(h.day)+'</time><strong>'+esc(h.stage||'관찰 계산 대기')+'</strong><span>'+ (h.missing?esc(h.reason):num(h.close)+' '+esc(row.unit))+'</span></div>').join('')+'</div><p class="research-meta">현재 대상의 가격 이력에서 같은 규칙을 역산한 상태 기록입니다. 매매 실행이나 수익률 백테스트가 아닙니다.</p>'; }
 $('following-detail').innerHTML=headline+(r.missing?notes:followingNotes(row.symbol,notes));
 attachFollowingChart(chartRow,r,'US',asOf);
 preparePrincipleTrail(r,row,'US');
 const eligible=!r.missing&&r.agreement?.entry&&r.entryPrinciples?.direction==='long'&&row.unit==='USD'&&r.entryPrinciples?.stopLine<r.close;
 if(plannedSymbol!==followingSymbol){$('plan-entry').value=eligible?r.close.toFixed(2):'';$('plan-stop').value=eligible?r.entryPrinciples.stopLine.toFixed(2):'';plannedSymbol=followingSymbol;}
 $('position-plan').hidden=!eligible;
 renderPositionPlan();
}
function renderPositionPlan(){const unit=$('following-market')?.value==='KR'?'KRW':'USD',r=positionPlan(researchInput('plan-capital'),researchInput('plan-risk'),researchInput('plan-entry'),researchInput('plan-stop'));$('plan-result').innerHTML=r?'<p><strong>입력 조건 기준 '+num(r.shares,0)+'주</strong> · 투입액 '+num(r.cost)+' '+unit+' · 계획 손실 '+num(r.plannedRisk)+' '+unit+'</p><p>위험 예산 '+num(r.riskBudget)+' '+unit+' · 주당 위험 '+num(r.unitRisk)+' '+unit+' · 현금 한도 내 정수 수량</p>':'<p>진입가보다 낮은 양의 손절가와 자본, 위험 비율(0% 초과~5%)을 입력하세요.</p>';}

function renderReleaseNotes(){
 const report=data.release_notes,filter=$('release-filter').value,commits=(report?.commits||[]).filter(c=>filter==='all'||c.category===filter);
 $('release-summary').textContent=(report?.status==='ok'?'게시 버전 '+report.sha.slice(0,7):'Git 이력 확인 불가')+' · 빌드 '+localTime(report?.built_at_utc)+' · 최근 최대 20개 커밋 · 배포 버전에 포함된 변경 이력';
 $('release-list').innerHTML=commits.map(c=>'<article class="release-entry"><header><span>'+esc(c.category)+'</span><time>'+esc(localTime(c.date))+'</time></header><h3>'+esc(c.title)+'</h3><a href="https://github.com/mtljm/investment-monitor/commit/'+c.sha+'" target="_blank" rel="noopener noreferrer">커밋 '+c.sha.slice(0,7)+'</a><details><summary>변경 파일 '+c.files.length+'개</summary><ul>'+c.files.map(p=>'<li>'+esc(p)+'</li>').join('')+'</ul></details></article>').join('')||'<p>표시할 변경 이력이 없습니다.</p>';
}
function initResearch(){
 for(const id of ['trail-entry','trail-day','trail-stop','trail-side'])$(id).addEventListener('input',renderPrincipleTrail);
 initFollowingFilters();
 $('following-detail').addEventListener('click',event=>{
  if(!event.target.closest('[data-research-retry]'))return;
  researchLoadFailed=false;renderFollowing();
 });
 $('following-cards').addEventListener('click',e=>{const button=e.target.closest('[data-following-symbol]');if(button){followingSymbol=button.dataset.followingSymbol;renderFollowing();if(!window.matchMedia('(max-width:760px)').matches)$('following-detail').focus({preventScroll:true});else focusResearch('following-detail');}});
 for(const id of ['plan-capital','plan-risk','plan-entry','plan-stop'])$(id).addEventListener('input',renderPositionPlan);
 $('release-filter').addEventListener('change',renderReleaseNotes);
}

