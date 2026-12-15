import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {startReviewServer} from '../scripts/serve-fagverk-knowledge-review.mjs';
const {chromium,webkit}=createRequire(resolve(process.env.KG_BROWSER_MODULES,'package.json'))('playwright');
const worklist=process.argv[2],out=process.argv[3];
assert.equal(JSON.parse(readFileSync(worklist,'utf8')).counts.products,17);
for(const [name,engine,viewport] of [['chromium',chromium,{width:1440,height:900}],['webkit-ipad',webkit,{width:1024,height:768}],['webkit-mobile',webkit,{width:390,height:844}]]){
 const browser=await engine.launch();
 try{
 const page=await browser.newPage({viewport,acceptDownloads:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(resolve('tools/fagverk-knowledge-review.html')).href);
 await page.locator('#upload').setInputFiles(worklist);
 await page.waitForFunction(()=>document.querySelectorAll('#list button').length===17);
 assert.equal(await page.locator('#stats .stat b').first().textContent(),'17');
 await page.locator('#filter').selectOption('quiz');
 assert.equal(await page.locator('#list button').count(),6);
 await page.locator('#evidence details').first().locator('summary').click();
 assert.ok((await page.locator('#evidence pre').first().textContent()).length>30);
 await page.locator('#reviewer').fill('synthetic-browser-review');
 await page.locator('#reason').fill('Browser test only – no factual approval');
 await page.locator('#decision').selectOption('recommend-for-further-review');
 assert.equal(await page.locator('#export').isDisabled(),true);
 await page.locator('#decision').selectOption('needs-revision');
 const event=page.waitForEvent('download');await page.locator('#export').click();const download=await event;
 await download.saveAs(resolve(out,name+'-decision.json'));
 const d=JSON.parse(readFileSync(resolve(out,name+'-decision.json'),'utf8'));
 assert.equal(d.version,48);assert.equal(d.decision,'needs-revision');assert.equal(d.reviewerId,'synthetic-browser-review');
 const overflow=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(e=>({tag:e.tagName,id:e.id,width:e.getBoundingClientRect().width}))}));
 if(overflow.scroll>overflow.width){await page.screenshot({path:resolve(out,name+'-overflow.png'),fullPage:true});console.error(JSON.stringify(overflow))}
 assert.ok(overflow.scroll<=overflow.width,JSON.stringify(overflow));
 await page.screenshot({path:resolve(out,name+'.png'),fullPage:true});
 assert.deepEqual(errors,[]);console.log(name+' passed: 17 items, 6 quiz, source context, review guard, decision export and no horizontal overflow');
 }finally{await browser.close()}
}

const database=process.argv[4];
if(database){
 const {server,origin}=await startReviewServer(database);
 try{
  assert.equal((await fetch(origin+'/api/worklist')).status,403);
  const browser=await webkit.launch();
  try{
   const context=await browser.newContext({viewport:{width:1024,height:768}});
   const page=await context.newPage(),stale=await context.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   for(const p of [page,stale]){
    await p.goto(origin);
    await p.waitForFunction(()=>document.querySelectorAll('#list button').length===17);
    await p.locator('#filter').selectOption('article');
    await p.locator('#reviewer').fill('synthetic-direct-review');
    await p.locator('#decision').selectOption('defer');
    await p.locator('#reason').fill(p===page?'Direct register test only':'Stale concurrent tab test');
   }
   await page.locator('#save').click();
   await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Registeret bekreftet'));
   assert.ok((await page.locator('#previous').textContent()).includes('Utsett'));
   await stale.locator('#save').click();
   await stale.waitForFunction(()=>document.querySelector('#status').textContent.includes('utdatert'));
   assert.equal(await stale.locator('#save').isDisabled(),true);
   await page.reload();
   await page.waitForFunction(()=>document.querySelectorAll('#list button').length===17);
   await page.locator('#filter').selectOption('article');
   assert.ok((await page.locator('#previous').textContent()).includes('Utsett'));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
   await page.screenshot({path:resolve(out,'webkit-ipad-direct.png'),fullPage:true});
   assert.deepEqual(errors,[]);
   await context.close();
   console.log('webkit direct register passed: persist after reload and stale tab rejected');
  }finally{await browser.close()}
 }finally{await new Promise(ok=>server.close(ok))}
}
