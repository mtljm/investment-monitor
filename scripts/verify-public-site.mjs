import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {setTimeout} from 'node:timers/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {embeddedData} from './reuse-pages.mjs';
import {attachDashboardResearch,summarizeKoreaStatus} from './research-snapshot.mjs';

export async function verifyPublicAttempt(base,expected,fetcher=fetch){
 const signal=AbortSignal.timeout(10000),stamp=Date.now().toString();
 async function get(path){
  const url=new URL(path,base);url.searchParams.set('verify',stamp);
  const response=await fetcher(url,{cache:'no-store',signal});
  if(!response.ok)throw Error(path+' HTTP '+response.status);
  return response;
 }
 const bytes=new Uint8Array(await (await get('latest.json')).arrayBuffer());
 if(createHash('sha256').update(bytes).digest('hex')!==expected)throw Error('latest.json 해시 불일치');
 const snapshot=JSON.parse(new TextDecoder().decode(bytes));
 if(snapshot?.version!==1||!snapshot.data||typeof snapshot.data!=='object')throw Error('게시 스냅샷 형식 오류');
 let core=embeddedData(await (await get('index.html')).text());
 if(core.research_revision){
  const envelope=await (await get('research.json')).json();
  core=await attachDashboardResearch(core,envelope);
 }
 if(Object.hasOwn(core,'korea_status')){
  if(!isDeepStrictEqual(core.korea_status,summarizeKoreaStatus(snapshot.data)))throw Error('게시 HTML의 한국 수집 요약이 스냅샷과 일치하지 않습니다.');
  delete core.korea_status;
 }
 if(!isDeepStrictEqual(core,snapshot.data))throw Error('게시 HTML·분석 자료가 스냅샷과 일치하지 않습니다.');
}
export async function verifyPublicSite({base,expected,fetcher=fetch,attempts=15,wait=setTimeout,log=console.log}){
 if(!/^[a-f0-9]{64}$/.test(expected||''))throw Error('게시 스냅샷 해시 없음');
 let lastError;
 for(let i=0;i<attempts;i++){
  try{await verifyPublicAttempt(base,expected,fetcher);log('공개 스냅샷·HTML·분석 자료 일치');return;}
  catch(error){lastError=error;log('공개 확인 재시도: '+error.message);}
  if(i<attempts-1)await wait(6000);
 }
 throw Error('게시된 스냅샷이 예상 데이터와 일치하지 않습니다. '+(lastError?.message||''));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))verifyPublicSite({base:process.env.PAGES_BASE_URL,expected:process.env.EXPECTED_SNAPSHOT_HASH}).catch(error=>{console.error(error.message);process.exitCode=1;});
