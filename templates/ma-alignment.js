// MA_ALIGNMENT_MODEL_START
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
 return {missing:false,label,order,lines,slopeLabel,pricePosition,day:asOf};
}
// MA_ALIGNMENT_MODEL_END
function indexMaAlignmentHtml(row){
 if(!['지수','대형주'].includes(row?.group)||row.market_region==='ASIA')return '';
 const health=collectionHealth(data,Date.now()),r=health.invalid||health.late||!health.expectedDay?{missing:true,reason:'수집 시각·최근 마감 거래일 확인 필요'}:indexMaAlignment(row,health.expectedDay);
 if(r.missing)return '<section class="indicator-card ma-alignment"><h3>이평선 배열 확인 보류</h3><p>'+esc(r.reason)+'</p></section>';
 return '<section class="indicator-card ma-alignment"><div class="ma-alignment-layout"><div class="ma-alignment-summary"><h3>이평선 배열 · '+esc(r.label)+'</h3><p class="ma-alignment-order">'+esc(r.order)+'</p><p>'+esc(r.slopeLabel)+'</p><p>'+esc(r.pricePosition)+'</p><small>기준 '+esc(r.day)+' 마감</small></div><table class="detail-metrics ma-alignment-metrics"><caption>이평선 값과 5거래일 전 대비 변화율 · '+esc(row.unit||'원본 단위')+'</caption><colgroup><col style="width:25%"><col style="width:30%"><col style="width:45%"></colgroup><thead><tr><th scope="col">이평선</th><th scope="col">기준값</th><th scope="col">5거래일 기울기</th></tr></thead><tbody>'+r.lines.map(l=>'<tr><th scope="row">SMA'+l.period+'</th><td>'+num(l.value)+'</td><td class="'+cls(l.slope)+'">'+esc(l.direction)+(l.slope===null?'':' · '+pct(l.slope))+'</td></tr>').join('')+'</tbody></table></div><details class="ma-alignment-method"><summary>배열 판정 기준</summary><p>정배열은 SMA20 &gt; SMA50 &gt; SMA200, 역배열은 반대입니다. 같은 값이 있으면 접점, 나머지는 혼조입니다. 기울기는 5거래일 전 대비 평균값 변화율입니다. 배열과 기울기는 별개이며 당일 골든·데드크로스나 내일 전환 확정을 뜻하지 않습니다.</p></details></section>';
}
