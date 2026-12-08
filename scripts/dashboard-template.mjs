import {validateReadingNotes} from './reading-notes.mjs';
import {validateThreeLow} from './three-low-config.mjs';
import {readFile} from 'node:fs/promises';
const templates=new URL('../templates/',import.meta.url);
// Assemble browser modules and styling into the HTML shell.
export async function readDashboardTemplate(){
 const [html,css,...scripts]=await Promise.all(['dashboard.html','dashboard.css','dashboard-safety.js','liquidity.js','market-temperature.js','trend-reversal.js','rally-quality.js','ma-alignment.js','market-participation.js','asia-market.js','three-low.js','stagflation.js','overview-layout.js','research-models.js','following-targets.js','following-filters.js','price-chart.js','following-chart.js','korea-following.js','research-views.js','reading-library.js','quick-search.js','market-status.js','display-preferences.js','dashboard.js'].map(p=>readFile(new URL(p,templates),'utf8')));
 const three=validateThreeLow(JSON.parse(await readFile(new URL('../config/three-low.json',import.meta.url),'utf8')));
 const threeJson=JSON.stringify(three).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 const readings=validateReadingNotes(JSON.parse(await readFile(new URL('../config/reading-notes.json',import.meta.url),'utf8')));
 const notesJson=JSON.stringify(readings).replace(/</g,'\\u003c');
 const validator=(await readFile(new URL('./reading-notes.mjs',import.meta.url),'utf8')).replace('export function','function');
 const observation=(await readFile(new URL('./base-observation.mjs',import.meta.url),'utf8')).replaceAll('export function','function');
 const principles=(await readFile(new URL('./trend-principles.mjs',import.meta.url),'utf8')).replaceAll('export ','');
 const strategyUi=await readFile(new URL('following-principles.js',templates),'utf8');
 const research=(await readFile(new URL('./research-snapshot.mjs',import.meta.url),'utf8')).replaceAll('export ','');
 const historyCodec=(await readFile(new URL('./dashboard-history.mjs',import.meta.url),'utf8')).replaceAll('export ','');
 const chartSeries=(await readFile(new URL('./chart-series.mjs',import.meta.url),'utf8')).replace('export function','function');
 const js=historyCodec+'\n'+research+'\n'+principles+'\n'+strategyUi+'\n'+validator+'\n'+observation+'\n'+chartSeries+'\n'+scripts.join('\n').replace('__THREE_LOW_CONFIG__',()=>threeJson).replace('__READING_NOTES__',()=>notesJson);
 if(!html.includes('__DASHBOARD_CSS__')||!html.includes('__DASHBOARD_JS__'))throw new Error('대시보드 소스 삽입 위치가 없습니다.');
 if(/<\/style/i.test(css)||/<\/script/i.test(js))throw new Error('대시보드 소스에 닫기 태그를 사용할 수 없습니다.');
 return html.replace('__DASHBOARD_CSS__',()=>css).replace('__DASHBOARD_JS__',()=>js);
}


