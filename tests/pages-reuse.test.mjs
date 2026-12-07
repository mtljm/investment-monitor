import {testCases} from './helpers/test-cases.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {embeddedData,readPublishedSnapshot} from '../scripts/reuse-pages.mjs';
import {writePublicSite} from '../scripts/prepare-pages.mjs';
const data={collected_at_utc:'2026-11-16T22:16:00Z',rows:[{group:'대형주',symbol:'TEST',status:'ok',close:100,changes:{available:true,baseline_day:'2026-11-13',current_day:'2026-11-16',events:[{kind:'up',text:'상승 정렬 전환'}]}}],briefing:{compared:1,event_count:1,events:[{symbol:'TEST',kind:'up',text:'상승 정렬 전환'}]}};
const history={version:1,days:[{day:'2026-11-16',rows:[{symbol:'TEST',close:100}]}]};
function server(files){const calls=[];return {calls,fetch:async url=>{calls.push(url.pathname);const body=files[url.pathname.split('/').at(-1)];return {ok:body!==undefined,status:body===undefined?404:200,text:async()=>body};}};}

testCases("정상 게시 스냅샷과 동일 배포의 이력 재사용", [
  ['게시 JSON과 이력을 재사용하고 수집 시각·신호를 유지한다', async()=>{
   const mock=server({'latest.json':JSON.stringify({version:1,data}),'history.json':JSON.stringify(history)});
   const result=await readPublishedSnapshot('https://example.github.io/monitor/',mock.fetch);
   assert.equal(Date.parse(result.data.collected_at_utc),Date.parse(data.collected_at_utc));
   assert.deepEqual(result.data.rows[0].changes,data.rows[0].changes);
   assert.deepEqual(result.history,history);
   assert.deepEqual(mock.calls,['/monitor/latest.json','/monitor/history.json']);
   const out=await mkdtemp(join(tmpdir(),'pages-reuse-'));
   try{
    await writePublicSite('<script id="monitor-data" type="application/json">__MONITOR_DATA__</script>',result.data,result.history,out);
    const stored=JSON.parse(await readFile(join(out,'latest.json'),'utf8'));
    assert.equal(Date.parse(stored.data.collected_at_utc),Date.parse(data.collected_at_utc));
    assert.deepEqual(stored.history,history);
    assert.deepEqual(JSON.parse(await readFile(join(out,'history.json'),'utf8')),history);
   }finally{await rm(out,{recursive:true,force:true});}
  }],
  ['결합 스냅샷은 같은 배포의 이력만 사용하고 별도 이력을 요청하지 않는다', async()=>{
   const mock=server({'latest.json':JSON.stringify({version:1,data,history}),'history.json':'잘못된 별도 이력'});
   const result=await readPublishedSnapshot('https://example.github.io/monitor/',mock.fetch);
   assert.deepEqual(result.history,history);assert.deepEqual(mock.calls,['/monitor/latest.json']);
   const bad=server({'latest.json':JSON.stringify({version:1,data,history:null}),'history.json':JSON.stringify(history)});
   await assert.rejects(readPublishedSnapshot('https://example.github.io/monitor/',bad.fetch),/비교 이력/);
  }],
]);

testCases("이전 HTML 복구와 분리된 추세추종 자료 검증", [
  ['전환 첫 배포는 기존 HTML에서 복구하고 오류 시 재수집 없이 중단한다', async()=>{
   const mock=server({'index.html':'<script id="monitor-data" type="application/json">'+JSON.stringify(data)+'</script>','history.json':JSON.stringify(history)});
   assert.equal(Date.parse((await readPublishedSnapshot('https://example.github.io/monitor/',mock.fetch)).data.collected_at_utc),Date.parse(data.collected_at_utc));
   assert.deepEqual(mock.calls,['/monitor/latest.json','/monitor/index.html','/monitor/history.json']);
   const broken=server({'latest.json':'{"version":2}','history.json':JSON.stringify(history)});
   await assert.rejects(readPublishedSnapshot('https://example.github.io/monitor/',broken.fetch),/버전/);
   const fail=async()=>({ok:false,status:503});
   await assert.rejects(readPublishedSnapshot('https://example.github.io/monitor/',fail),/503/);
   await assert.rejects(readPublishedSnapshot('https://example.github.io/monitor/',server({'latest.json':JSON.stringify({version:1,data})}).fetch),/history.json/);
  }],
  ['게시 HTML에서 추세추종 데이터를 분리하고 이전 스냅샷 경로도 복구한다', async()=>{
   const timeframes={version:1,rows:[{key:'US:TEST',day:'2026-11-16',collected_at_utc:new Date(data.collected_at_utc).toISOString(),hourly:null,fourHour:null}]};
   const korea_screen_update={daily:{status:'error',checked_at_utc:'2026-11-16T08:45:00.000Z',note:'일일 갱신 실패'}};
   const out=await mkdtemp(join(tmpdir(),'pages-research-'));
   try{
    await writePublicSite('<script id="monitor-data" type="application/json">__MONITOR_DATA__</script>',{...data,timeframes,korea_screen_update},history,out);
    const html=await readFile(join(out,'index.html'),'utf8'),core=embeddedData(html);
    const research=await readFile(join(out,'research.json'),'utf8');
    assert.equal(core.timeframes,undefined);
    assert.equal(core.korea_screen_update,undefined);
    assert.deepEqual(core.korea_status,{screen:null,updates:korea_screen_update});
    assert.match(core.research_revision,/^[a-f0-9]{64}$/);
    assert.equal(JSON.parse(research).revision,core.research_revision);
    const latest=JSON.parse(await readFile(join(out,'latest.json'),'utf8'));
    assert.deepEqual(latest.data.timeframes,timeframes);
    assert.equal(latest.data.korea_status,undefined);
    assert.deepEqual(latest.data.korea_screen_update,korea_screen_update);
    const files={'index.html':html,'research.json':research,'history.json':JSON.stringify(history)};
    const mock=server(files),base='https://example.github.io/monitor/';
    assert.deepEqual((await readPublishedSnapshot(base,mock.fetch)).data.timeframes,timeframes);
    assert.deepEqual(mock.calls,['/monitor/latest.json','/monitor/index.html','/monitor/research.json','/monitor/history.json']);
    const corrupted=JSON.parse(research);
    corrupted.data.timeframes.rows=[];
    await assert.rejects(readPublishedSnapshot(base,server({...files,'research.json':JSON.stringify(corrupted)}).fetch),/내용 해시/);
    const mismatch=server({...files,'research.json':JSON.stringify({...JSON.parse(research),revision:'invalid'})});
    await assert.rejects(readPublishedSnapshot(base,mismatch.fetch),/배포 버전/);
   }finally{await rm(out,{recursive:true,force:true});}
  }],
]);
