import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {dailyMarketChart,fetchMarketJson} from './fetch-market.mjs';
import {normalizeDailyBars} from './data-normalization.mjs';
import {closedCutoff} from './market-confirmation.mjs';
import {assessRally,publicRally,rallyIndices} from './rally-quality.mjs';

const file = new URL('../reports/rally-quality.json',import.meta.url);
const nasdaqFeed='https://api.nasdaq.com/api/quote/list-type/nasdaq100';
const symbolPattern=/^[A-Z][A-Z0-9.\-]{0,14}$/;
const cellText=cell=>cell.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').trim();
const ticker=symbol=>symbol.replaceAll('.','-');

function validateMembers(symbols,min,max) {
  if (symbols.length<min || symbols.length>max || symbols.some(s=>typeof s!=='string'||!symbolPattern.test(s)) ||
    new Set(symbols.map(ticker)).size!==symbols.length) throw Error('지수 편입 목록 형식·개수 오류');
}
export function parseSp500(html) {
  const table=html.match(/<table\b[^>]*\bid=["']constituents["'][^>]*>[\s\S]*?<\/table>/i)?.[0]||'';
  const rows=[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row=>
    [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell=>cellText(cell[1]))).filter(cells=>cells.length);
  validateMembers(rows.map(cells=>cells[0]),495,510);
  if (rows.some(cells=>cells.length<4||!cells[2])) throw Error('S&P 500 업종 분류 누락');
  return rows.map(cells=>({symbol:ticker(cells[0]),sector:cells[2]}));
}
export function parseNasdaq100(input,sp500) {
  const rows=input?.data?.data?.rows;
  if (!Array.isArray(rows)||Number(input.data.totalrecords)!==rows.length) throw Error('나스닥100 편입 목록 누락');
  validateMembers(rows.map(row=>row.symbol),98,110);
  const sectors=new Map(sp500.map(row=>[row.symbol,row.sector]));
  return rows.map(row=>({symbol:ticker(row.symbol),sector:sectors.get(ticker(row.symbol))||null}));
}

async function fetchSource(url,format) {
  const response=await fetch(url,{headers:{'User-Agent':'investment-monitor/0.1','Accept':format==='json'?'application/json':'text/html'},signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('HTTP '+response.status);
  return response[format]();
}
async function barsFor(symbol) {
  const url='https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(symbol)+'?range=2y&interval=1d';
  const chart=dailyMarketChart(await fetchMarketJson(url),symbol);
  const q=chart.indicators.quote[0];
  return normalizeDailyBars(chart.timestamp.map((time,i)=>({
    time,open:q.open?.[i],high:q.high?.[i],low:q.low?.[i],close:q.close?.[i],
  }))).slice(-350);
}
function reportFailure(label,error) {
  console.warn(label+' 수집 실패 · '+(error?.message||'원인 확인 필요'));
  return [];
}

export async function collectRally({now=new Date(),source=fetchSource,collect=barsFor,existing=new Map(),budgetMs=180000}={}) {
  const deadline=Date.now()+budgetMs, cutoff=closedCutoff(now);
  const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',dateStyle:'short'}).format(now);
  const spRequest=source(rallyIndices['^GSPC'].source,'text').then(parseSp500).catch(error=>reportFailure('S&P 500 편입 목록',error));
  const ndxRequest=source(nasdaqFeed,'json').catch(error=>{reportFailure('나스닥100 편입 목록',error);return null;});
  const [sp500,nasdaq]=await Promise.all([spRequest,ndxRequest]);
  let ndx=[];
  try { if (nasdaq) ndx=parseNasdaq100(nasdaq,sp500); }
  catch (error) { reportFailure('나스닥100 편입 목록',error); }
  const sets={'^GSPC':sp500,'^NDX':ndx};
  // Fetch overlapping constituents once. Benchmarks and reference ETFs take priority.
  const symbols=[...new Set(['^GSPC','^NDX','CIBR','SMH',...ndx.map(r=>r.symbol),...sp500.map(r=>r.symbol)])];
  const quotes=new Map();
  let next=0;
  await Promise.all(Array.from({length:6},async()=>{
    while (next<symbols.length && Date.now()<deadline) {
      const symbol=symbols[next++];
      try {
        const bars=await collect(symbol);
        if (bars.length) quotes.set(symbol,bars);
      }
      catch { /* Coverage counters surface dropped or incomplete symbols. */ }
    }
  }));
  // The main collector runs first. Its canonical index candles remain usable if
  // this secondary fetch fails, including on deployments using a legacy snapshot.
  for (const [symbol,history] of existing) {
    const secondary=quotes.get(symbol);
    if (history.length && (!secondary?.length || history.at(-1).time>secondary.at(-1).time)) quotes.set(symbol,history);
  }
  console.log('랠리 자료 수집 '+quotes.size+'/'+symbols.length+'개 · S&P 500 편입 '+sp500.length+'개 · 나스닥100 편입 '+ndx.length+'개');
  return publicRally({version:1,indices:Object.fromEntries(Object.entries(sets).map(([index,members])=>
    [index,assessRally({index,members,quotes,cutoff,localDay})]))});
}

async function main() {
  const canonical=JSON.parse(await readFile(new URL('../reports/latest.json',import.meta.url),'utf8'));
  const existing=new Map(canonical.rows.filter(row=>Object.hasOwn(rallyIndices,row.symbol)&&row.status==='ok').map(row=>[row.symbol,row.history]));
  await writeFile(file,JSON.stringify(await collectRally({existing})));
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  main().catch(error=>{console.error(error.message);process.exitCode=1;});
}
