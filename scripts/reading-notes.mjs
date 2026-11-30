export function validateReadingNotes(input){
 if(input?.version!==1||!Array.isArray(input.items)||input.items.length>100)throw Error('글 모음 형식 오류');
 const ids=new Set(),orders=new Set();
 return {version:1,items:input.items.map(item=>{
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(item.id||'')||ids.has(item.id)||!Number.isInteger(item.order)||item.order<1||orders.has(item.order))throw Error('글 식별자·순서 오류');ids.add(item.id);orders.add(item.order);
  const text=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('글 내용 길이 오류');return v.trim();};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(item.added||'')||!Number.isFinite(Date.parse(item.added))||new Date(item.added).toISOString().slice(0,10)!==item.added)throw Error('글 등록일 오류');
  if(item.url){const u=new URL(item.url);if(u.protocol!=='https:'||u.username||u.password)throw Error('글 원문 주소 오류');}
  if(!Array.isArray(item.tags)||item.tags.length>8||!Array.isArray(item.sections)||!item.sections.length||item.sections.length>12)throw Error('글 분류·상세 오류');
  return {id:item.id,order:item.order,added:item.added,title:text(item.title,160),author:text(item.author,160),url:item.url||'',tags:item.tags.map(t=>text(t,30)),summary:text(item.summary,600),sections:item.sections.map(s=>{if(!Array.isArray(s.paragraphs)||!s.paragraphs.length||s.paragraphs.length>30)throw Error('글 문단 오류');return {heading:text(s.heading,100),paragraphs:s.paragraphs.map(p=>text(p,10000))};})};
 }).sort((a,b)=>a.order-b.order)};
}
