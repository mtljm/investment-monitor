import {testCases} from './helpers/test-cases.mjs';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
const source=await readFile(new URL('../templates/dashboard.js',import.meta.url),'utf8');
const menu=source.slice(source.indexOf('function setMenuOpen('),source.indexOf('mobileNavigation.addEventListener('));
function fixture(){
 const listeners={},attributes={'aria-expanded':'false'},media={matches:true};let focus=0,prevented=0;
 const sidebar={addEventListener:(name,fn)=>listeners['sidebar:'+name]=fn};
 const toggle={getAttribute:name=>attributes[name],setAttribute:(name,value)=>attributes[name]=String(value),focus:()=>focus++,closest:()=>sidebar,addEventListener:(name,fn)=>listeners['toggle:'+name]=fn};
 const nav={classList:{toggle(){}},addEventListener:(name,fn)=>listeners['nav:'+name]=fn};
 vm.runInNewContext(menu,{$:id=>id==='menu-toggle'?toggle:nav,mobileNavigation:media});
 return {listeners,attributes,media,key(key){listeners['sidebar:keydown']({key,preventDefault:()=>prevented++});},get focus(){return focus;},get prevented(){return prevented;}};
}

testCases("모바일 메뉴의 Escape 닫기와 초점 유지", [
  ['Escape dismisses an expanded mobile menu from its toggle or any sidebar descendant and restores focus', ()=>{
   const m=fixture();m.listeners['toggle:click']();assert.equal(m.attributes['aria-expanded'],'true');m.key('Escape');assert.equal(m.attributes['aria-expanded'],'false');assert.equal(m.focus,1);assert.equal(m.prevented,1);
  }],
  ['Escape does not steal focus for a closed menu or desktop navigation', ()=>{
   const m=fixture();m.key('Escape');assert.equal(m.focus,0);m.listeners['toggle:click']();m.media.matches=false;m.key('Escape');assert.equal(m.attributes['aria-expanded'],'true');assert.equal(m.focus,0);m.media.matches=true;m.key('Tab');assert.equal(m.focus,0);assert.equal(m.prevented,0);
  }],
]);
