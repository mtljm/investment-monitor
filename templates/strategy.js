const byId=id=>document.getElementById(id);
const market=JSON.parse(byId('monitor-data').textContent);
const bars=symbol=>market.rows.find(row=>row.symbol===symbol)?.history||[];
const price=symbol=>bars(symbol).at(-1)?.close;
const fmt=(v,n=2)=>Number.isFinite(v)?v.toLocaleString('ko-KR',{minimumFractionDigits:n,maximumFractionDigits:n}):'—';
const escapeText=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const mean=values=>values.reduce((sum,v)=>sum+v,0)/values.length;
const current=symbol=>!!expectedMarketDay()&&bars(symbol).at(-1)?.day===expectedMarketDay();
const value=id=>byId(id).valueAsNumber;
function spark(values,color='#0b8271'){
 if(values.length<2)return '';
 const low=Math.min(...values),span=Math.max(...values)-low||1;
 const points=values.map((v,i)=>[i*300/(values.length-1),78-70*(v-low)/span].join(','));
 return '<svg viewBox="0 0 300 86" aria-hidden="true"><polyline fill="none" stroke="'+color+'" stroke-width="2" points="'+points.join(' ')+'"/></svg>';
}
function navigate(){
 const tabs=[...document.querySelectorAll('[data-tab]')];
 const active=tabs.find(t=>t.dataset.tab===location.hash.slice(1))||tabs[0];
 for(const tab of tabs){
  byId(tab.dataset.tab).hidden=tab!==active;
  tab.setAttribute('aria-pressed',String(tab===active));
  tab.onclick=()=>{location.hash=tab.dataset.tab;};
 }
}
window.addEventListener('hashchange',navigate);navigate();
byId('date').textContent='미국 마감 기준 · '+market.expected;
byId('indices').innerHTML=[['^GSPC','S&P 500'],['^NDX','나스닥 100'],['^VIX','VIX']].map(([symbol,name])=>{
 const h=bars(symbol),change=(price(symbol)/h.at(-2)?.close-1)*100;
 return '<article><small>'+name+'</small><b>'+fmt(price(symbol))+'</b><span class="'+(change>0?'up':'down')+'">'+(current(symbol)?fmt(change)+'%':'갱신 확인')+'</span>'+spark(h.slice(-30).map(b=>b.close))+'</article>';
}).join('');
const key='investment-monitor-strategy-v1';
let saved={};
try{saved=JSON.parse(localStorage.getItem(key))||{};}catch{}
const inputs=[...document.querySelectorAll('#plan input[type=number]:not(#spot)')];
for(const field of inputs)if(saved[field.id]!=null)field.value=saved[field.id];
const fixedPeak=25.84;
byId('fixedPeak').textContent='$'+fmt(fixedPeak);
byId('spot').addEventListener('input',defense);
function save(){
 try{
  localStorage.setItem(key,JSON.stringify(Object.fromEntries(inputs.map(e=>[e.id,e.value]))));
  byId('save').textContent='이 브라우저에 저장됨';
 }catch{byId('save').textContent='브라우저 저장 불가 · 현재 화면에서만 적용됩니다.';}
}
function defenseState(){
 const high=fixedPeak;
 const field=byId('spot'),manual=field.value!=='';
 const close=manual?field.valueAsNumber:Math.round(price('QNDX')*100)/100;
 if(field.validity.badInput||(manual&&!(close>0)))return {error:'0보다 큰 현재가를 입력하세요.'};
 if(!manual&&(!current('QNDX')||!(close>0)))return {error:'최신 종가가 없습니다. 현재가를 입력하세요.'};
 const drop=100*(1-close/high);
 return {manual,close,drop,...defenseAt(drop)};
}
function defenseAt(drop){
 const high=fixedPeak;
 const active=defensePlan.filter(([level])=>drop+1e-8>=level);
 const count=active.length;
 const next=defensePlan[count];
 const total=next?active.reduce((s,[,w])=>s+w,0):1;
 const first=active.reduce((s,[,w,lever])=>s+w*(1-lever),0);
 const nextText=next?'다음 단계 −'+fmt(next[0],1)+'% · $'+fmt(Math.floor(high*(100-next[0])+1e-8)/100)+' 이하 · 추가 '+fmt(100*next[1])+'%':'40단계 도달 · 배정 예산 소진';
 return {count,total,first,nextText};
}
function renderStress(drop,total,capital){
 const levels=[10,15,20,25,30,35,40];
 const next=levels.find(level=>level>drop+1e-8);
 const money=capital>0;
 const pct=v=>fmt(100*v)+'%';
 const amount=v=>money?fmt(capital*v/10000,2):pct(v);
 const rows=levels.map(level=>{
  const target=defenseAt(level);
  const extra=level+1e-8<drop?'—':amount(Math.max(0,target.total-total));
  return '<tr'+(level===next?' data-next':'')+'><td>−'+level+'%</td><td>'+pct(target.total)+'</td><td>'+pct(target.total-target.first)+'</td><td>'+extra+'</td><td>'+amount(1-target.total)+'</td></tr>';
 });
 byId('stressRows').innerHTML='<small>추가액·잔여액 단위 · '+(money?'만원':'예산 대비 %')+'</small>'+
  '<table><thead><tr><th>하락폭</th><th>누적</th><th>QLD</th><th>추가액</th><th>잔여액</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
}
function defense(){
 const out=byId('defense'),field=byId('spot'),capital=value('capital');
 const {error,manual,close,drop,count,total,first,nextText}=defenseState();
 if(error){out.textContent=error;byId("stressRows").textContent=error;return;}
 renderStress(drop,total,capital);
 const quote='<p>'+(manual?'입력 현재가':'최신 종가')+' $'+fmt(close,manual?Math.min(8,Math.max(2,field.value.split('.')[1]?.length||0)):2);
 const pct=v=>fmt(100*v)+'%';
 const amount=v=>capital>0?'<td>'+fmt(Math.round(capital*v),0)+'원</td>':'';
 const rows=[['QNDX',first],['QLD',total-first],['남은 현금',1-total]];
 out.innerHTML=quote+' · 고점 대비 '+(drop<0?'+':'')+fmt(-drop||0)+'%</p>'+
  '<small>하락 방어 예산 대비 누적 매수 비중</small><strong class="big">'+pct(total)+'</strong>'+
  '<progress max="40" value="'+count+'"></progress><small>'+count+' / 40단계'+(capital>0?' · 누적 '+fmt(Math.round(capital*total),0)+'원':'')+'</small>'+
  '<table><thead><tr><th>구분</th><th>비중</th>'+(capital>0?'<th>배분액</th>':'')+'</tr></thead><tbody>'+
  rows.map(([name,v])=>'<tr><td>'+name+'</td><td>'+pct(v)+'</td>'+amount(v)+'</tr>').join('')+'</tbody></table>'+
  '<div class="signal">'+nextText+'</div>';
}
function trendState(){
 const history=bars('TQQQ'),close=price('TQQQ'),shares=value('shares'),cost=value('cost'),taken=value('taken');
 let streak=0,average;
 for(let n=200;n<=history.length;n++){
  average=mean(history.slice(n-200,n).map(b=>b.close));
  const gap=history[n-1].close-average;
  streak=Math.abs(gap)<1e-8?-1:gap>0?Math.max(0,streak)+1:0;
 }
 const ready=current('TQQQ')&&history.length>=207&&streak>=0;
 let action='판정 보류',extra='';
 if(ready){
  action=streak===0?'200일선 아래 · 미보유 대기 / 보유 잔량 청산':streak===3?'3일 차 · 미보유 진입 신호':streak>=4&&streak<=7?'선택 진입 구간':'신규 진입 대기';
  if(shares>0&&streak>0){
   const target=({0:10,10:25,25:50,50:100})[taken]??(taken>=100&&taken%100===0?taken+100:null);
   action='평단과 직전 익절 단계 확인';
   if(cost>0&&target){
    const goal=cost*(1+target/100);
    action=close>=goal?'부분 익절 · '+fmt(shares*(target<100?.1:.5))+'주':'보유 유지';
    extra='다음 익절 +'+target+'% · $'+fmt(goal);
   }
  }else if(shares===0&&streak===3&&value('entry')>0)extra='종가 기준 '+Math.floor(value('entry')/close)+'주';
  if(streak===0)extra='상승장 대기자금 · SGOV';
  if(streak>=4&&shares>0)extra+=' · 신규 납입 SPYM / SGOV 각 50%';
 }
 return {ready,close,average,streak,action,extra,shares};
}
function track(){
 const history=bars('TQQQ');
 const {ready,close,average,streak,action,extra}=trendState();
 byId('trend').innerHTML='<strong class="big">$'+fmt(close)+'</strong><small>200일선 $'+fmt(average)+' · '+(ready?'연속 상회 '+streak+'일':'기준일·일봉 확인')+'</small>'+spark(history.slice(-90).map(b=>b.close),'#3565a5')+'<div class="signal">'+action+'</div><p>'+extra+'</p>';
}
function renderPlan(){defense();track();}
for(const field of inputs)field.addEventListener('input',()=>{save();renderPlan();});
renderPlan();
function macroCurve(rows,unit,digits=2){
 const data=rows.filter(r=>Number.isFinite(r.value));
 if(data.length<2)return '<p class="muted">추세 자료 부족</p>';
 const values=data.map(r=>r.value),lo=Math.min(...values),hi=Math.max(...values);
 const start=Date.parse(data[0].day),end=Date.parse(data.at(-1).day);
 const x=r=>8+247*(Date.parse(r.day)-start)/(end-start);
 const y=v=>hi===lo?66:116-100*(v-lo)/(hi-lo);
 const points=data.map((r,i)=>(i&&Date.parse(r.day)-Date.parse(data[i-1].day)<=(r.day.length===7?35:7)*86400000?'L':'M')+x(r)+','+y(r.value)).join(' ');
 const ticks=hi===lo?[lo]:[hi,(hi+lo)/2,lo];
 const grid=ticks.map(v=>'<path d="M8 '+y(v)+'H255" stroke="#dae5e9"/><text x="322" text-anchor="end" y="'+(y(v)+4)+'">'+fmt(v,digits)+'</text>').join('');
 const zero=lo<0&&hi>0?'<path d="M8 '+y(0)+'H255" stroke="#947764" stroke-dasharray="4 3"/>':'';
 const last=data.at(-1);
 return '<div class="curve"><output>'+last.day+' · '+fmt(last.value,digits)+unit+'</output>'+
 '<svg viewBox="0 0 326 146" tabindex="0" role="slider" aria-label="날짜별 수치" aria-valuemin="0" aria-valuemax="'+(data.length-1)+'" aria-valuenow="'+(data.length-1)+'" aria-valuetext="'+last.day+' '+fmt(last.value,digits)+unit+'">'+grid+zero+
 '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" d="'+points+'"/>'+
 '<text x="8" y="140">'+data[0].day+'</text><text x="255" y="140" text-anchor="end">'+last.day+'</text>'+
 (last.day.length===7?data.map(r=>'<circle cx="'+x(r)+'" cy="'+y(r.value)+'" r="2.8" fill="currentColor"/>').join(''):'')+
 data.map((r,i)=>'<circle cx="'+x(r)+'" cy="'+y(r.value)+'" r="4" fill="currentColor" stroke="white" opacity="'+Number(i===data.length-1)+'" data-label="'+r.day+' · '+fmt(r.value,digits)+unit+'"/>').join('')+'</svg></div>';
}
function inspectCurve(e){
 const svg=e.target.closest('.curve svg');
 if(!svg)return;
 const dots=[...svg.querySelectorAll('circle[data-label]')],old=Number(svg.getAttribute('aria-valuenow'));
 let index=old;
 if(e.type==='keydown'){
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  index=e.key==='Home'?0:e.key==='End'?dots.length-1:Math.max(0,Math.min(dots.length-1,old+(e.key==='ArrowLeft'?-1:1)));
 }else{
  const px=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse()).x;
  const distance=i=>Math.abs(dots[i].cx.baseVal.value-px);
  index=dots.reduce((best,_,i)=>distance(i)<distance(best)?i:best,old);
 }
 dots[old].setAttribute('opacity',0);
 dots[index].setAttribute('opacity',1);
 svg.setAttribute('aria-valuenow',index);
 svg.setAttribute('aria-valuetext',dots[index].dataset.label);
 svg.previousElementSibling.textContent=dots[index].dataset.label;
}
for(const event of ['pointerdown','pointermove','keydown'])byId('macro').addEventListener(event,inspectCurve);
function monthsBefore(day,n){
 const d=new Date(day),date=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-n);
 d.setUTCDate(Math.min(date,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));
 return d.toISOString().slice(0,10);
}
function move(rows,n,kind){
 const last=rows.at(-1);if(!last)return NaN;
 const day=monthsBefore(last.day,n),prev=rows.findLast(r=>r.day<=day);
 if(!prev||Date.parse(day)-Date.parse(prev.day)>7*86400000)return NaN;
 const diff=last.value-prev.value;
 return kind==='pct'?diff/prev.value*100:kind==='rate'?diff*100:diff;
}
function changes(rows,kind){
 const units={pct:'%',rate:'bp',bp:'bp',cash:'십억',points:'%p'};
 return '<div class="moves">'+[1,3,12].map(n=>{
  const v=move(rows,n,kind);
  return '<span>'+n+'개월<b>'+(Number.isFinite(v)?(v>0?'+':'')+fmt(v,['bp','rate'].includes(kind)?0:kind==='cash'?1:2)+units[kind]:'—')+'</b></span>';
 }).join('')+'</div>';
}
function yearCurve(rows,unit,digits=2,monthly=false){
 if(!rows.length)return '<p>자료 없음</p>';
 const start=monthsBefore(rows.at(-1).day,12);
 const period=rows.filter(r=>monthly?r.day>start:r.day>=start);
 return macroCurve(monthly?period.map(r=>({...r,day:r.day.slice(0,7)})):period,unit,digits);
}
const credit=market.fred.BAMLH0A0HYM2||[],moneySupply=market.fred.M2SL||[];
const creditTrend=move(credit,3,'rate'),moneyTrend=move(moneySupply,3,'pct');
const recent=(rows,days)=>rows.length&&Math.abs(Date.parse(market.expected)-Date.parse(rows.at(-1).day))<=days*86400000;
const readyMacro=recent(credit,10)&&recent(moneySupply,80)&&[creditTrend,moneyTrend].every(Number.isFinite);
const regime=!readyMacro?'최신 비교 자료 확인 필요':creditTrend<0&&moneyTrend>0?'신용 부담 완화 · 통화량 증가':creditTrend>0&&moneyTrend<0?'신용 부담 확대 · 통화량 감소':'신용과 통화량의 신호가 엇갈리거나 정체';
byId('outlook').innerHTML='<small style="color:#a7d9d3">최근 3개월 · 하이일드와 M2</small><h2>'+regime+'</h2><p>'+(!readyMacro?'발표 시점과 자료 누락 여부를 확인하세요.':creditTrend<0&&moneyTrend>0?'기업의 추가 조달 비용이 줄고 통화량이 늘었습니다. 고용이 함께 약해지는지 확인하면 수요 둔화 위험을 구분하는 데 도움이 됩니다.':creditTrend>0&&moneyTrend<0?'신용 위험 프리미엄이 커지고 통화량도 줄었습니다. 차환이 필요한 기업의 부담이 커질 수 있습니다.':'통화량과 기업 신용 여건이 같은 방향으로 개선되거나 악화됐다고 판단하기 어렵습니다. 단기금리와 고용을 함께 확인하세요.')+'</p>';
for(const [id,name,description] of [['T10Y2Y','미 국채 10년 − 2년','장단기 금리차는 장기 성장과 향후 정책금리 기대를 함께 반영합니다.'],['BAMLH0A0HYM2','미국 하이일드 OAS','저신용 기업 채권에 요구되는 추가 금리입니다.'],['M2SL','미국 M2 통화량','현금과 예금 등 시중 통화의 규모입니다. 주식 매수 자금과 일치하지는 않습니다.']]){
 const rows=market.fred[id]||[],last=rows.at(-1),money=id==='M2SL',kind=money?'pct':'rate';
 const d=move(rows,3,kind);
 const view=!recent(rows,money?80:10)||!Number.isFinite(d)?'최근 자료 확인 필요':id==='T10Y2Y'?(last.value<0?'금리 역전 · 단기 조달 부담에 유의하세요.':last.value===0?'장단기 금리가 같습니다.':'장기금리가 더 높습니다. 장기금리 상승과 단기금리 하락은 구분해서 보세요.'):d===0?'3개월 전과 같습니다.':money?(d>0?'3개월간 통화량 증가 · 유동성 확대 가능성':'3개월간 통화량 감소 · 유동성 둔화 가능성'):(d>0?'3개월간 확대 · 신용 위험 부담 증가':'3개월간 축소 · 신용 위험 부담 완화');
 const unit=money?'조 달러':'%p';
 byId('fred').insertAdjacentHTML('beforeend','<article><h2>'+name+'</h2><strong class="big">'+(last?fmt(money?last.value/1000:last.value,money?3:2)+unit:'자료 없음')+'</strong>'+yearCurve(rows.map(r=>({day:r.day,value:money?r.value/1000:r.value})),unit,money?3:2,money)+changes(rows,kind)+'<p>'+view+'</p><small>'+description+'</small><p><a href="https://fred.stlouisfed.org/series/'+id+'">FRED · '+(last?.day||id)+'</a></p></article>');
}
let lowCount=0,validCount=0;
byId('low').innerHTML=[['^TNX','미 국채 10년 금리','하락하면 장기 자금 조달과 성장주 할인율 부담이 줄 수 있습니다.'],['CL=F','WTI 선물','하락하면 원가 부담이 줄지만 수요 부진 때문일 수도 있습니다.'],['DX-Y.NYB','달러지수','달러 약세는 달러 부채를 진 해외 기업의 상환 부담을 덜 수 있습니다.']].map(([s,label,meaning])=>{
 const h=bars(s),v=price(s),rows=h.map(b=>({day:b.day,value:b.close}));
 const unit=s==='^TNX'?'%':s==='CL=F'?' 달러':' pt';
 const valid=current(s)&&h.length>=50,low=valid&&v<mean(h.slice(-50).map(b=>b.close))&&v<h.at(-21).close;
 if(valid)validCount++;if(low)lowCount++;
 return '<article><h2>'+label+'</h2><strong class="big">'+fmt(v)+unit+'</strong>'+yearCurve(rows,unit)+changes(rows,s==='^TNX'?'rate':'pct')+'<p>'+(!valid?'최근 자료 확인 필요':low?'하락 조건 충족':'하락 조건 미충족')+'</p><small>'+meaning+'</small></article>';
}).join('');
byId('low').insertAdjacentHTML('beforebegin','<p><b>'+(validCount<3?'판정 보류':lowCount+' / 3 하락')+'</b> · 50거래일 평균과 20거래일 전 종가를 모두 밑돌면 하락으로 집계합니다.</p>'+(lowCount===3?'<p>'+(!readyMacro?'신용 자료를 함께 확인하세요.':creditTrend>0?'하이일드가 확대돼 수요 위축 가능성도 있습니다.':'비용 부담 완화 가능성이 있습니다. 고용과 물가도 확인하세요.')+'</p>':''));
for(const note of notes){
 const sections=note.sections.map(s=>'<h3>'+escapeText(s.heading)+'</h3>'+s.paragraphs.map(p=>'<p>'+escapeText(p)+'</p>').join('')).join('');
 byId('readings').insertAdjacentHTML('beforeend','<article><small>'+note.added+' · '+escapeText(note.author)+'</small><h2>'+escapeText(note.title)+'</h2><p>'+escapeText(note.summary)+'</p><details><summary>상세 읽기</summary>'+sections+(note.url?'<a href="'+escapeText(note.url)+'">원문 보기</a>':'')+'</details></article>');
}
function renderCollectionStatus(){
 const health=collectionHealth(market);
 const collected=health.invalid?'시각 확인 필요':new Date(market.collected_at_utc).toLocaleString('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'})+' KST';
 const issues=[];
 if(health.invalid)issues.push('수집 시각 오류');
 else if(health.late)issues.push('07:37 갱신 지연');
 else if(health.pending)issues.push('07:37 갱신 대기');
 if(!health.expectedDay)issues.push('미국 거래일 확인 필요');
 const quotes=market.rows.map(row=>({name:row.symbol,day:row.history.at(-1)?.day}));
 const macro=Object.entries(market.fred).map(([name,history])=>({name,day:history.at(-1)?.day}));
 const stale=quotes.filter(row=>!row.day||row.day!==health.expectedDay);
 if(health.expectedDay&&stale.length)issues.push('기준일 불일치 '+stale.length+'개');
 if(market.failed.length)issues.push('수집 실패 '+market.failed.length+'개');
 byId('freshness').classList.toggle('warning',issues.length>0);
 byId('update-state').textContent=issues.join(' · ')||'정기 수집 완료';
 byId('last-sync').textContent='수집 '+collected;
 function list(rows){
  return '<ul>'+rows.map(row=>{
   const mismatch=health.expectedDay&&stale.includes(row);
   return '<li class="'+(mismatch?'issue':'')+'">'+escapeText(row.name)+'<span>'+(mismatch?'확인 필요 · ':'')+escapeText(row.day||'날짜 없음')+'</span></li>';
  }).join('')+'</ul>';
 }
 const failed=market.failed.length?'<p class="issue">수집 실패 · '+escapeText(market.failed.join(', '))+'</p>':'';
 byId('health').innerHTML=failed+'<div class="grid"><article><h2>미국 시세 · '+quotes.length+'개</h2>기준 거래일 '+(health.expectedDay||'미확인')+list(quotes)+'</article><article><h2>매크로 · '+macro.length+'개</h2>지표마다 발표 주기가 다릅니다.'+list(macro)+'</article></div><h2>Git 변경 이력</h2>'+market.release_notes.commits.map(c=>'<p><a href="https://github.com/mtljm/investment-monitor/commit/'+c.sha+'">'+c.date.slice(0,10)+' · '+escapeText(c.title)+'</a></p>').join('');
 }
renderCollectionStatus();
window.addEventListener('pageshow',renderCollectionStatus);
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)renderCollectionStatus();
});
