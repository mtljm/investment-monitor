function movingAverageTarget(close,levels){
 if(!Number.isFinite(close)||close<=0||!Array.isArray(levels)||levels.length!==3||levels.some(v=>!Number.isInteger(v.period)||v.period<=0||!Number.isFinite(v.price)||v.price<=0)||new Set(levels.map(v=>v.period)).size!==3)return null;
 const sorted=levels.map(v=>({...v,returnPct:(v.price/close-1)*100})).sort((a,b)=>a.price-b.price||a.period-b.period);
 const next=sorted.find(v=>v.price>close),target=next?{price:next.price,returnPct:next.returnPct,periods:sorted.filter(v=>v.price===next.price).map(v=>v.period)}:null;
 const gaps=sorted.slice(1).map((v,i)=>({from:sorted[i].period,to:v.period,amount:v.price-sorted[i].price,pct:(v.price/sorted[i].price-1)*100}));
 return {close,levels:sorted,target,gaps};
}
function followingMaPlan(reading,market,rules){
 if(!reading||reading.missing)return null;
 const r=rules||{fast:20,medium:50,slow:200};
 return movingAverageTarget(reading.close,market==='KR'?[{period:r.fast,price:reading.fast},{period:r.medium,price:reading.medium},{period:r.slow,price:reading.slow}]:[{period:20,price:reading.sma20},{period:50,price:reading.sma50},{period:200,price:reading.sma200}]);
}
function followingMaSummary(reading,market,rules){
 const distance=followingDistanceSummary(reading,market,rules),plan=followingMaPlan(reading,market,rules);
 if(!plan)return distance+'<small class="following-ma-summary">이평선 목표 계산 보류</small>';
 if(!plan.target)return distance+'<small class="following-ma-summary">현재가 위의 이평선 없음</small>';
 return distance+'<small class="following-ma-summary">다음 '+plan.target.periods.map(p=>'SMA'+p).join(' · ')+' · 가정 목표 <b>'+pct(plan.target.returnPct)+'</b></small>';
}
function followingMaDetail(reading,market,rules,unit){
 const plan=followingMaPlan(reading,market,rules),start=followingDistanceDetail(reading,market,rules,unit)+'<section class="following-ma-plan" aria-label="이평선 저항 가정과 목표수익률"><h3>다음 이평선까지의 목표수익률</h3>';
 if(!plan)return start+'<p>동일 기준일의 종가와 이평선 값이 부족해 목표 계산을 보류합니다.</p></section>';
 const money=v=>num(v,unit==='KRW'?0:2)+(unit==='KRW'?'원':' '+esc(unit));
 const target=plan.target,heading=target?'<div class="following-ma-target"><div><span>다음 저항 가정 · '+target.periods.map(p=>'SMA'+p).join(' · ')+'</span><strong>'+money(target.price)+'</strong></div><div><span>기준 종가 대비 목표수익률</span><strong>'+pct(target.returnPct)+'</strong></div></div>':'<p class="following-ma-empty">현재가가 모든 이평선 이상입니다. 위쪽 이평선이 없어 이 방식의 목표수익률을 정하지 않습니다.</p>';
 return start+heading+'<p class="research-meta">기준 종가 '+money(plan.close)+' · 목표수익률 = (다음 이평선 ÷ 기준 종가 − 1) × 100. 이평선에 도달하면 저항이 생길 수 있다고 가정하며, 수집 시점의 이평선 값을 고정한 참고치입니다. 이평선은 매일 변하며 저항·수익을 보장하지 않습니다.</p><div class="following-ma-tables"><table><caption>이평선 위치 · 가격이 낮은 순서</caption><thead><tr><th scope="col">기준선</th><th scope="col">가격</th><th scope="col">종가 대비</th></tr></thead><tbody>'+plan.levels.map(v=>'<tr'+(target&&v.price===target.price?' class="is-target"':'')+'><th scope="row">SMA'+v.period+(target&&v.price===target.price?'<small>다음 저항 가정</small>':'')+'</th><td>'+money(v.price)+'</td><td>'+pct(v.returnPct)+'</td></tr>').join('')+'</tbody></table><table><caption>인접 이평선 간 갭 · 낮은 선 대비</caption><thead><tr><th scope="col">구간</th><th scope="col">가격 차이</th><th scope="col">갭</th></tr></thead><tbody>'+plan.gaps.map(v=>'<tr><th scope="row">SMA'+v.from+' → SMA'+v.to+'</th><td>'+money(v.amount)+'</td><td>'+num(v.pct)+'%</td></tr>').join('')+'</tbody></table></div></section>';
}

function movingAverageDistance(close,ma){
 if(!Number.isFinite(close)||close<=0||!Number.isFinite(ma)||ma<=0)return null;
 const distance=(close/ma-1)*100;return Number.isFinite(distance)?distance:null;
}
function followingDistance(reading,market,rules){
 if(!reading||reading.missing||!/^\d{4}-\d{2}-\d{2}$/.test(reading.day||''))return null;
 const ma=market==='KR'?(Number.isFinite(reading.sma20)&&reading.sma20>0?reading.sma20:!rules||rules.fast===20?reading.fast:null):reading.sma20,value=movingAverageDistance(reading.close,ma);
 if(value===null)return null;
 const threshold=market==='KR'&&Number.isFinite(rules?.extension_pct)&&rules.extension_pct>0?rules.extension_pct:10;
 return {value,ma,close:reading.close,day:reading.day,threshold,expanded:value>threshold+1e-9};
}
function followingDistanceSummary(reading,market,rules){
 const d=followingDistance(reading,market,rules);
 if(!d)return '<small class="following-distance-summary">종가의 SMA20 이격 · 확인 보류</small>';
 return '<span class="following-distance-summary'+(d.expanded?' is-expanded':'')+'"><span>종가의 SMA20 이격 <b>'+pct(d.value)+'</b></span><small>'+esc(d.day)+' 완료 일봉'+(d.expanded?' · 이격 확대':'')+'</small></span>';
}
function followingDistanceDetail(reading,market,rules,unit){
 const d=followingDistance(reading,market,rules);
 if(!d)return '<section class="following-distance-panel"><h3>종가의 SMA20 이격</h3><p>동일 기준일의 완료 종가·SMA20 값이 부족해 계산을 보류합니다.</p></section>';
 const money=v=>num(v,unit==='KRW'?0:2)+(unit==='KRW'?'원':' '+esc(unit));
 return '<section class="following-distance-panel'+(d.expanded?' is-expanded':'')+'" aria-label="완료 종가 기준 SMA20 이격률"><h3>종가의 SMA20 이격</h3><p class="following-distance-date">'+esc(d.day)+' 완료 일봉 · 장중 가격 제외</p><strong class="following-distance-value">'+pct(d.value)+'</strong><p class="following-distance-position">'+(d.value>0?'20일선 위':d.value<0?'20일선 아래':'20일선과 동일')+(d.expanded?' · '+num(d.threshold,0)+'% 초과 · 차익실현 압력 관찰':'')+'</p><dl class="following-distance-prices"><div><dt>기준 종가</dt><dd>'+money(d.close)+'</dd></div><div><dt>같은 날 SMA20</dt><dd>'+money(d.ma)+'</dd></div></dl><p class="research-meta">이격률 = (기준 종가 ÷ SMA20 − 1) × 100. +는 이평선 위, −는 이평선 아래입니다. 목표수익률과 분모가 다릅니다. 차익실현 압력을 살펴보는 관찰값이며 자동 매도 조건에 포함하지 않습니다.</p></section>';
}

function followingMaAlignment(reading,market,rules){
 const plan=followingMaPlan(reading,market,rules);
 if(!plan)return 'unknown';
 const levels=[...plan.levels].sort((a,b)=>a.period-b.period),[fast,medium,slow]=levels.map(v=>v.price);
 return fast>medium&&medium>slow?'regular':fast<medium&&medium<slow?'inverse':'mixed';
}
function followingAlignmentPass(reading,market,rules,selection){return selection==='all'||followingMaAlignment(reading,market,rules)===selection;}
function followingAlignmentDisplay(reading,market,rules,detail=false){
 const value=followingMaAlignment(reading,market,rules),label={regular:'정배열',inverse:'역배열',mixed:'혼합 배열',unknown:'배열 확인 보류'}[value];
 const plan=followingMaPlan(reading,market,rules),levels=plan?[...plan.levels].sort((a,b)=>a.period-b.period):[];
 const order=levels.map(v=>'SMA'+v.period).join(value==='regular'?' > ':value==='inverse'?' < ':' · ');
 const badge='<span class="following-alignment is-'+value+'">'+label+'</span>';
 return detail?'<section class="following-alignment-detail"><h3>이평선 배열</h3>'+badge+'<p>'+esc(order||'동일 기준일의 이평선 값 확인 필요')+(value==='mixed'?' · 순서가 섞였거나 같은 값 포함':'')+'</p><p class="research-meta">완료 일봉의 단기·중기·장기 이평선 위치를 비교합니다. 6원칙 판정은 SMA20·50·200의 완전 정배열 또는 역배열을 필수로 확인하고, 혼조나 같은 값이 있으면 진입을 보류합니다. 보조 체크 개수와는 별개입니다.</p></section>':badge;
}
