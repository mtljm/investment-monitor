const priceChartColors={sma20:'#bc6c25',sma50:'#8757b4',sma200:'#326d88',band:'#719ac5',reference:'#8e7853'};
const priceChartAverageDashes={sma20:'5 3',ma20:'5 3',sma50:'9 4',medium:'9 4',sma200:'8 3 2 3',slow:'8 3 2 3',fast:'2 3'};
function priceChartStroke({color,dash,width=1.2}){
 return 'stroke="'+color+'" stroke-width="'+width+'"'+(dash?' stroke-dasharray="'+dash+'"':'');
}
const priceChartMedia=typeof matchMedia==='function'?matchMedia('(max-width:600px)'):null;
function priceChartBounds(){
 const mobile=priceChartMedia?.matches===true;
 return {mobile,width:mobile?420:720,height:mobile?320:310,left:10,right:mobile?330:615,top:22,bottom:mobile?290:280};
}
function buildPriceChart(points,{averages=[],levels=[],bollinger=false,ranges=false,candles=false,format=num,currentLabel=false}={}){
 const bounds=priceChartBounds(),{mobile,left,right,top,bottom}=bounds;
 const overlays=averages.filter(({key})=>points.some(p=>Number.isFinite(p[key])))
  .map(line=>({...line,width:1.2,dash:priceChartAverageDashes[line.key]||'5 3'}));
 const lines=[...overlays];
 if(bollinger)for(const key of ['bb_upper','bb_lower']){
  if(points.some(p=>Number.isFinite(p[key])))lines.push({key,color:priceChartColors.band,dash:'2 4',width:1});
 }
 const hasBand=lines.some(line=>line.key==='bb_upper'||line.key==='bb_lower');
 const references=levels.filter(level=>Number.isFinite(level.value));
 const values=points.flatMap(p=>[p.close,...lines.map(({key})=>p[key]),...(ranges||candles?[p.high,p.low]:[])])
  .concat(references.map(l=>l.value)).filter(Number.isFinite);
 const min=Math.min(...values),max=Math.max(...values),pad=(max-min||Math.abs(max)*.01||1)*.07,lo=min-pad,hi=max+pad;
 const x=i=>left+i/(points.length-1)*(right-left),y=v=>top+(hi-v)/(hi-lo)*(bottom-top);
 const valid=points.filter(p=>Number.isFinite(p.close)),last=valid.at(-1);
 const closeColor=last.close>=valid[0].close?'#c63d45':'#2867bd';
 const closeStyle={key:'close',label:'종가',color:closeColor,width:2.8};
 const line=key=>{
  let active=false;
  return points.map((p,i)=>{
   if(!Number.isFinite(p[key])){active=false;return '';}
   const command=active?'L':'M';active=true;
   return command+x(i).toFixed(2)+','+y(p[key]).toFixed(2);
  }).join(' ');
 };
 const path=style=>'<path data-price-series="'+style.key+'" d="'+line(style.key)+'" fill="none" '+priceChartStroke(style)+' stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
 const ticks=mobile?3:4,font=mobile?12:10;
 const grid=Array.from({length:ticks+1},(_,i)=>{
  const value=lo+(hi-lo)*i/ticks,py=y(value);
  return '<line x1="'+left+'" x2="'+right+'" y1="'+py+'" y2="'+py+'" stroke="#e5e9ee"/><text x="'+(right+8)+'" y="'+(py+3)+'" fill="#637789" font-size="'+font+'">'+format(value)+'</text>';
 }).join('');
 const rangeLines=ranges?points.map((p,i)=>Number.isFinite(p.high)&&Number.isFinite(p.low)&&p.high>=p.low?
  '<line x1="'+x(i)+'" x2="'+x(i)+'" y1="'+y(p.high)+'" y2="'+y(p.low)+'" stroke="#a0afbd" opacity=".58"/>' :'').join(''):'';
 const bands=[];let band=[];
 if(hasBand)for(let i=0;i<points.length;i++){
  const p=points[i];
  if(Number.isFinite(p.bb_upper)&&Number.isFinite(p.bb_lower))band.push({p,i});
  else if(band.length){bands.push(band);band=[];}
 }
 if(band.length)bands.push(band);
 const shade=bands.filter(b=>b.length>1).map(b=>'<polygon points="'+b.map(({p,i})=>x(i)+','+y(p.bb_upper)).concat([...b].reverse().map(({p,i})=>x(i)+','+y(p.bb_lower))).join(' ')+'" fill="'+priceChartColors.band+'" opacity=".12"/>').join('');
 const guides=references.map(({value,color=priceChartColors.reference,dash='5 4',from=0,to,emphasis=false,label,opacity})=>{
  const py=y(value),start=x(from),end=to===undefined?right:x(to);
  return '<line x1="'+start+'" x2="'+end+'" y1="'+py+'" y2="'+py+'" stroke="'+color+'" stroke-width="'+(emphasis?1.4:.8)+'" stroke-dasharray="'+dash+'" opacity="'+(opacity??.85)+'"/>'+
   (label?'<text x="'+(left+5)+'" y="'+(py-4)+'" fill="'+color+'" font-size="'+font+'">'+esc(label)+'</text>':'');
 }).join('');
 const candleWidth=Math.max(1,(right-left)/(points.length-1)*.62);
 const bodies=candles?points.map((p,i)=>{
  const color=p.close>=p.open?'#bc454c':'#3677a9';
  return '<g data-candle><line x1="'+x(i)+'" x2="'+x(i)+'" y1="'+y(p.high)+'" y2="'+y(p.low)+'" stroke="'+color+'"/><rect x="'+(x(i)-candleWidth/2)+'" y="'+Math.min(y(p.open),y(p.close))+'" width="'+candleWidth+'" height="'+Math.max(1,Math.abs(y(p.open)-y(p.close)))+'" fill="'+color+'"/></g>';
 }).join(''):path(closeStyle);
 const latestX=x(points.indexOf(last)),latestY=y(last.close);
 const latest=currentLabel?'<circle cx="'+latestX+'" cy="'+latestY+'" r="3" fill="'+closeColor+'"/><text x="'+(right+8)+'" y="'+(latestY-7)+'" fill="'+closeColor+'" font-size="'+(mobile?13:10)+'" font-weight="700">현재 '+format(last.close)+'</text>':'';
 return {...bounds,lo,hi,x,y,step:(right-left)/(points.length-1),closeColor,closeStyle,overlays,hasBand,hasRanges:!!rangeLines,
  markup:grid+shade+rangeLines+guides+lines.map(path).join('')+bodies+latest};
}
function priceChartLegend(items){
 return '<ul class="chart-legend price-chart-legend">'+items.map(item=>'<li><svg viewBox="0 0 28 10" aria-hidden="true" focusable="false"><line x1="1" x2="27" y1="5" y2="5" '+priceChartStroke(item)+'/></svg>'+esc(item.label)+'</li>').join('')+'</ul>';
}
