export const dashboardResearchKeys=['korea_screen','korea_screen_update','timeframes'];
export async function attachDashboardResearch(core,envelope){
 if(!/^[a-f0-9]{64}$/.test(core?.research_revision||'')||envelope?.version!==1||envelope.revision!==core.research_revision)throw Object.assign(Error('추세추종 데이터 배포 버전이 일치하지 않습니다.'),{code:'RESEARCH_REVISION_MISMATCH'});
 const detail=envelope.data;
 if(!detail||typeof detail!=='object'||Array.isArray(detail)||Object.keys(detail).length===0||Object.keys(detail).some(key=>!dashboardResearchKeys.includes(key)))throw Error('추세추종 데이터 형식 오류');
 if(detail.korea_screen&&!Array.isArray(detail.korea_screen.rows)||detail.timeframes&&!Array.isArray(detail.timeframes.rows))throw Error('추세추종 데이터 행 형식 오류');
 const bytes=new TextEncoder().encode(JSON.stringify(detail));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const revision=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 if(revision!==core.research_revision)throw Error('research.json 내용 해시 불일치');
 const {research_revision,...data}=core;
 return {...data,...detail};
}

export function summarizeKoreaStatus(data){
 const korea=data.korea_screen,updates=data.korea_screen_update;
 if(!korea&&!updates)return null;
 return {
  screen:korea?{
   status:korea.status,day:korea.day,collected_at_utc:korea.collected_at_utc,universe_at_utc:korea.universe_at_utc,
   total:korea.rows.length,available:korea.rows.filter(row=>!row.reading?.missing).length,requestErrors:korea.request_errors,
  }:null,
  updates:updates??null,
 };
}
