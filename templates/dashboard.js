'use strict';
let data=decodeDashboardHistories(JSON.parse(document.getElementById('monitor-data').textContent));
let sortKey='snapshot_rank',ascending=true;
const $=id=>document.getElementById(id);
const numberFormats=new Map();
function num(value,digits=2){
 if(!Number.isFinite(value))return '—';
 if(!numberFormats.has(digits))numberFormats.set(digits,new Intl.NumberFormat('ko-KR',{minimumFractionDigits:digits,maximumFractionDigits:digits}));
 return numberFormats.get(digits).format(value);
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cls=v=>Number.isFinite(v)?v>0?'positive':v<0?'negative':'neutral':'neutral';
const pct=v=>Number.isFinite(v)?(v>0?'+':'')+num(v)+'%':'—';
function instrumentHistory(r){return (Array.isArray(r.history)?r.history:[]).filter(p=>p&&Number.isFinite(p.close)&&Number.isFinite(p.time)&&Number.isFinite(new Date(p.time*1000).getTime()));}
function chart(r){
 const h=instrumentHistory(r),width=230,height=46;
 if(h.length<2)return '<div class="neutral" style="font-size:11px;padding:15px 0">가격 이력이 없습니다.</div>';
 const values=h.map(p=>p.close),lo=Math.min(...values),hi=Math.max(...values),span=hi-lo||1;
 const points=h.map((p,i)=>[(i/(h.length-1))*(width-8)+4,8+(1-(p.close-lo)/span)*(height-20)]);
 const path=points.map((p,i)=>(i?'L':'M')+p.map(n=>n.toFixed(2)).join(',')).join(' ');
 const color=values.at(-1)>=values[0]?'#c63d45':'#2867bd';
 const area=path+' L'+(width-4)+','+height+' L4,'+height+' Z';
 return '<svg class="spark" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(r.name)+' 최근 '+h.length+'개 일봉 가격 흐름" preserveAspectRatio="none"><path d="'+area+'" fill="'+color+'" opacity=".055"/><path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>';
}
function high52Text(r){return Number.isFinite(r.drawdown_52w_pct)?'52주 고점 대비 '+pct(r.drawdown_52w_pct):r.high_52w_complete===false?'52주 이력 부족·고가 확인':'52주 지표 미수집';}
function high52Meta(r){return Number.isFinite(r.high_52w)?'52주 장중 고점 '+num(r.high_52w)+' '+(r.unit||'')+' · '+String(r.high_52w_time_utc||'').slice(0,10):'전체 52주 이력과 유효 고가가 있어야 계산합니다.';}
function gap(r){return Number.isFinite(r.close)&&Number.isFinite(r.sma20)&&r.sma20!==0?(r.close/r.sma20-1)*100:null;}
function stale(r){return ['stale','unknown','retained'].includes(priceHealth(r));}
function badge(r){const h=priceHealth(r);return h==='retained'?'<span class="badge down">이전 자료 유지</span>':h==='error'?'<span class="badge down">수집 실패</span>':h==='unknown'?'<span class="badge down">거래일 판단 불가</span>':h==='stale'?'<span class="badge down">거래일 확인</span>':'<span class="badge">최신 확인</span>';}
function localTime(s){if(!s)return '미확인';const d=new Date(s);return Number.isFinite(d.getTime())?d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:true})+' KST':'미확인';}
function render(){
 const rows=data.rows;
 updateFreshness();
 $('universe-date').textContent='대형주 목록 기준일 '+(data.universe_date||'미확인');
 $('indices').innerHTML=rows.filter(r=>r.group==='지수').map(r=>'<article class="index-card" data-symbol="'+esc(r.symbol)+'" tabindex="0" role="button" aria-label="'+esc(r.name)+' 상세"><div class="card-title">'+esc(r.name)+'<span>'+esc(r.symbol)+'</span></div><div class="value">'+num(r.close)+'</div><div class="change '+cls(r.change_1d_pct)+'">'+pct(r.change_1d_pct)+' <span class="neutral">전일 대비</span></div>'+chart(r)+'<div class="high52-index" title="'+esc(high52Meta(r))+'">'+esc(high52Text(r))+'</div><div class="stamp">'+esc((r.bar_time_utc||'미확인').slice(0,10))+' · '+(r.status==='ok'?'일봉': '수집 실패')+'</div></article>').join('');
 $('macros').innerHTML=rows.filter(r=>r.group==='시장지표').map(r=>{
  const v=r.symbol==='^TNX'?(Number.isFinite(r.change)?r.change*100:null):r.symbol==='^VIX'?r.change:r.change_1d_pct;
  const unit=r.symbol==='^TNX'?' bp':r.symbol==='^VIX'?' pt':'%';
  return '<article class="macro" data-symbol="'+esc(r.symbol)+'" tabindex="0" role="button" aria-label="'+esc(r.name)+' 시계열과 지표 상세" data-macro-symbol="'+esc(r.symbol)+'"><div><span class="label">'+esc(r.name)+(r.symbol==='BTC-USD'?' · BTC/USD':'')+'</span><div class="value">'+num(r.close)+'<span class="unit">'+esc(r.unit)+'</span></div></div><div class="change '+cls(v)+'">'+(Number.isFinite(v)?(v>0?'+':'')+num(v)+unit:'—')+'<span class="macro-basis">'+(r.symbol==='BTC-USD'?'UTC 일봉 대비 · 수집 시점 가격':'전일 대비')+'</span></div><div class="macro-history">'+chart(r)+'<div class="macro-metrics"><span>RSI 14 <b>'+num(r.rsi14)+'</b></span><span>SMA20 이격 <b class="'+cls(gap(r))+'">'+pct(gap(r))+'</b></span></div><span class="macro-open">최근 '+instrumentHistory(r).length+'개 일봉 · 그래프·지표 확대 ↗</span></div><small class="macro-stamp">'+(r.status==='ok'?'시세 '+esc(localTime(r.quote_time_utc||r.bar_time_utc)):'수집 실패')+'</small></article>';
 }).join('');
 renderTable();
 renderBriefing();
 renderAsia();

}
function setDataNotice(summary,detail,warning=false){
 const context=$('data-context'),title=$('data-notice-summary'),body=$('data-notice');
 context.hidden=false;context.classList.toggle('collection-warning',warning);
 if(title.textContent!==summary)title.textContent=summary;
 if(body.textContent!==detail)body.textContent=detail;
}
function updateFreshness(periodic=false){
 if(!$('watchlist').hidden&&!$('following').hidden&&(followingDirectSymbol||$('following-market').value==='KR')){renderFollowing(periodic);return;}
 if(!$('watchlist').hidden){$('import-btn').title='GitHub Actions → Run workflow → market: us로 미국 데이터를 갱신합니다.';}
 if(!$('readings').hidden){$('data-context').hidden=true;return;}
 if(typeof renderFollowing==='function'&&!$('watchlist').hidden&&!$('following').hidden){
  renderFollowing(periodic);
  if(data.research_revision)return;
 }
 if(!$('asia').hidden){asiaNotice();return;}
 if(!$('overview').hidden){renderThreeLow();renderRallyQuality(renderReversal());renderParticipation();renderTemperature();}
 const health=collectionHealth(data),now=Date.now();
 const counts=collectionStats(data,now),staleCount=counts.stale,unknown=counts.unknown,failed=counts.error;
 if(!$('data-status').hidden){
  renderCollectionStatus(counts,health,now);
  if(typeof renderReleaseNotes==='function')renderReleaseNotes();
 }
 const etfProblem=data.etf_watch&&data.etf_watch.status!=='ok';
 const problems=[etfProblem?'추가 ETF 갱신 실패'+(counts.retained?' · '+counts.retained+'개 이전 자료 유지':' · 선정 자료 없음'):null,health.invalid?'수집 시각 확인 필요':health.late?'자동 갱신 지연 · 예정 시각 이후 새 수집이 없습니다.':health.pending?'예약 갱신 대기 중':null,staleCount?staleCount+'개 항목의 최신 거래일 확인 필요':null,unknown?unknown+'개 항목의 거래일 판단 불가':null,failed?failed+'개 항목 수집 실패':null,!health.expectedDay?'미국 거래일 달력 갱신 필요':null].filter(Boolean);
 const warning=etfProblem||health.invalid||health.late||staleCount>0||unknown>0||failed>0||!health.expectedDay;
 const state=health.invalid?'수집 시각 확인 필요':health.late?'갱신 지연':health.pending?'갱신 대기':warning?'데이터 확인 필요':'수집 일정 정상';
 const lastDay=health.expectedDay||'기준일 미확인';
 setDataNotice('미국 · '+lastDay+' · '+state,'수집 '+localTime(data.collected_at_utc)+' · '+(problems.join(' / ')||'수집 일정·거래일 확인됨')+' · 미국 주식 최근 마감 거래일 '+(health.expectedDay||'미확인')+' · 항목별 거래일·시세 시각이 다릅니다.',!!warning);
}
function displayRows(){return snapshotRows(data);}
function dollarAmount(v){return Number.isFinite(v)?num(v/1e8)+'억 달러':'—';}
function dollarVolume(r){return Number.isFinite(r.ranking_dollar_volume)?r.ranking_dollar_volume:Number.isFinite(r.close)&&Number.isFinite(r.volume)?r.close*r.volume:null;}
function collectionSummary(){const total=displayRows().length;return '기본 '+data.rows.length+'개 + 추가 ETF '+(total-data.rows.length)+'개 = 총 '+total+'개';}
function visibleRows(){
 const q=$('search').value.normalize('NFKC').trim().toLowerCase(),trend=$('trend').value;
 const rows=data.rows.filter(r=>{
  if(r.group!=='대형주'||r.watchlist_pinned||!Number.isInteger(r.snapshot_rank)||r.snapshot_rank<1||r.snapshot_rank>20)return false;
  if(q&&!(r.symbol+' '+r.name).normalize('NFKC').toLowerCase().includes(q))return false;
  if(trend==='error')return priceHealth(r)!=='current';
  if(trend==='up')return gap(r)>0;
  if(trend==='down')return gap(r)<0;
  return true;
 });
 return rows.sort((a,b)=>{
  const av=sortKey==='sma20_gap'?gap(a):sortKey==='dollar_volume'?dollarVolume(a):a[sortKey],bv=sortKey==='sma20_gap'?gap(b):sortKey==='dollar_volume'?dollarVolume(b):b[sortKey];
  if(av==null)return bv==null?0:1;if(bv==null)return -1;
  return(typeof av==='string'?av.localeCompare(bv):av-bv)*(ascending?1:-1);
 });
}
function renderTable(){
 const rows=visibleRows();
 const direction=ascending?'오름차순':'내림차순';
 $('watch-sort').value=sortKey;
 $('watch-sort-direction').textContent=direction+(ascending?' ↑':' ↓');
 $('watch-sort-direction').setAttribute('aria-label',direction+'. '+(ascending?'내림차순':'오름차순')+'으로 변경');
 $('watch-reset').hidden=(!$('search').value&&$('trend').value==='all');
 document.querySelectorAll('#watch-list [data-sort]').forEach(button=>{
  const selected=button.dataset.sort===sortKey;
  button.textContent=button.textContent.replace(/ [↕↑↓]$/,selected?(ascending?' ↑':' ↓'):' ↕');
  const header=button.closest('th');
  if(selected)header.setAttribute('aria-sort',ascending?'ascending':'descending');
  else if(!header.querySelector('[data-sort="'+sortKey+'"]'))header.removeAttribute('aria-sort');
 });
 $('rows').innerHTML=rows.length?rows.map(r=>'<tr data-symbol="'+esc(r.symbol)+'" tabindex="0" aria-label="'+esc(r.name)+' 상세"><td><span class="symbol">'+esc(r.symbol)+'</span><span class="company">'+esc(r.name)+'</span><span class="watch-mobile-price">'+num(r.close)+' '+esc(r.unit)+' <small>SMA20 '+pct(gap(r))+'</small></span></td><td>'+num(r.close)+'<span class="company">'+esc(r.unit)+'</span><span class="company high52-reading" title="'+esc(high52Meta(r))+'">'+esc(high52Text(r))+'</span></td><td class="'+cls(r.change_1d_pct)+'">'+pct(r.change_1d_pct)+'</td><td class="'+cls(r.change_5d_pct)+'">'+pct(r.change_5d_pct)+'</td><td class="'+cls(r.change_20d_pct)+'">'+pct(r.change_20d_pct)+'</td><td class="'+cls(gap(r))+'">'+pct(gap(r))+'</td><td>'+dollarAmount(dollarVolume(r))+'<span class="company">'+num(r.volume,0)+'주</span><span class="company">20일 평균 '+num(r.volume_ratio)+'×</span>'+'</td><td>'+badge(r)+'<span class="watch-trend">'+(Number.isFinite(gap(r))?(gap(r)>=0?'SMA20 이상':'SMA20 아래'):'추세 확인 불가')+'</span></td></tr>').join(''):'<tr><td colspan="8" class="empty">조건에 맞는 종목이 없습니다.</td></tr>';
 $('count').textContent=rows.length+'개 표시';
}
function prepareDetailLayout(row){
 const alignment=indexMaAlignmentHtml(row);
 $('detail-alignment').innerHTML=alignment;
 $('detail-alignment').hidden=!alignment;
 $('detail-alignment-jump').hidden=!alignment;
 $('detail-body').scrollTop=0;
 $('detail-source').open=false;
}
function jumpDetailSection(id){
 if(!['detail-alignment','detail-chart-panel','detail-indicators'].includes(id))return;
 const target=$(id);if(!target||target.hidden)return;
 target.scrollIntoView({block:'start',behavior:'auto'});
 target.focus({preventScroll:true});
}
function showDetail(symbol){
 const r=findInstrument(symbol);if(!r)return;
 detailSymbol=symbol;detailSelectedTime=null;
 $('detail-symbol').textContent=r.symbol+' / '+r.group;
 $('detail-title').textContent=r.name;
 $('detail-price').innerHTML='<strong>'+num(r.close)+'</strong> <span class="neutral">'+esc(r.unit)+'</span> <span class="'+cls(r.change_1d_pct)+'">'+pct(r.change_1d_pct)+'</span> <small class="daily-stamp">'+esc((r.bar_time_utc||'').slice(0,10)||'날짜 미확인')+' 일봉</small>';
 $('detail-high52').textContent=high52Text(r)+' · '+high52Meta(r);
 $('detail-etf').hidden=!r.concept_name;$('detail-etf').textContent=r.concept_name?'컨셉: '+r.concept_name+' · '+(r.description||'')+' · 선정 일봉 '+(r.volume_day||'미확인')+' · 추정 거래대금 '+dollarAmount(dollarVolume(r))+' (종가 × 거래량) · 선정 거래량 '+num(r.ranking_volume,0)+'주':'';
 $('detail-chart').innerHTML=detailChart(r);
 if(Array.isArray(r.analysis?.cards)&&r.analysis.cards.length){
  $('detail-stats').innerHTML=technicalDetailHtml(r);
 }else{
 const maRows=[['SMA20 · 단기',r.sma20],['SMA50 · 중기',r.sma50],['SMA200 · 장기',r.sma200]].map(([label,value])=>{
  const distance=Number.isFinite(value)&&value!==0&&Number.isFinite(r.close)?(r.close/value-1)*100:null;
  return '<tr><td>'+label+'</td><td>'+num(value)+'</td><td class="'+cls(distance)+'">'+pct(distance)+'</td></tr>';
 }).join('');
 const rsi=Number.isFinite(r.rsi14)?r.rsi14:null;
 const rsiState=rsi===null?'미확인':rsi>=70?'과매수 참고 구간':rsi<=30?'과매도 참고 구간':'중간 구간';
 const macdState=Number.isFinite(r.macd_histogram)?(r.macd_histogram>0?'MACD가 신호선 위':r.macd_histogram<0?'MACD가 신호선 아래':'MACD와 신호선 일치'):'이력 부족 또는 미수집';
 $('detail-stats').innerHTML=
 '<section class="indicator-card"><h3>이동평균 MA · 한눈에 보기</h3><p>최근 종가의 평균입니다. 단기·중기·장기 가격 흐름과 현재 가격의 위치를 비교합니다.</p><table><thead><tr><th>기간</th><th>평균값</th><th>현재가 대비 이격</th></tr></thead><tbody>'+maRows+'</tbody></table><details><summary>계산 방법과 뜻</summary>20·50·200개의 유효 일봉 종가를 단순 평균한 SMA입니다. 이격은 (현재가 ÷ 이동평균 − 1) × 100입니다. 양수면 현재가가 평균 위, 음수면 평균 아래입니다. 이동평균은 가격 변화를 뒤따르는 지표입니다.</details></section>'+
 '<section class="indicator-card"><h3>RSI(14) · 상승·하락 강도</h3><p>최근 상승폭과 하락폭의 균형을 0~100으로 나타냅니다.</p><div class="reading">'+num(rsi)+' <span class="badge">'+rsiState+'</span></div>'+
 (rsi===null?'':'<div class="meter" role="meter" aria-label="RSI 14" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+rsi.toFixed(2)+'"><i style="left:'+Math.max(0,Math.min(100,rsi))+'%"></i></div><div class="meter-labels"><span>0</span><span>30</span><span>70</span><span>100</span></div>')+
 '<details><summary>계산 방법과 뜻</summary>14기간 Wilder 평활을 사용합니다. 보통 70 이상·30 이하를 과매수·과매도 참고 구간으로 봅니다. 강한 추세에서는 해당 구간에 오래 머무를 수 있습니다. 상승과 하락이 모두 0인 완전 횡보는 이 도구에서 50으로 표시합니다.</details></section>'+
 '<section class="indicator-card"><h3>MACD(12,26,9) · 모멘텀</h3><p>빠른 지수이동평균과 느린 지수이동평균의 차이를 비교합니다.</p><table><tbody><tr><td>MACD</td><td>'+num(r.macd,4)+'</td></tr><tr><td>신호선</td><td>'+num(r.macd_signal,4)+'</td></tr><tr><td>히스토그램</td><td class="'+cls(r.macd_histogram)+'">'+num(r.macd_histogram,4)+'</td></tr></tbody></table><p>'+macdState+'</p><details><summary>계산 방법과 뜻</summary>MACD = EMA12 − EMA26, 신호선 = MACD의 EMA9, 히스토그램 = MACD − 신호선입니다. EMA는 같은 기간의 단순평균으로 초기화합니다. 현재 두 선의 위·아래 관계를 보여주며, 교차가 방금 발생했다는 뜻은 아닙니다. 값은 가격과 같은 단위여서 종목 간 크기를 직접 비교하지 않습니다.</details></section>'+
 '<section class="indicator-card"><h3>볼린저 밴드(20,2) · 변동성</h3><p>20일 평균 주변의 가격 분산으로 최근 변동 범위를 보여줍니다.</p><table><tbody><tr><td>상단</td><td>'+num(r.bb_upper)+'</td></tr><tr><td>중심 · SMA20</td><td>'+num(r.bb_middle)+'</td></tr><tr><td>하단</td><td>'+num(r.bb_lower)+'</td></tr><tr><td>밴드 내 위치 %B</td><td>'+num(r.bb_percent_b)+'%</td></tr><tr><td>밴드폭</td><td>'+num(r.bb_width_pct)+'%</td></tr></tbody></table><details><summary>계산 방법과 뜻</summary>상·하단 = SMA20 ± 종가의 모집단 표준편차 × 2입니다. %B는 하단 0%, 상단 100%이며 밴드 밖에서는 범위를 벗어납니다. 밴드폭은 (상단 − 하단) ÷ 중심 × 100입니다. 밴드 접촉만으로 반전이 확정되지는 않습니다.</details></section>'+
 '<p class="indicator-note">기준: 유효 일봉 Close. 장중 봉·배당·분할 처리에 따라 다른 서비스와 차이가 날 수 있습니다. 이력이 부족하거나 이전 보고서에 지표가 없으면 —로 표시합니다. 지표 하나만으로 매수·매도를 결정하지 않습니다. '+(['시장지표','지수'].includes(r.group)?'지수·금리·환율의 지표 값은 해당 원본 단위 기준입니다.':'')+'</p>';

 }
 $('detail-method').open = false;
 prepareDetailLayout(r);
 $('detail-meta').textContent='봉 기준: '+localTime(r.bar_time_utc)+' | 시세 기준: '+localTime(r.quote_time_utc)+' | 거래소 시간대: '+(r.exchange_timezone||'미확인')+' | '+(r.status==='ok'?'출처: Yahoo Finance':'수집 오류: '+(r.error||'미확인'))+' · 마지막 봉은 장중 값일 수 있습니다.';
 $('detail').showModal();
}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('toast').hidden=true,4200);}
function setWatchSort(key){
 ascending=key===sortKey?!ascending:key==='snapshot_rank'||key==='symbol';
 sortKey=key;
 storeDisplayPreferences();
 renderTable();
}
document.querySelectorAll('#watch-list [data-sort]').forEach(button=>button.addEventListener('click',()=>setWatchSort(button.dataset.sort)));
$('watch-sort').addEventListener('change',event=>setWatchSort(event.target.value));
$('watch-sort-direction').addEventListener('click',()=>setWatchSort(sortKey));
$('watch-reset').addEventListener('click',()=>{
 $('search').value='';
 $('trend').value='all';
 renderTable();
 $('search').focus();
});
$('search').addEventListener('input',renderTable);$('trend').addEventListener('change',renderTable);
document.addEventListener('click',e=>{const jump=e.target.closest('[data-detail-jump]');if(jump){jumpDetailSection(jump.dataset.detailJump);return;}const el=e.target.closest('[data-symbol]');if(el)showDetail(el.dataset.symbol);});
document.addEventListener('keydown',e=>{const el=e.target.closest('[data-symbol]');if(el&&(e.key==='Enter'||e.key===' ')){e.preventDefault();showDetail(el.dataset.symbol);}});
$('close-dialog').addEventListener('click',()=>$('detail').close());
$('export-btn').addEventListener('click',()=>{
 const cols=['symbol','name','group','close','unit','change_1d_pct','change_5d_pct','change_20d_pct','high_52w','high_52w_time_utc','drawdown_52w_pct','sma20','sma50','sma200','rsi14','macd','macd_signal','macd_histogram','bb_upper','bb_middle','bb_lower','bb_percent_b','bb_width_pct','volume','volume_ratio','status','bar_time_utc','quote_time_utc'];
 const csv='\ufeff'+[cols,...visibleRows().map(r=>cols.map(c=>r[c]))].map(row=>row.map(csvCell).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='market-monitor.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});

const views={readings:'내 글 모음',asia:'아시아 지수',overview:'미국 시장',watchlist:'관찰 종목','data-status':'데이터 상태'};
function activateView(view,focus=false){
 if(!Object.hasOwn(views,view))return;
 $('data-context').open=false;
 for(const [id] of Object.entries(views))$(id).hidden=id!==view;
 document.querySelectorAll('[data-view]').forEach(b=>{
  const selected=b.dataset.view===view;
  b.classList.toggle('active',selected);b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;
  if(focus&&selected)b.focus();
  if(selected)$('current-view-label').textContent=b.textContent.trim().replace(/^\S\s*/, '');
 });
 $('view-title').textContent=views[view];
 const batch=view==='asia'?['asia','아시아']:['us','미국장'];
 const batchLink=$('import-btn');batchLink.hidden=view==='readings';batchLink.href='https://github.com/mtljm/investment-monitor/actions/workflows/daily-pages.yml';
 batchLink.textContent='데이터 갱신 ↗';batchLink.title='GitHub Actions에서 Run workflow → market: '+batch[0]+'를 선택해 '+batch[1]+' 데이터를 갱신합니다.';
 if(view==='readings')renderReadings();
 updateFreshness();
}
const mobileNavigation=window.matchMedia('(max-width:760px)');
function selectWatchMode(id, focus = false) {
 for (const tab of watchModeTabs) {
  const selected = tab.dataset.watchMode === id;
  tab.setAttribute('aria-selected', String(selected));
  tab.tabIndex = selected ? 0 : -1;
  $(tab.dataset.watchMode).hidden = !selected;
  if (selected && focus) tab.focus();
 }
 updateFreshness();
}
const watchModeTabs = [...document.querySelectorAll('[data-watch-mode]')];
watchModeTabs.forEach((tab, index) => {
 tab.addEventListener('click', () => {selectWatchMode(tab.dataset.watchMode);setViewLocation('watchlist');});
 tab.addEventListener('keydown', event => {
  let next = index;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = watchModeTabs.length - 1;
  else if (event.key === 'ArrowRight') next = (index + 1) % watchModeTabs.length;
  else if (event.key === 'ArrowLeft') next = (index + watchModeTabs.length - 1) % watchModeTabs.length;
  else return;
  event.preventDefault();
  selectWatchMode(watchModeTabs[next].dataset.watchMode, true);
  setViewLocation('watchlist',true);
 });
});
function setViewLocation(view,replace=false){
 if(!['http:','https:'].includes(location.protocol))return;
 const url=new URL(location.href);
 if(view==='overview')url.searchParams.delete('view');else url.searchParams.set('view',view);
 if(view==='watchlist'&&!$('following').hidden){
  url.searchParams.set('mode','following');
  if(followingDirectSymbol)url.searchParams.set('symbol',followingDirectSymbol);else url.searchParams.delete('symbol');
 }else{
  url.searchParams.delete('mode');url.searchParams.delete('symbol');
 }
 if(view==='readings'&&READING_NOTES.items.some(item=>item.id===readingSelected))url.searchParams.set('reading',readingSelected);
 else url.searchParams.delete('reading');
 if(url.href!==location.href)window.history[replace?'replaceState':'pushState'](null,'',url);
}
function restoreViewLocation(event){
 const params=new URLSearchParams(location.search),requested=params.get('view');
 const view=Object.hasOwn(views,requested)?requested:'overview';
 const following=view==='watchlist'&&params.get('mode')==='following';
 const symbol=params.get('symbol')||'';
 followingDirectSymbol=following&&/^[0-9A-Z]{6}$/.test(symbol)?symbol:null;
 $('following-share-link').hidden=true;
 if(view==='watchlist')selectWatchMode(following?'following':'watch-list');
 const previousReading=readingSelected;
 if(view==='readings'){
  const id=params.get('reading');
  readingSelected=READING_NOTES.items.some(item=>item.id===id)?id:null;
  if(readingSelected&&!readingMatches().some(item=>item.id===readingSelected))$('reading-search').value='';
 }
 activateView(view);
 if(view==='readings'&&event?.type==='popstate'){
  if(readingSelected)readingFocus('reading-detail');
  else if(previousReading)restoreReadingCard(previousReading);
 }
}
window.addEventListener('popstate',restoreViewLocation);
function setMenuOpen(open){
 $('menu-toggle').setAttribute('aria-expanded',String(open));
 $('main-nav').classList.toggle('is-open',open);
}
$('menu-toggle').addEventListener('click',()=>setMenuOpen($('menu-toggle').getAttribute('aria-expanded')!=='true'));
$('menu-toggle').closest('.sidebar').addEventListener('keydown',e=>{
 if(e.key==='Escape'&&mobileNavigation.matches&&$('menu-toggle').getAttribute('aria-expanded')==='true'){e.preventDefault();setMenuOpen(false);$('menu-toggle').focus();}
});
mobileNavigation.addEventListener('change',()=>setMenuOpen(false));
priceChartMedia?.addEventListener('change',()=>{
 if(!$('watchlist').hidden&&!$('following').hidden)renderFollowing();
 const row=$('detail').open&&findInstrument(detailSymbol);
 if(row)$('detail-chart').innerHTML=detailChart(row);
});
document.querySelectorAll('[data-view]').forEach((b,i)=>{b.addEventListener('click',()=>{
 activateView(b.dataset.view);
 setViewLocation(b.dataset.view);
 if(mobileNavigation.matches){setMenuOpen(false);$('menu-toggle').focus();}
 window.scrollTo({top:0,behavior:'instant'});
});b.addEventListener('keydown',e=>{
 const buttons=[...document.querySelectorAll('[data-view]')];
 let next=null;
 if(['ArrowDown','ArrowRight'].includes(e.key))next=(i+1)%buttons.length;
 if(['ArrowUp','ArrowLeft'].includes(e.key))next=(i-1+buttons.length)%buttons.length;
 if(e.key==='Home')next=0;if(e.key==='End')next=buttons.length-1;
 if(next!==null){e.preventDefault();activateView(buttons[next].dataset.view,true);setViewLocation(buttons[next].dataset.view,true);}
});});
function obvRow(r){return ['^GSPC','^NDX'].includes(r.symbol)?data.rows.find(v=>v.symbol===(r.symbol==='^GSPC'?'SPY':'QQQ')):r;}
function signalClass(value){
 const text=String(value||'');
 if(/과열|과매수|상승 우위|상승 정렬|상승 추세|순증|상단/.test(text))return 'signal-up';
 if(/하락 우위|하락 정렬|하락 추세|순감|하단|과매도|약세/.test(text))return 'signal-down';
 return 'signal-neutral';
}
function detailMetricTable(r,index,fallback){
 const value=(v,unit='',digits=2)=>Number.isFinite(v)?num(v,digits)+(unit?' '+esc(unit):''):'—';
 if(index===0){
  const lines=[['SMA20','단기 · 20일 단순평균',r.sma20],['SMA50','중기 · 50일 단순평균',r.sma50],['SMA200','장기 · 200일 단순평균',r.sma200],['EMA 20','20일 지수평균',r.ema20]];
  return '<table class="detail-metrics ma-metrics"><caption>이동평균 기준값 · '+esc(r.unit||'원본 단위')+'</caption><colgroup><col style="width:40%"><col style="width:30%"><col style="width:30%"></colgroup><thead><tr><th scope="col">지표 / 기간</th><th scope="col">기준값</th><th scope="col">현재가 대비<br>이격률</th></tr></thead><tbody>'+lines.map(([name,description,v])=>{const gap=Number.isFinite(r.close)&&Number.isFinite(v)&&v!==0?(r.close/v-1)*100:null;return '<tr><th scope="row"><b>'+name+'</b><small>'+description+'</small></th><td>'+value(v)+'</td><td class="'+cls(gap)+'">'+pct(gap)+'</td></tr>';}).join('')+'</tbody></table>';
 }
 const v=obvRow(r)||r;
 const rows=index===1?[['RSI 14',value(r.rsi14)]]:index===2?[['볼린저 상단',value(r.bb_upper,r.unit)],['중심 · SMA20',value(r.bb_middle,r.unit)],['볼린저 하단',value(r.bb_lower,r.unit)],['밴드 내 위치 · %B',value(r.bb_percent_b,'%')],['밴드폭',value(r.bb_width_pct,'%')]]:index===3?[['누적 OBV',value(v.obv,'',0)],['최근 20일 변화',value(v.obv_change20,'',0)],['20일 순방향 비율',value(v.obv_flow20,'%')]]:index===4?[['가까운 아래 기준선',value(r.fibonacci?.support?.price,r.unit)],['가까운 위 기준선',value(r.fibonacci?.resistance?.price,r.unit)],['60일 범위 위치',value(r.fibonacci?.position_pct,'%')]]:null;
 return rows?'<table class="detail-metrics"><colgroup><col style="width:48%"><col style="width:52%"></colgroup><tbody>'+rows.map(([label,text])=>'<tr><th scope="row">'+label+'</th><td>'+text+'</td></tr>').join('')+'</tbody></table>':'<div class="analysis-value">'+esc(fallback)+'</div>';
}
function technicalDetailHtml(r){
 const a=r.analysis,f=r.fibonacci;
 const date=t=>Number.isFinite(t)&&Number.isFinite(new Date(t*1000).getTime())?new Date(t*1000).toISOString().slice(0,10):'—';
 const fib=f&&Array.isArray(f.levels)?'<p>기준 '+(f.direction==='up'?'저점 → 고점 상승':'고점 → 저점 하락')+' · 저점 '+num(f.low)+' ('+date(f.low_time)+') / 고점 '+num(f.high)+' ('+date(f.high_time)+')</p><table class="fib-table detail-metrics"><thead><tr><th>되돌림 비율</th><th>가격</th><th>현재가와 관계</th></tr></thead><tbody>'+f.levels.map(l=>'<tr class="'+(l.price===f.support?.price||l.price===f.resistance?.price?'fib-current':'')+'"><td>'+num(l.ratio*100,1)+'%</td><td>'+num(l.price)+'</td><td>'+(l.price===f.support?.price?'가장 가까운 아래 기준선':l.price===f.resistance?.price?'가장 가까운 위 기준선':l.price<=r.close?'현재가 아래':'현재가 위')+'</td></tr>').join('')+'</tbody></table>':'';
 const macd='<section class="indicator-card"><h3>추가 지표 · MACD(12,26,9)</h3><table class="detail-metrics"><tbody><tr><td>MACD</td><td>'+num(r.macd,4)+'</td></tr><tr><td>신호선</td><td>'+num(r.macd_signal,4)+'</td></tr><tr><td>히스토그램</td><td>'+num(r.macd_histogram,4)+'</td></tr></tbody></table><p>MACD = EMA12 − EMA26, 신호선 = MACD의 EMA9. 현재 선의 관계이며 당일 교차를 뜻하지 않습니다.</p></section>';
 return '<div class="shared-analysis"><article class="analysis-head"><h3 class="analysis-verdict-title '+signalClass(a?.verdict)+'">'+signalLabel(a?.verdict||'분석 자료 부족')+'</h3><p>'+esc(a?.summary||'확장 지표가 없습니다.')+'</p></article><section class="detail-changes"><h3>이전 저장 거래일 대비 신호</h3>'+changesHtml(r)+'</section><div class="analysis-grid">'+(Array.isArray(a?.cards)?a.cards:[]).map((card,i)=>'<section class="indicator-card'+(i===0?' moving-average-card':'')+'"><h3>'+esc(card.title)+'</h3><span class="analysis-state '+signalClass(card.state)+'">'+signalLabel(card.state)+'</span>'+detailMetricTable(r,i,card.value)+'<details class="detail-explanation"><summary>해석·세부 기준</summary><p>'+esc(card.meaning)+'</p>'+(i===4?fib:'')+'</details>'+'</section>').join('')+macd+'</div></div>';
}

const chartLayers={sma:true,bb:true,fib:true};
let detailRange=3,detailMode='line',detailGuides=false,detailInspect=null,detailSelectedTime=null;
let detailSymbol=null;
function signalMeta(value){
 const t=String(value||'');
 if(/과열|과매수/.test(t))return {icon:'⚠',label:'과열 주의',css:'signal-up'};
 if(/과매도/.test(t))return {icon:'↘',label:'과매도 참고',css:'signal-down'};
 const css=signalClass(t);
 return css==='signal-up'?{icon:'▲',label:'상승 우세',css}:css==='signal-down'?{icon:'▼',label:'하락 우세',css}:{icon:'●',label:'혼조·중립',css};
}
function signalLabel(value){const m=signalMeta(value);return '<span class="'+m.css+'" title="'+m.label+'"><span aria-hidden="true">'+m.icon+'</span> '+esc(value||'미확인')+'</span>';}
function eventHtml(event){const mapping={heat:['⚠','signal-up'],up:['▲','signal-up'],down:['▼','signal-down'],oversold:['↘','signal-down'],neutral:['●','signal-neutral']};const [icon,css]=mapping[event.kind]||mapping.neutral;return '<span class="event-chip '+css+'">'+icon+' '+esc(event.text)+'</span>';}
function changesHtml(r,compact=false){
 if(r.market_region==='ASIA')return '<span class="company">아시아 지수의 이전 저장 거래일 신호 비교는 준비 중입니다.</span>';
 if(!['^GSPC','^NDX'].includes(r.symbol)&&!(r.group==='대형주'&&r.snapshot_rank<=20))return '<span class="company">신호 비교 대상: S&P 500·나스닥100·상위 20개 주식</span>';
 const c=r.changes;if(r.status!=='ok')return '<span class="company">수집 실패 · 비교 보류</span>';if(!c?.available)return '<span class="company">비교 기준 없음 · 첫 기록</span>';
 const events=Array.isArray(c.events)?c.events:[];
 return (events.length?events.slice(0,compact?2:10).map(eventHtml).join('')+(compact&&events.length>2?'<span class="company">외 '+(events.length-2)+'개 · 상세 보기</span>':''):'<span class="company">포착된 신호 변화 없음</span>')+'<span class="company">기준 '+esc(c.baseline_day)+' → '+esc(c.current_day)+'</span>';
}
function renderBriefing(){
 const b = data.briefing;
 const baseline = [...new Set(data.rows.map(r => r.changes?.baseline_day).filter(Boolean))].sort();
 const breadth = b ? '<span class="signal-up">▲ 상승 ' + num(b.rising, 0) + '</span> / <span class="signal-down">▼ 하락 ' + num(b.falling, 0) + '</span> · 유효 ' + num(b.tracked, 0) + '개' : '브리핑 자료가 없습니다.';
 const changes = b?.compared ? '<strong>' + num(b.compared, 0) + '개 비교 · ' + num(b.event_count, 0) + '개 변화</strong>' : '비교 이력이 없습니다.';
 const dates = b?.compared && baseline.length ? '<br><small>이전 저장 거래일 ' + esc(baseline.join(' / ')) + ' 대비</small>' : '';
 const events = (b?.events || []).map(e => eventHtml({...e, text: e.symbol + ' · ' + e.text})).join('');
 $('overview-briefing').innerHTML = '<div class="brief-grid"><article><h3>대형주 상위 20개 등락</h3><p>' + breadth + '</p></article><article><h3>새 기술 신호</h3><p>' + changes + dates + '</p></article></div>' + (events ? '<div class="brief-events">' + events + '</div>' : '');
}
function detailChart(r){
 detailInspect=null;
 const source=r.group==='지수'&&r.market_region!=='ASIA'?followingChartRow(r):r;
 const all=instrumentHistory(source);
 if(all.length<2)return '<p class="neutral">표시할 일봉이 부족합니다.</p>';
 const last=all.at(-1),cut=new Date(last.time*1000);
 // Clamp month-end dates before filtering, including leap years.
 const endDay=cut.getUTCDate();cut.setUTCDate(1);cut.setUTCMonth(cut.getUTCMonth()-detailRange);
 const monthEnd=new Date(Date.UTC(cut.getUTCFullYear(),cut.getUTCMonth()+1,0)).getUTCDate();
 cut.setUTCDate(Math.min(endDay,monthEnd));cut.setUTCHours(0,0,0,0);
 const points=detailRange===0?all:all.filter(b=>b.time>=cut.getTime()/1000);
 if(points.length<2)return '<p>이 기간에는 비교할 일봉이 부족합니다.</p>'+detailPeriodButtons();
 const full=points.every(b=>[b.open,b.high,b.low].every(Number.isFinite)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close));
 const candles=full&&detailMode==='candles';
 const averages=chartLayers.sma?[20,50,200].map(n=>({key:'sma'+n,label:'SMA'+n,color:priceChartColors['sma'+n]})):[];
 const fib=chartLayers.fib?r.fibonacci?.levels||[]:[];
 const levels=fib.map(l=>({value:l.price,from:Math.max(0,points.length-60),emphasis:l.price===r.fibonacci.support?.price||l.price===r.fibonacci.resistance?.price}));
 const health=collectionHealth(data);
 const reading=['지수','대형주'].includes(r.group)&&r.market_region!=='ASIA'&&!health.invalid&&!health.late&&health.expectedDay?followingFor(r,health.expectedDay):null;
 const guides=reading&&!reading.missing?[{value:reading.high60,label:'돌파 기준',color:'#28816b'},{value:reading.exitLine,label:'이탈 관찰선',color:'#a34f45'}]:[];
 if(detailGuides)levels.push(...guides);
 const plot=buildPriceChart(points,{averages,levels,bollinger:chartLayers.bb,candles,currentLabel:true});
 const legend=[...(candles?[]:[plot.closeStyle]),...plot.overlays];
 if(plot.hasBand)legend.push({label:'볼린저',color:priceChartColors.band,dash:'2 4'});
 if(fib.length)legend.push({label:'피보나치 60일',color:priceChartColors.reference,dash:'5 4'});
 const volumes=points.map(b=>Number.isFinite(b.volume)&&b.volume>=0?b.volume:null);
 const maxVol=Math.max(1,...volumes),hasVolume=volumes.some(v=>v!==null);
 const vTop=plot.bottom+25,vBase=vTop+42;
 const bars=hasVolume?volumes.map((v,i)=>{
  if(v===null)return '';
  const h=42*v/maxVol,w=Math.max(1,plot.step*.62);
  return '<rect x="'+(plot.x(i)-w/2)+'" y="'+(vBase-h)+'" width="'+w+'" height="'+h+'" fill="'+(points[i].close>=(points[i-1]?.close??points[i].close)?'#cd9398':'#85a8c2')+'"/>';
 }).join(''):'';
 const base=hasVolume?vBase:plot.bottom;
 const dates=[...new Set([0,Math.floor((points.length-1)/2),points.length-1])].map(i=>'<text x="'+plot.x(i)+'" y="'+(base+17)+'" text-anchor="'+(i===0?'start':i===points.length-1?'end':'middle')+'">'+dailyDate(points[i]).slice(5)+'</text>').join('');
 const controls='<div class="daily-tools">'+detailPeriodButtons()+'<div class="daily-switch" aria-label="차트 유형">'+[['line','선'],['candles','캔들']].map(([key,label])=>'<button type="button" data-daily-mode="'+key+'" aria-pressed="'+((candles?'candles':'line')===key)+'" '+(key==='candles'&&!full?'disabled title="시가·고가·저가 이력이 필요합니다."':'')+'>'+label+'</button>').join('')+'</div></div>';
 const layers=[['sma','이동평균'],['bb','볼린저'],['fib','피보나치'],...(guides.length?[['guides','판정선']]:[])];
 const tools='<div class="daily-layers">'+layers.map(([k,label])=>'<label><input type="checkbox" data-chart-layer="'+k+'" '+((k==='guides'?detailGuides:chartLayers[k])?'checked':'')+'> '+label+'</label>').join('')+'</div>';
 const idx=points.findIndex(b=>b.time===detailSelectedTime),selected=idx<0?points.length-1:idx;
 detailInspect={points,all,plot,base,unit:r.unit,proxy:source.chartVolumeSymbol};
 const date=dailyDate(points[selected]);
 return controls+tools+'<div class="daily-readout">'+detailQuote(selected)+'</div><div class="price-chart-plot daily-plot"><svg class="chart overlay-chart" viewBox="0 0 '+plot.width+' '+(base+24)+'" role="img" aria-label="'+esc(r.name)+' 일봉 가격과 거래량">'+plot.markup+(hasVolume?'<text x="'+plot.left+'" y="'+(vTop-3)+'">거래량'+(source.chartVolumeSymbol?' · '+esc(source.chartVolumeSymbol)+' 대용':'')+'</text>'+bars:'')+dates+detailCursor(selected)+'</svg>'+priceChartLegend(legend)+'</div><label class="daily-scrub">거래일 탐색<input type="range" min="0" max="'+(points.length-1)+'" value="'+selected+'" aria-valuetext="'+date+'" data-daily-scrub></label>';
}
function dailyDate(bar){return new Date(bar.time*1000).toISOString().slice(0,10);}
function detailPeriodButtons(){
 return '<div class="daily-switch" aria-label="표시 기간">'+[[1,'1개월'],[3,'3개월'],[0,'전체']].map(([n,label])=>'<button type="button" data-daily-range="'+n+'" aria-pressed="'+(n===detailRange)+'">'+label+'</button>').join('')+'</div>';
}
function detailQuote(i){
 const {points,all,unit}=detailInspect,b=points[i],previous=all[all.length-points.length+i-1],change=previous?.close>0?(b.close/previous.close-1)*100:null;
 const fields=[['시가',b.open],['고가',b.high],['저가',b.low],['거래량',b.volume]];
 if(chartLayers.sma)for(const period of [20,50,200])if(Number.isFinite(b['sma'+period]))fields.push(['SMA'+period,b['sma'+period]]);
 return '<div><time>'+dailyDate(b)+'</time><strong>'+num(b.close)+' <small>'+esc(unit)+'</small></strong><b class="'+cls(change)+'">'+pct(change)+'</b></div><dl>'+fields.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+num(v,k==='거래량'?0:2)+'</dd></div>').join('')+'</dl>';
}
function detailCursor(i){
 const {points,plot,base}=detailInspect,x=plot.x(i),y=plot.y(points[i].close);
 return '<g class="daily-cursor"><line x1="'+x+'" x2="'+x+'" y1="'+plot.top+'" y2="'+base+'"/><line x1="'+plot.left+'" x2="'+plot.right+'" y1="'+y+'" y2="'+y+'"/><circle cx="'+x+'" cy="'+y+'" r="3"/></g>';
}
const dailyHost=$('detail-chart');
function selectDaily(i){
 if(!detailInspect)return;
 const b=detailInspect.points[i];if(!b||detailSelectedTime===b.time)return;
 detailSelectedTime=b.time;
 dailyHost.querySelector('.daily-readout').innerHTML=detailQuote(i);
 dailyHost.querySelector('.daily-cursor').outerHTML=detailCursor(i);
 const slider=dailyHost.querySelector('[data-daily-scrub]');slider.value=i;slider.setAttribute('aria-valuetext',dailyDate(b)+' · 종가 '+num(b.close));
}
function inspectPointer(event){
 const svg=event.target.closest('.daily-plot svg.overlay-chart');
 if(!svg||!detailInspect)return;
 const matrix=svg.getScreenCTM();if(!matrix)return;
 const {x}=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()),{plot,points}=detailInspect;
 if(x>=plot.left&&x<=plot.right)selectDaily(Math.round((x-plot.left)/plot.step));
}
dailyHost.addEventListener('pointermove',event=>{if(event.pointerType==='mouse')inspectPointer(event);});
dailyHost.addEventListener('input',event=>{if(event.target.matches('[data-daily-scrub]'))selectDaily(Number(event.target.value));});
function refreshDaily(selector){
 const row=findInstrument(detailSymbol);if(!row)return;
 dailyHost.innerHTML=detailChart(row);dailyHost.querySelector(selector)?.focus({preventScroll:true});
}
dailyHost.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(button?.hasAttribute('data-daily-range')){
  detailRange=Number(button.dataset.dailyRange);detailSelectedTime=null;storeDisplayPreferences();refreshDaily('[data-daily-range="'+detailRange+'"]');
 }else if(button?.hasAttribute('data-daily-mode')){
  detailMode=button.dataset.dailyMode;storeDisplayPreferences();refreshDaily('[data-daily-mode="'+detailMode+'"]');
 }else inspectPointer(event);
});
dailyHost.addEventListener('change',event=>{
 const key=event.target.dataset.chartLayer;
 if(key==='guides')detailGuides=event.target.checked;
 else if(Object.hasOwn(chartLayers,key))chartLayers[key]=event.target.checked;
 else return;
 storeDisplayPreferences();
 refreshDaily('[data-chart-layer="'+key+'"]');
});

initDisplayPreferences();
initOverviewLayout();
initResearch();
initReadings();
initQuickSearch();
initMarketStatus();
restoreViewLocation();

initThreeLow();

render();
setInterval(()=>updateFreshness(true),60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateFreshness(true);});


$('asia-market-filter').addEventListener('change',renderAsia);
