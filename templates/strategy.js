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
function defense(){
 const out=byId('defense'),high=fixedPeak,capital=value('capital');
 const field=byId('spot'),manual=field.value!=='';
 const close=manual?field.valueAsNumber:Math.round(price('QNDX')*100)/100;
 if(field.validity.badInput||(manual&&!(close>0))){out.textContent='0보다 큰 현재가를 입력하세요.';return;}
 if(!manual&&(!current('QNDX')||!(close>0))){out.textContent='최신 종가가 없습니다. 현재가를 입력하세요.';return;}
 const quote='<p>'+(manual?'입력 현재가':'최신 종가')+' $'+fmt(close,manual?Math.min(8,Math.max(2,field.value.split('.')[1]?.length||0)):2);
 const drop=100*(1-close/high);
 const count=weights.filter((_,i)=>drop+1e-8>=10+i*.5).length;
 const active=weights.slice(0,count);
 const total=count===weights.length?1:active.reduce((a,w)=>a+w,0);
 const first=active.reduce((a,w,i)=>a+w*(.8-.015*i),0);
 const pct=v=>fmt(100*v)+'%';
 const amount=v=>capital>0?'<td>'+fmt(Math.round(capital*v),0)+'원</td>':'';
 const rows=[['QNDX',first],['QLD',total-first],['남은 현금',1-total]];
 const next=10+count*.5;
 out.innerHTML=quote+' · 고점 대비 '+(drop<0?'+':'')+fmt(-drop||0)+'%</p>'+
  '<small>하락 방어 예산 대비 누적 매수 비중</small><strong class="big">'+pct(total)+'</strong>'+
  '<progress max="40" value="'+count+'"></progress><small>'+count+' / 40단계'+(capital>0?' · 누적 '+fmt(Math.round(capital*total),0)+'원':'')+'</small>'+
  '<table><thead><tr><th>구분</th><th>비중</th>'+(capital>0?'<th>배분액</th>':'')+'</tr></thead><tbody>'+
  rows.map(([name,v])=>'<tr><td>'+name+'</td><td>'+pct(v)+'</td>'+amount(v)+'</tr>').join('')+'</tbody></table>'+
  '<div class="signal">'+(count===40?'전 단계 도달':'다음 단계 −'+fmt(next,1)+'% · $'+fmt(Math.floor(high*(100-next)+1e-8)/100)+' 이하 · 추가 '+pct(weights[count]))+'</div>';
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
renderPlan();
function macroCurve(rows,unit,digits=2){
 const data=rows.filter(r=>Number.isFinite(r.value));
 if(data.length<2)return '<p class="muted">추세 자료 부족</p>';
 const values=data.map(r=>r.value),lo=Math.min(...values),hi=Math.max(...values);
 const start=Date.parse(data[0].day),end=Date.parse(data.at(-1).day);
 const x=r=>8+247*(Date.parse(r.day)-start)/(end-start);
 const y=v=>hi===lo?66:116-100*(v-lo)/(hi-lo);
 const points=data.map(r=>x(r)+','+y(r.value)).join(' ');
 const ticks=hi===lo?[lo]:[hi,(hi+lo)/2,lo];
 const grid=ticks.map(v=>'<path d="M8 '+y(v)+'H255" stroke="#dae5e9"/><text x="322" text-anchor="end" y="'+(y(v)+4)+'">'+fmt(v,digits)+'</text>').join('');
 const zero=lo<0&&hi>0?'<path d="M8 '+y(0)+'H255" stroke="#947764" stroke-dasharray="4 3"/>':'';
 const last=data.at(-1);
 return '<div class="curve"><output>'+last.day+' · '+fmt(last.value,digits)+unit+'</output>'+
 '<svg viewBox="0 0 326 146" tabindex="0" role="slider" aria-label="날짜별 수치" aria-valuemin="0" aria-valuemax="'+(data.length-1)+'" aria-valuenow="'+(data.length-1)+'" aria-valuetext="'+last.day+' '+fmt(last.value,digits)+unit+'">'+grid+zero+
 '<polyline fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" points="'+points+'"/>'+
 '<text x="8" y="140">'+data[0].day+'</text><text x="255" y="140" text-anchor="end">'+last.day+'</text>'+
 data.map((r,i)=>'<circle cx="'+x(r)+'" cy="'+y(r.value)+'" r="4" fill="currentColor" stroke="white" opacity="'+Number(i===data.length-1)+'" data-label="'+r.day+' · '+fmt(r.value,digits)+unit+'"/>').join('')+'</svg></div>';
}
function inspectCurve(e){
 const svg=e.target.closest('.curve svg');
 if(!svg)return;
 const dots=[...svg.querySelectorAll('circle')],old=Number(svg.getAttribute('aria-valuenow'));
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
for(const [id,name,description] of [['T10Y2Y','미 국채 10년 − 2년','음수는 장단기 금리 역전'],['BAMLH0A0HYM2','미국 하이일드 OAS','확대 시 신용 위험 부담 증가'],['M2SL','미국 M2 통화량','계절조정 · 전년 동월과 비교']]){
 const rows=market.fred[id]||[],last=rows.at(-1),money=id==='M2SL';
 const prior=money?rows.find(r=>r.day===String(Number(last?.day.slice(0,4))-1)+last?.day.slice(4)):rows.at(-21);
 const delta=money?(last?.value/prior?.value-1)*100:(last?.value-prior?.value)*100;
 const label=money?'전년비 ':'20개 관측 전 대비 ';
 const analysis=money?(delta>=0?'통화량 증가':'통화량 감소'):id==='T10Y2Y'?(last?.value<0?'역전':'장기금리 우위'):(delta>0?'스프레드 확대':delta<0?'스프레드 축소':'변화 없음');
 byId('fred').insertAdjacentHTML('beforeend','<article><h2>'+name+'</h2><strong class="big">'+(last?fmt(money?last.value/1000:last.value,money?3:2)+(money?'조 달러':'%p'):'자료 없음')+'</strong>'+macroCurve(rows.map(r=>({day:r.day,value:money?r.value/1000:r.value})),money?'조 달러':'%p',money?3:2)+'<p>'+(Number.isFinite(delta)?analysis+' · '+label+fmt(delta,money?2:0)+(money?'%':' bp'):'비교 보류')+'</p><small>'+description+'</small><p><a href="https://fred.stlouisfed.org/series/'+id+'">FRED · '+(last?.day||id)+'</a></p></article>');
}
byId('low').innerHTML=[['^TNX','10년 금리'],['CL=F','WTI'],['DX-Y.NYB','달러지수']].map(([s,label])=>{
 const h=bars(s),v=price(s);
 const unit=s==='^TNX'?'%':s==='CL=F'?' 달러':' pt';
 return '<article><h2>'+label+'</h2><strong class="big">'+fmt(v)+unit+'</strong>'+macroCurve(h.slice(-90).map(b=>({day:b.day,value:b.close})),unit)+'<p>'+(h.length<50?'자료 부족':v<mean(h.slice(-50).map(b=>b.close))&&v<h.at(-21).close?'50일선 아래 · 20일 하락':'두 조건 미충족')+'</p></article>';
}).join('');
for(const note of notes){
 const sections=note.sections.map(s=>'<h3>'+escapeText(s.heading)+'</h3>'+s.paragraphs.map(p=>'<p>'+escapeText(p)+'</p>').join('')).join('');
 byId('readings').insertAdjacentHTML('beforeend','<article><small>'+note.added+' · '+escapeText(note.author)+'</small><h2>'+escapeText(note.title)+'</h2><p>'+escapeText(note.summary)+'</p><details><summary>상세 읽기</summary>'+sections+(note.url?'<a href="'+escapeText(note.url)+'">원문 보기</a>':'')+'</details></article>');
}
byId('health').innerHTML='<article>수집 '+new Date(market.collected_at_utc).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' KST · 실패 '+(market.failed.join(', ')||'없음')+'<p>'+market.rows.map(r=>escapeText(r.symbol)+' '+r.history.at(-1).day).join(' · ')+'</p></article><h2>Git 변경 이력</h2>'+market.release_notes.commits.map(c=>'<p><a href="https://github.com/mtljm/investment-monitor/commit/'+c.sha+'">'+c.date.slice(0,10)+' · '+escapeText(c.title)+'</a></p>').join('');
