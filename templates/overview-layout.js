const overviewMarkup=new WeakMap();
function updateOverviewMarkup(target,html){
 if(overviewMarkup.get(target)===html)return;
 const expanded=target.querySelector('details')?.open===true;
 target.innerHTML=html;
 const disclosure=target.querySelector('details');
 if(expanded&&disclosure)disclosure.open=true;
 overviewMarkup.set(target,html);
}
function updateOverviewLabel(target,value){
 if(target&&target.textContent!==value)target.textContent=value;
}
function initOverviewLayout(){
 const sections=[...document.querySelectorAll('.overview-section')],button=$('overview-expand');
 function sync(){const all=sections.every(el=>el.open);button.textContent=all?'상세 모두 접기':'상세 모두 펼치기';button.setAttribute('aria-expanded',String(all));}
 button.addEventListener('click',()=>{const open=!sections.every(el=>el.open);sections.forEach(el=>el.open=open);sync();});
 sections.forEach(el=>el.addEventListener('toggle',sync));
 for(const jump of document.querySelectorAll('[data-overview-jump]')){
  jump.addEventListener('click',()=>{
   const target=$(jump.dataset.overviewJump);
   const section=target.tagName==='DETAILS'?target:target.closest('details.overview-section');
   if(section)section.open=true;
   requestAnimationFrame(()=>{
    target.scrollIntoView({block:'start'});
    (target.tagName==='DETAILS'?target.querySelector('summary'):target).focus({preventScroll:true});
   });
  });
 }
 sync();
}
