// Real Chromium IndexedDB smoke test, no live player data.
const { chromium } = require('playwright');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../js/Civication/systems/civicationAICheckpoints.js'));
 const server=http.createServer((req,res)=>{
  if(req.url==='/store.js'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(source);}
  else {res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><script src="/store.js"></script>');}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext();
  const page=await context.newPage(),url='http://127.0.0.1:'+server.address().port;
  await page.goto(url);
  const first=await page.evaluate(async()=>{
   const store=window.CivicationAICheckpoints.create({namespace:'test-a'});
   const initial=await store.read();
   const agents=Object.fromEntries(Array.from({length:108},(_,i)=>['npc:test_'+i,{placeId:'test',balanceOre:10000+i,memory:[{id:'m'+i}]}]));
   const snapshot={version:1,authority:'minute-calendar',calendar:{minute:0,agents}};
   const saved=await store.save(snapshot,0);
   snapshot.calendar.agents['npc:test_0'].balanceOre=0;
   return {initial,saved};
  });
  assert.equal(first.initial,null);assert.deepEqual(first.saved,{revision:1,minute:0});
  await page.reload();
  const result=await page.evaluate(async()=>{
   const store=window.CivicationAICheckpoints.create({namespace:'test-a'});
   const other=window.CivicationAICheckpoints.create({namespace:'test-b'});
   const row=await store.read();
   const copy=structuredClone(row.snapshot);copy.calendar.minute=60;
   const writes=await Promise.allSettled([store.save(copy,1),store.save(copy,1)]);
   const after=await store.read();
   let rollback=false,invalid=false,stale=false;
   try{await store.save(row.snapshot,2);}catch(e){rollback=String(e).includes('rollback');}
   try{await store.save({...copy,authority:'legacy'},2);}catch(e){invalid=String(e).includes('Invalid');}
   try{await store.save(copy,1);}catch(e){stale=String(e).includes('conflict');}
   return {agents:Object.keys(row.snapshot.calendar.agents).length,originalBalance:row.snapshot.calendar.agents['npc:test_0'].balanceOre,memory:row.snapshot.calendar.agents['npc:test_107'].memory[0].id,fulfilled:writes.filter(w=>w.status==='fulfilled').length,rejected:writes.filter(w=>w.status==='rejected').length,revision:after.revision,minute:after.snapshot.calendar.minute,rollback,invalid,stale,other:await other.read(),final:await store.read()};
  });
  assert.equal(result.agents,108);assert.equal(result.originalBalance,10000);assert.equal(result.memory,'m107');
  assert.equal(result.fulfilled,1);assert.equal(result.rejected,1);assert.equal(result.revision,2);assert.equal(result.minute,60);
  assert.ok(result.rollback&&result.invalid&&result.stale);assert.equal(result.other,null);assert.equal(result.final.revision,2);assert.equal(result.final.snapshot.calendar.minute,60);
  await page.reload();assert.equal(await page.evaluate(async()=> (await window.CivicationAICheckpoints.create({namespace:'test-a'}).read()).revision),2);
  console.log('IndexedDB browser smoke passed: 108 synthetic agents, reload, concurrent revision guard, rollback, namespace isolation.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
