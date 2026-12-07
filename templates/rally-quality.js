const rallyQualityLabels = {
  breakouts:'편입주 신규 돌파 후속 상승',
  breadth:'FTD 이후 편입주 52주 신고가·신저가',
  range:'지수 평균 일중 변동폭 축소',
  growth:'편입주 성장 업종 주도',
  gap:'지수 시초가 갭 크기·빈도 감소',
  weekly:'방향이 뚜렷한 지수 주봉',
  cibr:'CIBR 30주선 회복·유지',
  smh:'SMH 하락 중인 4주선 상회',
  weakness:'약세 후 종가 회복',
};
const rallyQualityStates = {met:'충족',forming:'형성 중',not_met:'미충족',unknown:'자료 미확인'};

function rallyBreadth(item, index) {
  const ftd=index?.attempt?.ftd;
  if (index?.checks?.[2]?.pass===null) return {status:'unknown',detail:'거래량 동반 상승일 자료 미확인'};
  if (!ftd) return {status:index?.missing || index?.checks?.[2]?.pass===null?'unknown':'forming',detail:'거래량 동반 상승일 후보 확인 대기'};
  const days=item.breadth.filter(row=>row.day>ftd.day);
  if (!days.length) return {status:'forming',detail:ftd.day+' 후보 이후 집계 대기'};
  if (days.length!==ftd.heldDays || days.some(row=>!row.ready)) {
    return {status:'unknown',detail:ftd.day+' 이후 일부 거래일의 이력 또는 편입주 90% 검증 범위 부족'};
  }
  const high=days.reduce((sum,row)=>sum+row.highs,0), low=days.reduce((sum,row)=>sum+row.lows,0), last=days.at(-1);
  const status=high>low && last.highs>last.lows?'met':high>low || last.highs>last.lows?'forming':'not_met';
  return {status,detail:'후보 '+ftd.day+' 다음 날부터 '+days.length+'거래일 · 누적 '+high+' 대 '+low+' · 마지막 날 '+last.highs+' 대 '+last.lows+' ('+last.valid+'/'+item.expected+'종목)'};
}

let rallyQualityMarkup;
function renderRallyQuality(reversal){
  const el=$('rally-quality-monitor');
  if(!el) return;
  const asOf=reversal?.asOf;
  const overview=[];
  const cards=[['^GSPC','S&P 500'],['^NDX','나스닥100']].map(([symbol,name])=>{
    const current=data.rally_quality?.indices?.[symbol];
    const fresh=asOf && current?.asOf===asOf;
    const item=fresh?current:null;
    const checks=Object.entries(rallyQualityLabels).map(([key,label])=>({
      label,...(item&&(key==='breadth' ? rallyBreadth(item,reversal.indices.find(row=>row.symbol===symbol)) : item.checks[key])||
        {status:'unknown',detail:'기준일의 랠리 자료 수집 대기'})
    }));
    const counts=Object.fromEntries(Object.keys(rallyQualityStates).map(key=>[key,checks.filter(c=>c.status===key).length]));
    overview.push(name+' '+(item?counts.met+'/'+checks.length+' 충족':'자료 미확인'));
    const group=item?.expected?'편입 '+item.expected+'종목 · 업종 분류 '+item.classified+'종목':'편입 목록 확인 대기';
    const summary='<summary><span class="rally-index-title"><strong>'+name+'</strong><small>'+esc(item?.asOf||asOf||'기준일 미확인')+'</small></span>'+
      '<span class="rally-state-counts">'+Object.entries(rallyQualityStates).map(([key,label])=>
        '<span data-state="'+key+'">'+label+' '+counts[key]+'</span>').join('')+'</span></summary>';
    return '<details class="reversal-card rally-index" data-rally-panel="'+symbol+'">'+summary+
      '<p class="reversal-proxy">'+esc(group)+'</p><ul>'+checks.map(c=>
        '<li><strong>'+esc(c.label)+'<span class="rally-quality-state" data-state="'+esc(c.status)+'">'+esc(rallyQualityStates[c.status])+'</span></strong><p>'+esc(c.detail)+'</p></li>').join('')+'</ul></details>';
  });
  const text=overview.join(' · ');
  const snapshot=$('snapshot-rally');
  if(snapshot&&snapshot.textContent!==text)snapshot.textContent=text;
  const markup='<div class="reversal-intro"><h3 id="rally-quality-title">랠리 품질 체크리스트</h3></div><div class="reversal-grid">'+cards.join('')+
    '</div><details class="reversal-method" data-rally-panel="method"><summary>판정 기준과 편입 자료</summary>'+
    '<p>돌파는 직전 60봉 장중 고점 위 마감으로 보고, 이후 3일간 돌파선을 유지하고 셋째 날 종가가 돌파일을 넘는지 확인합니다. 직전 분석 구간의 돌파 표본 중 후속 상승 비율 60%부터 충족입니다. 신고가·신저가는 직전 252봉의 고저를 넘은 편입주를 FTD 후보 이후 거래일별로 셉니다. 해당 기간 누적과 마지막 날 모두 신고가가 우세하면 충족입니다. 관측 범위는 최근 최대 90거래일입니다.</p>'+
    '<p>변동폭은 (고가 − 저가) ÷ 전일 종가, 갭은 |시가 ÷ 전일 종가 − 1|입니다. 최근 5거래일을 앞선 5거래일과 비교하며 갭 빈도 기준은 0.5%입니다. 약세 후 회복은 전일 종가 대비 장중 1% 이상 하락한 날의 종가 회복을 봅니다. 장중 매수 유입 속도는 별도 자료가 필요합니다.</p>'+
    '<p>성장 업종은 정보기술과 커뮤니케이션 서비스로 정의했습니다. 업종 구성 종목의 최근 20일 평균 수익률과 과반수 종목 수익률이 지수를 앞서는지 봅니다. 나스닥100 중 업종을 확인할 수 있는 S&P 500 공통 편입주를 사용합니다. 편입주 집계는 필요한 자료가 90% 이상일 때 판정하며 현재 편입 목록을 적용합니다.</p>'+
    '<p>강한 주봉은 상승 몸통이 주간 범위의 60% 이상이고 종가가 상단 25%에 있어야 합니다. CIBR·SMH는 업종 참고 ETF입니다. CIBR은 30주선 상회, SMH는 전주보다 낮아진 4주선 상회를 확인합니다.</p>'+
    '<p><a href="https://en.wikipedia.org/wiki/List_of_S%26P_500_companies">S&P 500 편입주·업종</a> · <a href="https://www.nasdaq.com/market-activity/quotes/nasdaq-ndx-index">Nasdaq 편입 목록</a> · 가격 Yahoo Finance</p></details>';
  if(rallyQualityMarkup===markup)return;
  const openPanels=new Set([...el.querySelectorAll('[data-rally-panel][open]')].map(panel=>panel.dataset.rallyPanel));
  el.innerHTML=markup;
  for(const panel of el.querySelectorAll('[data-rally-panel]'))panel.open=openPanels.has(panel.dataset.rallyPanel);
  rallyQualityMarkup=markup;
}
