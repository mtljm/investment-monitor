const byId=id=>document.getElementById(id);
const market=JSON.parse(byId('monitor-data').textContent);
const weights=[0.003115,0.00327,0.003434,0.003606,0.003786,0.003975,0.004174,0.004383,0.004602,0.004832,0.005218,0.005636,0.006087,0.006574,0.007099,0.007667,0.008281,0.008943,0.009659,0.010432,0.011579,0.012853,0.014267,0.015836,0.017578,0.019511,0.021658,0.02404,0.026684,0.02962,0.034063,0.039172,0.045048,0.051805,0.059576,0.068512,0.078789,0.090608,0.104199,0.119829];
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
byId('indices').innerHTML=[['^GSPC','S&P 500'],['^NDX','나스닥 100'],['QQQ','QQQ'],['^VIX','VIX']].map(([symbol,name])=>{
 const h=bars(symbol),change=(price(symbol)/h.at(-2)?.close-1)*100;
 return '<article><small>'+name+'</small><b>'+fmt(price(symbol))+'</b><span class="'+(change>0?'up':'down')+'">'+(current(symbol)?fmt(change)+'%':'갱신 확인')+'</span>'+spark(h.slice(-30).map(b=>b.close))+'</article>';
}).join('');
const key='investment-monitor-strategy-v1';
let saved={};
try{saved=JSON.parse(localStorage.getItem(key))||{};}catch{}
const funds=['QNDX','QLD'];
const quantities=saved.quantities&&typeof saved.quantities==='object'?saved.quantities:{};
const shareCount=n=>n.toLocaleString('ko-KR',{maximumFractionDigits:8});
function quantityCells(step){
 return funds.map(symbol=>{
  const amount=quantities[step.n]?.[symbol];
  const initial=Number.isFinite(amount)&&amount>=0?amount:'';
  return '<td><input type="number" min="0" step="any" inputmode="decimal" data-fund="'+symbol+'" aria-label="'+step.n+'단계 '+symbol+' 매수 주수" value="'+initial+'"></td>';
 }).join('');
}
function renderPortfolio(steps,good,bought,missing){
 const capital=value('capital'),fx=value('fx');
 const reached=steps.filter(step=>step.hit);
 const recorded=steps.filter(step=>step.done);
 const remaining=reached.filter(step=>!step.done);
 function allocation(list){
  const total=list.reduce((sum,step)=>sum+step.weight,0);
  const first=list.reduce((sum,step)=>sum+step.weight*step.part,0);
  return [first,total-first,total,Math.max(0,1-total)];
 }
 const target=good?allocation(reached):null;
 const plan=allocation(recorded);
 const held=funds.map((symbol,i)=>{
  const sold=value('sold-'+symbol);
  if(!current(symbol)||!recorded.length||missing[i]||!(sold>=0)||sold>bought[i]||!(capital>0&&fx>0))return null;
  return (bought[i]-sold)*price(symbol)*fx/capital;
 });
 const complete=held.every(Number.isFinite);
 const actual=[...held,complete?held[0]+held[1]:null,null];
 const percent=v=>Number.isFinite(v)?fmt(v*100)+'%':'—';
 const rows=['QNDX','QLD','합계','미배정'].map((label,i)=>
  '<tr><th>'+label+'</th><td>'+percent(target?.[i])+'</td><td>'+percent(plan[i])+'</td><td>'+percent(actual[i])+'</td></tr>'
 ).join('');
 const pending=allocation(remaining)[2];
 const message=!good?'최신 시세와 고점 확인 필요':remaining.length?
  '도달한 미기록분 '+percent(pending)+(capital>0?' · '+fmt(pending*capital,0)+'원':''):'현재가에서 추가 도달한 단계 없음';
 byId('portfolio').innerHTML='<h3>운용 예산 대비 비중</h3>'+
  '<div class="table-scroll"><table><thead><tr><th>구분</th><th>현재가 기준</th><th>체크 기준</th><th>보유 평가</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
  '<p>가격 도달 '+(good?reached.length:'—')+'단계 · 기록 '+recorded.length+'/40</p><p>'+message+'</p>'+
  '<small>현재가 기준은 지금 가격까지의 예정 배분, 체크 기준은 기록한 단계의 예정 배분입니다. 미배정은 예산 잔여분입니다. '+(complete?'보유 평가는 매도 후 잔량 × 종가 × 환율 ÷ 운용 예산입니다.':'보유 평가는 체결 주수·매도량·운용 예산·환율과 최신 시세가 필요합니다.')+'</small>';
}
function updateHoldings(steps,good){
 let weight=0;
 const bought=[0,0],missing=[0,0];
 for(const row of byId('ladder').rows){
  const step=Number(row.dataset.number);
  const checked=filled.has(step);
  if(checked)weight+=weights[step-1];
  funds.forEach((symbol,i)=>{
   const quantity=quantities[step]?.[symbol];
   if(checked){
    if(Number.isFinite(quantity)&&quantity>=0)bought[i]+=quantity;
    else missing[i]++;
   }
   row.cells[i+3].textContent=checked?(missing[i]?'미입력 포함':shareCount(bought[i])):'—';
  });
  row.cells[5].textContent=checked?fmt(weight*100,4)+'%':'—';
 }
 byId('holdings').innerHTML=funds.map((symbol,i)=>{
  const sold=value('sold-'+symbol);
  const balance=Number((bought[i]-sold).toFixed(8));
  let result=shareCount(balance)+'주';
  if(missing[i])result=missing[i]+'단계 수량 미입력';
  else if(!Number.isFinite(sold)||sold<0||balance<0)result='매도 수량 확인';
  return '<article><small>'+symbol+' · 현재 보유</small><strong class="big">'+result+'</strong>입력된 매수 '+shareCount(bought[i])+'주 · 매도 '+(Number.isFinite(sold)?shareCount(sold):'—')+'주</article>';
 }).join('');
 renderPortfolio(steps,good,bought,missing);
 byId('allocation').textContent='기록 '+filled.size+'/40 · 누적 예정 비중 '+fmt(weight*100)+'% · 미배정 '+fmt((1-weight)*100)+'%';
}
const inputs=[...document.querySelectorAll('#plan input[type=number]')];
for(const field of inputs)if(saved[field.id]!=null)field.value=saved[field.id];
const filled=new Set(Array.isArray(saved.filled)?saved.filled:[]);
for(const [id,symbol] of [['peak','QNDX'],['peak2','QLD']]){
 const high=Math.max(...bars(symbol).map(b=>b.high||b.close));
 if(!byId(id).value&&high>0)byId(id).value=high.toFixed(2);
}
function save(){
 try{
  const record=Object.fromEntries(inputs.map(e=>[e.id,e.value]));
  localStorage.setItem(key,JSON.stringify({...record,quantities,filled:[...filled]}));
  byId('save').textContent='이 브라우저에 저장됨';
 }catch{byId('save').textContent='브라우저 저장 불가 · 현재 화면에서만 적용됩니다.';}
}
function defense(keepRows=false){
 const high=value('peak'),leveraged=value('peak2'),capital=value('capital');
 const good=current('QNDX')&&current('QLD')&&high>0&&leveraged>0;
 const drop=100*(1-price('QNDX')/high);
 const steps=weights.map((weight,i)=>{
  const decline=10+i*.5,part=.8-.015*i;
  const total=capital>0?capital*weight:NaN;
  const first=Math.round(total*part);
  return {n:i+1,decline,weight,part,first,second:Math.round(total)-first,hit:good&&drop+1e-8>=decline,done:filled.has(i+1)};
 });
 const next=steps.find(s=>!s.done),pending=steps.filter(s=>s.hit&&!s.done);
 const title=!good?'기준 고점과 최신 시세 확인':!next?'40단계 기록 완료':pending.length?'도달 후 미기록 '+pending.length+'단계':'다음 단계 대기';
 byId('defense').innerHTML='<strong class="big">'+(good?fmt(-drop)+'%':'—')+'</strong><small>고점 대비 · QNDX $'+fmt(price('QNDX'))+' / QLD $'+fmt(price('QLD'))+'</small>'+spark(bars('QNDX').slice(-90).map(b=>b.close))+'<div class="signal">'+title+'</div>'+(next&&good?'<p>'+next.n+'단계 · QNDX $'+fmt(high*(1-next.decline/100))+' 이하</p><p>예정액 '+fmt(next.first+next.second,0)+'원 · 예산의 '+fmt(next.weight*100,4)+'%</p>':'');
 if(!keepRows)byId('ladder').innerHTML=steps.map(s=>'<tr data-number="'+s.n+'" class="'+(s.done?'recorded':s.hit?'active':'')+'"><td><label><input type="checkbox" aria-label="'+s.n+'단계 기록" data-step="'+s.n+'" '+(s.done?'checked':'')+'>'+s.n+'</label></td>'+quantityCells(s)+'<td></td><td></td><td></td><td>−'+s.decline+'%</td><td>'+fmt(high*(1-s.decline/100))+'</td><td>'+fmt(leveraged*(1-s.decline/50))+'</td><td>'+fmt(s.weight*100,4)+'%</td><td>'+fmt(s.first,0)+'</td><td>'+fmt(s.second,0)+'</td></tr>').join('');
 updateHoldings(steps,good);
}
function track(){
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
 byId('trend').innerHTML='<strong class="big">$'+fmt(close)+'</strong><small>200일선 $'+fmt(average)+' · '+(ready?'연속 상회 '+streak+'일':'기준일·일봉 확인')+'</small>'+spark(history.slice(-90).map(b=>b.close),'#3565a5')+'<div class="signal">'+action+'</div><p>'+extra+'</p>';
}
function renderPlan(){defense();track();}
for(const field of inputs)field.addEventListener('input',()=>{save();renderPlan();});
byId('ladder').addEventListener('input',e=>{
 const symbol=e.target.dataset.fund;
 if(!funds.includes(symbol))return;
 const row=e.target.closest('tr'),n=Number(row.dataset.number);
 const amount=e.target.valueAsNumber;
 quantities[n]??={};
 quantities[n][symbol]=Number.isFinite(amount)&&amount>=0?amount:null;
 if(amount>0&&!filled.has(n)){
  filled.add(n);
  row.querySelector('[data-step]').checked=true;
  row.className='recorded';
 }
 defense(true);save();
});
byId('ladder').addEventListener('change',e=>{
 if(e.target.dataset.fund)return;
 const n=Number(e.target.dataset.step);
 if(e.target.checked)filled.add(n);else filled.delete(n);
 save();defense();
});
renderPlan();
for(const [id,name,description] of [['T10Y2Y','미 국채 10년 − 2년','음수는 장단기 금리 역전'],['BAMLH0A0HYM2','미국 하이일드 OAS','확대 시 신용 위험 부담 증가'],['M2SL','미국 M2 통화량','계절조정 · 전년 동월과 비교']]){
 const rows=market.fred[id]||[],last=rows.at(-1),money=id==='M2SL';
 const prior=money?rows.find(r=>r.day===String(Number(last?.day.slice(0,4))-1)+last?.day.slice(4)):rows.at(-21);
 const delta=money?(last?.value/prior?.value-1)*100:(last?.value-prior?.value)*100;
 const label=money?'전년비 ':'20개 관측 전 대비 ';
 const analysis=money?(delta>=0?'통화량 증가':'통화량 감소'):id==='T10Y2Y'?(last?.value<0?'역전':'장기금리 우위'):(delta>0?'스프레드 확대':delta<0?'스프레드 축소':'변화 없음');
 byId('fred').insertAdjacentHTML('beforeend','<article><h2>'+name+'</h2><strong class="big">'+(last?fmt(money?last.value/1000:last.value,money?3:2)+(money?'조 달러':'%p'):'자료 없음')+'</strong>'+spark(rows.map(r=>r.value))+'<p>'+(Number.isFinite(delta)?analysis+' · '+label+fmt(delta,money?2:0)+(money?'%':' bp'):'비교 보류')+'</p><small>'+description+'</small><p><a href="https://fred.stlouisfed.org/series/'+id+'">FRED · '+(last?.day||id)+'</a></p></article>');
}
byId('low').innerHTML=[['^TNX','10년 금리'],['CL=F','WTI'],['DX-Y.NYB','달러지수']].map(([s,label])=>{
 const h=bars(s),v=price(s);
 return '<p>'+label+' · '+fmt(v)+' · '+(h.length<50?'자료 부족':v<mean(h.slice(-50).map(b=>b.close))&&v<h.at(-21).close?'50일선 아래 · 20일 하락':'두 조건 미충족')+' · '+(h.at(-1)?.day||'—')+'</p>';
}).join('');
for(const note of notes){
 const sections=note.sections.map(s=>'<h3>'+escapeText(s.heading)+'</h3>'+s.paragraphs.map(p=>'<p>'+escapeText(p)+'</p>').join('')).join('');
 byId('readings').insertAdjacentHTML('beforeend','<article><small>'+note.added+' · '+escapeText(note.author)+'</small><h2>'+escapeText(note.title)+'</h2><p>'+escapeText(note.summary)+'</p><details><summary>상세 읽기</summary>'+sections+(note.url?'<a href="'+escapeText(note.url)+'">원문 보기</a>':'')+'</details></article>');
}
byId('health').innerHTML='<article>수집 '+new Date(market.collected_at_utc).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST · 실패 '+(market.failed.join(', ')||'없음')+'<p>'+market.rows.map(r=>escapeText(r.symbol)+' '+r.history.at(-1).day).join(' · ')+'</p></article><h2>Git 변경 이력</h2>'+market.release_notes.commits.map(c=>'<p><a href="https://github.com/mtljm/investment-monitor/commit/'+c.sha+'">'+c.date.slice(0,10)+' · '+escapeText(c.title)+'</a></p>').join('');
