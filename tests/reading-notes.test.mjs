import {testCases} from './helpers/test-cases.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {validateReadingNotes} from '../scripts/reading-notes.mjs';

const first={
 id:'trend-note',order:1,added:'2026-11-20',title:'추세 확인 기록',author:'작성자',
 url:'https://example.com/trend',tags:['추세'],summary:'상승 확인 기준을 정리한 글',
 sections:[{heading:'원문 요지',paragraphs:['종가를 비교한다.']},{heading:'추가 확인',paragraphs:['거래량도 점검한다.']}]
};
const second={...first,id:'ces-note',order:2,title:'CES 기록',url:''};
const notes={version:1,items:[first,second]};

testCases("내 글 등록 순서·유효성·검색·상세 이스케이프", [
  ['등록 순서로 정렬하고 원문 주소와 추가 확인 내용을 보존한다', ()=>{
   const result=validateReadingNotes({version:1,items:[second,first]});
   assert.deepEqual(result.items,[first,second]);
  }],
  ['잘못된 링크·날짜·중복 식별자·중복 순서·빈 본문을 거부한다', ()=>{
   for(const change of [
    n=>n.items[0].url='javascript:alert(1)',
    n=>n.items[0].url='https://user:pass@example.com',
    n=>n.items[0].added='2026-02-30',
    n=>n.items[1].id=n.items[0].id,
    n=>n.items[1].order=n.items[0].order,
    n=>n.items[0].sections[0].paragraphs=['']
   ]){
    const invalid=structuredClone(notes);change(invalid);
    assert.throws(()=>validateReadingNotes(invalid));
   }
  }],
  ['글 카드의 검색·역순 표시와 상세 제목 이스케이프를 검증한다', async()=>{
   const source=(await readFile(new URL('../templates/reading-library.js',import.meta.url),'utf8'))
    .replace('__READING_NOTES__',JSON.stringify(notes));
   const ids=['reading-search','reading-order','reading-count','reading-cards','reading-detail'];
   const nodes=Object.fromEntries(ids.map(id=>[id,{value:id==='reading-order'?'asc':'',hidden:false,innerHTML:''}]));
   const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
   const ctx=vm.createContext({$:id=>nodes[id],esc});
   vm.runInContext(source+';renderReadings();',ctx);
   assert.equal((nodes['reading-cards'].innerHTML.match(/class="reading-card"/g)||[]).length,notes.items.length);
   nodes['reading-search'].value='CES';
   vm.runInContext('renderReadings();',ctx);
   assert.match(nodes['reading-cards'].innerHTML,/ces-note/);
   assert.doesNotMatch(nodes['reading-cards'].innerHTML,/trend-note/);
   nodes['reading-search'].value='';
   nodes['reading-order'].value='desc';
   assert.deepEqual([...vm.runInContext('readingMatches().map(x=>x.id)',ctx)],[second.id,first.id]);
   vm.runInContext("localReadings=[{...READING_NOTES.items[0],id:'local-test',order:3,title:'<img src=x onerror=alert(1)>'}];readingSelected='local-test';renderReadings();",ctx);
   assert.match(nodes['reading-detail'].innerHTML,/&lt;img/);
   assert.doesNotMatch(nodes['reading-detail'].innerHTML,/<img/);
   assert.match(nodes['reading-detail'].innerHTML,/이전 글/);
   assert.match(nodes['reading-detail'].innerHTML,/다음 글/);
  }],
]);
