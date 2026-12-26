import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
const require=createRequire(process.env.KG_BROWSER_MODULES+'/package.json');
const {chromium,webkit}=require('playwright');
const [fixtureFile,decisionFile]=process.argv.slice(2);
const f=JSON.parse(readFileSync(fixtureFile,'utf8'));
for(const [engine,viewport] of [[chromium,{width:1280,height:900}],[webkit,{width:820,height:1180}],[webkit,{width:390,height:844}]]){
 const browser=await engine.launch({headless:true});
 try{
 const page=await browser.newPage({viewport});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(f.file).href);
 assert.equal(await page.locator('#list button').count(),5);
 assert.equal((await page.locator('#history').innerText()).trim(),'#2 · Revider · test · Earlier review <script>literal</script>');
 await page.locator('#kind').selectOption('quiz');
 assert.ok(await page.locator('#list button').count()>0);
 await page.locator('#kind').selectOption('');
 await page.locator('#state').selectOption('needs-revision');
 assert.equal(await page.locator('#list button').count(),1);
 await page.locator('#search').fill('nothing-matches');
 assert.equal(await page.locator('#list button').count(),0);
 await page.locator('#search').fill('');
 await page.locator('#export').click();
 assert.match(await page.locator('#feedback').innerText(),/påkrevd/);
 await page.locator('#reviewer').fill('browser-test');
 await page.locator('#action').selectOption('defer');
 await page.locator('#reason').fill('Vurdert i nettleser');
 await page.locator('#export').click();
 const packet=JSON.parse(await page.locator('#export-json').inputValue());
 assert.equal(packet.expectedHead,f.head);
 assert.equal(packet.payload.journal,f.journal);
 assert.equal(packet.payload.product,'mu-a1');
 assert.equal(packet.payload.action,'defer');
 assert.match(await page.locator('#feedback').innerText(),/Ikke registrert/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);
 writeFileSync(decisionFile,JSON.stringify(packet),{mode:0o600});
 console.log(JSON.stringify({engine:engine.name(),viewport,products:5,decisionExported:true}));
 }finally{await browser.close()}
}
