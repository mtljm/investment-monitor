import {testCases} from './helpers/test-cases.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {readDashboardTemplate} from '../scripts/dashboard-template.mjs';
import {publicHtml} from '../scripts/prepare-pages.mjs';

testCases("게시 HTML 조립과 시장 신호 탐색", [
  ['분리 소스를 독립 실행 가능한 HTML로 조립한다', async()=>{
   const shell=await readFile(new URL('../templates/dashboard.html',import.meta.url),'utf8');
   assert.ok(!shell.includes('function render('));assert.ok(!shell.includes('.analysis-table{'));
   const html=publicHtml(await readDashboardTemplate(),{rows:[]});
   assert.ok(!html.includes('__DASHBOARD_'));assert.ok(!html.includes('src="dashboard.js"'));
   assert.ok(html.includes('function renderTemperature('));assert.doesNotMatch(html, /id="(?:next-session-monitor|overview-sectors|ib-reports|nav-gurus|nav-ib|gurus|ib)"|data-overview-jump="overview-sectors"|function (?:renderNextSession|sectorRects)\(/);
   for(const id of ['snapshot-ftd','snapshot-breadth','snapshot-leaders','reading-cards','reading-detail','reading-form','reading-import','reading-export'])assert.equal(html.split('id="'+id+'"').length,2);
   new vm.Script(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
  }],
  ['시장 신호 버튼을 누르면 해당 상세가 열리고 제목으로 이동한다', async()=>{
   const source=await readFile(new URL('../templates/overview-layout.js',import.meta.url),'utf8');
   const clicks={};const actions=[];
   const section={tagName:'DETAILS',open:false,addEventListener(){},scrollIntoView(){actions.push('scroll');},querySelector(){return {focus(){actions.push('focus');}};}};
   const jump={dataset:{overviewJump:'overview-signals'},addEventListener(name,fn){clicks[name]=fn;}};
   const expand={addEventListener(){},setAttribute(){}};
   vm.runInNewContext(source+';initOverviewLayout();',{
    document:{querySelectorAll:s=>s==='.overview-section'?[section]:[jump]},
    $:id=>id==='overview-expand'?expand:section,requestAnimationFrame:fn=>fn()
   });
   clicks.click();assert.equal(section.open,true);assert.deepEqual(actions,['scroll','focus']);
  }],
]);
