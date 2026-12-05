export const dashboardResearchKeys=['korea_screen','korea_screen_update','timeframes'];
export function attachDashboardResearch(core,envelope){
 if(!/^[a-f0-9]{64}$/.test(core?.research_revision||'')||envelope?.version!==1||envelope.revision!==core.research_revision)throw Error('추세추종 데이터 배포 버전이 일치하지 않습니다.');
 const detail=envelope.data;
 if(!detail||typeof detail!=='object'||Array.isArray(detail)||Object.keys(detail).length===0||Object.keys(detail).some(key=>!dashboardResearchKeys.includes(key)))throw Error('추세추종 데이터 형식 오류');
 if(detail.korea_screen&&!Array.isArray(detail.korea_screen.rows)||detail.timeframes&&!Array.isArray(detail.timeframes.rows))throw Error('추세추종 데이터 행 형식 오류');
 const {research_revision,...data}=core;
 return {...data,...detail};
}
