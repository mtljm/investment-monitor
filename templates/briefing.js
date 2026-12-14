// The macro panels and the briefing share one set of NY Fed and BLS requests.
const briefSources={};
function updateBrief(key,rows){
 briefSources[key]=rows;
 if(!byId('briefing').hidden)renderBrief();
}
function openBrief(){
 if(location.hash!=='#briefing')return;
 renderBrief();
 window.dispatchEvent(new Event('brief-load'));
}
function renderBrief(){
 const ok=Number.isFinite,all=(...v)=>v.every(ok);
 const signed=(n,d=2)=>!ok(n)?'—':Math.abs(n)<0.5*10**(-d)?fmt(0,d):(n>0?'+':'')+fmt(n,d);
 const series=(rows,key)=>rows.filter(r=>ok(r[key])).map(r=>({day:r.day,value:r[key]}));
 const asOf=expectedMarketDay();
 const timed=market.expected===asOf;
 const input=(name,rows,unit,kind,age,monthly=false)=>{
  const last=rows.at(-1),days=(Date.parse(asOf)-Date.parse(last?.day))/86400000;
  const usable=timed&&days>=0&&days<=age;
  const value=usable?last.value:NaN;
  const diff=n=>usable?move(rows,n,kind):NaN;
  const change=n=>{
   const d=diff(n);
   return ok(d)?signed(d,kind==='rate'||kind==='bp'?0:2)+({pct:'%',rate:'bp',bp:'bp'}[kind]||(unit==='%'?'%p':unit)):'—';
  };
  const date=last?(monthly?last.day.slice(0,7):last.day):'';
  const level=usable?fmt(value,unit==='조 달러'?3:2)+unit:'자료 확인 필요';
  const info='<div class="obs"><b>'+name+' · '+level+'</b> '+date+'<span>'+[1,3,12].map(n=>n+'개월 '+change(n)).join(' · ')+'</span></div>';
  return {name,value,date,level,info,change,m:diff(1),q:diff(3)};
 };
 const fred=id=>(market.fred[id]||[]).filter(r=>r.day<=market.expected);
 const quote=(symbol,name,unit,kind='pct')=>input(name,series(bars(symbol),'close'),unit,kind,0);
 const shortMap=new Map(fred('DGS2').map(r=>[r.day,r.value]));
 const pairs=fred('DGS10').filter(r=>shortMap.has(r.day)).map(r=>({day:r.day,long:r.value,short:shortMap.get(r.day),gap:r.value-shortMap.get(r.day)}));
 const rate=(key,name)=>input(name,series(pairs,key),'%','rate',10);
 const long=rate('long','국채 10년'),short=rate('short','국채 2년');
 const curve=input('10년 − 2년',series(pairs,'gap'),'%p','rate',10);
 const hy=input('하이일드 OAS',fred('BAMLH0A0HYM2'),'%p','rate',10);
 const m2=input('M2',fred('M2SL').map(r=>({...r,value:r.value/1000})),'조 달러','pct',80,true);
 const oil=quote('CL=F','WTI 선물','달러'),usd=quote('DX-Y.NYB','달러지수','pt');
 const sp=quote('^GSPC','S&P 500','pt'),nd=quote('^NDX','나스닥 100','pt'),vix=quote('^VIX','VIX','pt','points');
 const labor=briefSources.labor||[],funds=briefSources.funds||[];
 const monthly=(key,name,unit)=>input(name,labor.at(-1)?.[key]==null?[]:series(labor,key),unit,'points',80,true);
 const inflation=monthly('inflation','소비자물가 전년비','%'),jobs=monthly('jobs','실업률','%'),jobGap=monthly('delta','실업률 3개월 평균 차이','%p');
 const common=funds.filter(r=>all(r.sofr,r.effr,r.spread));
 const sofr=input('담보부 익일물 금리',series(common,'sofr'),'%','rate',7);
 const effr=input('유효 연방기금금리',series(common,'effr'),'%','rate',7);
 const gap=input('SOFR − EFFR',series(common,'spread'),'bp','bp',7);
 const repo=input('익일 역레포',series(funds,'rrp'),'십억 달러','points',7);
 const waiting=briefSources.labor===undefined||briefSources.funds===undefined;
 const core=all(hy.q,inflation.value,jobGap.value);
 const strain=hy.q>0,weak=jobGap.value>=.3-1e-9,hot=inflation.value>=3;
 const consumption=fred('PCEC96'),production=fred('INDPRO');
 const commonEnd=consumption.findLast(row=>production.some(p=>p.day===row.day))?.day;
 function growth(rows){
  if(!commonEnd||!timed)return NaN;
  const lag=(Date.parse(asOf)-Date.parse(commonEnd))/86400000;
  if(lag<0||lag>80)return NaN;
  const six=Array.from({length:6},(_,n)=>rows.find(r=>r.day===monthsBefore(commonEnd,n))?.value);
  if(!six.every(v=>ok(v)&&v>0))return NaN;
  return 100*(mean(six.slice(0,3))/mean(six.slice(3))-1);
 }
 const demand=growth(consumption),output=growth(production);
 const complete=core&&all(demand,output);
 const growing=demand>0&&output>0&&!weak;
 const slowing=(demand<0&&output<0)||(weak&&(demand<0||output<0));
 const phase=growing?'경기 확장':slowing?'경기 둔화':'경기 혼조';
 const marketReady=all(sp.m,vix.m,hy.m);
 const marketStress=marketReady&&sp.m<0&&vix.m>0&&hy.m>0;
 const easing=marketReady&&sp.m>0&&vix.m<0&&hy.m<0;
 const headline=!timed?'시장 데이터 갱신 필요':!complete?(briefSources.labor===undefined?'물가와 고용 확인 중':'종합판정 보류'):
  phase+' 추정 · '+(slowing&&hot?'스태그플레이션 위험':marketStress?'금융시장 위험 회피':strain&&hot?'물가 부담과 신용 악화':strain?'신용 부담 확대':hot?'물가 부담':easing?'금융시장 부담 완화':'시장 흐름 추가 확인');
 const reading=!complete?'주요 자료가 갖춰질 때까지 국면에 따른 판단을 보류합니다.':
  growing?(strain?'소비와 생산이 모두 늘고 고용 둔화 신호는 없지만, 저신용 기업의 차환 여건은 악화되고 있습니다.':'소비와 생산이 함께 늘었고 고용 둔화 신호는 나타나지 않았습니다.'):
  slowing?(hot?'실물경기 약세와 물가 부담이 겹쳐 통화 완화가 어려울 수 있습니다.':'실물 수요 둔화가 매출과 고용에 미치는 영향을 확인할 시점입니다.'):
  '소비·생산·고용을 종합하면 확장과 둔화 중 한 방향으로 판단하기 어렵습니다.';
 const marketRead=!core||!all(sp.m,vix.m,hy.m)?'':
  sp.m<0&&vix.m>0&&hy.m>0?'최근 한 달 동안 주가 하락과 VIX 상승에 신용 스프레드 확대까지 겹쳤습니다. 위험 회피가 주식과 회사채 양쪽에서 나타납니다.':
  sp.m>0&&hy.m>0?'최근 한 달간 주가는 반등했지만 저신용 채권의 위험 프리미엄은 커졌습니다. 기업의 자금 조달 환경까지 회복됐다고 보기 어렵습니다.':
  sp.m<0&&hy.m<0?'최근 한 달간 주가는 하락했지만 신용 스프레드는 축소됐습니다. 주가 약세가 신용시장 전반으로 확산됐다는 근거는 약합니다.':
  sp.m>0&&vix.m<0&&hy.m<0?'최근 한 달 동안 주가는 오르고 예상 변동성과 신용 스프레드는 낮아졌습니다. 주식과 회사채에서 위험 부담이 함께 완화됐습니다.':'';
 const watch=!complete?'누락된 관측값의 기준일을 확인하세요.':
  (strain&&hy.m<0?'최근 한 달은 스프레드가 좁아졌습니다. 이 흐름이 이어져 3개월 확대분도 줄어드는지 확인하세요.':
  weak?'다음 발표에서도 실업률 평균 차이가 0.3%p 이상인지, 신용 스프레드도 함께 확대되는지 보세요.':
  hot?'다음 물가 발표에서 전년비가 낮아지는지, 그동안 실업률 평균 차이가 0.3%p에 도달하는지 보세요.':
  '하이일드 스프레드 확대와 실업률 평균 차이 0.3%p 이상이 겹치면 경기 둔화 경계를 높일 근거가 됩니다.');
 const missing=[{name:'실질 소비',value:demand},{name:'산업생산',value:output},long,short,hy,m2,oil,usd,sofr,effr,repo,inflation,jobs,jobGap,sp,nd,vix].filter(r=>!ok(r.value));
 const tile=(label,state,fact,tone)=>`<div><small>${label}</small><strong class="${tone}">${state}</strong><span>${fact}</span></div>`;
 const pending=label=>tile(label,'판정 보류','자료 확인 필요','');
 const activityReady=all(demand,output,jobGap.value);
 const signals=[
  activityReady?tile('경기 · '+commonEnd.slice(0,7),phase,'소비 '+signed(demand)+'% · 생산 '+signed(output)+'%',growing?'calm':slowing?'risk':''):pending('경기'),
  ok(inflation.value)?tile('물가 · '+inflation.date,hot?'물가 부담':'경고선 미만','CPI 전년비 '+inflation.level,hot?'risk':'calm'):pending('물가'),
  ok(jobGap.value)?tile('고용 · '+jobGap.date,weak?'둔화 신호':'둔화 기준 미만','실업률 평균 차이 '+signed(jobGap.value)+'%p',weak?'risk':'calm'):pending('고용'),
  ok(hy.q)?tile('신용 · 최근 3개월',strain?'부담 확대':hy.q<0?'부담 완화':'변화 없음','하이일드 '+hy.change(3),strain?'risk':hy.q<0?'calm':''):pending('신용')
 ];
 const coverage=waiting?'추가 자료 조회 중':missing.length?'자료 확인 필요 · '+missing.map(r=>r.name).join(', '):'지표별 최신 발표 기준';
 byId('brief-lead').innerHTML=`<article>
  <div class="verdict"><b>종합판정</b><small>미국 마감 ${market.expected} · ${coverage}</small></div>
  <h2>${headline}</h2>
  <p>${reading}</p>
  <div class="signals">${signals.join('')}</div>
  <small>소비·생산은 직전 3개월 평균 대비 변화율입니다.</small>
  <p><b>시장 반응 · 1개월</b>　${marketReady?'S&P 500 '+sp.change(1)+' · VIX '+vix.change(1)+' · 하이일드 '+hy.change(1):'비교 자료 부족'}</p>
  ${marketRead?'<p>'+marketRead+'</p>':''}
  <p class="watch"><b>다음 확인점</b>　${watch}</p></article>`;
 renderStrategyBrief({complete,slowing,hot,strain,weak,marketStress});
 const cards=[];
 function card(id,name,title,figures,interpretation,items,available=true,pending=false){
  const open=byId('brief-'+id)?.open?' open':'';
  cards.push('<article><small>'+name+'</small><h3>'+(pending?'자료 조회 중':available?title:'해석 보류')+'</h3>'+
   (available?'<p class="facts">'+figures+'</p><p>'+interpretation+'</p>':'<p>'+(pending?'발표 자료를 불러오고 있습니다.':'최신 수치 또는 비교 시점 자료가 부족합니다.')+'</p>')+
   '<details id="brief-'+id+'"'+open+'><summary>수치와 기준일</summary>'+items.map(r=>r.info).join('')+'</details></article>');
 }
 const slope=Math.round(curve.q);
 const driver=slope>0?(long.q>0&&short.q<0?'단기 조달 부담이 완화돼도 장기 차입 비용은 오를 수 있는 조합입니다.':long.q>0?'장기금리가 더 올라 장기 차입 비용과 주식의 할인율 부담이 커질 수 있습니다.':'단기금리가 더 내려 통화 완화 기대가 반영됐을 가능성이 있습니다.'):
  slope<0?(long.q<0&&short.q>0?'단기 차환 부담은 커졌지만 장기금리는 하락했습니다. 장기 성장 기대가 약해진 것인지 신용·고용과 함께 확인하세요.':short.q>0?'단기금리가 더 올라 만기가 짧은 자금의 조달 부담이 커질 수 있습니다.':'장기금리가 더 내려 성장·물가 기대가 낮아졌는지 살펴볼 필요가 있습니다.'):'두 금리의 움직임이 비슷해 기울기 변화가 작습니다.';
 card('curve','금리 구조','10년 − 2년 금리차 '+curve.level+' · '+(slope>0?'확대':slope<0?'축소':'유지'),
  '3개월 변화　2년 '+short.change(3)+' · 10년 '+long.change(3)+' · 차이 '+curve.change(3),
  driver+(curve.value<0?' 현재 2년 금리가 더 높은 역전 상태입니다.':' 금리차만으로 경기 방향을 단정하기는 어렵습니다.'),[short,long,curve],all(short.q,long.q,curve.q));
 card('credit','신용과 통화',m2.q>0&&strain?'통화량이 늘어도 신용 부담은 커졌습니다':m2.q<0&&hy.q<0?'통화량 감소 속에 신용 부담은 완화됐습니다':strain?'저신용 기업의 위험 프리미엄이 올랐습니다':hy.q<0?'신용 위험 프리미엄이 내렸습니다':'신용 스프레드는 제자리입니다',
  '3개월 변화　하이일드 '+hy.change(3)+' · M2 '+m2.change(3),
  (strain?'투자자가 저신용 채권에 더 큰 보상을 요구하고 있습니다. ':hy.q<0?'국채 대비 추가 조달 비용이 줄었습니다. ':'추가 조달 비용의 변화가 작습니다. ')+(m2.q>0?'예금 등 통화량 증가가 기업 대출이나 주식 매수로 이어지는지는 별도로 확인해야 합니다.':'통화량이 늘지 않으면 자금 공급의 뒷받침은 제한적일 수 있습니다.'),[hy,m2],all(hy.q,m2.q));
 card('labor','물가와 고용',weak&&hot?'스태그플레이션 위험 관찰':weak?'고용 둔화 신호':hot?'물가 부담 지속 여부에 주목':'물가·고용 경고선 미도달',
  'CPI 전년비 '+inflation.level+' · 실업률 '+jobs.level+' · 평균 차이 '+signed(jobGap.value)+'%p',
  (ok(inflation.q)?'물가 상승률은 3개월 전보다 '+inflation.change(3)+'입니다. ':'')+
  (weak?'실업률 평균이 뚜렷하게 올라 소비 여력이 약해질 수 있습니다. 취업자 수와 경제활동참가율도 확인해야 합니다.':'실업률 평균 변화는 고용 둔화 기준을 밑돕니다. 실업률만으로 신규 채용 강도는 알 수 없습니다.'),[inflation,jobs,jobGap],all(inflation.value,jobGap.value,jobs.value),!briefSources.labor);
 const falling=oil.q<0&&usd.q<0&&long.q<0;
 card('cost','원가와 환율',falling?'금리·유가·달러가 함께 하락했습니다':oil.q<0&&usd.q>0?'유가 하락과 달러 강세가 엇갈립니다':oil.q>0&&usd.q>0?'에너지와 달러 조달 부담이 겹칩니다':'유가와 달러의 비용 효과를 구분하세요',
  '3개월 변화　WTI '+oil.change(3)+' · 달러지수 '+usd.change(3),
  (oil.q<0?'유가 하락은 운송비 부담을 덜 수 있습니다. '+(strain?'다만 신용 위험도 커져 수요 부진 가능성을 함께 봐야 합니다. ':''):oil.q>0?'유가 상승은 운송비와 소비자물가에 부담을 줄 수 있습니다. ':'')+(usd.q>0?'달러 강세는 달러로 결제하는 해외 기업의 현지 통화 비용을 높일 수 있습니다.':usd.q<0?'달러 약세는 해외 차입자의 달러 상환 부담을 덜 수 있습니다.':'달러지수는 3개월 전과 같습니다.'),[oil,usd,long],all(oil.q,usd.q));
 card('funding','단기자금시장',gap.m>0?'담보금리가 상대적으로 높아졌습니다':gap.m<0?'담보금리가 상대적으로 낮아졌습니다':'두 단기금리의 차이가 유지됐습니다',
  'SOFR '+sofr.level+' · EFFR '+effr.level+' · 금리차 '+gap.level,
  '한 달간 금리차는 '+gap.change(1)+'입니다. '+(gap.m>0?'분기 말 등 일시적 자금 수요가 지나도 차이가 남는지 확인하세요. ':'금리차만으로 자금 사정을 판단하기 어렵습니다. ')+(ok(repo.m)?'같은 기간 역레포 변화는 '+repo.change(1)+'입니다. 자금의 최종 이동처는 이 수치로 알 수 없습니다.':'역레포 비교 자료가 없습니다.'),[sofr,effr,gap,repo],ok(gap.m),!briefSources.funds);
 const diff=nd.m-sp.m;
 card('risk','시장 반응',sp.m<0&&vix.m>0?'주가 하락과 예상 변동성 상승이 겹쳤습니다':sp.m>0&&vix.m<0?'주가가 오르며 예상 변동성이 낮아졌습니다':'주가와 예상 변동성의 방향을 함께 보세요',
  '1개월 변화　S&P 500 '+sp.change(1)+' · 나스닥 100 '+nd.change(1)+' · VIX '+vix.change(1),
  '나스닥 100과 S&P 500의 수익률 차이는 '+signed(diff)+'%p입니다. '+(diff<0&&long.m>0?'장기금리 상승과 성장주 비중이 큰 지수의 상대 약세가 겹쳤습니다. ':'')+'VIX는 옵션에 반영된 향후 30일의 예상 변동성을 보여주며 가격 방향은 알려주지 않습니다.',[sp,nd,vix],all(sp.m,nd.m,vix.m));
 byId('brief-cards').innerHTML=cards.join('');
}
function renderStrategyBrief({complete,slowing,hot,strain,weak,marketStress}){
 const t=trendState(),d=defenseState();
 const caution=slowing||weak||strain||marketStress;
 const tracking=!complete?'국면 판단은 보류하고 아래 가격 조건만 확인하세요.':
  caution?(marketStress?'주식과 신용시장이 함께 약합니다. ':slowing||weak?'경기나 고용의 둔화 신호가 있습니다. ':'신용 부담이 커졌습니다. ')+
   (t.ready&&t.streak>=3?'가격 신호와 경제 위험이 엇갈립니다. 200일선 재이탈 여부와 신용 스프레드를 함께 점검하세요.':'하루 반등만으로 진입을 앞당기지 않고 종가 기준을 확인합니다.'):
  hot?'물가 부담이 남아 있습니다. 금리 변화에 따른 변동성과 200일선 유지 여부를 함께 확인합니다.':
  '경기 신호가 우호적이어도 아래 가격 조건이 충족돼야 진입 신호가 생깁니다.';
 const hedging=!complete?'국면 판단은 보류합니다. 배분표의 현재 단계만 표시합니다.':
  caution?'추가 하락에 대비해 다음 단계의 자금을 남겨 둡니다. 가격이 여러 단계를 건너뛰면 기존 투입액을 먼저 확인합니다.':
  hot?'금리 변동으로 가격이 흔들릴 수 있습니다. 하락 단계가 바뀔 때 누적 목표를 다시 확인합니다.':
  '경기 신호만으로 방어 비중을 늘리지 않습니다. 반등하면 표시되는 목표도 낮아집니다.';
 let trend='<h3>판정 보류</h3><p>최신 일봉 또는 200일선과의 차이를 확인하세요.</p>';
 if(t.ready){
  const position=t.streak===0?'200일선 하회':'200일선 위 '+t.streak+'거래일 연속';
  const trigger=t.streak<3?'종가가 200일선을 연속 3거래일 웃돌면 미보유 진입 신호가 발생합니다.':
   '4~7일 차는 선택 진입 구간입니다. 보유 중 종가가 200일선을 밑돌면 잔량 청산 조건입니다.';
  trend='<h3>'+t.action+'</h3><small>종가 $'+fmt(t.close)+' · 200일선 $'+fmt(t.average)+' · '+position+'</small>'+
   (t.extra?'<p class="signal">'+t.extra+'</p>':'')+'<p>'+trigger+'</p><p>'+tracking+'</p>';
 }
 let defense='<h3>판정 보류</h3><p>'+d.error+'</p>';
 if(!d.error){
  const pct=x=>fmt(x*100)+'%';
  defense='<h3>'+d.count+' / 40단계 · 누적 목표 '+pct(d.total)+'</h3><small>'+(d.manual?'직접 입력':'종가')+' $'+fmt(d.close)+' · 고점 $'+fmt(fixedPeak)+' 대비 '+(d.drop<0?'+':'')+fmt(-d.drop||0)+'%</small>'+
   '<p class="signal">'+d.nextText+'</p><p>QNDX '+pct(d.first)+' · QLD '+pct(d.total-d.first)+' · 현금 '+pct(1-d.total)+'</p>'+
   '<p>'+(d.count===defensePlan.length?'방어 예산을 전부 배분한 단계입니다. 추가 단계는 없습니다.':d.count===0?'첫 단계까지 방어 예산은 현금으로 대기합니다.':hedging)+'</p><small>−10%부터 −29%까지 0.5%p 간격으로 배분하고 −30%에서 마지막 11.98%를 투입합니다. 누적 목표는 방어 예산 기준이며 기존 투입액과의 차이를 확인하세요.</small>';
 }
 byId('brief-plan').innerHTML='<article><small>상승 추적 · TQQQ</small>'+trend+'</article><article><small>하락 방어 · QNDX + QLD</small>'+defense+'</article>';
}
window.addEventListener('hashchange',openBrief);
openBrief();
