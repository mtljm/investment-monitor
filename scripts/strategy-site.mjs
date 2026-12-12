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
 return {symbol,history:rows.slice(symbol==='TQQQ'?-420:-252)};
}
async function fred(id){
 const response=await fetch('https://fred.stlouisfed.org/graph/fredgraph.csv?id='+id,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error(id);
 const [header,...lines]=(await response.text()).trim().split(/\r?\n/);
 if(!header.endsWith(','+id))throw Error(id);
 const rows=lines.map(line=>line.split(',')).filter(([day,value])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&value?.trim()&&Number.isFinite(Number(value))).map(([day,value])=>({day,value:Number(value)}));
 if(rows.length<13)throw Error(id);
 return rows.slice(id==='M2SL'?-25:-90);
}
const symbols=['QQQ','QNDX','QLD','TQQQ','^GSPC','^NDX','^VIX','^TNX','CL=F','DX-Y.NYB'];
const series=['T10Y2Y','BAMLH0A0HYM2','M2SL'];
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
const liquidity=legacy.match(/<details id="liquidity-monitor"[\s\S]*?<\/details>/)[0];
const stag=legacy.match(/<section class="info-box" id="stagflation-monitor"[\s\S]*?<\/section>/)[0];
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const scripts=await Promise.all(['strategy','liquidity','stagflation'].map(name=>read('templates/'+name+'.js')));
const html=(await read('templates/strategy.html')).replace('<!--macro-->',()=>liquidity+'<details><summary>고용과 물가</summary>'+stag+'</details>').replace('<!--data-->',()=>json(data)).replace('<!--app-->',()=>safety+'\nconst notes='+json(notes.items)+';\n'+scripts.join('\n;\n'));
const snapshot=JSON.stringify({version:1,data,history:{version:1,days:[]}});
await mkdir('public-site',{recursive:true});
await writeFile('public-site/index.html',html);
await writeFile('public-site/latest.json',snapshot);
await writeFile('public-site/.nojekyll','');
if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'snapshot_hash='+createHash('sha256').update(snapshot).digest('hex')+'\n');
