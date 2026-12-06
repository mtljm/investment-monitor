import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {validateAsia,collectAsia} from '../scripts/collect-asia.mjs';import {publicData} from '../scripts/prepare-pages.mjs';
const config=JSON.parse(await readFile(new URL('../config/asia.json',import.meta.url),'utf8'));

testCases("아시아 수집 구성과 실패 분리", [
  ['Asia config has six unique indices across five markets', ()=>{const items=validateAsia(config);assert.equal(items.length,6);assert.equal(new Set(items.map(r=>r.market)).size,5);assert.throws(()=>validateAsia({instruments:[items[0],items[0]]}));}],
  ['Asia partial failure remains visible and never enters US rows', async()=>{const asia=await collectAsia(config,async items=>items.map((r,i)=>({...r,status:i?'ok':'error',close:i?100:null,token:'PRIVATE'})));const us=[{group:'지수',symbol:'^GSPC',status:'ok',name:'S&P 500',close:5000}];const safe=publicData({rows:us,asia});assert.equal(safe.rows.length,1);assert.equal(safe.asia.rows.length,6);assert.equal(safe.asia.rows[0].status,'error');assert.equal(safe.asia.rows[1].market_region,'ASIA');assert.ok(!JSON.stringify(safe).includes('PRIVATE'));assert.equal(safe.rows[0].close,5000);assert.throws(()=>publicData({rows:us,asia:{...asia,rows:[{...asia.rows[0],market_region:'US'}]}}));}],
]);
