import {readFile,writeFile,mkdir,appendFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {fetchMarketJson,dailyMarketChart} from './fetch-market.mjs';
import {normalizeDailyBars} from './data-normalization.mjs';
import {buildReleaseNotes} from './release-notes.mjs';
import {validateReadingNotes} from './reading-notes.mjs';
const read=path=>readFile(path,'utf8');
const safety=await read('templates/dashboard-safety.js');
const expected=vm.runInNewContext(safety+';expectedMarketDay()');
if(!expected)throw Error('미국 거래일 확인 필요');
async function price(symbol){
 const url='https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(symbol)+'?range=2y&interval=1d';
 const chart=dailyMarketChart(await fetchMarketJson(url),symbol);
 const quote=chart.indicators.quote[0];
 const bars=normalizeDailyBars(chart.timestamp.map((time,i)=>({time,close:quote.close[i],high:quote.high?.[i]})));
 const rows=bars.map(b=>({day:new Date(b.time*1000).toISOString().slice(0,10),close:b.close,high:b.high})).filter(b=>b.day<=expected&&b.close>0);
 if(rows.length<2)throw Error(symbol);
 return {symbol,history:rows.slice(symbol==='TQQQ'?-420:-285)};
}
async function fred(id){
 const response=await fetch('https://fred.stlouisfed.org/graph/fredgraph.csv?id='+id,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error(id);
 const [header,...lines]=(await response.text()).trim().split(/\r?\n/);
 if(!header.endsWith(','+id))throw Error(id);
 const rows=lines.map(line=>line.split(',')).filter(([day,value])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&value?.trim()&&Number.isFinite(Number(value))).map(([day,value])=>({day,value:Number(value)}));
 if(rows.length<13)throw Error(id);
 return rows.slice(['M2SL','CPIAUCNS','UNRATE','PCEC96','INDPRO'].includes(id)?-30:-285);
}
const symbols=['QNDX','QLD','TQQQ','^GSPC','^NDX','^VIX','^TNX','CL=F','DX-Y.NYB'];
const series=['T10Y2Y','BAMLH0A0HYM2','M2SL','DGS2','DGS10','CPIAUCNS','UNRATE','PCEC96','INDPRO'];
const results=await Promise.allSettled([...symbols.map(price),...series.map(fred)]);
const data={expected,rows:[],fred:{},failed:[],collected_at_utc:new Date().toISOString(),release_notes:buildReleaseNotes()};
results.forEach((result,i)=>{
 const key=[...symbols,...series][i];
 if(result.status==='rejected'){data.failed.push(key);console.warn(key,result.reason.message);}
 else if(i<symbols.length)data.rows.push(result.value);
 else data.fred[key]=result.value;
});
if(!data.rows.length)throw Error('시세 수집 실패');
const notes=validateReadingNotes(JSON.parse(await read('config/reading-notes.json')));
const legacy=await read('templates/dashboard.html');
const liquiditySource=legacy.match(/<details id="liquidity-monitor"[\s\S]*?<\/details>/)[0];
const [liquid,annual]=liquiditySource.split('<h3>시중자금 · 연말 비율</h3>');
const liquidity=liquid.replace('최근 3개월','최근 1년').replace('MMF · 역레포 · 단기금리','자금 조달 비용과 대기 자금').replace('<div id="liq-plots">','<p>SOFR가 EFFR보다 빠르게 오르면 담보부 자금 조달 부담이 커졌는지 살펴봅니다. 역레포 감소는 연준에 맡긴 자금의 감소이며 주식시장 유입 여부는 별도 확인이 필요합니다.</p><div id="liq-analysis" class="grid"></div><div id="liq-plots">')+'</div></details>';
const stag=legacy.match(/<section class="info-box" id="stagflation-monitor"[\s\S]*?<\/section>/)[0];
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const scripts=await Promise.all(['strategy','liquidity','stagflation','briefing'].map(name=>read('templates/'+name+'.js')));
const defenseStudy=JSON.parse(await read('config/defense-20261211.json'));
// Each row is [drawdown in percent, fraction of budget, QLD fraction of the order].
// Keep the original weights and move only the last trigger from 29.5% to 30%.
const defensePlan=structuredClone(defenseStudy.plans[0]);
defensePlan[39][0]=30;
if(defensePlan.length!==40 || defensePlan[39][0]!==30 ||
   Math.abs(defensePlan.reduce((s,r)=>s+r[1],0)-1)>1e-9 ||
   !defensePlan.every(([drop,w,lever],i)=>Number.isFinite(drop)&&drop>(defensePlan[i-1]?.[0]??0)&&w>0&&lever>=0&&lever<=1))
 throw Error('하락 방어 배분표 확인 필요');
const html=(await read('templates/strategy.html')).replace('<!--macro-->',()=>liquidity+'<details><summary>고용과 물가</summary>'+stag.replace('최근 6개월','최근 12개월')+'</details>').replace('<!--data-->',()=>json(data)).replace('<!--app-->',()=>safety+'\nconst defensePlan='+json(defensePlan)+';\nconst notes='+json(notes.items)+';\n'+scripts.join('\n;\n'));
const snapshot=JSON.stringify({version:1,data,history:{version:1,days:[]}});
await mkdir('public-site',{recursive:true});
await writeFile('public-site/index.html',html);
const archive='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>연말 자금 비율</title>'+html.match(/<style>[^]*?<\/style>/)[0]+'</head><body><main><a href="./#macro">← 미국 매크로</a><h1>연말 자금 비율 · 2020–2025</h1><article>'+annual.split('</div></details>')[0]+'</article></main><script>'+await read('templates/annual.js')+'</script></body></html>';
await writeFile('public-site/annual.html',archive);
const study=JSON.parse(await read('config/regime-b-20261211.json'));
await writeFile('public-site/regime-20261211.html',(await read('templates/regime.html')).replace('<!--study-->',()=>json(study)));
await writeFile('public-site/defense-20261211.html',(await read('templates/defense-study.html')).replace('<!--defense-->',()=>json(defenseStudy)));
await writeFile('public-site/latest.json',snapshot);
await writeFile('public-site/.nojekyll','');
if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'snapshot_hash='+createHash('sha256').update(snapshot).digest('hex')+'\n');
