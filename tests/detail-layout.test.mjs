import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const js=await readFile(new URL('../templates/dashboard.js',import.meta.url),'utf8');
const functions=js.slice(js.indexOf('function prepareDetailLayout('),js.indexOf('function showDetail('));
function context(){
 const calls=[],nodes=Object.fromEntries(['detail-alignment','detail-alignment-jump','detail-body','detail-source','detail-chart-panel','detail-indicators'].map(id=>[id,{innerHTML:'old',hidden:false,scrollTop:200,open:true,scrollIntoView:o=>calls.push(['scroll',id,o.block]),focus:()=>calls.push(['focus',id])}]));
 const ctx={$:id=>nodes[id],indexMaAlignmentHtml:r=>r.group==='대형주'||r.group==='지수'?'<section>배열 '+r.symbol+'</section>':''};vm.createContext(ctx);vm.runInContext(functions,ctx);return {ctx,nodes,calls};
}

testCases("종목 상세의 상태 초기화·구조·키보드 탐색", [
  ['종목 변경 시 배열을 독립 영역에 갱신하고 스크롤·출처 펼침을 초기화한다', ()=>{
   const {ctx,nodes}=context();ctx.prepareDetailLayout({group:'대형주',symbol:'TEST'});
   assert.match(nodes['detail-alignment'].innerHTML,/TEST/);assert.equal(nodes['detail-alignment'].hidden,false);assert.equal(nodes['detail-alignment-jump'].hidden,false);assert.equal(nodes['detail-body'].scrollTop,0);assert.equal(nodes['detail-source'].open,false);
  }],
  ['ETF·시장지표로 변경하면 이전 주식 배열과 바로가기를 남기지 않는다', ()=>{
   const {ctx,nodes}=context();ctx.prepareDetailLayout({group:'대형주',symbol:'TEST'});ctx.prepareDetailLayout({group:'시장지표',symbol:'^VIX'});
   assert.equal(nodes['detail-alignment'].innerHTML,'');assert.equal(nodes['detail-alignment'].hidden,true);assert.equal(nodes['detail-alignment-jump'].hidden,true);
  }],
  ['바로가기는 지정된 표시 영역만 스크롤하고 키보드 초점도 이동한다', ()=>{
   const {ctx,nodes,calls}=context();ctx.jumpDetailSection('detail-chart-panel');assert.equal(calls.length,2);assert.equal(calls[0][1],'detail-chart-panel');assert.equal(calls[1][0],'focus');
   nodes['detail-alignment'].hidden=true;ctx.jumpDetailSection('detail-alignment');ctx.jumpDetailSection('other');assert.equal(calls.length,2);
  }],
  ['상세 창은 헤더·바로가기 다음에 단일 본문을 두고 배열을 지표 그리드와 분리한다', async()=>{
   const shell=await readFile(new URL('../templates/dashboard.html',import.meta.url),'utf8');const detailStart=shell.indexOf('<dialog id="detail"');const detail=shell.slice(detailStart,shell.indexOf('</dialog>',detailStart));
   assert.ok(detail.indexOf('class="dialog-head"')<detail.indexOf('id="detail-body"'));assert.ok(detail.indexOf('class="detail-nav"')<detail.indexOf('id="detail-body"'));
   assert.ok(detail.indexOf('id="detail-chart"')<detail.indexOf('id="detail-alignment"'));assert.ok(detail.indexOf('id="detail-chart"')<detail.indexOf('id="detail-stats"'));
   for(const id of ['detail-alignment','detail-chart-panel','detail-indicators'])assert.match(detail,new RegExp('id="'+id+'"[^>]*tabindex="-1"'));
   assert.equal((detail.match(/id="detail-stats"/g)||[]).length,1);assert.match(js,/prepareDetailLayout\(r\)/);assert.ok(!js.includes("$('detail-stats').insertAdjacentHTML"));
  }],
]);
