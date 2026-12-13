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
 const headline=!timed?'시장 데이터 갱신 필요':!core?(briefSources.labor===undefined?'물가와 고용 확인 중':'종합 판단 보류'):
  weak&&hot?'고용 둔화와 물가 부담이 겹쳤습니다':weak&&strain?'고용과 신용에서 경기 둔화 신호가 겹쳤습니다':
  weak?'고용 둔화 신호가 먼저 나타났습니다':hot&&strain?'물가와 저신용 기업의 자금 조달 부담에 유의하세요':
  hot?'고용 둔화보다 물가 부담이 두드러집니다':strain?'신용 위험 확대가 고용 악화로 번지는지 확인하세요':
  '신용 부담 확대와 고용 둔화 신호가 모두 약합니다';
 const thesis=!core?'최근 신용 스프레드와 물가·고용 자료를 함께 확인할 수 있어야 종합 해석이 가능합니다.':
  '하이일드 스프레드의 3개월 변화는 '+hy.change(3)+'입니다. '+inflation.date+' 소비자물가는 전년 대비 '+inflation.level+', 실업률의 최근 3개월 평균은 직전 3개월 대비 '+signed(jobGap.value)+'%p입니다. '+
  (weak&&hot?'수요를 뒷받침하기 위한 금리 인하와 물가 안정 사이의 긴장이 커질 수 있습니다.':
   weak?'고용 약화가 소비와 기업 매출에 영향을 줄 수 있습니다.':
   hot?'물가 부담이 이어지면 정책금리 인하 여력이 제한될 수 있습니다.':
   strain?'저신용 기업의 차환 부담이 고용보다 먼저 나타날 수 있습니다.':'세 지표만으로는 경기 확장까지 판단하기 어렵습니다.');
 const marketRead=!core||!all(sp.m,vix.m,hy.m)?'':
  sp.m<0&&vix.m>0&&hy.m>0?'최근 한 달 동안 주가 하락과 VIX 상승에 신용 스프레드 확대까지 겹쳤습니다. 위험 회피가 주식과 회사채 양쪽에서 나타납니다.':
  sp.m>0&&hy.m>0?'최근 한 달간 주가는 반등했지만 저신용 채권의 위험 프리미엄은 커졌습니다. 기업의 자금 조달 환경까지 회복됐다고 보기 어렵습니다.':
  sp.m<0&&hy.m<0?'최근 한 달간 주가는 하락했지만 신용 스프레드는 축소됐습니다. 주가 약세가 신용시장 전반으로 확산됐다는 근거는 약합니다.':
  sp.m>0&&vix.m<0&&hy.m<0?'최근 한 달 동안 주가는 오르고 예상 변동성과 신용 스프레드는 낮아졌습니다. 주식과 회사채에서 위험 부담이 함께 완화됐습니다.':'';
 const watch=!core?'누락된 관측값의 기준일을 확인하세요.':
  (strain&&hy.m<0?'최근 한 달은 스프레드가 좁아졌습니다. 이 흐름이 이어져 3개월 확대분도 줄어드는지 확인하세요.':
  weak?'다음 발표에서도 실업률 평균 차이가 0.3%p 이상인지, 신용 스프레드도 함께 확대되는지 보세요.':
  hot?'다음 물가 발표에서 전년비가 낮아지는지, 그동안 실업률 평균 차이가 0.3%p에 도달하는지 보세요.':
  '하이일드 스프레드 확대와 실업률 평균 차이 0.3%p 이상이 겹치면 경기 둔화 경계를 높일 근거가 됩니다.');
 const missing=[long,short,hy,m2,oil,usd,sofr,effr,repo,inflation,jobs,jobGap,sp,nd,vix].filter(r=>!ok(r.value));
 byId('brief-lead').innerHTML='<article><small>미국 마감 '+market.expected+' · '+(waiting?'추가 자료 조회 중':missing.length?'자료 확인 필요 · '+missing.map(r=>r.name).join(', '):'지표별 최신 발표 기준')+'</small><h2>'+headline+'</h2><p>'+thesis+'</p>'+(marketRead?'<p>'+marketRead+'</p>':'')+'<p class="watch"><b>다음 확인점</b>　'+watch+'</p></article>';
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
window.addEventListener('hashchange',openBrief);
openBrief();
