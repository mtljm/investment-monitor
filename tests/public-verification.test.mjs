import {testCases} from './helpers/test-cases.mjs';
import test from 'node:test';import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyPublicAttempt,verifyPublicSite} from '../scripts/verify-public-site.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const detail={timeframes:{version:1,rows:[]}},revision=hash(JSON.stringify(detail));
const core={collected_at_utc:'2026-12-05T01:00:00Z',rows:[],research_revision:revision};
const data={collected_at_utc:core.collected_at_utc,rows:[],...detail};
const html=value=>'<script id="monitor-data" type="application/json">'+JSON.stringify(value)+'</script>';
const latest=JSON.stringify({version:1,data,history:{version:1,days:[]}});
const files={'latest.json':latest,'index.html':html(core),'research.json':JSON.stringify({version:1,revision,data:detail})};
const expected=hash(latest),base='https://example.github.io/monitor/';
function server(override={}){const calls=[],signals=[];return {calls,signals,fetch:async(url,options)=>{calls.push(url.pathname.split('/').at(-1));signals.push(options.signal);const body={...files,...override}[calls.at(-1)];return new Response(body,{status:body===undefined?404:200});}};}

testCases("게시 HTML·추세추종 데이터·기준 스냅샷 일치", [
  ['Publication verification checks the HTML and research content with the canonical snapshot', async()=>{
   const mock=server();await verifyPublicAttempt(base,expected,mock.fetch);assert.deepEqual(mock.calls,['latest.json','index.html','research.json']);assert.ok(mock.signals.every(s=>s===mock.signals[0]));
   const unsplit=server({'index.html':html(data)});await verifyPublicAttempt(base,expected,unsplit.fetch);assert.deepEqual(unsplit.calls,['latest.json','index.html']);
  }],
  ['Matching latest.json cannot hide missing, stale or corrupted analysis and HTML', async()=>{
   for(const override of [
    {'research.json':undefined},
    {'research.json':JSON.stringify({version:1,revision:'0'.repeat(64),data:detail})},
    {'research.json':JSON.stringify({version:1,revision,data:{timeframes:{version:1,rows:[{key:'WRONG'}]}}})},
    {'index.html':html({...core,collected_at_utc:'2020-01-01T00:00:00Z'})},
    {'index.html':html({...core,research_revision:undefined})},
    {'index.html':undefined}
   ])await assert.rejects(verifyPublicAttempt(base,expected,server(override).fetch));
   await assert.rejects(verifyPublicAttempt(base,'f'.repeat(64),server().fetch),/해시 불일치/);
  }],
]);

test('The HTML-only Korean status must agree with the canonical batch results',async()=>{
 const updates={daily:{status:'error',checked_at_utc:'2026-12-05T01:00:00Z',note:'일일 갱신 실패'}};
 const detail={korea_screen_update:updates},revision=hash(JSON.stringify(detail));
 const page={...core,research_revision:revision,korea_status:{screen:null,updates}};
 const latest=JSON.stringify({version:1,data:{collected_at_utc:core.collected_at_utc,rows:[],...detail}});
 const files={'latest.json':latest,'research.json':JSON.stringify({version:1,revision,data:detail}),'index.html':html(page)};
 await verifyPublicAttempt(base,hash(latest),server(files).fetch);
 const stale={...page,korea_status:{screen:null,updates:{daily:{...updates.daily,status:'ok'}}}};
 await assert.rejects(verifyPublicAttempt(base,hash(latest),server({...files,'index.html':html(stale)}).fetch),/한국 수집 요약/);
});

test('A partly propagated release retries, then succeeds only when every asset matches',async()=>{
 let attempts=0,waits=0;const good=server(),bad=server({'research.json':undefined});
 const fetcher=(url,options)=>{if(url.pathname.endsWith('latest.json'))attempts++;return (attempts===1?bad:good).fetch(url,options);};
 await verifyPublicSite({base,expected,fetcher,attempts:2,wait:async()=>{waits++;},log:()=>{}});assert.equal(attempts,2);assert.equal(waits,1);
 await assert.rejects(verifyPublicSite({base,expected,fetcher:bad.fetch,attempts:1,log:()=>{}}),/research.json HTTP 404/);
 await assert.rejects(verifyPublicSite({base,expected:'invalid',fetcher:good.fetch,log:()=>{}}),/해시 없음/);
});
