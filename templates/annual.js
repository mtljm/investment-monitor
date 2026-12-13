const el=id=>document.getElementById(id);
 const colors=['#176897','#b15b25'];
 const annual=[
  [2020,354.58,4227.79,105.49,9.651],[2021,395.77,4668.93,86.77,1904.582],
  [2022,314.22,4664.31,112.43,2553.716],[2023,322.36,5795.76,123.65,1018.483],
  [2024,352.83,6716.63,135.86,473.460],[2025,363.77,7595.42,150.93,105.993]
 ];
 el('liq-years').innerHTML=['하이일드 / MMF','연준 익일 역레포 / MMF'].map((name,k)=>{
  const pct=annual.map(([,hy,tax,exempt,repo])=>100*(k?repo:hy)/(tax+exempt));
  return '<article><h4>'+name+'</h4>'+annual.map(([year],i)=>'<div style="display:grid;grid-template-columns:3em 1fr 4em;align-items:center;gap:.7em"><span>'+year+'</span><span style="background:'+colors[k]+';height:.55em;width:'+100*pct[i]/Math.max(...pct)+'%"></span><span>'+pct[i].toFixed(2)+'%</span></div>').join('')+'</article>';
 }).join('');
