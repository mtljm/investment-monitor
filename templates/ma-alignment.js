// MA_ALIGNMENT_MODEL_START
const MA_TRANSITION_RULES={lookback:90,minBars:20,slopeDays:5,holdDays:3,persistenceDays:3,persistenceMin:2,warningDays:5};
function maCompare(a,b){return Math.abs(a-b)<=Math.max(a,b)*1e-12?0:a>b?1:-1;}
function maValid(b){return !!b&&[b.sma20,b.sma50,b.sma200].every(v=>Number.isFinite(v)&&v>0);}
function maPairs(b){return [maCompare(b.sma20,b.sma50),maCompare(b.sma50,b.sma200),maCompare(b.sma20,b.sma200)];}
function maSpread(b){return [(b.sma20/b.sma50-1)*100,(b.sma50/b.sma200-1)*100];}
function maSessionDays(day,count,calendar){
 const d=new Date(day+'T12:00:00Z'),days=[];
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==day)return days;
 for(let i=0;i<count*2+20&&days.length<count;i++,d.setUTCDate(d.getUTCDate()-1)){
  const year=d.getUTCFullYear(),key=d.toISOString().slice(0,10);
  if(!Array.isArray(calendar?.[year]))break;
  if(![0,6].includes(d.getUTCDay())&&!calendar[year].includes(key.slice(5)))days.push(key);
 }
 return days;
}
function maAlignmentEvents(bars){
 const events=[],names=['SMA20 / SMA50','SMA50 / SMA200'],signs=[0,0];
 for(let i=0;i<bars.length;i++){
  const b=bars[i],p=maPairs(b),before=i?maPairs(bars[i-1]):null;
  for(let j=0;j<2;j++)if(p[j]){
   if(signs[j]&&signs[j]!==p[j])events.push({day:b.day,index:i,text:names[j]+(p[j]>0?' 상향 교차':' 하향 교차'),kind:'cross'});
   signs[j]=p[j];
  }
  if(!before)continue;
  const aligned=p.every(v=>v>0),wasAligned=before.every(v=>v>0),reverse=p.every(v=>v<0),wasReverse=before.every(v=>v<0);
  if(aligned&&!wasAligned)events.push({day:b.day,index:i,text:'정배열 진입',kind:'aligned'});
  if(!aligned&&wasAligned)events.push({day:b.day,index:i,text:'정배열 이탈',kind:'lost'});
  if(reverse&&!wasReverse)events.push({day:b.day,index:i,text:'역배열 진입',kind:'reverse'});
 }
 return events;
}
function maAlignmentTransition(bars){
 const rules=MA_TRANSITION_RULES,window=bars.slice(-rules.lookback);
 // Missing sessions or invalid averages break continuity; never bridge a data gap.
 let start=0;for(let i=0;i<window.length;i++)if(!maValid(window[i]))start=i+1;
 const recent=window.slice(start),unknown=reason=>({label:'전환 판단 보류',detail:reason,state:'unknown',observed:recent.length,checks:[],gaps:[],events:[]});
 if(recent.length<rules.minBars)return unknown('자료 공백 없이 이어진 마감 일봉의 SMA20·50·200이 최소 '+rules.minBars+'개 필요합니다. 현재 '+recent.length+'개입니다.');
 const last=recent.at(-1),prior=recent.at(-1-rules.slopeDays),pairs=maPairs(last),upPairs=pairs.filter(v=>v>0).length;
 const aligned=b=>maPairs(b).every(v=>v>0),reverse=b=>maPairs(b).every(v=>v<0),now=maSpread(last),before=maSpread(prior),counts=[0,0];
 for(let i=recent.length-rules.persistenceDays;i<recent.length;i++){
  const a=maSpread(recent[i-1]),b=maSpread(recent[i]);
  for(let j=0;j<2;j++)if(b[j]-a[j]>1e-10)counts[j]++;
 }
 const checks=[
  {name:'SMA20 5거래일 상승',pass:maCompare(last.sma20,prior.sma20)>0},
  {name:'SMA50 5거래일 상승',pass:maCompare(last.sma50,prior.sma50)>0},
  {name:'20/50 간격 5거래일 개선',pass:now[0]-before[0]>1e-10},
  {name:'50/200 간격 5거래일 개선',pass:now[1]-before[1]>1e-10},
  {name:'두 간격 각각 최근 3거래일 중 2일 이상 개선',pass:counts.every(n=>n>=rules.persistenceMin)}
 ];
 const improving=checks.every(c=>c.pass),rising=checks[0].pass&&checks[1].pass,events=maAlignmentEvents(recent);
 const lost=events.filter(e=>e.kind==='lost'&&recent.length-1-e.index<rules.warningDays).at(-1);
 const retreat=events.filter(e=>e.kind==='reverse'&&recent.length-1-e.index<rules.warningDays&&recent.slice(0,e.index).some(reverse)).at(-1);
 let anchor=-1;for(let i=0;i<recent.length-1;i++)if(reverse(recent[i]))anchor=i;
 let held=0;for(let i=recent.length-1;i>=0&&aligned(recent[i]);i--)held++;
 const base={anchorDay:anchor>=0?recent[anchor].day:null,upPairs,held,observed:recent.length,spreads:now,spreadChanges:now.map((v,i)=>v-before[i]),checks,gaps:now.map((value,i)=>({name:i?'SMA50 / SMA200':'SMA20 / SMA50',value,change:value-before[i],improvingDays:counts[i]})),events:events.filter(e=>recent.length-1-e.index<10).slice(-5)};
 if(!aligned(last)&&lost)return {...base,state:'warning',label:reverse(last)?'정배열 이탈 · 역배열':'정배열 이탈 · 재확인',detail:lost.day+' 정배열 이탈 이후 아직 복귀하지 않았습니다. 최근 5거래일 경고를 유지합니다.'};
 if(anchor<0)return {...base,state:'neutral',label:aligned(last)?held>=rules.holdDays?'정배열 유지':'정배열 진입 · 출발 이력 미확인':reverse(last)?'역배열 진입':'역배열 출발 기록 없음',detail:'연속 유효 이력 '+recent.length+'개에서 이전 역배열이 없어 역배열→정배열 전환으로 단정하지 않습니다.'};
 if(aligned(last))return {...base,state:held>=rules.holdDays&&rising?'confirmed':'watch',label:held>=rules.holdDays&&rising?'역배열→정배열 전환 확인':held<rules.holdDays?'정배열 진입 · 유지 확인 중':'정배열 진입 · 기울기 재확인',detail:'이전 역배열 '+base.anchorDay+' · 정배열 '+held+'거래일 연속. '+(held<rules.holdDays?'3거래일 유지까지 '+(rules.holdDays-held)+'거래일이 더 필요합니다.':rising?'3거래일 유지와 단중기선 상승을 충족했습니다.':'SMA20·50의 5거래일 상승을 추가 확인합니다.')};
 if(reverse(last)){
  if(retreat)return {...base,state:'warning',label:'전환 후퇴 · 역배열',detail:retreat.day+' 회복 후 역배열로 되돌아왔습니다. 최근 5거래일 후퇴 경고를 유지합니다.'};
  return {...base,state:improving?'preparing':'neutral',label:improving?'역배열 완화 · 전환 준비':checks.slice(0,4).every(c=>c.pass)?'역배열 개선 후보 · 지속 확인':'역배열 유지',detail:improving?'아직 역배열이지만 단중기선 상승·간격 개선·최근 개선 지속성을 충족했습니다.':'역배열을 유지합니다. 펼친 판단 근거에서 아직 부족한 조건을 확인하세요.'};
 }
 return {...base,state:improving&&upPairs>0?'progress':'watch',label:improving&&upPairs>0?'정배열 전환 진행':checks.slice(0,4).every(c=>c.pass)?'전환 후보 · 지속 확인':'전환 둔화 · 재확인',detail:'이전 역배열 '+base.anchorDay+' · '+(improving?'단중기선 상승과 간격 개선이 이어지지만 완전한 정배열은 아닙니다.':'일부 순서는 바뀌었지만 상승·간격 개선·지속성 조건을 더 확인해야 합니다.')};
}
function indexMaAlignment(row,asOf,calendar){
 const missing=reason=>({missing:true,reason});
 if(!['지수','대형주'].includes(row?.group)||row.market_region==='ASIA'||row.status!=='ok'||row.collection_state==='retained')return missing('종목 수집 상태 확인 필요');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf||''))return missing('마감 기준일 확인 필요');
 const seen=new Set(),bars=[];
 for(const b of Array.isArray(row.history)?row.history:[]){
  if(!b||!Number.isFinite(b.time))return missing('일봉 날짜 확인 필요');
  const d=new Date(b.time*1000);if(!Number.isFinite(d.getTime()))return missing('일봉 날짜 확인 필요');
  const day=d.toISOString().slice(0,10);if(day>asOf)continue;
  if(seen.has(day))return missing('중복 일봉 확인 필요');seen.add(day);bars.push({...b,day});
 }
 bars.sort((a,b)=>a.time-b.time);const last=bars.at(-1);
 if(!last||last.day!==asOf)return missing('최근 마감 거래일 이력 필요');
 if(!Number.isFinite(last.close)||last.close<=0)return missing('마감 종가 확인 필요');
 const sessionDays=calendar?maSessionDays(asOf,MA_TRANSITION_RULES.lookback,calendar):null;
 const byDay=new Map(bars.map(b=>[b.day,b]));
 // Calendar-backed holes stay explicit, rather than shifting the five-session comparison.
 const ordered=sessionDays?sessionDays.slice().reverse().map(day=>byDay.get(day)||{day}):bars;
 const previous=ordered.at(-1-MA_TRANSITION_RULES.slopeDays);
 const sameRowDay=typeof row.bar_time_utc==='string'&&row.bar_time_utc.slice(0,10)===asOf;
 const lines=[20,50,200].map(period=>{
  const key='sma'+period,value=Number.isFinite(last[key])?last[key]:sameRowDay?row[key]:null,prior=previous?.[key];
  const ready=Number.isFinite(value)&&value>0,slope=ready&&Number.isFinite(prior)&&prior>0?(value/prior-1)*100:null;
  return {period,key,value:ready?value:null,slope,direction:slope===null?'이력 부족':maCompare(value,prior)>0?'상승':maCompare(value,prior)<0?'하락':'보합'};
 });
 if(lines.some(l=>l.value===null))return missing('SMA20·50·200 값 필요 · 장기 이력 부족 가능');
 const [a,b,c]=lines.map(l=>l.value),tied=!maCompare(a,b)||!maCompare(a,c)||!maCompare(b,c),label=tied?'접점 배열':a>b&&b>c?'정배열':a<b&&b<c?'역배열':'혼조 배열';
 const sorted=[...lines].sort((x,y)=>y.value-x.value),order=sorted.map((l,i)=>'SMA'+l.period+(i<2?(!maCompare(l.value,sorted[i+1].value)?' = ':' > '):'')).join('');
 const slopeLabel=lines.some(l=>l.slope===null)?'기울기 이력 부족':lines.every(l=>l.direction==='상승')?'세 이평선 모두 상승':lines.every(l=>l.direction==='하락')?'세 이평선 모두 하락':lines.every(l=>l.direction==='보합')?'세 이평선 보합':'기울기 혼조';
 const close=last.close,pricePosition=close>sorted[0].value?'종가가 세 이평선 위':close<sorted[2].value?'종가가 세 이평선 아래':'종가가 이평선 사이 또는 접점';
 const transition=maAlignmentTransition(ordered);
 return {missing:false,label,order,lines,slopeLabel,pricePosition,day:asOf,transition};
}
// MA_ALIGNMENT_MODEL_END
function maTransitionEvidenceHtml(t){
 if(!t.checks?.length)return '';
 return '<details class="ma-transition-evidence"><summary>전환 판단 근거와 최근 변화</summary><p>연속 유효 이력 '+t.observed+'개 · 이전 역배열 '+esc(t.anchorDay||'확인 안 됨')+' · 정배열 '+t.held+'거래일 연속</p><p>아래는 준비·진행 조건입니다. 전환 확인은 정배열 3거래일 유지와 단중기선 상승을 별도로 판단합니다.</p><ul class="ma-transition-checks">'+t.checks.map(c=>'<li><span>'+esc(c.name)+'</span><strong>'+(c.pass?'충족':'미충족')+'</strong></li>').join('')+'</ul><table class="detail-metrics"><caption>이평선 간격 · 음수는 앞선 이평선이 아래에 있음</caption><thead><tr><th scope="col">간격</th><th scope="col">현재</th><th scope="col">5거래일 변화</th></tr></thead><tbody>'+t.gaps.map(g=>'<tr><th scope="row">'+esc(g.name)+'</th><td>'+pct(g.value)+'</td><td>'+num(g.change,3)+'%p<br><small>최근 3일 중 '+g.improvingDays+'일 개선</small></td></tr>').join('')+'</tbody></table><h4>최근 10거래일 변화</h4>'+(t.events.length?'<ol class="ma-transition-events">'+t.events.map(e=>'<li><time>'+esc(e.day)+'</time> '+esc(e.text)+'</li>').join('')+'</ol>':'<p>새로운 교차·배열 변화가 없습니다.</p>')+'</details>';
}
function indexMaAlignmentHtml(row){
 if(!['지수','대형주'].includes(row?.group)||row.market_region==='ASIA')return '';
 const health=collectionHealth(data,Date.now()),r=health.invalid||health.late||!health.expectedDay?{missing:true,reason:'수집 시각·최근 마감 거래일 확인 필요'}:indexMaAlignment(row,health.expectedDay,typeof marketHolidays==='undefined'?undefined:marketHolidays);
 if(r.missing)return '<section class="indicator-card ma-alignment"><h3>이평선 배열 확인 보류</h3><p>'+esc(r.reason)+'</p></section>';
 return '<section class="indicator-card ma-alignment"><div class="ma-alignment-layout"><div class="ma-alignment-summary"><h3>이평선 배열 · '+esc(r.label)+'</h3><p class="ma-alignment-order">'+esc(r.order)+'</p><p>'+esc(r.slopeLabel)+'</p><p>'+esc(r.pricePosition)+'</p><div class="ma-transition" data-state="'+esc(r.transition.state)+'" aria-label="역배열에서 정배열 전환 단계"><strong>'+esc(r.transition.label)+'</strong><p>'+esc(r.transition.detail)+'</p></div><small>기준 '+esc(r.day)+' 마감</small></div><table class="detail-metrics ma-alignment-metrics"><caption>이평선 값과 5거래일 전 대비 변화율 · '+esc(row.unit||'원본 단위')+'</caption><colgroup><col style="width:25%"><col style="width:30%"><col style="width:45%"></colgroup><thead><tr><th scope="col">이평선</th><th scope="col">기준값</th><th scope="col">5거래일 기울기</th></tr></thead><tbody>'+r.lines.map(l=>'<tr><th scope="row">SMA'+l.period+'</th><td>'+num(l.value)+'</td><td class="'+cls(l.slope)+'">'+esc(l.direction)+(l.slope===null?'':' · '+pct(l.slope))+'</td></tr>').join('')+'</tbody></table></div>'+maTransitionEvidenceHtml(r.transition)+'<details class="ma-alignment-method"><summary>배열 판정 기준</summary><p>정배열은 SMA20 &gt; SMA50 &gt; SMA200, 역배열은 반대입니다. 같은 값이 있으면 접점, 나머지는 혼조입니다. 배열과 기울기는 별개이며 당일 골든·데드크로스나 향후 상승을 보장하지 않습니다.</p><p>전환은 최근 최대 90개의 연속 유효 마감 일봉에서 이전 역배열을 추적합니다. 최소 20개가 필요하며 자료 공백·이평선 누락 이전과는 연결하지 않습니다. 준비·진행은 SMA20·50의 5거래일 상승, 20/50·50/200 간격의 5거래일 개선과 각각 최근 3거래일 중 2일 이상의 개선을 함께 요구합니다. 하루만 개선되면 후보로 구분합니다.</p><p>정배열 3거래일 유지와 단중기선의 5거래일 상승이면 전환 확인입니다. 최근 정배열 이탈·회복 후 역배열 재진입 경고는 발생일 포함 5거래일 표시하고, 정배열 복귀 시 이탈 경고는 종료합니다. 간격 = (앞선 평균 / 뒤 평균 − 1) × 100, 변화는 %p입니다. 변화 목록은 최근 10거래일 중 마지막 5건입니다. 조건·기간은 자체 규칙으로 백테스트되지 않았습니다.</p></details></section>';
}
