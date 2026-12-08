let followingSymbol=null,plannedSymbol=null,followingDirectSymbol=null;
function researchInput(id){const value=$(id).value.trim();return value===''?NaN:Number(value);}
function focusResearch(id){const el=$(id);el.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});el.focus({preventScroll:true});}
function researchMetric(label,value,note=''){return '<div class="research-metric"><dt>'+esc(label)+'</dt><dd>'+value+'</dd>'+(note?'<small>'+esc(note)+'</small>':'')+'</div>';}
function followingTargets(){return data.rows.filter(r=>['대형주','지수 ETF','지수'].includes(r.group));}
const followingVolumeProxies={'^GSPC':'SPY','^NDX':'QQQ','^DJI':'DIA','^RUT':'IWM'};
function followingVolumeProxy(row){return data.rows.find(r=>r.symbol===followingVolumeProxies[row.symbol]);}
const followingReadings=new WeakMap();
function followingFor(row,asOf){
 const proxy=followingVolumeProxy(row);
 let cached=followingReadings.get(row);
 if(!cached||cached.proxy!==proxy){
  cached={proxy,days:new Map()};followingReadings.set(row,cached);
 }
 if(!cached.days.has(asOf))cached.days.set(asOf,followingReading(row,asOf,marketHolidays,proxy));
 return cached.days.get(asOf);
}
function followingChartRow(row){
 if(row.group!=='지수')return row;
 const proxy=followingVolumeProxy(row);
 const volumes=followingProxyVolumes(proxy);
 return {...row,chartVolumeSymbol:proxy?.symbol,history:(row.history||[]).map(b=>({...b,volume:volumes.get(followingBarDay(b))??null}))};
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
function followingReviewNavigation(rows,symbol){
 const index=rows.findIndex(row=>row.symbol===symbol);
 if(rows.length<2||index<0)return '';
 const button=(direction,label,target)=>
  '<button type="button" class="btn" data-following-review="'+direction+'" data-review-symbol="'+esc(target?.symbol||'')+'"'+
  (target?' aria-label="'+label+' '+esc(target.symbol)+'"':' disabled')+'>'+label+'</button>';
 return '<nav class="following-review-nav" aria-label="조건에 맞는 종목 순서">'+
  button('previous','이전 종목',rows[index-1])+'<span role="status">'+(index+1)+' / '+rows.length+'개</span>'+
  button('next','다음 종목',rows[index+1])+'</nav>';
}
function followingNotes(symbol,content){
 const current=$('following-detail').querySelector('.following-notes');
 const open=current?.dataset.followingNotes===symbol&&current.open;
 return '<details class="following-notes" data-following-notes="'+esc(symbol)+'"'+(open?' open':'')+'><summary>세부 판정 및 관찰 이력</summary>'+content+'</details>';
}
let researchRequest=null,researchLoadError=null;
function loadResearch({retry=false}={}){
 if(!data.research_revision)return Promise.resolve();
 if(researchRequest)return researchRequest;
 if(retry)researchLoadError=null;
 if(researchLoadError)return Promise.reject(researchLoadError);
 const url=new URL('research.json',location.href);url.searchParams.set('v',data.research_revision);
 researchRequest=fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(20000)}).then(response=>{
  if(!response.ok)throw Error('추세추종 데이터 HTTP '+response.status);
  return response.json();
 }).then(envelope=>attachDashboardResearch(data,envelope)).then(merged=>{data=merged;})
  .catch(error=>{researchLoadError=error;throw error;})
  .finally(()=>{
   researchRequest=null;
   if(!$('watchlist').hidden&&!$('following').hidden)updateFreshness();
  });
 return researchRequest;
}
function researchReady(){
 const root=$('following');
 root.setAttribute('aria-busy',String(!!data.research_revision&&!researchLoadError));
 if(!data.research_revision)return true;
 const changed=researchLoadError?.code==='RESEARCH_REVISION_MISMATCH';
 const message=changed?'페이지와 분석 자료의 배포 버전이 다릅니다.':researchLoadError?'추세추종 데이터를 불러오지 못했습니다.':'추세추종 데이터를 불러오는 중입니다.';
 $('following-summary').textContent=message;
 $('following-match-count').textContent='';
 $('following-cards').innerHTML='';
 const retry=changed?'<button class="btn" type="button" data-research-refresh>페이지 새로고침</button>':researchLoadError?'<button class="btn" type="button" data-research-retry>다시 불러오기</button>':'';
 $('following-detail').innerHTML='<p>'+message+'</p>'+retry;
 $('position-plan').hidden=true;clearPrincipleTrail();
 setDataNotice(message,changed?'페이지를 새로고침해 같은 버전의 자료를 여세요.':researchLoadError?'연결 상태를 확인하고 다시 불러오세요.':'한국 종목과 시간축 분석 자료를 불러오고 있습니다.',!!researchLoadError);
 if(!researchRequest&&!researchLoadError)loadResearch().catch(()=>{});
 return false;
}
let followingRenderState;
function renderFollowing(periodic=false){
 const direct=followingDirectSymbol,korea=!!direct||$('following-market').value==='KR';
 const health=korea?null:collectionHealth(data);
 const freshness=korea?koreaScreenReady(data.korea_screen):[health.expectedDay,health.invalid,health.late].join('|');
 const next={data,korea,direct,freshness,error:researchLoadError};
 if(periodic&&followingRenderState&&Object.keys(next).every(key=>next[key]===followingRenderState[key]))return;
 followingRenderState=next;
 $('following-direct').hidden=!direct;
 $('following-copy-link').hidden=!['http:','https:'].includes(location.protocol);
 $('following-condition-filter').hidden=!!direct;
 $('following-picker').hidden=!!direct;
 $('following-mode-label').hidden=!!direct||!korea;
 $('following-mode').onchange=()=>renderFollowing();
 $('following-session').hidden=!!direct||!korea||!data.korea_screen||$('following-mode').value!=='previous';
 $('korea-screen-tools').hidden=!korea||!!direct;
 if(!researchReady())return;
 if(direct){renderKoreanFollowing(direct);return;}
 $('following-limit-field').hidden=!korea;
 const control=$('following-scope');if(control.dataset.market!==(korea?'KR':'US')){control.dataset.market=korea?'KR':'US';control.innerHTML=korea?'<option value="all">한국 전체 대상</option><option value="KOSPI">KOSPI</option><option value="KOSDAQ">KOSDAQ</option>':'<option value="대형주">관찰 대형주</option><option value="지수 ETF">지수 ETF</option><option value="지수">시장 지수</option><option value="all">미국 전체 대상</option>';followingSymbol=null;}
 renderFollowingFilters(korea?'KR':'US',data.korea_screen?.config?.rules);
 if(korea){renderKoreanFollowing();return;}setPlanUnit('USD');
 const asOf=health.expectedDay;
 const all=followingTargets().map(row=>({row,reading:followingObservationReading(asOf&&!health.invalid&&!health.late?followingFor(row,asOf):{missing:true,state:'분석 보류',reason:'수집 시각과 최근 마감 거래일 확인 필요'},row,'US')}));
 const matches=followingFilterPredicate('US',null);
 const filtered=all.filter(({row,reading})=>matches(row,reading));
 $('following-match-count').textContent='조건 일치 '+filtered.length+' / '+all.length+'개';
 $('following-summary').textContent=(asOf||'기준일 미확인')+' · 분석 가능 '+all.filter(x=>!x.reading.missing).length+' / '+all.length+'개';
 if(!followingSymbol||!filtered.some(x=>x.row.symbol===followingSymbol))followingSymbol=filtered[0]?.row.symbol;
 renderFollowingChoices(filtered.map(({row,reading})=>followingChoice(row,reading)).join('')||'<p>조건에 맞는 종목이 없습니다.</p>');
 const selected=all.find(x=>x.row.symbol===followingSymbol);if(!selected){$('following-detail').innerHTML='<p>검색·필터 조건에 맞는 종목이 없습니다.</p>';$('position-plan').hidden=true;clearPrincipleTrail();return;}
 const {row,reading:r}=selected,chartRow=followingChartRow(row);
 const headline='<header class="research-detail-head"><div><h2>'+esc(row.symbol)+' · '+esc(row.name)+'</h2><p class="following-detail-status">'+followingStateBadge(r)+'<span>'+esc(asOf||'기준일 확인 필요')+'</span></p></div><button type="button" class="btn" data-symbol="'+esc(row.symbol)+'">가격 차트 보기</button></header>'+followingReviewNavigation(filtered.map(item=>item.row),row.symbol)+followingRiskPanel(r,row)+followingChart(chartRow,r,'US',asOf);
 let notes=r.missing?'<p>'+esc(r.reason)+'</p>':principleDetail(r)+followingAlignmentDisplay(r,'US',null)+followingMaDetail(r,'US',null,row.unit)+followingCheckList(r,followingConditionDefinitions('US',null,followingRecoveryWindows.US),'US')+followingBaseDetail(r,row.unit)+'<dl class="research-metrics">'+researchMetric('기준 종가',num(r.close)+' '+esc(row.unit))+researchMetric('직전 20일 저가',num(r.low20),'오늘 일봉 제외')+researchMetric('이탈 관찰선',num(r.exitLine),'SMA50과 직전 20일 저가 중 높은 값')+researchMetric('관찰선까지 거리',(Number.isFinite(r.riskPct)?num(r.riskPct)+'%':'—'),r.breached?'현재 종가가 관찰선 아래':'보유를 가정한 기준 · 체결가 아님')+researchMetric('거래량 / 평균',num(r.volumeRatio)+'×',r.volumeSource+' · 직전 20일 평균')+researchMetric('ATR14 · 단순평균',num(r.atr),'현재가 − 2ATR 참고선 '+num(r.atrLine))+'</dl>';
 if(!r.missing){const dates=(row.history||[]).filter(b=>Number.isFinite(b.time)).map(b=>new Date(b.time*1000).toISOString().slice(0,10)).filter(day=>day<=asOf).slice(-10);const readings=dates.map(day=>({day,...followingFor(row,day)}));const previous=readings.at(-2);notes+='<h3>최근 10거래일 관찰 이력</h3><p>'+(previous&&!previous.missing?'직전 거래일 '+esc(previous.day)+' · '+esc(previous.stage||'관찰 계산 대기')+' → '+esc(r.state):'직전 거래일 비교 이력 부족')+'</p><div class="following-history">'+readings.map(h=>'<div class="tone-'+followingStateTone(h)+'"><time>'+esc(h.day)+'</time><strong>'+esc(h.stage||'관찰 계산 대기')+'</strong><span>'+ (h.missing?esc(h.reason):num(h.close)+' '+esc(row.unit))+'</span></div>').join('')+'</div><p class="research-meta">현재 대상의 가격 이력에서 같은 규칙을 역산한 상태 기록입니다. 매매 실행이나 수익률 백테스트가 아닙니다.</p>'; }
 $('following-detail').innerHTML=headline+(r.missing?notes:followingNotes(row.symbol,notes));
 attachFollowingChart(chartRow,r,'US',asOf);
 preparePrincipleTrail(r,row,'US');
 const eligible=!r.missing&&r.agreement?.entry&&r.entryPrinciples?.direction==='long'&&row.unit==='USD'&&r.entryPrinciples?.stopLine<r.close;
 if(plannedSymbol!==followingSymbol){$('plan-entry').value=eligible?r.close.toFixed(2):'';$('plan-stop').value=eligible?r.entryPrinciples.stopLine.toFixed(2):'';plannedSymbol=followingSymbol;}
 $('position-plan').hidden=!eligible;
 renderPositionPlan();
}
function renderPositionPlan(){const unit=$('position-plan').dataset.currency||'USD',r=positionPlan(researchInput('plan-capital'),researchInput('plan-risk'),researchInput('plan-entry'),researchInput('plan-stop'));$('plan-result').innerHTML=r?'<p><strong>입력 조건 기준 '+num(r.shares,0)+'주</strong> · 투입액 '+num(r.cost)+' '+unit+' · 계획 손실 '+num(r.plannedRisk)+' '+unit+'</p><p>위험 예산 '+num(r.riskBudget)+' '+unit+' · 주당 위험 '+num(r.unitRisk)+' '+unit+' · 현금 한도 내 정수 수량</p>':'<p>진입가보다 낮은 양의 손절가와 자본, 위험 비율(0% 초과~5%)을 입력하세요.</p>';}

let renderedReleaseReport,renderedReleaseFilter;
function renderReleaseNotes(){
 const report=data.release_notes,filter=$('release-filter').value;
 if(renderedReleaseReport===report&&renderedReleaseFilter===filter)return;
 renderedReleaseReport=report;renderedReleaseFilter=filter;
 const commits=(report?.commits||[]).filter(c=>filter==='all'||c.category===filter);
 $('release-summary').textContent=(report?.status==='ok'?'게시 버전 '+report.sha.slice(0,7):'Git 이력 확인 불가')+' · 빌드 '+localTime(report?.built_at_utc)+' · 최근 최대 20개 커밋 · 배포 버전에 포함된 변경 이력';
 $('release-list').innerHTML=commits.map(c=>'<article class="release-entry"><header><span>'+esc(c.category)+'</span><time>'+esc(localTime(c.date))+'</time></header><h3>'+esc(c.title)+'</h3><a href="https://github.com/mtljm/investment-monitor/commit/'+c.sha+'" target="_blank" rel="noopener noreferrer">커밋 '+c.sha.slice(0,7)+'</a><details><summary>변경 파일 '+c.files.length+'개</summary><ul>'+c.files.map(p=>'<li>'+esc(p)+'</li>').join('')+'</ul></details></article>').join('')||'<p>표시할 변경 이력이 없습니다.</p>';
}
function initResearch(){
 $('following-return').addEventListener('click',()=>{
  followingDirectSymbol=null;
  setViewLocation('watchlist',true);
  updateFreshness();
  focusResearch('following-search');
 });
 $('following-copy-link').addEventListener('click',async()=>{
  const url=new URL(location.pathname,location.origin);
  url.search=new URLSearchParams({view:'watchlist',mode:'following',symbol:followingDirectSymbol});
  try{await navigator.clipboard.writeText(url.href);toast('종목 링크를 복사했습니다.');}
  catch{
   const input=$('following-share-link');
   input.value=url.href;input.hidden=false;input.focus();input.select();
  }
 });
 for(const id of ['trail-entry','trail-day','trail-stop','trail-side'])$(id).addEventListener('input',renderPrincipleTrail);
 initFollowingFilters();
 $('following-detail').addEventListener('click',event=>{
  const review=event.target.closest('[data-following-review]');
  if(review&&!review.disabled){
   followingSymbol=review.dataset.reviewSymbol;
   renderFollowing();
   const detail=$('following-detail');
   const focus=detail.querySelector('[data-following-review="'+review.dataset.followingReview+'"]:enabled')||
    detail.querySelector('[data-following-review]:enabled')||detail;
   focus.focus({preventScroll:true});
   return;
  }
  if(event.target.closest('[data-research-refresh]')){location.reload();return;}
  if(!event.target.closest('[data-research-retry]'))return;
  researchLoadError=null;renderFollowing();
 });
 $('following-cards').addEventListener('click',e=>{const button=e.target.closest('[data-following-symbol]');if(button){followingSymbol=button.dataset.followingSymbol;renderFollowing();if(!window.matchMedia('(max-width:760px)').matches)$('following-detail').focus({preventScroll:true});else focusResearch('following-detail');}});
 for(const id of ['plan-capital','plan-risk','plan-entry','plan-stop'])$(id).addEventListener('input',renderPositionPlan);
 $('release-filter').addEventListener('change',renderReleaseNotes);
}

