// The HTML repeats each price field name once per series. The public JSON still uses bar objects.
const dashboardHistoryVersion=1;
const nestedHistoryGroups=['asia','etf_watch','three_low'];

function mapDashboardHistories(data,transform){
 const mapRows=rows=>rows.map(row=>({...row,history:transform(row.history)}));
 const result={...data,rows:mapRows(data.rows)};
 for(const key of nestedHistoryGroups)if(data[key]?.rows){
  result[key]={...data[key],rows:mapRows(data[key].rows)};
 }
 return result;
}

export function encodeDashboardHistories(data){
 const packed=mapDashboardHistories(data,bars=>{
  const fields=new Set(bars.flatMap(bar=>Object.keys(bar)));
  // An empty string represents an absent numeric field. Null remains a recorded missing value.
  return Object.fromEntries([...fields].map(field=>[field,bars.map(bar=>bar[field]===undefined?'':bar[field])]));
 });
 return {...packed,chart_history_encoding:dashboardHistoryVersion};
}

export function decodeDashboardHistories(data){
 if(data?.chart_history_encoding===undefined)return data;
 if(data.chart_history_encoding!==dashboardHistoryVersion)throw Error('지원하지 않는 일봉 저장 형식입니다.');
 const result=mapDashboardHistories(data,history=>{
  if(!history||typeof history!=='object'||Array.isArray(history))throw Error('일봉 저장 열 형식 오류');
  const columns=Object.entries(history);
  if(!columns.length)return [];
  const length=history.time?.length;
  if(!Number.isInteger(length)||length<1||length>90||!Array.isArray(history.close)||
    columns.some(([key,values])=>!/^[a-z][a-z0-9_]*$/.test(key)||!Array.isArray(values)||values.length!==length)){
   throw Error('일봉 저장 열 길이 오류');
  }
  const bars=Array.from({length},()=>({}));
  for(const [key,values] of columns){
   for(let i=0;i<length;i++){
    const value=values[i];
    if((key==='time'||key==='close')&&!Number.isFinite(value))throw Error('일봉 기준값 오류');
    if(value==='')continue;
    if(value!==null&&!Number.isFinite(value))throw Error('일봉 저장값 오류');
    bars[i][key]=value;
   }
  }
  return bars;
 });
 delete result.chart_history_encoding;
 return result;
}
