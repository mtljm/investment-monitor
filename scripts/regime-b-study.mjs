import fs from 'node:fs';
import assert from 'node:assert/strict';
const D=JSON.parse(fs.readFileSync('history-input.json'));
const check=JSON.parse(fs.readFileSync('config/defense-20261211.json'));
const plan=check.plans[2];
const oldStudy=JSON.parse(fs.readFileSync('config/regime-20261211.json'));
const maps=Object.fromEntries(Object.entries(D).map(([k,r])=>[k,new Map(r.map(a=>[a[0],a]))]));
const days=D['^NDX'].map(r=>r[0]);
const val=(k,i,j=1)=>maps[k].get(days[i])?.[j];
const pct=(x,y)=>100*(x/y-1), avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
const month=(day,m)=>new Date(Date.UTC(+day.slice(0,4),+day.slice(5,7)-1-m,1)).toISOString().slice(0,10);
const obs=(key,date)=>maps[key].get(date)?.[1];
function features(i){
 const day=days[i],m=(id,n)=>obs(id,month(day,n));
 const q=(id,n)=>avg([0,1,2].map(j=>m(id,n+j)));
 const diff=id=>pct(q(id,2),q(id,5));
 const credit=D.BAA10Y.findLast(r=>r[0]<=day);
 const before=D.BAA10Y.findLast(r=>r[0]<=month(credit[0],3).slice(0,7)+credit[0].slice(7));
 const peak=Math.max(...D['^NDX'].slice(i-251,i+1).map(r=>r[2]));
 const x=[diff('PCEC96'),diff('INDPRO'),pct(m('CPIAUCNS',1),m('CPIAUCNS',13)),q('UNRATE',1)-q('UNRATE',4),(credit[1]-before[1])*100,pct(val('^NDX',i),peak)];
 return {day,i,x,under:val('TQQQ',i)<ma[i]};
}
const ma=days.map((d,i)=>i<500?NaN:avg(days.slice(i-199,i+1).map(s=>obs('TQQQ',s))));
const now=features(days.length-1);
const pool=[];
for(let i=days.indexOf('2011-01-03');i+252<days.length;i++){
 if(days[i].slice(0,7)===days[i+1].slice(0,7))continue;
 const a=features(i);
 if(a.x.every(Number.isFinite)&&Number.isFinite(ma[i]))pool.push(a);
}
const scales=[1,1,1,.3,30];
for(const a of pool)a.dist=avg(scales.map((s,i)=>Math.abs(a.x[i]-now.x[i])/s));
pool.sort((a,b)=>a.dist-b.dist);
const same=a=>a.x[0]>0&&a.x[1]>0&&a.x[2]>=3&&a.x[3]<.3&&a.x[4]>0;
const price=a=>a.x[5]<=-10&&a.x[5]>=-25&&a.under;
const pick=(arr,n)=>arr.reduce((list,a)=>list.length<n&&list.every(b=>Math.abs(a.i-b.i)>=252)?[...list,a]:list,[]);
const macro=pick(pool.filter(same),3),stress=pick(pool.filter(price),3);
const both=pool.filter(a=>price(a)&&same(a)), primary=pick(both,99);
const streak=days.map(()=>0);
for(let i=1;i<days.length;i++)streak[i]=val('TQQQ',i)>ma[i]?streak[i-1]+1:0;
function sim(a,mode='normal'){
 const i=a.i;
 const peak=Math.max(...days.slice(i-251,i+1).map(d=>maps.QQQ.get(d)[2]));
 let held=0,cash=1,defCash=1,q=0,l=0,stage=0,goal=10,cost=0;
 const path=[[days[i],100,100,100]],events=[],buys=[];
 const change=(s,t)=>val(s,t,3)/val(s,t-1,3);
 for(let t=i+1;t<=i+252;t++){
  const y=t-1;
  const bill=maps.SGOV.has(days[y])?'SGOV':'BIL';
  cash*=mode==='cash'?1:change(bill,t);
  held*=change('TQQQ',t);q*=change('QQQ',t);l*=change('QLD',t);
  const px=val('TQQQ',y);
  if(!held&&(streak[y]===3||(mode==='optional'&&y===i&&streak[y]>=4&&streak[y]<=7))){
   held=cash;cash=0;cost=val('TQQQ',t);goal=10;events.push([days[t],'진입']);
  }else if(held&&px<ma[y]){
   cash+=held;held=0;events.push([days[t],'청산']);
  }else if(held&&px>ma[y]&&px>=cost*(1+goal/100)){
   const sold=held*(goal<100?.1:.5);held-=sold;cash+=sold;
   events.push([days[t],'익절 +'+goal+'%']);goal=goal===10?25:goal<100?goal*2:goal+100;
  }
  const drop=100*(1-val('QQQ',y)/peak);
  let old=stage;
  while(stage<40&&drop>=plan[stage][0]-1e-8){
   const w=plan[stage][1],r=1-plan[stage][2];
   defCash-=w;q+=w*r;l+=w*(1-r);stage++;
  }
  if(stage!==old)buys.push([days[t],stage,100*(1-defCash)]);
  assert(defCash>=-1e-8&&held>=0&&cash>=0);
  const row=[days[t],100*val('^NDX',t)/val('^NDX',i),100*(cash+held),100*(defCash+q+l)];
  assert(row.slice(1).every(Number.isFinite));path.push(row);
 }
 const stats=[1,2,3].map(j=>{
  let high=100,mdd=0,low=0,lowDay='';
  for(const row of path){high=Math.max(high,row[j]);mdd=Math.min(mdd,pct(row[j],high));if(row[j]-100<low){low=row[j]-100;lowDay=row[0]}}
  return [...[21,63,126,252].map(n=>path[n][j]-100),mdd,low,lowDay];
 });
 return {path,stats,stage,events,buys,allocated:100*(1-defCash),streak:streak[i]};
}
const selected=[...primary,...macro,...both.filter(r=>!primary.includes(r)),...pool.filter(r=>same(r)&&!macro.includes(r)&&!both.includes(r))];
const cases=selected.map(a=>({...a,...sim(a),noInterest:sim(a,'cash').stats[1][3]}));
assert.equal(cases.length,pool.filter(same).length);
console.log('pool',pool.length,pool[0].day,pool.filter(same).length,'both',both.length);


const clean=a=>({date:a.day,signal:a.x.map(x=>+x.toFixed(3)),below:a.under,dist:a.dist&&+a.dist.toFixed(3)});
const output={now:clean(now),count:pool.length,cases:cases.map(a=>({...clean(a),both:price(a),cash:+a.noInterest.toFixed(2),events:a.events,buys:a.buys.map(([d,n,w])=>[d,n,+w.toFixed(3)]),path:a.path.map(([d,...v])=>[d,...v.map(x=>Math.round((x-100)*10000))])}))};
assert.deepEqual(output.cases.map(a=>a.date),oldStudy.cases.map(a=>a.date));
for(const [i,a] of output.cases.entries()){
 const previous=oldStudy.cases[i];
 assert.deepEqual(a.events,previous.events);
 assert.deepEqual(a.signal,previous.signal);
 assert(a.path.every((r,j)=>r.slice(0,3).every((v,k)=>v===previous.path[j][k])));
 const [ret,mdd,cash,step]=check.windows.find(r=>r[0]===a.date)[3];
 const sim=cases[i];
 assert(Math.abs(sim.stats[2][3]-ret)<.0001&&Math.abs(sim.stats[2][4]-mdd)<.0001);
 assert(Math.abs(100-sim.allocated-cash)<.0001&&sim.stage===step);
}
fs.writeFileSync('config/regime-b-20261211.json',JSON.stringify(output));
