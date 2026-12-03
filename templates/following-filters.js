const followingConditionSelections={KR:new Set(),US:new Set()};
function followingConditionDefinitions(market,rules){
 const r=market==='KR'&&rules?rules:{medium:50,slow:200,slope_days:20,breakout_days:60,volume_days:20,volume_multiple:1.2,relative_days:20,relative_min_pct:0};
 const labels=['종가 > SMA'+r.medium+' > SMA'+r.slow,'SMA'+r.medium+'·'+r.slow+' 모두 '+r.slope_days+'거래일 전보다 상승','직전 '+r.breakout_days+'일 고가 돌파','직전 '+r.volume_days+'일 평균 거래량의 '+r.volume_multiple+'배 이상'];
 if(market==='KR')labels.push('소속 지수 대비 '+r.relative_days+'일 '+r.relative_min_pct+'%p 이상');labels.push('20일 이평선(SMA20) 상향 돌파');return labels;
}
function followingCheckValues(reading){return [...(reading.checks||[]),typeof reading.sma20Cross==='boolean'?reading.sma20Cross:null];}
function followingConditionsPass(reading,selected){
 if(!selected.length)return true;
 return reading?.missing===false&&Array.isArray(reading.checks)&&selected.every(i=>Number.isInteger(i)&&i>=0&&followingCheckValues(reading)[i]===true);
}
function selectedFollowingConditions(market){return [...followingConditionSelections[market]];}
function renderFollowingFilters(market,rules){
 const labels=followingConditionDefinitions(market,rules),selected=selectedFollowingConditions(market),el=$('following-condition-options');
 const key=JSON.stringify({market,labels,selected});
 if(el.dataset.filterKey!==key){el.innerHTML=labels.map((label,i)=>'<label class="following-condition"><input type="checkbox" data-following-condition="'+i+'"'+(selected.includes(i)?' checked':'')+'><span>'+esc(label)+'</span></label>').join('');el.dataset.filterKey=key;}
 $('following-condition-count').textContent='선택 '+selected.length+'개 · 모두 충족하는 종목 표시';$('following-condition-reset').disabled=selected.length===0;
}
function initFollowingFilters(){
 $('following-condition-options').addEventListener('change',e=>{const input=e.target.closest('input[data-following-condition]');if(!input)return;const market=$('following-market').value,i=Number(input.dataset.followingCondition),count=followingConditionDefinitions(market,data.korea_screen?.config?.rules).length;if(!Number.isInteger(i)||i<0||i>=count)return;
  if(input.checked)followingConditionSelections[market].add(i);else followingConditionSelections[market].delete(i);
  renderFollowing();$('following-condition-options').querySelector('[data-following-condition="'+i+'"]').focus({preventScroll:true});
 });
 $('following-condition-reset').addEventListener('click',()=>{followingConditionSelections[$('following-market').value].clear();renderFollowing();});
}

function followingStateTone(reading){
 if(reading?.missing)return 'muted';
 const state=reading?.state||'';
 return state==='이탈 점검'?'danger':state.includes('주의')?'caution':state==='돌파 확인'?'positive':state==='추세 유지'||state==='돌파 대기'||state==='돌파 · 거래량 대기'?'trend':'neutral';
}
function followingStateBadge(reading){return '<span class="following-state tone-'+followingStateTone(reading)+'">'+esc(reading?.state||'분석 보류')+'</span>';}
function followingCheckSummary(reading,market){
 const labels=['배열','기울기','돌파','거래량',...(market==='KR'?['상대강도']:[]),'20일선 돌파'];
 if(reading.missing)return '<span class="following-check-summary is-missing">조건 판정 보류</span>';
 const values=followingCheckValues(reading),count=labels.filter((_,i)=>values[i]===true).length;
 return '<span class="following-check-summary"><span class="following-check-count">조건 '+count+' / '+labels.length+' 충족</span><span class="following-mini-checks">'+labels.map((label,i)=>'<span class="'+(values[i]===true?'met':'waiting')+'">'+(values[i]===true?'✓ ':values[i]===null?'? ':'− ')+label+'</span>').join('')+'</span></span>';
}
function followingCheckList(reading,labels){
 const values=followingCheckValues(reading);
 return '<h3>추세 조건 확인</h3><ul class="research-checks following-check-list">'+labels.map((label,i)=>'<li class="'+(values[i]===true?'met':'waiting')+'"><b>'+(values[i]===true?'✓ 충족':values[i]===null?'? 미확인':'− 대기')+'</b><span>'+esc(label)+'</span></li>').join('')+'</ul>';
}
