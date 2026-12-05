const followingSelection={KR:{scope:'all',state:'all'},US:{scope:'대형주',state:'all'}};
const followingConditionSelections={KR:new Set(),US:new Set()};
const followingMinimumCounts={KR:0,US:0};
const followingAlignmentSelections={KR:'all',US:'all'};
const followingRecoveryWindows={KR:3,US:3};
const followingExtensionCaps={KR:'all',US:'all'};
function followingConditionDefinitions(market,rules,window=3){
 const r=market==='KR'&&rules?rules:{medium:50,slow:200,slope_days:20,breakout_days:60,volume_days:20,volume_multiple:1.2,relative_days:20,relative_min_pct:0};
 const labels=['저점 안정 · 최근 5일 저점 유지와 변동폭 축소','직전 '+r.volume_days+'일 평균 거래량의 '+r.volume_multiple+'배 이상'];
 if(market==='KR')labels.push('소속 지수 대비 '+r.relative_days+'일 '+r.relative_min_pct+'%p 이상');labels.push(window===1?'20일 이평선(SMA20) 당일 상향 돌파':'SMA20 회복 · 최근 3거래일 돌파 후 위에서 유지');return labels;
}
function followingRecoveryValue(reading,window){return window===1?reading.sma20Cross:reading.sma20Recovery;}
function followingCheckValues(reading,window=3){const recovery=followingRecoveryValue(reading,window);return [typeof reading.baseStable==='boolean'?reading.baseStable:null,...(reading.checks||[]).slice(3),typeof recovery==='boolean'?recovery:null];}
function followingConditionsPass(reading,selected,minimum=0,window=3){
 if(!selected.length&&minimum===0)return true;
 if(reading?.missing!==false||!Array.isArray(reading.checks)||!Number.isInteger(minimum)||minimum<0)return false;
 const values=followingCheckValues(reading,window);
 return values.filter(v=>v===true).length>=minimum&&selected.every(i=>Number.isInteger(i)&&i>=0&&values[i]===true);
}
function selectedFollowingConditions(market){return [...followingConditionSelections[market]];}
function followingDefaultScope(market){return market==='KR'?'all':'대형주';}
function followingStateMatches(reading,state,window){
 switch(state){
  case 'all':return true;
  case 'base':return reading.baseStable===true;
  case 'recovery':return followingRecoveryValue(reading,window)===true;
  case 'exit':return reading.breached===true;
  default:return principleStatePass(reading,state);
 }
}
function followingFilterPredicate(market,rules){
 const query=$('following-search').value.trim().toLowerCase(),scope=$('following-scope').value,state=$('following-state').value;
 const selected=selectedFollowingConditions(market),minimum=followingMinimumCounts[market],window=followingRecoveryWindows[market];
 const alignment=followingAlignmentSelections[market],extension=followingExtensionCaps[market];
 return (row,reading)=>(scope==='all'||(market==='KR'?row.market:row.group)===scope)
  && (!query||(row.symbol+' '+row.name).toLowerCase().includes(query))
  && followingStateMatches(reading,state,window) && followingConditionsPass(reading,selected,minimum,window)
  && followingAlignmentPass(reading,market,rules,alignment) && followingExtensionPass(reading,market,rules,extension);
}
function renderFollowingApplied(market,selected,minimum){
 const labels=['저점 안정','거래량',...(market==='KR'?['상대강도']:[]),'SMA20 회복'];
 const summary=$('following-applied');
 const controls=[['following-scope',followingDefaultScope(market)],['following-state','all'],['following-alignment','all'],['following-extension-cap','all']];
 const chips=controls.flatMap(([id,defaultValue])=>{const control=$(id);return control.value===defaultValue?[]:[control.selectedOptions[0]?.textContent].filter(Boolean);});
 if(followingRecoveryWindows[market]===1)chips.push('SMA20 당일 기준');
 if(minimum>0)chips.push('최소 '+minimum+'개 충족');
 chips.push(...selected.map(i=>labels[i]));
 const markup=chips.map(label=>'<span>'+esc(label)+'</span>').join('');
 if(summary.dataset.chips!==markup){summary.innerHTML=markup;summary.dataset.chips=markup;}
 summary.hidden=chips.length===0;
 $('following-condition-count').textContent=chips.length?' · '+chips.length+'개 적용':'';
}
function renderFollowingFilters(market,rules){
 const {scope,state}=followingSelection[market];
 $('following-scope').value=scope;$('following-state').value=state;
 const labels=followingConditionDefinitions(market,rules,followingRecoveryWindows[market]),selected=selectedFollowingConditions(market),el=$('following-condition-options'),minimum=followingMinimumCounts[market],countControl=$('following-min-count');
 if(countControl.dataset.market!==market){countControl.innerHTML='<option value="0">전체 · 개수 제한 없음</option>'+labels.map((_,i)=>'<option value="'+(i+1)+'">'+(i+1)+'개 이상 충족</option>').join('');countControl.dataset.market=market;}countControl.value=String(minimum);$('following-alignment').value=followingAlignmentSelections[market];$('following-recovery-window').value=String(followingRecoveryWindows[market]);$('following-extension-cap').value=followingExtensionCaps[market];
 const key=JSON.stringify({market,labels,selected});
 if(el.dataset.filterKey!==key){el.innerHTML=labels.map((label,i)=>'<label class="following-condition"><input type="checkbox" data-following-condition="'+i+'"'+(selected.includes(i)?' checked':'')+'><span>'+esc(label)+'</span></label>').join('');el.dataset.filterKey=key;}
 renderFollowingApplied(market,selected,minimum);
}
function initFollowingFilters(){
 const panel=$('following-condition-filter');
 panel.addEventListener('input',event=>{if(event.target.id==='following-search')renderFollowing();});
 panel.addEventListener('change',event=>{
  const control=event.target,market=$('following-market').value,value=control.value;
  switch(control.id){
   case 'following-market':updateFreshness();return;
   case 'following-scope':followingSelection[market].scope=value;break;
   case 'following-state':followingSelection[market].state=value;break;
   case 'following-limit':break;
   case 'following-recovery-window':followingRecoveryWindows[market]=Number(value);break;
   case 'following-extension-cap':followingExtensionCaps[market]=value;break;
   case 'following-alignment':followingAlignmentSelections[market]=value;break;
   case 'following-min-count':followingMinimumCounts[market]=Number(value);break;
   default:{
    if(control.dataset.followingCondition===undefined)return;
    const index=Number(control.dataset.followingCondition),selected=followingConditionSelections[market];
    if(control.checked)selected.add(index);else selected.delete(index);
    renderFollowing();
    panel.querySelector('[data-following-condition="'+index+'"]').focus({preventScroll:true});
    return;
   }
  }
  renderFollowing();
 });
 $('following-condition-reset').addEventListener('click',()=>{
  const market=$('following-market').value;
  followingConditionSelections[market].clear();followingMinimumCounts[market]=0;followingAlignmentSelections[market]='all';followingRecoveryWindows[market]=3;followingExtensionCaps[market]='all';
   followingSelection[market]={scope:followingDefaultScope(market),state:'all'};$('following-search').value='';$('following-limit').value='50';
  renderFollowing();
 });
}

function followingStateTone(reading){
 if(reading?.missing)return 'muted';
 if(reading?.inverseBase?.watch)return 'trend';
 if(reading?.entryPrinciples)return reading.agreement?.entry?'positive':reading.entryPrinciples.alignment==='mixed'||reading.agreement?.conflict?'caution':'neutral';
 const state=reading?.stage||'관찰 계산 대기';
 return state==='이탈 점검'?'danger':state.includes('주의')?'caution':state.includes('20일선 회복')?'positive':state.includes('저점 안정')||state==='20일선 위 유지'?'trend':'neutral';
}
function followingStateBadge(reading){return '<span class="following-state tone-'+followingStateTone(reading)+'">'+esc(reading?.state||'분석 보류')+'</span>';}
function followingCheckSummary(reading,market){
 const labels=['저점 안정','거래량',...(market==='KR'?['상대강도']:[]),'20일선 회복'];
 if(reading.missing)return '<span class="following-check-summary is-missing">조건 판정 보류</span>';
 const values=followingCheckValues(reading,followingRecoveryWindows[market]),count=labels.filter((_,i)=>values[i]===true).length;
 return '<span class="following-check-summary"><span class="following-check-count">조건 '+count+' / '+labels.length+' 충족</span><span class="following-mini-checks">'+labels.map((label,i)=>'<span class="'+(values[i]===true?'met':'waiting')+'">'+(values[i]===true?'✓ ':values[i]===null?'? ':'− ')+label+'</span>').join('')+'</span></span>';
}
function followingCheckList(reading,labels,market){
 const values=followingCheckValues(reading,followingRecoveryWindows[market]);
 return '<h3>추세 조건 확인</h3><ul class="research-checks following-check-list">'+labels.map((label,i)=>'<li class="'+(values[i]===true?'met':'waiting')+'"><b>'+(values[i]===true?'✓ 충족':values[i]===null?'? 미확인':'− 대기')+'</b><span>'+esc(label)+'</span></li>').join('')+'</ul>';
}

function followingObservationReading(reading,row,market){return row?principleReading(reading,row,market):reading?.missing?reading:{...reading,state:reading?.stage||'관찰 계산 대기'};}
function followingExtensionPass(reading,market,rules,cap){if(cap==='all')return true;const d=followingDistance(reading,market,rules);return !!d&&d.value<=Number(cap)+1e-9&&(cap!=='3'||d.value>=-2-1e-9);}
function followingBaseDetail(reading,unit){
 if(typeof reading.baseStable!=='boolean')return '<p class="research-meta">저점 안정 계산은 데이터 갱신 후 확인됩니다.</p>';
 const money=v=>num(v,unit==='KRW'?0:2)+(unit==='KRW'?'원':' '+esc(unit));
 return '<details class="following-base-detail"><summary>저점 안정 판정 근거 · '+(reading.baseStable?'충족':'대기')+'</summary><p>최근 5일 최저가 '+money(reading.baseRecentLow)+' / 이전 5일 최저가 '+money(reading.basePreviousLow)+'</p><p>최근 5일 변동폭 '+num(reading.baseRecentRangePct)+'% / 이전 5일 '+num(reading.basePreviousRangePct)+'%</p><p>최근 저점 ≥ 이전 저점, 최근 변동폭 ≤ 이전 변동폭을 모두 확인합니다. 변동폭 = (최고가 − 최저가) ÷ 기간 평균 종가 × 100. 완료 10거래일을 겹치지 않는 두 구간으로 나눕니다.</p></details>';
}
