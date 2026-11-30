import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../templates/ma-alignment.js',import.meta.url),'utf8');
const {indexMaAlignment:calc}=vm.runInNewContext(source+';({indexMaAlignment})');
const days=['2026-11-19','2026-11-20','2026-11-23','2026-11-24','2026-11-25','2026-11-27'];
const row=(values=[120,110,100])=>({group:'지수',symbol:'^GSPC',status:'ok',bar_time_utc:'2026-11-27T14:30:00Z',history:days.map((d,i)=>({time:Date.parse(d+'T14:30:00Z')/1000,close:130,sma20:values[0]-5+i,sma50:values[1]-5+i,sma200:values[2]-5+i}))});
test('정배열·역배열·네 가지 혼조를 서로 구분한다',()=>{
 for(const [values,label] of [[[120,110,100],'정배열'],[[100,110,120],'역배열'],[[120,100,110],'혼조 배열'],[[110,120,100],'혼조 배열'],[[100,120,110],'혼조 배열'],[[110,100,120],'혼조 배열']])assert.equal(calc(row(values),'2026-11-27').label,label);
 assert.equal(calc(row(),'2026-11-27').order,'SMA20 > SMA50 > SMA200');
});
test('동률은 정·역배열로 오인하지 않고 접점으로 표시한다',()=>{
 for(const values of [[100,100,90],[100,90,100],[90,100,100],[100,100,100]])assert.equal(calc(row(values),'2026-11-27').label,'접점 배열');
 assert.match(calc(row([100,100,100]),'2026-11-27').order,/SMA20 = SMA50 = SMA200/);
});
test('이평선 순서와 5거래일 기울기 및 종가 위치는 독립적이다',()=>{
 const r=row();for(let i=0;i<6;i++)Object.assign(r.history[i],{sma20:125-i,sma50:115-i,sma200:105-i});
 const result=calc(r,'2026-11-27');assert.equal(result.label,'정배열');assert.equal(result.slopeLabel,'세 이평선 모두 하락');assert.equal(result.pricePosition,'종가가 세 이평선 위');assert.ok(result.lines[0].slope<0);
});
test('미완료 일봉을 제외하고 최신값·장기 평균·기울기 누락을 구분한다',()=>{
 const r=row();r.history.push({...r.history.at(-1),time:Date.parse('2026-11-30T14:30:00Z')/1000,sma20:1});assert.equal(calc(r,'2026-11-27').label,'정배열');
 assert.equal(calc(row(),'2026-11-30').missing,true);
 const missing=row();delete missing.history.at(-1).sma200;assert.equal(calc(missing,'2026-11-27').missing,true);
 const short=row();short.history=short.history.slice(-2);assert.equal(calc(short,'2026-11-27').missing,false);assert.equal(calc(short,'2026-11-27').slopeLabel,'기울기 이력 부족');
});
test('주식·아시아 제외 및 지연 수집 보류 문구를 렌더링한다',()=>{
 let late=false;const ctx={collectionHealth:()=>({expectedDay:'2026-11-27',late}),data:{},esc:String,num:n=>n.toFixed(2),pct:n=>n.toFixed(2)+'%',cls:()=>'',Date};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 assert.equal(ctx.indexMaAlignmentHtml({...row(),group:'대형주'}),'');assert.equal(ctx.indexMaAlignmentHtml({...row(),market_region:'ASIA'}),'');
 assert.match(ctx.indexMaAlignmentHtml(row()),/이평선 배열 · 정배열/);late=true;assert.match(ctx.indexMaAlignmentHtml(row()),/확인 보류/);
});
