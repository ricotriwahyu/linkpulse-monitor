'use strict';
const $=id=>document.getElementById(id);
function el(tag,text,cls='') {
  const item=document.createElement(tag); item.textContent=text; item.className=cls; return item;
}
let services=[];
const status=s=>s.ms===null?'Offline':s.ms>=200?'Slow':'Online';
const format=s=>s.ms===null?s.error:`${s.ms} ms`;
const stamp=s=>new Date(s.time).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'medium'});
function sample() {
  const names=['Branch gateway','File server','Support portal','Finance database','Mail relay'];
  services=names.map((name,i)=>({name,host:`192.0.2.${10+i}`,port:[443,445,443,5432,587][i],
    samples:Array.from({length:30},(_,j)=>{
      const down=(i===1&&j>=25)||(i===4&&j>=15&&j<18);
      return {time:new Date(Date.now()-(29-j)*30000).toISOString(),ms:down?null:(i===2&&j>23?212:10)+((j*19+i*31)%47),error:down?'TimeoutError':null};
    })}));
  $('source').textContent='Simulated data · 30 checks per service'; render();
}
function validate(rows) {
  if(!Array.isArray(rows)||!rows.length||rows.length>12) return false;
  return rows.every(r=>r && typeof r.name==='string' && typeof r.host==='string' && Number.isInteger(r.port) && r.port>0 && r.port<65536 &&
    Array.isArray(r.samples) && r.samples.length && r.samples.length<=60 && r.samples.every(s=>s && typeof s.time==='string' && Number.isFinite(Date.parse(s.time)) &&
    ((s.ms===null && typeof s.error==='string') || (Number.isFinite(s.ms) && s.ms>=0 && s.error===null))));
}
function render() {
  $('stats').replaceChildren(); $('list').replaceChildren(); $('events').replaceChildren();
  for(const key of ['Monitored','Online','Slow','Offline']) {
    const count=services.filter(r=>key==='Monitored'||status(r.samples.at(-1))===key).length;
    const card=el('div',key,'card');card.append(el('b',count,key.toLowerCase()));$('stats').append(card);
  }
  const events=[];
  for(const {name,host,port,samples} of services) {
    const last=samples.at(-1), state=status(last);
    if($('filter').selectedIndex && state!==$('filter').value) continue;
    const row=el('tr',''), service=el('td',name), cell=el('td',''), chart=el('div','','chart');
    service.append(el('span',`${host}:${port}`));service.title='Last check: '+stamp(last);
    samples.forEach((s,i)=>{
      const prev=samples[i-1];
      if((!prev&&s.ms===null)||(prev&&(prev.ms===null)!==(s.ms===null))) events.push({name,s});
    });
    const max=Math.max(100,...samples.map(s=>s.ms||0));
    for(const s of samples.slice(-30)) {
      const bar=el('i','',status(s).toLowerCase());
      bar.style.height=(s.ms===null?32:Math.round(6+s.ms/max*27))+'px';
      bar.title=`${stamp(s)} · ${format(s)}`;chart.append(bar);
    }
    cell.append(chart);
    const rate=100*samples.filter(s=>s.ms!==null).length/samples.length;
    row.append(service,el('td',state,state.toLowerCase()),el('td',format(last)),cell,el('td',rate.toFixed(1)+'%'));
    $('list').append(row);
  }
  events.sort((a,b)=>Date.parse(b.s.time)-Date.parse(a.s.time));
  for(const {name,s} of events.slice(0,8)) {
    const item=el('div',stamp(s),'event');
    item.append(el('b',name),el('span',s.ms===null?s.error:'Recovered',s.ms===null?'offline':'online'));
    $('events').append(item);
  }
  if(!events.length) $('events').append(el('div','No outages recorded for this selection.','event'));
}
$('filter').onchange=render;
$('demo').onclick=()=>{$('filter').selectedIndex=0;sample();};
$('load').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try {
    if(file.size>1000000) throw Error();
    const rows=JSON.parse(await file.text()); if(!validate(rows)) throw Error();
    services=rows; $('filter').selectedIndex=0;
    $('source').textContent=`Imported · Last check: ${stamp(rows.map(r=>r.samples.at(-1)).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))[0])}`;
    render();
  } catch { $('source').textContent='Invalid snapshot. Previous data still displayed.'; }
  e.target.value='';
};
sample();
