const displayPreferencesKey='investment-monitor:display:v1';

function applyDisplayPreferences(preferences){
 const {watch,daily,following,market}=preferences||{};
 const sortOptions=[...$('watch-sort').options].map(option=>option.value);
 sortKey=sortOptions.includes(watch?.sortKey)?watch.sortKey:'snapshot_rank';
 ascending=typeof watch?.ascending==='boolean'?watch.ascending:sortKey==='snapshot_rank'||sortKey==='symbol';
 detailRange=[0,1,3].includes(daily?.range)?daily.range:3;
 detailMode=daily?.mode==='candles'?'candles':'line';
 detailGuides=daily?.guides===true;
 for(const key of Object.keys(chartLayers))chartLayers[key]=daily?.layers?.[key]!==false;
 $('following-market').value=market==='US'?'US':'KR';
 for(const key of Object.keys(followingChartOptions)){
  const saved=following?.[key],options=followingChartOptions[key];
  options.range=[10,30,60,90].includes(saved?.range)?saved.range:key==='KR'?10:60;
  for(const layer of ['averages','bollinger','guides','volume'])options[layer]=saved?.[layer]!==false;
 }
}

function storeDisplayPreferences(){
 const preferences={
  watch:{sortKey,ascending},
  daily:{range:detailRange,mode:detailMode,guides:detailGuides,layers:chartLayers},
  following:followingChartOptions,
  market:$('following-market').value,
 };
 try{localStorage.setItem(displayPreferencesKey,JSON.stringify(preferences));}catch{}
}

function initDisplayPreferences(){
 let preferences;
 try{preferences=JSON.parse(localStorage.getItem(displayPreferencesKey));}catch{}
 applyDisplayPreferences(preferences);
 $('display-preferences-reset').addEventListener('click',()=>{
  try{localStorage.removeItem(displayPreferencesKey);}catch{}
  applyDisplayPreferences();
  followingChartNavigation=null;
  renderTable();
  toast('화면 설정을 기본값으로 돌렸습니다.');
 });
}
