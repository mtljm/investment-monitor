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
function investmentOpinion({complete,marketReady,marketStress,easing,growing,slowing,strain,weak,hot}){
 if(!complete||!marketReady)return null;
 if(marketStress||slowing&&strain)return {
  stance:'방어 우선',
  view:marketStress?'주가가 내리는 동안 변동성과 신용 위험이 함께 커졌습니다. 신규 레버리지 확대는 미루는 편이 좋겠습니다.':
   '경기가 둔화하는 가운데 기업의 자금 조달 부담도 커졌습니다. 현금 여력을 우선 확보하는 편이 좋겠습니다.',
  watch:marketStress?'한 달 기준으로 S&P 500이 반등하고 VIX와 하이일드 스프레드가 함께 내려가는지 확인하세요.':
   '실질 소비와 산업생산이 회복되고 3개월간 하이일드 스프레드가 줄어드는지 확인하세요.'
 };
 if(slowing||weak||strain||hot)return {
  stance:'신중한 접근',
  view:(slowing?'실물경기가 둔화하고 있습니다.':weak?'실업률 상승이 고용 둔화를 시사합니다.':strain?'지난 3개월간 회사채 신용 위험이 커졌습니다.':'물가 상승률이 3% 이상입니다.')+
   ' 추가 투자는 한 번에 늘리기보다 나눠서 진행하는 편이 좋겠습니다.',
  watch:slowing?'실질 소비와 산업생산의 3개월 평균이 모두 증가하는지 확인하세요.':
   weak?'실업률 평균 차이가 +0.30%p 아래로 낮아지는지 확인하세요.':
   strain?'하이일드 스프레드가 3개월 기준으로도 더 이상 벌어지지 않는지 확인하세요.':'CPI 전년비 상승률이 3% 아래로 낮아지는지 확인하세요.'
 };
 if(growing&&easing)return {
  stance:'점진적 비중 확대 검토',
  view:'소비와 생산이 늘고 시장 불안은 줄었습니다. 기존 전략의 진입 조건을 충족하면 분할 매수를 검토할 만합니다.',
  watch:'3개월간 하이일드 스프레드가 다시 벌어지거나 고용 둔화 신호가 나타나면 확대에 신중할 필요가 있습니다.'
 };
 return {
  stance:'중립',
  view:'경기와 시장 신호가 뚜렷한 방향을 가리키지 않습니다. 현재 비중을 유지하며 다음 신호를 기다리는 편이 좋겠습니다.',
  watch:growing?'한 달 기준으로 S&P 500이 오르고 VIX와 하이일드 스프레드가 함께 내려가는지 확인하세요.':
   '실질 소비와 산업생산의 3개월 평균이 모두 증가하는지 확인하세요.'
 };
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
 const opinion=investmentOpinion({complete,marketReady,marketStress,easing,growing,slowing,strain,weak,hot});
 const watch=opinion?.watch??(!timed?'최신 미국 마감 자료가 게시되면 다시 확인하세요.':
  briefSources.labor===undefined?'물가와 고용 자료를 조회하고 있습니다.':
  !marketReady?'S&P 500, VIX 또는 하이일드 스프레드의 1개월 비교 자료가 부족합니다.':'경기·물가·고용·신용 지표의 기준일과 누락 여부를 확인하세요.');
 const missing=[{name:'실질 소비',value:demand},{name:'산업생산',value:output},long,short,hy,m2,oil,usd,sofr,effr,repo,inflation,jobs,jobGap,sp,nd,vix].filter(r=>!ok(r.value));
 const tile=(label,state,first,second,tone='')=>`<div><small>${label}</small><strong class="${tone}">${state}</strong><span>${first}</span><span>${second}</span></div>`;
 const pending=(label,loading=false)=>tile(label,loading?'조회 중':'판정 보류',loading?'':'자료 확인 필요','');
 const signals=[
  all(demand,output,jobGap.value)?tile('경기 · '+commonEnd.slice(0,7),phase,'실질 소비 '+signed(demand)+'%','산업생산 '+signed(output)+'%',growing?'calm':slowing?'risk':''):pending('경기',timed&&!briefSources.labor),
  ok(inflation.value)?tile('물가 · '+inflation.date,hot?'물가 부담':'경고선 미만','CPI 전년비 '+inflation.level,'기준 3.00%',hot?'risk':'calm'):pending('물가',timed&&!briefSources.labor),
  ok(jobGap.value)?tile('고용 · '+jobGap.date,weak?'둔화 신호':'둔화 기준 미만','실업률 평균 차이 '+signed(jobGap.value)+'%p','기준 +0.30%p',weak?'risk':'calm'):pending('고용',timed&&!briefSources.labor),
  ok(hy.q)?tile('신용 · '+hy.date,strain?'부담 확대':hy.q<0?'부담 완화':'변화 없음','하이일드 '+hy.level,'3개월 '+hy.change(3),strain?'risk':hy.q<0?'calm':''):pending('신용')
 ];
 const coverage=!timed?'갱신 필요':waiting?'자료 조회 중':missing.length?'자료 확인 필요 · '+missing.map(r=>r.name).join(', '):'';
 byId('brief-lead').innerHTML=`<article>
  <div class="verdict"><b>종합 투자의견</b><small>미국 마감 ${market.expected}${coverage?' · '+coverage:''}</small></div>
  <h2>${opinion?.stance??(complete?'투자의견 보류':headline)}</h2>
  ${opinion?`<p class="opinion">${opinion.view}</p>
  <small class="evidence">최근 1개월 · S&P 500 ${sp.change(1)} · VIX ${vix.change(1)} · 하이일드 스프레드 ${hy.change(1)}</small>`:''}
  ${complete?`<div class="phase"><b>종합판정</b> ${headline}</div>`:''}
  <div class="signals">${signals.join('')}</div>
  <small>소비·생산·실업률은 최근 3개월 평균을 직전 3개월과 비교합니다.</small>
  <p class="watch"><b>다음 확인</b>${watch}</p></article>`;
 renderStrategyBrief();
 const cards=[];
 const level=r=>ok(r.value)?r.level:'—';
 function card(id,name,title,figures,interpretation,items,available=true,pending=false){
  const open=byId('brief-'+id)?.open?' open':'';
  const facts=figures.map(([label,value])=>`<em>${label} <strong>${value}</strong></em>`).join('');
  const analysis=available?`<h3>${title}</h3><p>${interpretation}</p>`:'<p>최신 수치 또는 비교 시점 자료가 부족합니다.</p>';
  cards.push(`<details id="brief-${id}"${open}>
   <summary>${name}<span>${pending?'조회 중':facts+(available?'':'자료 부족')}</span></summary>
   <div class="explain">${pending?'발표 자료 조회 중':analysis+items.map(r=>r.info).join('')}</div>
  </details>`);
 }
 const diff=nd.m-sp.m;
 card('risk','시장 · 1개월',sp.m<0&&vix.m>0?'주가 하락과 예상 변동성 상승이 겹쳤습니다':sp.m>0&&vix.m<0?'주가가 오르며 예상 변동성이 낮아졌습니다':'주가와 예상 변동성의 방향을 함께 보세요',
  [['S&P 500',sp.change(1)],['나스닥 100',nd.change(1)],['VIX',vix.change(1)],['하이일드',hy.change(1)]],
  (marketStress?'주가 하락과 변동성 상승에 회사채 스프레드 확대가 겹쳤습니다. ':easing?'주가가 오르고 변동성과 회사채 스프레드는 낮아졌습니다. ':'')+'나스닥 100과 S&P 500의 수익률 차이는 '+signed(diff,3)+'%p입니다. '+(diff<0&&long.m>0?'장기금리 상승과 성장주 비중이 큰 지수의 상대 약세가 겹쳤습니다. ':'')+'VIX는 옵션에 반영된 향후 30일의 예상 변동성을 보여주며 가격 방향은 알려주지 않습니다.',[sp,nd,vix,hy],all(sp.m,nd.m,vix.m));
 const slope=Math.round(curve.q);
 const driver=slope>0?(long.q>0&&short.q<0?'단기 조달 부담이 완화돼도 장기 차입 비용은 오를 수 있는 조합입니다.':long.q>0?'장기금리가 더 올라 장기 차입 비용과 주식의 할인율 부담이 커질 수 있습니다.':'단기금리가 더 내려 통화 완화 기대가 반영됐을 가능성이 있습니다.'):
  slope<0?(long.q<0&&short.q>0?'단기 차환 부담은 커졌지만 장기금리는 하락했습니다. 장기 성장 기대가 약해진 것인지 신용·고용과 함께 확인하세요.':short.q>0?'단기금리가 더 올라 만기가 짧은 자금의 조달 부담이 커질 수 있습니다.':'장기금리가 더 내려 성장·물가 기대가 낮아졌는지 살펴볼 필요가 있습니다.'):'두 금리의 움직임이 비슷해 기울기 변화가 작습니다.';
 card('curve','금리 구조','10년 − 2년 금리차 '+curve.level+' · '+(slope>0?'확대':slope<0?'축소':'유지'),
  [['10년−2년',level(curve)],['2년 · 3개월',short.change(3)],['10년 · 3개월',long.change(3)]],
  driver+(curve.value<0?' 현재 2년 금리가 더 높은 역전 상태입니다.':' 금리차만으로 경기 방향을 단정하기는 어렵습니다.'),[short,long,curve],all(short.q,long.q,curve.q));
 card('credit','신용과 통화',m2.q>0&&strain?'통화량이 늘어도 신용 부담은 커졌습니다':m2.q<0&&hy.q<0?'통화량 감소 속에 신용 부담은 완화됐습니다':strain?'저신용 기업의 위험 프리미엄이 올랐습니다':hy.q<0?'신용 위험 프리미엄이 내렸습니다':'신용 스프레드는 제자리입니다',
  [['M2 · 3개월',m2.change(3)],['하이일드 · 3개월',hy.change(3)]],
  (strain?'투자자가 저신용 채권에 더 큰 보상을 요구하고 있습니다. ':hy.q<0?'국채 대비 추가 조달 비용이 줄었습니다. ':'추가 조달 비용의 변화가 작습니다. ')+(m2.q>0?'예금 등 통화량 증가가 기업 대출이나 주식 매수로 이어지는지는 별도로 확인해야 합니다.':'통화량이 늘지 않으면 자금 공급의 뒷받침은 제한적일 수 있습니다.'),[hy,m2],all(hy.q,m2.q));
 card('labor','물가와 고용',weak&&hot?'스태그플레이션 위험 관찰':weak?'고용 둔화 신호':hot?'물가 부담 지속 여부에 주목':'물가·고용 경고선 미도달',
  [['실업률',level(jobs)],['CPI 전년비',level(inflation)]],
  (ok(inflation.q)?'물가 상승률은 3개월 전보다 '+inflation.change(3)+'입니다. ':'')+
  (weak?'실업률 평균이 뚜렷하게 올라 소비 여력이 약해질 수 있습니다. 취업자 수와 경제활동참가율도 확인해야 합니다.':'실업률 평균 변화는 고용 둔화 기준을 밑돕니다. 실업률만으로 신규 채용 강도는 알 수 없습니다.'),[inflation,jobs,jobGap],all(inflation.value,jobGap.value,jobs.value),timed&&!briefSources.labor);
 const falling=oil.q<0&&usd.q<0&&long.q<0;
 card('cost','원가와 환율',falling?'금리·유가·달러가 함께 하락했습니다':oil.q<0&&usd.q>0?'유가 하락과 달러 강세가 엇갈립니다':oil.q>0&&usd.q>0?'에너지와 달러 조달 부담이 겹칩니다':'유가와 달러의 비용 효과를 구분하세요',
  [['WTI · 3개월',oil.change(3)],['달러지수 · 3개월',usd.change(3)]],
  (oil.q<0?'유가 하락은 운송비 부담을 덜 수 있습니다. '+(strain?'다만 신용 위험도 커져 수요 부진 가능성을 함께 봐야 합니다. ':''):oil.q>0?'유가 상승은 운송비와 소비자물가에 부담을 줄 수 있습니다. ':'')+(usd.q>0?'달러 강세는 달러로 결제하는 해외 기업의 현지 통화 비용을 높일 수 있습니다.':usd.q<0?'달러 약세는 해외 차입자의 달러 상환 부담을 덜 수 있습니다.':'달러지수는 3개월 전과 같습니다.'),[oil,usd,long],all(oil.q,usd.q));
 card('funding','단기자금시장',gap.m>0?'담보금리가 상대적으로 높아졌습니다':gap.m<0?'담보금리가 상대적으로 낮아졌습니다':'두 단기금리의 차이가 유지됐습니다',
  [['SOFR',level(sofr)],['EFFR',level(effr)],['차이',level(gap)]],
  '한 달간 금리차는 '+gap.change(1)+'입니다. '+(gap.m>0?'분기 말 등 일시적 자금 수요가 지나도 차이가 남는지 확인하세요. ':'금리차만으로 자금 사정을 판단하기 어렵습니다. ')+(ok(repo.m)?'같은 기간 역레포 변화는 '+repo.change(1)+'입니다. 자금의 최종 이동처는 이 수치로 알 수 없습니다.':'역레포 비교 자료가 없습니다.'),[sofr,effr,gap,repo],ok(gap.m),timed&&!briefSources.funds);
 byId('brief-cards').innerHTML=cards.join('');
}
function renderStrategyBrief(){
 const t=trendState(),d=defenseState();
 const trend=t.ready
  ? `<h3>${t.action}</h3><small>종가 $${fmt(t.close)} · 200일선 $${fmt(t.average)}${t.streak>0?' · 연속 상회 '+t.streak+'일':''}</small>`
  : '<h3>판정 보류</h3><small>최신 일봉과 200일선을 확인하세요.</small>';
 const defense=d.error
  ? `<h3>판정 보류</h3><small>${d.error}</small>`
  : `<h3>${d.count} / 40단계 · 누적 목표 ${fmt(d.total*100)}%</h3>
     <small>${d.manual?'입력가':'종가'} $${fmt(d.close)} · 고점 대비 ${d.drop<0?'+':''}${fmt(-d.drop||0)}% · 잔여 예산 ${fmt(100*(1-d.total))}%</small>
     <p>${d.nextText}</p>`;
 byId('brief-plan').innerHTML=`<article><small>상승 추적 · TQQQ</small>${trend}${t.extra?'<p>'+t.extra+'</p>':''}</article>
  <article><small>하락 방어 · QNDX + QLD</small>${defense}</article>`;
}
window.addEventListener('hashchange',openBrief);
openBrief();
