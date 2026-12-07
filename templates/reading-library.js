const READING_NOTES=__READING_NOTES__;
let localReadings=[],readingSelected=null;
const readingStorageKey='investment-monitor-reading-notes-v1';
function allReadings(){return [...READING_NOTES.items,...localReadings].sort((a,b)=>a.order-b.order);}
function readingMessage(text){$('reading-message').textContent=text;}
function saveLocalReadings(items){
 const clean=validateReadingNotes({version:1,items:[...READING_NOTES.items,...items]});
 const local=clean.items.filter(x=>!READING_NOTES.items.some(y=>y.id===x.id));
 try{localStorage.setItem(readingStorageKey,JSON.stringify({version:1,items:local}));localReadings=local;return true;}catch{readingMessage('저장 공간이 부족하거나 브라우저 저장이 차단됐습니다. 저장되지 않았습니다.');return false;}
}
function readingMatches(){
 const query=$('reading-search').value.trim().toLowerCase(),desc=$('reading-order').value==='desc';
 return allReadings().filter(x=>[x.title,x.author,x.summary,...x.tags,...x.sections.flatMap(s=>[s.heading,...s.paragraphs])].join(' ').toLowerCase().includes(query)).sort((a,b)=>(a.order-b.order)*(desc?-1:1));
}
function renderReadings(){
 const items=readingMatches();
 $('reading-count').textContent=items.length+'개 표시 / 게시 글 '+READING_NOTES.items.length+'개 + 이 브라우저의 글 '+localReadings.length+'개';
 $('reading-cards').hidden=!!readingSelected;$('reading-detail').hidden=!readingSelected;
 $('reading-cards').innerHTML=items.map(item=>'<button type="button" class="reading-card" data-reading="'+esc(item.id)+'" aria-label="'+esc(item.title)+' 상세 보기"><div class="reading-card-meta"><span>등록 '+String(item.order).padStart(2,'0')+'</span><time>'+esc(item.added)+'</time></div><div class="reading-tags">'+item.tags.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div><h2>'+esc(item.title)+'</h2><p>'+esc(item.summary)+'</p><div class="reading-card-bottom"><span>'+esc(item.author)+'</span><strong>상세 보기</strong></div></button>').join('')||'<p class="info-box">검색 결과가 없습니다.</p>';
 if(readingSelected)renderReadingDetail();
}
function restoreReadingCard(id){
 const card=[...$('reading-cards').querySelectorAll('[data-reading]')].find(button=>button.dataset.reading===id);
 const target=card||$('reading-search');
 target.scrollIntoView({block:'nearest'});
 target.focus({preventScroll:true});
}
function renderReadingDetail(){
 const items=readingMatches(),index=items.findIndex(x=>x.id===readingSelected),item=items[index];
 if(!item){readingSelected=null;renderReadings();return;}
 const local=localReadings.some(x=>x.id===item.id);
 $('reading-detail').innerHTML='<div class="reading-detail-toolbar"><button type="button" class="btn" data-reading-back>카드 목록</button><span>'+String(index+1)+' / '+items.length+'</span></div><header><p class="research-meta">등록 '+String(item.order).padStart(2,'0')+' · '+esc(item.added)+' · '+esc(item.author)+'</p><h2 id="reading-article-title">'+esc(item.title)+'</h2><p class="reading-lead">'+esc(item.summary)+'</p>'+(item.url?'<a href="'+esc(item.url)+'" target="_blank" rel="noopener noreferrer">원문 보기</a>':'<p class="research-meta">'+(local?'직접 등록한 본문 · 원문 주소 없음':'대화에서 공유된 본문 · 원문 주소 없음')+'</p>')+'</header>'+item.sections.map(section=>'<section><h3>'+esc(section.heading)+'</h3>'+section.paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')+'</section>').join('')+'<nav class="reading-pagination" aria-label="글 이어 읽기"><button type="button" class="btn" data-reading="'+esc(items[index-1]?.id||'')+'" '+(index===0?'disabled':'')+'>이전 글</button><button type="button" class="btn" data-reading-back>카드 목록</button><button type="button" class="btn" data-reading="'+esc(items[index+1]?.id||'')+'" '+(index===items.length-1?'disabled':'')+'>다음 글</button></nav>'+(local?'<button type="button" class="btn" data-reading-delete="'+esc(item.id)+'">이 브라우저에서 글 삭제</button>':'');
}
function readingFocus(id){$(id).scrollIntoView({block:'start'});$(id).focus({preventScroll:true});}
function initReadings(){
 try{const stored=localStorage.getItem(readingStorageKey);if(stored){const parsed=JSON.parse(stored);const clean=validateReadingNotes({version:parsed.version,items:[...READING_NOTES.items,...parsed.items]});localReadings=clean.items.filter(x=>!READING_NOTES.items.some(y=>y.id===x.id));}}catch{readingMessage('기존 브라우저 저장 자료를 읽지 못했습니다. 원본 저장값은 유지했습니다.');}
 for(const id of ['reading-search','reading-order'])$(id).addEventListener('input',()=>{readingSelected=null;setViewLocation('readings',true);renderReadings();});
 $('readings').addEventListener('click',e=>{
  const select=e.target.closest('[data-reading]'),back=e.target.closest('[data-reading-back]'),remove=e.target.closest('[data-reading-delete]');
  if(select&&!select.disabled&&select.dataset.reading){
   readingSelected=select.dataset.reading;
   setViewLocation('readings');
   renderReadings();readingFocus('reading-detail');
  }
  if(back){
   const previous=readingSelected;
   readingSelected=null;
   setViewLocation('readings',true);
   renderReadings();restoreReadingCard(previous);
  }
  if(remove&&confirm('이 브라우저에 저장한 글을 삭제할까요? 필요한 경우 먼저 JSON 백업을 저장하세요.')){if(saveLocalReadings(localReadings.filter(x=>x.id!==remove.dataset.readingDelete))){readingSelected=null;renderReadings();}}
 });
 $('reading-form').addEventListener('submit',e=>{
  e.preventDefault();const body=$('reading-body').value.trim(),url=$('reading-url').value.trim();
  const item={id:'local-'+crypto.randomUUID(),order:Math.max(0,...allReadings().map(x=>x.order))+1,added:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()),title:$('reading-title').value.trim(),author:'직접 등록 · 이 브라우저',url,tags:['직접 등록','본문 발췌'],summary:body.replace(/\s+/g,' ').slice(0,220),sections:[{heading:'등록한 본문',paragraphs:body.split(/\n\s*\n/).filter(Boolean).flatMap(p=>p.match(/[\s\S]{1,10000}/g)||[])}]};
  try{if(body.length>30000)throw Error('본문은 30,000자 이내로 입력하세요.');validateReadingNotes({version:1,items:[item]});if(saveLocalReadings([...localReadings,item])){$('reading-form').reset();readingMessage('이 브라우저에 저장했습니다. 요약은 본문 앞부분을 발췌한 것이며 자동 AI 분석이 아닙니다.');readingSelected=item.id;$('reading-search').value='';setViewLocation('readings');renderReadings();readingFocus('reading-detail');}}catch(error){readingMessage(error.message);}
 });
 $('reading-export').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,items:allReadings()},null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='investment-reading-notes.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 $('reading-import').addEventListener('change',async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{if(file.size>1000000)throw Error('백업은 1MB 이내여야 합니다.');const incoming=validateReadingNotes(JSON.parse(await file.text()));const merged=new Map(localReadings.map(x=>[x.id,x]));for(const item of incoming.items)if(!READING_NOTES.items.some(x=>x.id===item.id))merged.set(item.id,item);let order=Math.max(0,...READING_NOTES.items.map(x=>x.order));const normalized=[...merged.values()].sort((a,b)=>a.order-b.order).map(x=>({...x,order:++order}));if(saveLocalReadings(normalized)){readingSelected=null;setViewLocation('readings',true);renderReadings();readingMessage('백업을 병합했습니다. 현재 게시 글은 백업으로 덮어쓰지 않습니다.');}}catch(error){readingMessage('백업을 불러오지 못했습니다: '+error.message);}finally{e.target.value='';}
 });
}
