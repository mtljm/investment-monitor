function initOverviewLayout(){
 const sections=[...document.querySelectorAll('.overview-section')],button=$('overview-expand');
 function sync(){const all=sections.every(el=>el.open);button.textContent=all?'상세 모두 접기':'상세 모두 펼치기';button.setAttribute('aria-expanded',String(all));}
 button.addEventListener('click',()=>{const open=!sections.every(el=>el.open);sections.forEach(el=>el.open=open);sync();});
 sections.forEach(el=>el.addEventListener('toggle',()=>{sync();if(el.open)requestAnimationFrame(renderSectors);}));
 document.querySelectorAll('[data-overview-jump]').forEach(button=>button.addEventListener('click',()=>{const target=$(button.dataset.overviewJump);if(target.tagName==='DETAILS')target.open=true;requestAnimationFrame(()=>{target.scrollIntoView({block:'start'});if(target.tagName==='DETAILS')target.querySelector('summary').focus({preventScroll:true});});}));
 $('heatmap-index').addEventListener('change',e=>{$('heatmap-sp').hidden=e.target.value!=='sp';$('heatmap-ndx').hidden=e.target.value!=='ndx';requestAnimationFrame(renderSectors);});
 sync();
}
