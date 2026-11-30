// NEXT_SESSION_MODEL_START
function nextIndexSession(day,holidays){
 const d=new Date(day+'T12:00:00Z');
 if(!Number.isFinite(d.getTime()))return null;
 for(let i=0;i<14;i++){
  d.setUTCDate(d.getUTCDate()+1);
  const year=d.getUTCFullYear(),key=d.toISOString().slice(0,10);
  if(!holidays[year])return null;
  if(![0,6].includes(d.getUTCDay())&&!holidays[year].includes(key.slice(5)))return key;
 }
 return null;
}
function nextSessionProjection(row,asOf){
 const missing=reason=>({symbol:row?.symbol,name:row?.name,missing:true,reason});
 if(row?.group!=='지수'||row.status!=='ok')return missing('지수 수집 상태 확인 필요');
 const seen=new Set(),bars=[];
 for(const b of Array.isArray(row.history)?row.history:[]){
  if(!b||!Number.isFinite(b.time))return missing('일봉 날짜 확인 필요');
  const d=new Date(b.time*1000);if(!Number.isFinite(d.getTime()))return missing('일봉 날짜 확인 필요');
  const day=d.toISOString().slice(0,10);if(day>asOf)continue;
  if(seen.has(day)||!Number.isFinite(b.close)||b.close<=0)return missing('일봉 중복 또는 종가 오류');
  seen.add(day);bars.push({...b,day});
 }
 bars.sort((a,b)=>a.time-b.time);
 const last=bars.at(-1);
 if(!last||last.day!==asOf)return missing('최근 마감 거래일 일봉 필요');
 if(bars.length<50)return missing('최소 50개 마감 일봉 필요');
 const recent=bars.slice(-20);
 if(recent.some(b=>!Number.isFinite(b.high)||!Number.isFinite(b.low)||b.low<=0||b.high<b.close||b.low>b.close))return missing('최근 20개 일봉 고가·저가 확인 필요');
 const mean=p=>bars.slice(-p).reduce((s,b)=>s+b.close,0)/p;
 const remaining=p=>bars.slice(-(p-1)).reduce((s,b)=>s+b.close,0);
 const close=last.close,sma20=mean(20),sma50=mean(50),sum19=remaining(20),sum49=remaining(50);
 // x > next SMA(n) iff x > sum(previous n-1 closes)/(n-1).
 const ma20=sum19/19,ma50=sum49/49,high20=Math.max(...recent.map(b=>b.high)),low20=Math.min(...recent.map(b=>b.low));
 // x > outgoing close also makes the next moving average strictly rise.
 const upBoundary=Math.max(close,ma20,ma50,high20,bars.at(-20).close,bars.at(-50).close);
 const downBoundary=Math.min(close,ma20,ma50,low20,bars.at(-20).close,bars.at(-50).close);
 // Display conservative 0.01-point reference prices satisfying strict boundaries.
 const up=(Math.floor(upBoundary*100)+1)/100,down=(Math.ceil(downBoundary*100)-1)/100;
 if(down<=0||![ma20,ma50,up,down].every(Number.isFinite))return missing('계산 가능한 가격 범위 확인 필요');
 const change=x=>(x/close-1)*100;
 return {symbol:row.symbol,name:row.name,missing:false,day:asOf,close,sma20,sma50,ma20,ma50,high20,low20,up,down,upPct:change(up),downPct:change(down),ma20Pct:change(ma20),ma50Pct:change(ma50),state:close>sma20&&close>sma50?'20·50일 평균 위':close<sma20&&close<sma50?'20·50일 평균 아래':'평균선 사이',upSma20:(sum19+up)/20,upSma50:(sum49+up)/50,downSma20:(sum19+down)/20,downSma50:(sum49+down)/50};
}
function nextSessionIndices(rows,asOf){return (Array.isArray(rows)?rows:[]).filter(r=>r.group==='지수').map(r=>nextSessionProjection(r,asOf));}
// NEXT_SESSION_MODEL_END
function renderNextSession(){
 const el=$('next-session-monitor');if(!el)return;
 const health=collectionHealth(data,Date.now()),asOf=health.expectedDay;
 if(!asOf||health.invalid||health.late){el.innerHTML='<h3>다음 거래일 전환 조건 확인 보류</h3><p>수집 시각과 최근 마감 거래일을 확인한 뒤 계산합니다.</p>';return;}
 const next=nextIndexSession(asOf,marketHolidays),results=nextSessionIndices(data.rows,asOf);
 el.innerHTML='<div class="next-session-intro"><span class="eyebrow">NEXT SESSION / INDEX ONLY</span><h2>다음 거래일, 어디까지 움직여야 할까요?</h2><p>기준 종가 '+esc(asOf)+' · '+(next?'다음 거래일 '+esc(next):'다음 거래일 날짜는 달력 갱신 후 확인')+' · 개별 주식·ETF 제외</p><p>다음 종가가 바꾸는 이동평균과 최근 20일 고저 돌파를 역산한 조건부 시나리오입니다. 상승·하락 확률이나 목표가 예측은 아닙니다.</p></div><div class="next-session-grid">'+(results.length?results.map(r=>r.missing?'<article class="next-session-card"><h3>'+esc(r.name||r.symbol)+'</h3><p>'+esc(r.reason)+' · 가격 조건 산출 보류</p></article>':'<article class="next-session-card"><header><h3>'+esc(r.name)+'</h3><span>'+esc(r.state)+'</span></header><p>기준 종가 <strong>'+num(r.close)+'</strong> pt</p><div class="next-session-scenarios"><div><h4>상승 전환·추세 강화 후보</h4><strong>'+num(r.up)+' pt 이상</strong><span class="positive">'+pct(r.upPct)+' 이상</span><p>양봉 마감(종가 &gt; 시가) + 저가 '+num(r.low20)+' pt 이상 유지</p></div><div><h4>하락 전환·추세 약화 후보</h4><strong>'+num(r.down)+' pt 이하</strong><span class="negative">'+pct(r.downPct)+' 이하</span><p>음봉 마감(종가 &lt; 시가) · 장중 이탈만으로 판정하지 않음</p></div></div><dl class="next-session-levels"><div><dt>20일 평균 회복·유지 경계</dt><dd>'+num(r.ma20)+' pt · '+pct(r.ma20Pct)+'</dd></div><div><dt>50일 평균 회복·유지 경계</dt><dd>'+num(r.ma50)+' pt · '+pct(r.ma50Pct)+'</dd></div><div><dt>최근 20일 고가 / 저가</dt><dd>'+num(r.high20)+' / '+num(r.low20)+' pt</dd></div></dl><p class="next-session-foot">평균 경계는 반올림 참고값이며 엄격한 상회·하회가 필요합니다. 후보선은 0.01 pt 단위로 경계 밖에 표시합니다. 이미 같은 추세이면 전환보다 강화·약화로 해석하세요.</p></article>').join(''):'<p>시장개요 지수 자료가 없습니다.</p>')+'</div><details class="next-session-method"><summary>계산 기준과 다음 날 확인할 봉</summary><p>상승 후보선은 기준 종가, 다음 SMA20·SMA50 상회 경계, 최근 20일 고가, 20·50일 평균에서 다음에 빠질 종가 중 최댓값을 넘는 수준입니다. 하락 후보선은 같은 평균 경계·기준 종가·최근 20일 저가·빠질 종가 중 최솟값보다 낮은 수준입니다. 후보 종가에서는 두 평균선의 위치와 기울기가 함께 해당 방향으로 바뀝니다.</p><p>다음 SMA20 = (최근 19개 종가 합 + 다음 종가) / 20. 따라서 상회 경계는 최근 19개 종가의 평균입니다. SMA50은 최근 49개로 같은 방식으로 계산합니다. 정적인 오늘 평균선을 내일의 경계로 사용하지 않습니다. 최근 20일 고저는 기준일까지 완료된 일봉입니다.</p><p>봉 조건: 상승은 후보선 이상 종가·양봉·최근 저점 유지, 하락은 후보선 이하 종가·음봉입니다. 내일의 시가·저가·거래량은 아직 알 수 없으므로 가격 도달만으로 조건 충족을 선언하지 않습니다. 거래량과 이후 유지 여부는 기존 상승 전환 확인표에서 별도 확인합니다.</p><p>이 조건은 자체 기술적 규칙이며 백테스트된 예측모형이 아닙니다. 요구 등락률이 크더라도 달성 확률을 뜻하지 않습니다. 지수별 최소 50개 완료 일봉 및 최근 20개 고저가가 필요하며 중복·누락·오래된 마지막 봉은 산출을 보류합니다. 휴장일·특별휴장과 데이터 정정에 따라 날짜·가격이 바뀔 수 있습니다.</p><p><a href="https://www.tradingview.com/support/solutions/43000502589-moving-averages/" target="_blank" rel="noopener noreferrer">이동평균과 추세 해석 · TradingView</a></p></details>';
}
