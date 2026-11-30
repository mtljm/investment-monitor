// MA_ALIGNMENT_MODEL_START
function maAlignmentTransition(bars){
 const unknown=reason=>({label:'전환 판단 보류',detail:reason});
 const recent=bars.slice(-20),valid=b=>[b.sma20,b.sma50,b.sma200].every(v=>Number.isFinite(v)&&v>0);
 if(recent.length<20||recent.some(b=>!valid(b)))return unknown('최근 20개 마감 일봉의 SMA20·50·200 이력이 필요합니다.');
 const compare=(a,b)=>Math.abs(a-b)<=Math.max(a,b)*1e-12?0:a>b?1:-1;
 const pairs=b=>[compare(b.sma20,b.sma50),compare(b.sma50,b.sma200),compare(b.sma20,b.sma200)];
 const reverse=b=>pairs(b).every(v=>v<0),aligned=b=>pairs(b).every(v=>v>0);
 const last=recent.at(-1),prior=recent.at(-6),upPairs=pairs(last).filter(v=>v>0).length;
 const spread=b=>[(b.sma20/b.sma50-1)*100,(b.sma50/b.sma200-1)*100];
 const now=spread(last),before=spread(prior),improving=now.every((v,i)=>v>before[i])&&last.sma20>prior.sma20&&last.sma50>prior.sma50;
 let anchor=-1;for(let i=0;i<recent.length-1;i++)if(reverse(recent[i]))anchor=i;
 if(anchor<0)return {label:aligned(last)?'정배열 유지':'역배열 출발 기록 없음',detail:'최근 20개 마감 일봉에서 이전 역배열이 없어 역배열→정배열 전환으로 판정하지 않습니다.'};
 const anchorDay=recent[anchor].day,base={anchorDay,upPairs,spreads:now,spreadChanges:now.map((v,i)=>v-before[i])};
 if(aligned(last)){
  let held=0;for(let i=recent.length-1;i>=0&&aligned(recent[i]);i--)held++;
  return {...base,held,label:held>=3&&last.sma20>prior.sma20&&last.sma50>prior.sma50?'역배열→정배열 전환 확인':held<3?'정배열 진입 · 유지 확인 중':'정배열 진입 · 기울기 재확인',detail:'이전 역배열 '+anchorDay+' · 정배열 '+held+'거래일 연속. 3거래일 유지와 SMA20·50의 5거래일 상승을 함께 확인합니다.'};
 }
 if(reverse(last)){
  const retreated=recent.slice(anchor+1,-1).some(b=>pairs(b).some(v=>v>0));
  return {...base,label:retreated?'전환 후퇴 · 역배열':improving?'역배열 완화 · 전환 준비':'역배열 유지',detail:retreated?'역배열 이후 일부 순서가 개선됐다가 다시 역배열로 돌아왔습니다.':improving?'아직 역배열이지만 SMA20·50이 상승하고 두 이평선 간격이 5거래일 전보다 정배열 방향으로 개선됐습니다.':'단기·중기선 상승과 이평선 간격 개선 조건이 아직 함께 충족되지 않았습니다.'};
 }
 return {...base,label:improving&&upPairs>0?'정배열 전환 진행':'전환 둔화 · 재확인',detail:'이전 역배열 '+anchorDay+' · 정배열 방향 비교 '+upPairs+'/3개. '+(improving?'SMA20·50 상승과 두 간격 개선이 함께 나타났지만 완전한 정배열은 아닙니다.':'일부 순서는 바뀌었지만 SMA20·50 상승 또는 두 간격 개선 조건이 부족합니다.')};
}
function indexMaAlignment(row,asOf){
 const missing=reason=>({missing:true,reason});
 if(!['지수','대형주'].includes(row?.group)||row.market_region==='ASIA'||row.status!=='ok'||row.collection_state==='retained')return missing('종목 수집 상태 확인 필요');
 const seen=new Set(),bars=[];
 for(const b of Array.isArray(row.history)?row.history:[]){
  if(!b||!Number.isFinite(b.time))return missing('일봉 날짜 확인 필요');
  const d=new Date(b.time*1000);if(!Number.isFinite(d.getTime()))return missing('일봉 날짜 확인 필요');
  const day=d.toISOString().slice(0,10);if(day>asOf)continue;
  if(seen.has(day))return missing('중복 일봉 확인 필요');seen.add(day);bars.push({...b,day});
 }
 bars.sort((a,b)=>a.time-b.time);const last=bars.at(-1),previous=bars.at(-6);
 if(!last||last.day!==asOf)return missing('최근 마감 거래일 이력 필요');
 const sameRowDay=typeof row.bar_time_utc==='string'&&row.bar_time_utc.slice(0,10)===asOf;
 const lines=[20,50,200].map(period=>{
  const key='sma'+period,value=Number.isFinite(last[key])?last[key]:sameRowDay?row[key]:null,prior=previous?.[key];
  const ready=Number.isFinite(value)&&value>0,slope=ready&&Number.isFinite(prior)&&prior>0?(value/prior-1)*100:null;
  return {period,key,value:ready?value:null,slope,direction:slope===null?'이력 부족':slope>0?'상승':slope<0?'하락':'보합'};
 });
 if(lines.some(l=>l.value===null))return missing('SMA20·50·200 값 필요 · 장기 이력 부족 가능');
 const [a,b,c]=lines.map(l=>l.value),equal=(x,y)=>Math.abs(x-y)<=Math.max(x,y)*1e-12;
 const tied=equal(a,b)||equal(a,c)||equal(b,c),label=tied?'접점 배열':a>b&&b>c?'정배열':a<b&&b<c?'역배열':'혼조 배열';
 const ordered=[...lines].sort((x,y)=>y.value-x.value),order=ordered.map((l,i)=>'SMA'+l.period+(i<2?(equal(l.value,ordered[i+1].value)?' = ':' > '):'')).join('');
 const slopeLabel=lines.some(l=>l.slope===null)?'기울기 이력 부족':lines.every(l=>l.slope>0)?'세 이평선 모두 상승':lines.every(l=>l.slope<0)?'세 이평선 모두 하락':lines.every(l=>l.slope===0)?'세 이평선 보합':'기울기 혼조';
 const close=last.close,pricePosition=!Number.isFinite(close)||close<=0?'종가 확인 필요':close>ordered[0].value?'종가가 세 이평선 위':close<ordered[2].value?'종가가 세 이평선 아래':'종가가 이평선 사이 또는 접점';
 // Transition history uses stored complete-bar averages only, without row-level fallback.
 const transition=maAlignmentTransition(bars);
 return {missing:false,label,order,lines,slopeLabel,pricePosition,day:asOf,transition};
}
// MA_ALIGNMENT_MODEL_END
function indexMaAlignmentHtml(row){
 if(!['지수','대형주'].includes(row?.group)||row.market_region==='ASIA')return '';
 const health=collectionHealth(data,Date.now()),r=health.invalid||health.late||!health.expectedDay?{missing:true,reason:'수집 시각·최근 마감 거래일 확인 필요'}:indexMaAlignment(row,health.expectedDay);
 if(r.missing)return '<section class="indicator-card ma-alignment"><h3>이평선 배열 확인 보류</h3><p>'+esc(r.reason)+'</p></section>';
 return '<section class="indicator-card ma-alignment"><div class="ma-alignment-layout"><div class="ma-alignment-summary"><h3>이평선 배열 · '+esc(r.label)+'</h3><p class="ma-alignment-order">'+esc(r.order)+'</p><p>'+esc(r.slopeLabel)+'</p><p>'+esc(r.pricePosition)+'</p><div class="ma-transition" aria-label="역배열에서 정배열 전환 단계"><strong>'+esc(r.transition.label)+'</strong><p>'+esc(r.transition.detail)+'</p></div><small>기준 '+esc(r.day)+' 마감</small></div><table class="detail-metrics ma-alignment-metrics"><caption>이평선 값과 5거래일 전 대비 변화율 · '+esc(row.unit||'원본 단위')+'</caption><colgroup><col style="width:25%"><col style="width:30%"><col style="width:45%"></colgroup><thead><tr><th scope="col">이평선</th><th scope="col">기준값</th><th scope="col">5거래일 기울기</th></tr></thead><tbody>'+r.lines.map(l=>'<tr><th scope="row">SMA'+l.period+'</th><td>'+num(l.value)+'</td><td class="'+cls(l.slope)+'">'+esc(l.direction)+(l.slope===null?'':' · '+pct(l.slope))+'</td></tr>').join('')+'</tbody></table></div><details class="ma-alignment-method"><summary>배열 판정 기준</summary><p>정배열은 SMA20 &gt; SMA50 &gt; SMA200, 역배열은 반대입니다. 같은 값이 있으면 접점, 나머지는 혼조입니다. 기울기는 5거래일 전 대비 평균값 변화율입니다. 배열과 기울기는 별개이며 당일 골든·데드크로스나 내일 전환 확정을 뜻하지 않습니다. 전환 단계는 최근 20개 마감 일봉의 이전 역배열을 출발점으로 합니다. 전환 준비·진행은 SMA20·50의 5거래일 상승과 (SMA20/SMA50 − 1), (SMA50/SMA200 − 1) 두 간격의 개선을 함께 요구합니다. 정배열 3거래일 유지와 단중기선 상승이면 전환 확인입니다. 3개 비교는 20&gt;50, 50&gt;200, 20&gt;200이며 서로 독립적인 확률 점수가 아닙니다. 기간·조건은 자체 규칙으로 백테스트되지 않았으며 향후 상승을 보장하지 않습니다.</p></details></section>';
}
