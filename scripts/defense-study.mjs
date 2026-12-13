// Offline historical study. Input is ascending Yahoo daily [date,close,high,adjClose] per symbol.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {QQQ:q,QLD:l}=JSON.parse(fs.readFileSync(process.argv[2]||'def-prices.json'));
assert.equal(q[0][0],'2006-01-03');assert.equal(q.at(-1)[0],'2026-12-11');
const past=JSON.parse(fs.readFileSync('config/regime-20261211.json')).cases;
const ll=new Map(l.map(r=>[r[0],r]));
// Frozen pre-B weights for reproducing the comparison independently of the live plan.
const orig=[0.003115,0.00327,0.003434,0.003606,0.003786,0.003975,0.004174,0.004383,0.004602,0.004832,0.005218,0.005636,0.006087,0.006574,0.007099,0.007667,0.008281,0.008943,0.009659,0.010432,0.011579,0.012853,0.014267,0.015836,0.017578,0.019511,0.021658,0.02404,0.026684,0.02962,0.034063,0.039172,0.045048,0.051805,0.059576,0.068512,0.078789,0.090608,0.104199,0.119829];
const sum=a=>a.reduce((s,v)=>s+v,0);
const early=sum(orig.slice(0,20));
const plans=[0,1,2,3,4].map(k=>orig.map((w,i)=>{
 if(k===4){
  const late=[25,26,27,28,30,33,37,42,49,57];
  const sizes=[5,5,5,5,6,7,8,9,9];
  sizes.push(100*(1-sum(orig.slice(0,30)))-sum(sizes));
  return [i<30?10+i*.5:late[i-30],i<30?w:sizes[i-30]/100,.2+.015*i];
 }
 const drop=k===0||i<20?10+i*.5:i<30?i:30+3*(i-30);
 const weight=k<2||i<20?w:i<30 ? .021+.002*(i-20):(1-early-.30)*(10+i-30)/145;
 const lever=Math.min(k===3 ? .5:1,.2+.015*i);
 return [drop,weight,lever];
}));
for(const plan of plans){
 assert(Math.abs(sum(plan.map(r=>r[1]))-1)<1e-9);
 assert(plan.every(([d,w],i)=>w>0&&(!i||d>plan[i-1][0])));
}
const round=v=>Math.round(v*1e4)/1e4;
function simulate(start,n,plan,full){
 const high=Math.max(...q.slice(start-251,start+1).map(r=>r[2]));
 let step=0,cash=1,one=0,two=0,peak=1,mdd=0,deep=0,exhaust='',atEnd=1,post=0,nav=1;
 const path=[[q[start][0],0,100,0]],fills=[];
 for(let t=start+1;t<=start+n;t++){
  const prev=q[t-1],cur=q[t],y=ll.get(prev[0]),z=ll.get(cur[0]);
  assert(y&&z&&prev[3]>0&&cur[3]>0&&y[3]>0&&z[3]>0);
  one*=cur[3]/prev[3];two*=z[3]/y[3];
  const drop=(1-prev[1]/high)*100;
  deep=Math.max(deep,drop);
  const old=step;
  while(step<40&&drop+1e-8>=plan[step][0]){
   const [,w,p]=plan[step++];
   cash-=w;one+=w*(1-p);two+=w*p;
  }
  assert(cash>=-1e-9);
  nav=cash+one+two;peak=Math.max(peak,nav);mdd=Math.min(mdd,nav/peak-1);
  if(!exhaust&&step===40){exhaust=cur[0];atEnd=nav}
  if(exhaust)post=Math.min(post,nav/atEnd-1);
  if(full){
   path.push([cur[0],round((nav-1)*100),round(cash*100),step]);
   if(step>old)fills.push([cur[0],step,round(100*(1-cash))]);
  }
 }
 const stats={ret:round(100*(nav-1)),mdd:round(100*mdd),cash:round(cash*100),step,exhaust,post:exhaust?round(100*post):null,deep:round(deep)};
 return full?{...stats,path,fills}:stats;
}
const starts=q.map((r,i)=>i).filter(i=>q[i][0]>='2007-01-01'&&i+252<q.length&&q[i][0].slice(0,7)!==q[i+1][0].slice(0,7));
const windows=starts.map(i=>({date:q[i][0],stats:plans.map(p=>simulate(i,252,p,false))}));
const report=(date,n)=>{
 const i=q.findIndex(r=>r[0]===date);
 assert(i>=251);
 const runs=plans.map(p=>simulate(i,n,p,true));
 const test=past.find(a=>a.date===date);
 if(test&&n===252)assert(test.path.every((r,j)=>Math.abs(r[3]/10000-runs[0].path[j][1])<.005),date);
 const from=runs[0].exhaust;
 if(from){
  const j=runs[0].path.findIndex(r=>r[0]===from);
  for(const r of runs){
   r.left=r.path[j][2];
   r.after=round(100*((100+Math.min(...r.path.slice(j).map(x=>x[1])))/(100+r.path[j][1])-1));
  }
 }
 const path=runs[0].path.map((r,j)=>[r[0],...runs.map(x=>x.path[j][1])]);
 return {date,n,path,runs:runs.map(({path,...s})=>s)};
};
const studies=[report('2022-03-31',252),report('2007-12-31',252),report('2007-12-31',504),report('2020-02-28',252),report('2018-09-28',252),...past.filter(a=>a.date!=='2022-03-31').map(a=>report(a.date,252))];
const cases=past.map(a=>a.date);

const compact=windows.map(w=>[w.date,...w.stats.map(s=>[s.ret,s.mdd,s.cash,s.step])]);
const examples=studies.filter(r=>['2022-03-31','2007-12-31','2020-02-28','2011-09-30','2018-09-28'].includes(r.date));
assert.equal(windows.length,227);assert.equal(cases.length,15);
fs.writeFileSync('config/defense-20261211.json',JSON.stringify({plans,windows:compact,cases,studies:examples}));
