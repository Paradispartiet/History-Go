import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
const {webkit}=createRequire(resolve(process.env.KG_BROWSER_MODULES,'package.json'))('playwright');
const initial=JSON.parse(readFileSync(process.argv[2],'utf8'));
const root=resolve('.');
const assets=new Map([
 ['/tools/fagverk-knowledge-review-online.html',['text/html','tools/fagverk-knowledge-review-online.html']],
 ['/tools/fagverk-editorial-web.js',['text/javascript','tools/fagverk-editorial-web.js']]
]);
const server=createServer((req,res)=>{
 if(req.url==='/js/aha.js'){
  res.setHeader('Content-Type','text/javascript');
  return res.end("window.HistoryGoAHAAuth={getClient:async()=>({auth:{getSession:async()=>({data:{session:window.testSession}}),onAuthStateChange:cb=>{window.testAuthChange=cb}}})};window.testSession={access_token:'test-token',user:{id:'test-admin'}};");
 }
 const asset=assets.get(req.url);
 if(!asset){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',asset[0]);res.end(readFileSync(resolve(root,asset[1])));
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const browser=await webkit.launch();
try{
 for(const width of [1024,390]){
  let work=structuredClone(initial),posts=0,denied=false,stale=false;
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://history-go-backend.onrender.com/api/v1/fagverk/editorial/**',async route=>{
   const req=route.request(),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
   const reply=(status,data)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(data)});
   if(req.method()==='OPTIONS')return reply(200,{});
   assert.equal(req.headers().authorization,'Bearer test-token');
   if(denied)return reply(403,{});
   if(req.method()==='GET')return reply(200,work);
   const d=req.postDataJSON();assert.equal(Object.hasOwn(d,'reviewerId'),false);assert.equal(Object.hasOwn(d,'version'),false);
   posts++;if(stale)return reply(409,{});
   const pkg=work.packages.find(p=>p.extensionDigest===d.extensionDigest),product=pkg.products.find(p=>p.id===d.productId);
   const eventDigest='a'.repeat(64);
   product.reviewStatus='defer';product.expectedPrevious=eventDigest;product.latestReview={...d,eventDigest,reviewerIdentityVerified:true};
   return reply(200,{receipt:{status:'review-recorded',eventDigest,publicationAllowed:false},worklist:work});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/tools/fagverk-knowledge-review-online.html');
  await page.waitForFunction(()=>document.querySelectorAll('#list button').length===17);
  assert.equal(await page.locator('#upload').isVisible(),false);
  assert.equal(await page.locator('#reviewer').isVisible(),false);
  assert.equal(await page.locator('#export').isVisible(),false);
  await page.locator('#decision').selectOption('defer');await page.locator('#reason').fill('Online UI test');
  await page.locator('#save').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Registeret bekreftet'));
  assert.equal(posts,1);
  assert.ok((await page.locator('#previous').textContent()).includes('verifisert vurderer'));
  stale=true;await page.locator('#reason').fill('Stale UI test');await page.locator('#save').click();
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('utdatert'));
  assert.equal(await page.locator('#save').isDisabled(),true);
  await page.getByRole('button',{name:'Oppdater arbeidsliste'}).click();
  await page.waitForFunction(()=>document.querySelectorAll('#list button').length===17);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:resolve(process.argv[3],'online-webkit-'+width+'.png'),fullPage:true});
  denied=true;await page.getByRole('button',{name:'Oppdater arbeidsliste'}).click();
  try{await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Ingen redaksjonstilgang'))}catch(e){console.error('Denied status:',await page.locator('#status').textContent());throw e}
  assert.equal(await page.locator('#list button').count(),0);
  assert.equal(await page.locator('#evidence').textContent(),'');
  assert.deepEqual(errors,[]);await page.close();console.log('online WebKit '+width+' passed');
 }
}finally{await browser.close();await new Promise(ok=>server.close(ok))}
