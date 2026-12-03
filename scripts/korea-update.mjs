import {publicKoreaScreen} from './korea-public.mjs';
export function applyKoreaCollection(previous,updates,incoming,outcome,mode,now=new Date()){
 if(!['daily','rebalance'].includes(mode))throw Error('한국 수집 모드 오류');
 const next={...updates},checked_at_utc=now.toISOString();
 try{
  if(outcome!=='success')throw Error('수집 단계 실패');const screen=publicKoreaScreen(incoming);
  if(previous&&(screen.day<previous.day||Date.parse(screen.collected_at_utc)<Date.parse(previous.collected_at_utc)))throw Error('한국 기준일 역행');
  next[mode]={status:'ok',checked_at_utc,note:mode==='rebalance'?'주간 재선정 완료':'일일 갱신 완료'};
  if(mode==='rebalance')next.daily={status:'ok',checked_at_utc,note:'주간 재선정에서 일봉도 갱신'};
  return {screen,update:next,failed:false};
 }catch{
  next[mode]={status:'error',checked_at_utc,note:mode==='rebalance'?'주간 재선정 실패 · 기존 대상 유지':'한국 일일 갱신 실패 · 이전 자료 유지'};
  return {screen:previous,update:next,failed:true};
 }
}
