const collectionIssueLabels={
 error:'수집 실패',
 retained:'이전 자료 유지',
 stale:'오래된 일봉',
 unknown:'거래일 미확인',
};
function marketStatusLine(label,value){
 return '<div class="market-status-line"><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>';
}
function marketStatusCard(title,state,warning,content,action=''){
 return '<article class="market-status-card"><header><h3>'+esc(title)+'</h3><span class="badge'+(warning?' down':'')+'">'+esc(state)+'</span></header><dl>'+content+'</dl>'+action+'</article>';
}
function statusSchedule(health){
 return health.invalid?'수집 시각 미확인':health.late?'갱신 지연':health.pending?'예정 갱신 대기':'수집 일정 정상';
}
function instrumentIssues(rows,market,now){
 return rows.map(row=>({row,market,status:priceHealth(row,now)}))
  .filter(issue=>issue.status!=='current');
}
function koreaStatusCard(status,now){
 const screen=status?.screen,updates=status?.updates;
 const problems=screen&&(screen.available<screen.total||screen.requestErrors>0);
 const recent=koreaScreenReady(screen,now);
 const updateFailed=updates?.daily?.status==='error'||updates?.rebalance?.status==='error';
 const state=updateFailed?'갱신 실패':!screen?'수집 대기':!recent?'수집 시각 확인':problems?'분석 자료 확인':'수집 일정 정상';
 const contents=marketStatusLine('게시 일봉',screen?.day||'미확인')+
  marketStatusLine('게시 자료 수집',localTime(screen?.collected_at_utc))+
  (screen?marketStatusLine('게시 자료 분석 가능',screen.available+' / '+screen.total+'종목')+
   marketStatusLine('게시 회차 요청 오류',screen.requestErrors+'건')+
   marketStatusLine('관찰종목 선정',localTime(screen.universe_at_utc)):'')+
  [['일일 갱신',updates?.daily],['주간 재선정',updates?.rebalance]].map(([label,update])=>
   marketStatusLine(label,update?(update.status==='ok'?'완료':'실패')+' · '+localTime(update.checked_at_utc)+(update.status==='error'&&update.note?' · '+update.note:''):'기록 없음')
  ).join('');
 return marketStatusCard('한국 관찰종목',state,!recent||problems||updateFailed,contents,
  '<button class="btn" type="button" data-status-following>한국 분석 열기</button>');
}
let previousMarketStatus='';
function renderCollectionStatus(usCounts,usHealth,now){
 const asia=data.asia,asiaRows=asia?.rows||[],asiaHealth=asiaCollectionHealth(asia,now);
 const usIssues=instrumentIssues(displayRows(),'미국',now),asiaIssues=instrumentIssues(asiaRows,'아시아',now);
 const issues=[...usIssues,...asiaIssues];
 const lastDay=data.rows.filter(r=>r.group==='대형주'&&r.status==='ok'&&r.bar_time_utc)
  .map(r=>r.bar_time_utc.slice(0,10)).sort().at(-1);
 const etfFailure=data.etf_watch&&data.etf_watch.status!=='ok';
 const usWarning=etfFailure||usHealth.late||usHealth.invalid||usIssues.length||!usCounts.total;
 const asiaWarning=asiaHealth.late||asiaHealth.invalid||asiaIssues.length||!asiaRows.length;
 const cards=marketStatusCard('미국 시장',!usCounts.total?'수집 대기':etfFailure?'추가 ETF 갱신 확인':usIssues.length&&!usHealth.late&&!usHealth.invalid?'일봉 확인':statusSchedule(usHealth),usWarning,
  marketStatusLine('최근 대형주 일봉',lastDay||'미확인')+
  marketStatusLine('수집',localTime(data.collected_at_utc))+
  marketStatusLine('갱신 일정','매일 오전 7시 37분 목표')+
  marketStatusLine('최신 일봉 확인',usCounts.current+' / '+usCounts.total+'개')+
  marketStatusLine('수집 구성',collectionSummary()))+
 marketStatusCard('아시아 지수',!asiaRows.length?'수집 대기':asiaIssues.length&&!asiaHealth.late&&!asiaHealth.invalid?'일봉 확인':statusSchedule(asiaHealth),asiaWarning,
  marketStatusLine('수집',localTime(asia?.collected_at_utc))+
  marketStatusLine('갱신 일정','평일 오후 5시 30분 목표')+
  marketStatusLine('수집 성공',asiaRows.filter(row=>row.status==='ok').length+' / '+asiaRows.length+'개')+
  marketStatusLine('일봉 확인 필요',asiaIssues.length+'개'))+
 koreaStatusCard(data.korea_status??summarizeKoreaStatus(data),now);
 const issuesList=issues.length?'<ul class="market-status-issues">'+Object.keys(collectionIssueLabels).flatMap(status=>
  issues.filter(issue=>issue.status===status).map(({row,market})=>
   '<li><button type="button" class="btn" data-symbol="'+esc(row.symbol)+'">'+esc(row.name)+' <small>'+esc(row.symbol)+'</small></button><span>'+
   esc(market)+' · '+collectionIssueLabels[status]+' · '+esc(row.bar_time_utc?.slice(0,10)||'일봉 미확인')+'</span></li>')
 ).join('')+'</ul>': '<p>미국·아시아 게시 항목 중 표시할 개별 일봉 문제가 없습니다.</p>';
 const financial=data.valuation?.rows||[];
 const financialSummary=financial.length?'<section class="info-box"><h3>가치분석 재무</h3><dl>'+
  marketStatusLine('수집 성공·캐시',financial.filter(row=>['ok','cached'].includes(row.status)).length+' / '+financial.length+'개')+
  marketStatusLine('이전 자료 유지',financial.filter(row=>row.status==='retained').length+'개')+
  marketStatusLine('수집 실패',financial.filter(row=>row.status==='error').length+'개')+'</dl></section>':'';
 const html='<div class="market-status-grid">'+cards+'</div><section class="info-box"><h3>일봉 확인 필요 · '+issues.length+'개</h3>'+issuesList+'</section>'+financialSummary;
 if(previousMarketStatus!==html){
  $('status').innerHTML=html;
  previousMarketStatus=html;
 }
}
function initMarketStatus(){
 $('status').addEventListener('click',event=>{
  if(!event.target.closest('[data-status-following]'))return;
  followingDirectSymbol=null;
  $('following-market').value='KR';
  selectWatchMode('following');
  activateView('watchlist',true);
  setViewLocation('watchlist');
  focusResearch('following-condition-filter');
 });
}
