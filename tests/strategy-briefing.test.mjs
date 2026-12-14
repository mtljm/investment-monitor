import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const template=file=>readFileSync(new URL('../templates/'+file,import.meta.url),'utf8');
const html=template('strategy.html');
const brief=template('briefing.js');

test('종합판정은 분석 요약 탭의 전략·지표 앞에 한 번만 표시한다',()=>{
 const section=html.match(/<section id="briefing"[^>]*>([\s\S]*?)<\/section>/)[1];
 assert.equal(html.match(/id="brief-lead"/g)?.length,1);
 assert.match(section,/id="brief-lead"[\s\S]*id="brief-plan"[\s\S]*id="brief-cards"/);
});

test('종합 투자의견은 경기 확장 중에도 시장 위험을 우선하고 핵심 비교값이 없으면 보류한다',()=>{
 const context={window:{addEventListener(){}},location:{hash:'#plan'}};
 vm.runInNewContext(brief,context);
 const view=changes=>context.investmentOpinion({complete:true,marketReady:true,growing:true,...changes});
 assert.equal(view({marketStress:true,hot:true}).stance,'방어 우선');
 assert.equal(view({growing:false,slowing:true,strain:true}).stance,'방어 우선');
 for(const flag of ['slowing','weak','strain','hot']){
  assert.equal(view({[flag]:true,easing:true}).stance,'신중한 접근');
 }
 assert.equal(view({easing:true}).stance,'점진적 비중 확대 검토');
 assert.equal(view({}).stance,'중립');
 assert.equal(view({growing:false,easing:true}).stance,'중립');
 assert.equal(view({marketReady:false,hot:true}),null);
 assert.equal(view({complete:false,marketStress:true}),null);
});

test('지표별 상세는 접어 두고 자료가 없거나 오래되면 종합판정을 보류한다',()=>{
 const nodes={'brief-lead':{},'brief-cards':{},'brief-plan':{},'briefing':{hidden:false}};
 const context={
  window:{addEventListener(){}},location:{hash:'#plan'},byId:id=>nodes[id],
  market:{expected:'2026-12-11',fred:{}},expectedMarketDay:()=>'2026-12-11',
  bars:()=>[],trendState:()=>({ready:false}),defenseState:()=>({error:'자료 부족'})
 };
 vm.runInNewContext(brief,context);
 context.updateBrief('labor',[]);
 context.updateBrief('funds',[]);
 assert.match(nodes['brief-lead'].innerHTML,/종합 투자의견/);
 assert.doesNotMatch(nodes['brief-lead'].innerHTML,/class="opinion"/);
 assert.match(nodes['brief-lead'].innerHTML,/종합판정 보류/);
 assert.doesNotMatch(nodes['brief-lead'].innerHTML,/경기 확장|경기 둔화|NaN|undefined/);
 const cards=nodes['brief-cards'].innerHTML;
 assert.equal(cards.match(/<details /g).length,6);
 assert.doesNotMatch(cards,/<details[^>]+ open|NaN|undefined/);
 nodes['brief-risk']={open:true};
 context.market.expected='2026-12-10';
 context.renderBrief();
 assert.match(nodes['brief-lead'].innerHTML,/시장 데이터 갱신 필요/);
 assert.doesNotMatch(nodes['brief-lead'].innerHTML,/class="opinion"/);
 assert.match(nodes['brief-cards'].innerHTML,/<details id="brief-risk" open>/);
});
