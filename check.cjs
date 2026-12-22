const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:'chromium'});
  try {
    const p=await browser.newPage({viewport:{width:1320,height:1000}});
    p.setDefaultTimeout(5000);
    await p.goto('file:///'+path.resolve(__dirname,'index.html').replaceAll('\\','/').replace(/^\//,''));
    assert.equal(await p.locator('#list tr').count(),5);
    if(process.env.CAPTURE) await p.screenshot({path:'dashboard.png',fullPage:true});
    await p.selectOption('#filter','Offline');assert.equal(await p.locator('#list tr').count(),1);
    await p.click('.service');assert.match(await p.innerText('#guide'),/routing/);
    assert.equal(await p.locator('#history tr').count(),30);
    await p.click('#detail button');
    const download=p.waitForEvent('download');await p.click('#export');
    const file=await download;
    const payload=JSON.parse(require('node:fs').readFileSync(await file.path(),'utf8'));
    assert.equal(payload.schema,'linkpulse/outages-v1');assert.equal(payload.incidents.length,1);
    assert.equal(payload.incidents[0].name,'File server');
    if(process.env.HANDOFF)await file.saveAs(process.env.HANDOFF);
    const snapshot=[{name:'Test loopback',host:'127.0.0.1',port:8080,samples:[
      {time:'2026-01-01T10:00:00Z',ms:null,error:'TimeoutError'},
      {time:'2026-01-01T10:01:00Z',ms:0,error:null}]}];
    const upload=async value=>p.setInputFiles('#file',{name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
    await upload(snapshot);await p.getByText('Recovered',{exact:true}).waitFor();
    assert.match(await p.innerText('#list'),/50.0%/);
    assert(await p.isDisabled('#export'));
    await p.click('.service');assert.match(await p.innerText('#summary'),/P95: 0 ms/);await p.click('#detail button');
    await upload([]);await p.getByText(/Invalid snapshot/).waitFor();
    assert.match(await p.innerText('#list'),/Test loopback/);
    await p.click('#demo');assert.equal(await p.locator('#list tr').count(),5);
    if(process.env.LIVE_URL){
      await p.goto(process.env.LIVE_URL);
      await p.getByText(/Live · Last check/).waitFor({timeout:15000});
      assert.match(await p.innerText('#list'),/Local web app/);
      const before=await p.innerText('#source');
      await p.waitForFunction(x=>document.querySelector('#source').innerText!==x,before,{timeout:18000});
      await p.click('#demo');assert.match(await p.innerText('#source'),/Simulated/);
      console.log('PASS: local server and automatic refresh');
    }
    console.log('PASS: dashboard, detail, outages, export, filter, recovery, check ratio, invalid imports, reset');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
