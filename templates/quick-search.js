function searchMarketRows(entries,query,scope='ALL',limit=12){
 const normalized=query.normalize('NFKC').trim().toLowerCase();
 if(!normalized)return [];
 const terms=normalized.split(/\s+/);
 const hits=[];
 for(const {row,market} of entries){
  if(scope!=='ALL'&&market!==scope)continue;
  const ticker=row.symbol.toLowerCase(),name=(row.name||'').normalize('NFKC').toLowerCase();
  const haystack=ticker+' '+name;
  if(!terms.every(term=>haystack.includes(term)))continue;
  const priority=ticker===normalized?0:name===normalized?1:ticker.startsWith(normalized)?2:name.startsWith(normalized)?3:4;
  hits.push({row,market,priority});
 }
 return hits.sort((a,b)=>a.priority-b.priority||a.row.symbol.localeCompare(b.row.symbol)).slice(0,limit);
}

function initQuickSearch(){
 const modal=$('quick-search'),input=$('quick-search-query'),list=$('quick-search-results');
 const status=$('quick-search-status'),opener=$('quick-search-open');
 const scopeButtons=[...modal.querySelectorAll('[data-quick-market]')];
 let scope='ALL',results=[],loading=false,loadFailure=null;
 function render(){
  const query=input.value.trim();
  const entries=[
   ...displayRows().map(row=>({row,market:'US'})),
   ...(data.asia?.rows||[]).map(row=>({row,market:'ASIA'})),
   ...(data.korea_screen?.rows||[]).map(row=>({row,market:'KR'})),
  ];
  results=searchMarketRows(entries,query,scope,13);
  const more=results.length>12;
  results=results.slice(0,12);
  const waiting=(scope==='ALL'||scope==='KR')&&data.research_revision;
  let message=!query?'종목명이나 티커를 입력하세요.':results.length?
   (more?'상위 12개 표시 · 검색어를 더 입력해 범위를 좁히세요.':results.length+'개 결과'):'검색 결과가 없습니다.';
  if(waiting&&loading)message+=' · 한국 종목 불러오는 중';
  else if(waiting&&loadFailure)message+=' · 한국 목록을 불러오지 못했습니다.';
  status.textContent=message;
  const previousKey=list.contains(document.activeElement)?document.activeElement.dataset.quickKey:null;
  list.innerHTML=results.map(({row,market},index)=>
   '<li><button type="button" data-quick-result="'+index+'" data-quick-key="'+esc(market+':'+row.symbol)+'"><strong>'+esc(row.name)+'</strong><span>'+
   esc(row.symbol+' · '+(market==='KR'?(row.market||'한국'):market==='ASIA'?(row.market||'아시아'):'미국'))+
   '</span></button></li>').join('');
  if(previousKey){
   const active=[...list.querySelectorAll('[data-quick-key]')].find(button=>button.dataset.quickKey===previousKey);
   (active||input).focus({preventScroll:true});
  }
  if(waiting&&loadFailure)list.insertAdjacentHTML('beforeend',
   '<li><button type="button" class="btn" data-quick-retry>'+(loadFailure.code==='RESEARCH_REVISION_MISMATCH'?'페이지 새로고침':'한국 목록 다시 불러오기')+'</button></li>');
 }
 async function loadKorea(retry=false){
  if(!data.research_revision||loading)return;
  loading=true;loadFailure=null;render();
  try{await loadResearch({retry});}
  catch(error){loadFailure=error;}
  finally{loading=false;if(modal.open)render();}
 }
 function select(index){
  const hit=results[index];
  if(!hit)return;
  modal.close();
  if(hit.market!=='KR'){showDetail(hit.row.symbol);return;}
  followingDirectSymbol=hit.row.symbol;
  $('following-share-link').hidden=true;
  if($('following').hidden)selectWatchMode('following');
  activateView('watchlist');
  setViewLocation('watchlist');
  focusResearch('following-detail');
 }
 function open(){
  if(modal.open||document.querySelector('dialog[open]'))return;
  scope='ALL';input.value='';loadFailure=null;
  for(const button of scopeButtons)button.setAttribute('aria-pressed',String(button.dataset.quickMarket===scope));
  render();modal.showModal();input.focus({preventScroll:true});
 }
 opener.addEventListener('click',open);
 document.addEventListener('keydown',event=>{
  if(event.key!=='/'||event.ctrlKey||event.altKey||event.metaKey||event.isComposing||
    event.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])')||document.querySelector('dialog[open]'))return;
  event.preventDefault();open();
 });
 input.addEventListener('input',()=>{
  render();
  const query=input.value.normalize('NFKC').trim();
  const couldBeKorean=/\p{Script=Hangul}/u.test(query)||/^(?:[0-9]{3,6}|[0-9][0-9A-Za-z]{5})$/.test(query);
  if(!loadFailure&&(scope==='KR'||scope==='ALL'&&couldBeKorean))loadKorea();
 });
 modal.addEventListener('click',event=>{
  const scopeButton=event.target.closest('[data-quick-market]');
  if(scopeButton){
   scope=scopeButton.dataset.quickMarket;
   for(const button of scopeButtons)button.setAttribute('aria-pressed',String(button===scopeButton));
   loadFailure=null;render();input.focus({preventScroll:true});
   if(scope==='KR')loadKorea();
   return;
  }
  if(event.target.closest('[data-quick-retry]')){
   if(loadFailure?.code==='RESEARCH_REVISION_MISMATCH')location.reload();
   else{input.focus({preventScroll:true});loadKorea(true);}
   return;
  }
  const button=event.target.closest('[data-quick-result]');
  if(button)select(Number(button.dataset.quickResult));
 });
 modal.addEventListener('keydown',event=>{
  if(event.isComposing)return;
  const buttons=[...list.querySelectorAll('[data-quick-result]')];
  const selected=buttons.indexOf(document.activeElement);
  if(event.target===input&&event.key==='Enter'&&buttons.length){event.preventDefault();select(0);}
  if((event.target===input||selected>=0)&&['ArrowDown','ArrowUp'].includes(event.key)&&buttons.length){
   event.preventDefault();
   const next=event.key==='ArrowDown'?Math.min(selected+1,buttons.length-1):selected-1;
   (next<0?input:buttons[next]).focus();
  }
 });
}
