export const rallyIndices = {
  '^GSPC': {name:'S&P 500', source:'https://en.wikipedia.org/wiki/List_of_S%26P_500_companies'},
  '^NDX': {name:'나스닥100', source:'https://www.nasdaq.com/market-activity/quotes/nasdaq-ndx-index'},
};

const day = bar => new Date(bar.time * 1000).toISOString().slice(0,10);
const positive = value => Number.isFinite(value) && value > 0;
const average = values => values.reduce((sum,value) => sum + value,0) / values.length;
const result = (status, detail) => ({status,detail});
const unknown = detail => result('unknown',detail);
const fixed = value => value.toFixed(2);

function aligned(bars, dates) {
  if (!dates.length) return [];
  const byDay = new Map((bars || []).map(bar => [day(bar),bar]));
  const ordered = dates.map(date => byDay.get(date));
  return ordered.every(bar => bar && positive(bar.close)) ? ordered : [];
}

function memberEvidence(dates, members, quotes) {
  const recent = dates.slice(-70);
  const year = dates.slice(-342);
  const breakout = {valid:0, events:0, held:0, continued:0};
  const breadth = year.slice(252).map(date => ({day:date,valid:0,highs:0,lows:0}));
  const groups = {};
  for (const {symbol,sector} of members) {
    const bars = quotes.get(symbol);
    const local = aligned(bars,recent);
    if (local.length === 70 && local.every(bar => positive(bar.high))) {
      breakout.valid++;
      // Only mature breakouts from the last 9 sessions, with 3 complete sessions to assess.
      for (let i=61; i<local.length-3; i++) {
        const resistance = Math.max(...local.slice(i-60,i).map(bar => bar.high));
        const previousResistance = Math.max(...local.slice(i-61,i-1).map(bar => bar.high));
        if (local[i].close <= resistance || local[i-1].close > previousResistance) continue;
        breakout.events++;
        const after = local.slice(i+1,i+4);
        if (after.every(bar => bar.close >= resistance)) {
          breakout.held++;
          if (after.at(-1).close > local[i].close) breakout.continued++;
        }
        break;
      }
    }
    const group = ['Information Technology','Communication Services'].includes(sector) ? sector : null;
    if (group) {
      const values = groups[group] ??= {expected:0, returns:[]};
      values.expected++;
      const window = aligned(bars,dates.slice(-21));
      if (window.length===21) values.returns.push((window.at(-1).close/window[0].close-1)*100);
    }
    const byDay = new Map((bars || []).map(bar => [day(bar),bar]));
    const annual = year.map(date => byDay.get(date));
    for (let i=252; i<annual.length; i++) {
      const current = annual[i];
      if (!current || !positive(current.high) || !positive(current.low)) continue;
      let high=-Infinity, low=Infinity, complete=true;
      for (let j=i-252; j<i; j++) {
        const prior=annual[j];
        if (!prior || !positive(prior.high) || !positive(prior.low)) {
          complete=false;
          break;
        }
        high=Math.max(high,prior.high);
        low=Math.min(low,prior.low);
      }
      if (!complete) continue;
      const counts=breadth[i-252];
      counts.valid++;
      if (current.high>high) counts.highs++;
      if (current.low<low) counts.lows++;
    }
  }
  return {breakout, breadth, groups};
}

function priceQuality(bars) {
  const window = bars.slice(-11);
  const ranges = [];
  const gaps = [];
  const dips = [];
  for (let i=1;i<window.length;i++) {
    const bar = window[i], prior = window[i-1].close;
    ranges.push(positive(bar.high)&&positive(bar.low) ? (bar.high-bar.low)/prior*100 : null);
    gaps.push(positive(bar.open) ? Math.abs(bar.open/prior-1)*100 : null);
    if (i >= window.length-5) dips.push(positive(bar.low) ? {dip:1-bar.low/prior,recovery:(bar.close-bar.low)/(prior-bar.low)} : null);
  }
  const compare = (values, gap=false) => {
    if (values.length!==10 || values.some(v => v===null)) return unknown('비교에 필요한 완료 일봉 부족');
    const current = values.slice(-5), previous = values.slice(0,5);
    const a = average(current), b = average(previous);
    const count = group => group.filter(v => v>=0.5).length;
    const detail = '5일 평균 '+fixed(b)+'% → '+fixed(a)+'%'+(gap?' · 0.5% 이상 '+count(previous)+' → '+count(current)+'일':'');
    const improved = gap ? a<b && count(current)<count(previous) : a<b;
    const partly = gap ? a<b || count(current)<count(previous) : false;
    return result(improved && current.at(-1)<=b ? 'met' : improved || partly ? 'forming' : 'not_met', detail);
  };
  const selloffs = dips.filter(v => v?.dip >= .01);
  const recovered = selloffs.filter(v => v.recovery>=.75);
  const weakness = dips.length!==5 || dips.some(v=>v===null) ? unknown('최근 5거래일 저가 자료 부족') :
    !selloffs.length ? result('forming','최근 5거래일에 전일 종가 대비 1% 하락 시험 없음') :
      result(recovered.length===selloffs.length?'met':selloffs.at(-1).recovery<.75?'not_met':'forming',
        '전일 종가 대비 1% 이상 하락 '+selloffs.length+'일 중 '+recovered.length+'일 종가까지 낙폭 75% 회복');
  return {range:compare(ranges), gap:compare(gaps,true), weakness};
}

function completedWeeks(bars, referenceDays, cutoff, localDay) {
  const datesByWeek = new Map();
  for (const date of referenceDays) {
    const friday = new Date(date+'T12:00:00Z');
    friday.setUTCDate(friday.getUTCDate()+5-friday.getUTCDay());
    const end = friday.toISOString().slice(0,10);
    if (end>localDay || end===localDay && cutoff<end) continue;
    if (!datesByWeek.has(end)) datesByWeek.set(end,[]);
    datesByWeek.get(end).push(date);
  }
  return [...datesByWeek.values()].slice(1).map(dates => {
    const week = aligned(bars,dates);
    if (!week.length || !positive(week[0].open) || !week.every(b => positive(b.high)&&positive(b.low))) return null;
    return {open:week[0].open, close:week.at(-1).close, high:Math.max(...week.map(b=>b.high)), low:Math.min(...week.map(b=>b.low)), day:dates.at(-1)};
  });
}

export function assessRally({index, members, quotes, cutoff, localDay}) {
  const benchmark = (quotes.get(index)||[]).filter(bar => day(bar)<=cutoff);
  const asOf = benchmark.length ? day(benchmark.at(-1)) : null;
  const dates = benchmark.map(day);
  const {breakout,breadth,groups} = memberEvidence(dates,members,quotes);
  const coverage = (valid,total=members.length) => total>0 && valid/total>=.9;
  const recentBreakouts = !coverage(breakout.valid) ? unknown('돌파 판정 가능 '+breakout.valid+'/'+members.length+'종목') :
    !breakout.events ? result('forming','3거래일 검증을 마친 신규 돌파 없음 · '+breakout.valid+'/'+members.length+'종목 확인') :
      result(breakout.continued/breakout.events>=.6?'met':breakout.held/breakout.events>=.6?'forming':'not_met',
        '신규 돌파 '+breakout.events+'개 · 3일 유지 '+breakout.held+'개 · 후속 상승 '+breakout.continued+'개 · '+breakout.valid+'/'+members.length+'종목 확인');
  const indexReturn = benchmark.length>=21 ? (benchmark.at(-1).close/benchmark.at(-21).close-1)*100 : null;
  const groupsReviewed = Object.entries(groups).map(([name,g]) => {
    const excess = g.returns.map(v=>v-indexReturn);
    return {name,valid:g.returns.length,expected:g.expected,leads:coverage(g.returns.length,g.expected)&&Number.isFinite(indexReturn)&&average(excess)>0&&excess.filter(v=>v>0).length>excess.length/2};
  });
  const leading = groupsReviewed.filter(g=>g.leads).length;
  const groupDetails = groupsReviewed.map(g=>(g.name==='Information Technology'?'정보기술':'커뮤니케이션 서비스')+' '+g.valid+'/'+g.expected+(g.leads?' 주도':'')).join(' · ');
  const growth = groupsReviewed.length!==2 || groupsReviewed.some(g=>!coverage(g.valid,g.expected)) || indexReturn===null ?
    unknown('성장 업종 분류 또는 일봉 부족'+(groupDetails?' · '+groupDetails:'')) :
    result(leading===2?'met':leading===1?'forming':'not_met',groupDetails);
  const weeks = completedWeeks(benchmark,dates,cutoff,localDay);
  const w = weeks.at(-1);
  const weekly = w && w.high>w.low ? result(
    w.close>w.open && (w.close-w.open)/(w.high-w.low)>=.6 && (w.close-w.low)/(w.high-w.low)>=.75?'met':w.close>w.open?'forming':'not_met',
    w.day+' 완료 주봉 · 몸통 '+fixed((w.close-w.open)/(w.high-w.low)*100)+'% · 종가 위치 '+fixed((w.close-w.low)/(w.high-w.low)*100)+'%') : unknown('완료 주봉 OHLC 부족');
  function etf(symbol,period) {
    const series = completedWeeks(quotes.get(symbol),dates,cutoff,localDay).slice(-period-1);
    if (series.length!==period+1 || series.some(week=>!week)) return unknown(symbol+' 완료 주봉 '+(period+1)+'개 필요');
    const last=series.at(-1), previous=series.at(-2);
    const ma=average(series.slice(1).map(week=>week.close)), priorMa=average(series.slice(0,-1).map(week=>week.close));
    const declining=ma<priorMa;
    const status=symbol==='SMH'&&!declining ? 'forming' : last.close>ma ? 'met' : 'not_met';
    return result(status,last.day+' 주봉 종가 '+fixed(last.close)+' / '+period+'주선 '+fixed(ma)+' · '+(symbol==='SMH'?(declining?'4주선 하락 중':'4주선 하락 조건 해제'):last.close>ma?(previous.close<=priorMa?'이번 주 상향 회복':'30주선 위 유지'):'30주선 아래'));
  }
  const quality=priceQuality(benchmark);
  return {asOf, expected:members.length, classified:members.filter(m=>m.sector).length,
    breadth:breadth.map(item=>({...item,ready:coverage(item.valid)})),
    checks:{breakouts:recentBreakouts, range:quality.range, growth, gap:quality.gap, weekly, cibr:etf('CIBR',30), smh:etf('SMH',4), weakness:quality.weakness}};
}

const checkKeys=['breakouts','range','growth','gap','weekly','cibr','smh','weakness'];
export function publicRally(input) {
  if (input?.version!==1) return undefined;
  const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value||'') ? value : null;
  const count = value => Number.isInteger(value)&&value>=0&&value<=600 ? value : 0;
  const indices = Object.fromEntries(Object.keys(rallyIndices).flatMap(key => {
    const item=input.indices?.[key];
    if (!item || !date(item.asOf)) return [];
    const checks=Object.fromEntries(checkKeys.flatMap(check => {
      const value=item.checks?.[check];
      return ['met','forming','not_met','unknown'].includes(value?.status) ?
        [[check,{status:value.status,detail:String(value.detail||'').slice(0,240)}]] : [];
    }));
    const breadth=(Array.isArray(item.breadth)?item.breadth:[]).slice(-90).filter(row=>row&&date(row.day)).map(row=>({
      day:row.day, valid:count(row.valid), highs:count(row.highs), lows:count(row.lows), ready:row.ready===true,
    }));
    return [[key,{asOf:item.asOf,expected:count(item.expected),classified:count(item.classified),breadth,checks}]];
  }));
  return {version:1,indices};
}
