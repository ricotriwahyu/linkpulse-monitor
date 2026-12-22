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
    const snapshot=[{name:'Test loopback',host:'127.0.0.1',port:8080,samples:[
      {time:'2026-01-01T10:00:00Z',ms:null,error:'TimeoutError'},
      {time:'2026-01-01T10:01:00Z',ms:0,error:null}]}];
    const upload=async value=>p.setInputFiles('#file',{name:'sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
    await upload(snapshot);await p.getByText('Recovered',{exact:true}).waitFor();
    assert.match(await p.innerText('#list'),/50.0%/);
    await upload([]);await p.getByText(/Invalid snapshot/).waitFor();
    assert.match(await p.innerText('#list'),/Test loopback/);
    await p.click('#demo');assert.equal(await p.locator('#list tr').count(),5);
    console.log('PASS: dashboard, filter, recovery, check ratio, rejection of malformed sample, reset');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
