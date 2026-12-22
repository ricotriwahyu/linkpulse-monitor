'use strict';
const $=id=>document.getElementById(id);
function el(tag,text,cls='') {
  const item=document.createElement(tag); item.textContent=text; item.className=cls; return item;
}
let services=[];
let mode='demo', generation=0, activeService=null, liveReady=false;
const local=location.protocol==='http:' && location.hostname==='127.0.0.1' && location.pathname==='/';
const identity=r=>JSON.stringify([r.name,r.host,r.port]);
const latest=rows=>rows.map(r=>r.samples.at(-1)).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))[0];
function outage(r) {
  const last=r.samples.at(-1);
  if(last.ms!==null) return null;
  let i=r.samples.length-1;
  while(i>0 && r.samples[i-1].ms===null) i--;
  const since=r.samples[i].outageSince||r.samples[i].time;
  return {name:r.name,host:r.host,port:r.port,since,checked:last.time,error:last.error};
}
function duration(start,end) {
  const min=Math.floor((Date.parse(end)-Date.parse(start))/60000);
  return min<1?'< 1 min':min<60?`${min} min`:`${Math.floor(min/60)}h ${min%60}m`;
}
function warning(message='') {
  $('warning').textContent=message; $('warning').hidden=!message;
}
function switchMode(next) {
  generation++;mode=next;warning();$('filter').selectedIndex=0;
  $('detail').close();activeService=null;
  for(const id of ['live','demo','load']) $(id).setAttribute('aria-pressed',id===next);
}
const status=s=>s.ms===null?'Offline':s.ms>=200?'Slow':'Online';
const format=s=>s.ms===null?s.error:`${s.ms} ms`;
const stamp=s=>new Date(s.time).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'medium'});
function sample() {
  switchMode('demo');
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
  const text=s=>typeof s==='string' && s.trim() && s.length<=255;
  const time=s=>text(s) && Number.isFinite(Date.parse(s));
  return rows.every(r=>r && text(r.name) && text(r.host) && Number.isInteger(r.port) && r.port>0 && r.port<65536 &&
    Array.isArray(r.samples) && r.samples.length && r.samples.length<=60 && r.samples.every((s,i)=>s && time(s.time) &&
    (!i || Date.parse(s.time)>=Date.parse(r.samples[i-1].time)) &&
    (s.outageSince===undefined || (time(s.outageSince) && Date.parse(s.outageSince)<=Date.parse(s.time))) &&
    ((s.ms===null && text(s.error)) || (Number.isFinite(s.ms) && s.ms>=0 && s.error===null)))) && new Set(rows.map(identity)).size===rows.length;
}
function details(r) {
  const last=r.samples.at(-1), incident=outage(r);
  const sorted=r.samples.filter(s=>s.ms!==null).map(s=>s.ms).sort((a,b)=>a-b);
  const p95=sorted.length?`${sorted[Math.ceil(sorted.length*.95)-1]} ms`:'No successes';
  $('title').textContent=r.name;
  $('address').textContent=`${r.host}:${r.port} · ${stamp(last)}`;
  $('summary').textContent=`${sorted.length}/${r.samples.length} successful checks · P95: ${p95}`+
    (incident?` · Down since ${stamp({time:incident.since})}`:'');
  const advice={TimeoutError:'Check routing, VPN connectivity and firewall rules. Compare with a known reachable service.',
    ConnectionRefusedError:'Verify the service is running and listening on the expected address and port.',
    gaierror:'Verify the configured hostname and check local DNS resolution.'};
  $('guide').textContent=incident?(Object.hasOwn(advice,last.error)?advice[last.error]:'Check the service process and the network path, then repeat the check.'):
    status(last)==='Slow'?'Compare response times with other endpoints and check server load.':'TCP connection succeeded. Confirm the application itself is responding before closing a ticket.';
  $('history').replaceChildren(...r.samples.slice().reverse().map(s=>{
    const row=el('tr','');row.append(el('td',stamp(s)),el('td',status(s),status(s).toLowerCase()),el('td',format(s)));return row;
  }));
}
function render() {
  const down=services.filter(s=>outage(s)).length;
  $('export').disabled=!down || (mode==='live' && !liveReady);
  $('export').textContent=`Export outages (${down})`;
  $('stats').replaceChildren(); $('list').replaceChildren(); $('events').replaceChildren();
  for(const key of ['Monitored','Online','Slow','Offline']) {
    const count=services.filter(r=>key==='Monitored'||status(r.samples.at(-1))===key).length;
    const card=el('div',key,'card');card.append(el('b',count,key.toLowerCase()));$('stats').append(card);
  }
  const events=[];
  for(const r of services) {
    const {name,host,port,samples}=r;
    const last=samples.at(-1), state=status(last);
    if($('filter').selectedIndex && state!==$('filter').value) continue;
    const row=el('tr',''), service=el('td',''), cell=el('td',''), chart=el('div','','chart');
    const button=el('button',name,'service');
    button.onclick=()=>{activeService=identity(r);details(r);$('detail').showModal();};
    service.append(button);
    service.append(el('span',`${host}:${port}`));service.title='Last check: '+stamp(last);
    samples.forEach((s,i)=>{
      const prev=samples[i-1];
      if((!prev&&s.ms===null)||(prev&&(prev.ms===null)!==(s.ms===null))) events.push({name,s:{...s,time:s.outageSince||s.time}});
    });
    const max=Math.max(100,...samples.map(s=>s.ms||0));
    for(const s of samples.slice(-30)) {
      const bar=el('i','',status(s).toLowerCase());
      bar.style.height=(s.ms===null?32:Math.round(6+s.ms/max*27))+'px';
      bar.title=`${stamp(s)} · ${format(s)}`;chart.append(bar);
    }
    cell.append(chart);
    const rate=100*samples.filter(s=>s.ms!==null).length/samples.length;
    const incident=outage(r);
    row.append(service,el('td',state,state.toLowerCase()),el('td',format(last)),cell,el('td',rate.toFixed(1)+'%'),el('td',incident?duration(incident.since,last.time):'—'));
    $('list').append(row);
  }
  events.sort((a,b)=>Date.parse(b.s.time)-Date.parse(a.s.time));
  for(const {name,s} of events.slice(0,8)) {
    const item=el('div',stamp(s),'event');
    item.append(el('b',name),el('span',s.ms===null?s.error:'Recovered',s.ms===null?'offline':'online'));
    $('events').append(item);
  }
  if(!events.length) $('events').append(el('div','No outages recorded for this selection.','event'));
  $('empty').hidden=!!$('list').children.length;
  if($('detail').open) {
    const r=services.find(r=>identity(r)===activeService);
    if(r) details(r); else $('detail').close();
  }
}
$('export').onclick=()=>{
  const incidents=services.map(outage).filter(Boolean);
  if(!incidents.length)return;
  const file=new Blob([JSON.stringify({schema:'linkpulse/outages-v1',mode,incidents},null,2)],{type:'application/json'});
  const a=el('a','');a.href=URL.createObjectURL(file);a.download='linkpulse-outages.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
async function refresh(token) {
  if(token!==generation)return;
  try {
    const response=await fetch('/snapshot.json',{cache:'no-store',signal:AbortSignal.timeout(4500)});
    if(!response.ok) throw Error();
    const rows=await response.json();
    if(token!==generation)return;
    if(!validate(rows)) throw Error();
    services=rows;
    const last=latest(rows);
    $('source').textContent=`Live · Last check: ${stamp(last)}`;
    const stale=rows.some(r=>Date.now()-Date.parse(r.samples.at(-1).time)>120000);
    warning(stale?'Some checks are over two minutes old. Confirm the collector is running.':'');
    liveReady=!stale;render();
  } catch {
    if(token!==generation)return;
    warning('Waiting for collector data. Any displayed readings are from the last successful refresh.');
    liveReady=false;$('export').disabled=true;
  } finally { if(token===generation)setTimeout(()=>refresh(token),5000); }
}
$('live').hidden=!local;
$('live').onclick=()=>{
  switchMode('live');services=[];$('source').textContent='Live · Connecting…';render();refresh(generation);
};
$('filter').onchange=render;
$('demo').onclick=sample;
$('load').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try {
    if(file.size>1000000) throw Error();
    const rows=JSON.parse(await file.text()); if(!validate(rows)) throw Error();
    switchMode('load');services=rows;
    $('source').textContent=`Imported · Last check: ${stamp(latest(rows))}`;
    render();
  } catch { warning('Invalid snapshot. Previous data still displayed.'); }
  e.target.value='';
};
if(local)$('live').click();else sample();
