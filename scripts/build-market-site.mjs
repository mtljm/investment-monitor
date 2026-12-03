import {mergeTimeframes} from './trend-public.mjs';
import {applyKoreaCollection} from './korea-update.mjs';
import {collectValuation} from './valuation-data.mjs';
import {buildReleaseNotes} from './release-notes.mjs';
import {mergeBreadth} from './market-confirmation.mjs';
import {mergeEtfWatch} from './etf-watch.mjs';
import {mergeGurus} from './gurus.mjs';
import {assertCompleteAsia} from './collect-asia.mjs';
import {readFile,appendFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';import {resolve} from 'node:path';import {fileURLToPath} from 'node:url';
import {readPublishedSnapshot} from './reuse-pages.mjs';import {dashboardContext} from './dashboard-context.mjs';import {readDashboardTemplate} from './dashboard-template.mjs';import {writePublicSite} from './prepare-pages.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
function checkFresh(incoming,old,label){const at=Date.parse(incoming?.collected_at_utc);if(!Number.isFinite(at)||!Array.isArray(incoming.rows)||!incoming.rows.length)throw Error(label+' 새 보고서 오류');if(Number.isFinite(Date.parse(old?.collected_at_utc))&&at<Date.parse(old.collected_at_utc))throw Error(label+' 게시 자료보다 오래된 수집 결과');}
export function mergeMarketSnapshots(market,published,{us,asia,gurus}={}){
 if(!['us','asia','all','reuse','gurus','korea-rebalance'].includes(market))throw Error('지원하지 않는 업데이트 대상');
 if(!published?.data||!published.history)throw Error('최신 게시 스냅샷 필요');
 if(market==='reuse')return published;
 if(market==='korea-rebalance')return {data:{...published.data},history:published.history};
 if(market==='gurus')return {data:{...published.data,gurus:mergeGurus(published.data.gurus,gurus)},history:published.history};
 if(market==='asia'){checkFresh(asia,published.data.asia,'아시아');assertCompleteAsia(asia);return {data:{...published.data,asia},history:published.history};}
 checkFresh(us,published.data,'미국');
 if(market==='all'){checkFresh(asia,published.data.asia,'아시아');assertCompleteAsia(asia);}
 const context=dashboardContext(us,published.history);
 return {data:{...context.data,...(published.data.timeframes?{timeframes:published.data.timeframes}:{}),...(published.data.korea_screen?{korea_screen:published.data.korea_screen}:{}),market_breadth:mergeBreadth(published.data.market_breadth,us.market_breadth),etf_watch:mergeEtfWatch(published.data.etf_watch,us.etf_watch),asia:market==='all'?asia:published.data.asia,...(gurus?{gurus:mergeGurus(published.data.gurus,gurus)}:published.data.gurus?{gurus:published.data.gurus}:{})},history:context.history};
}
export async function main(){
 const market=process.env.PUBLISH_MARKET;
 const published=await readPublishedSnapshot(process.env.PAGES_BASE_URL);
 const us=['us','all'].includes(market)?JSON.parse(await readFile(resolve(root,'reports/latest.json'),'utf8')):undefined;
 const asia=['asia','all'].includes(market)?JSON.parse(await readFile(resolve(root,'reports/asia-latest.json'),'utf8')):undefined;
 const gurus=market==='gurus'?JSON.parse(await readFile(resolve(root,'reports/gurus-latest.json'),'utf8')):undefined;
 const result=mergeMarketSnapshots(market,published,{us,asia,gurus});

 if(published.data.korea_screen)result.data.korea_screen=published.data.korea_screen;
 if(published.data.korea_screen_update)result.data.korea_screen_update=published.data.korea_screen_update;
 if(['asia','all','korea-rebalance'].includes(market)){
  let incoming;try{incoming=JSON.parse(await readFile(resolve(root,'reports/korea-latest.json'),'utf8'));}catch{}
  const mode=market==='korea-rebalance'?'rebalance':'daily';
  const korea=applyKoreaCollection(published.data.korea_screen,published.data.korea_screen_update,incoming,process.env.KOREA_COLLECTION_OUTCOME,mode);
  if(korea.screen)result.data.korea_screen=korea.screen;else delete result.data.korea_screen;
  result.data.korea_screen_update=korea.update;
  const message=korea.update[mode].note;console.log((korea.failed?'::warning::':'')+message);
  if(process.env.GITHUB_STEP_SUMMARY)await appendFile(process.env.GITHUB_STEP_SUMMARY,'\n한국 스캐너: '+message+'\n');
 }
 if(['us','all'].includes(market)||(!result.data.valuation&&market!=='korea-rebalance'))result.data.valuation=await collectValuation(result.data.rows,published.data.valuation);
 if(market!=='reuse'){let incoming;if(process.env.TIMEFRAME_COLLECTION_OUTCOME==='success'){try{incoming=JSON.parse(await readFile(resolve(root,'reports/timeframes-latest.json'),'utf8'));}catch{}}result.data.timeframes=mergeTimeframes(published.data.timeframes,incoming,market);}
 result.data.release_notes=buildReleaseNotes({cwd:root});
 await writePublicSite(await readDashboardTemplate(),result.data,result.history);
 const snapshot=await readFile(resolve(root,'public-site/latest.json'));
 const hash=createHash('sha256').update(snapshot).digest('hex');
 if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,'snapshot_hash='+hash+'\n');
 console.log('게시 범위 '+market+' · 미국 '+result.data.collected_at_utc+' · 아시아 '+(result.data.asia?.collected_at_utc||'없음'));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});

