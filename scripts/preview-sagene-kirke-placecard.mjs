// One focused actual-app preview, in the disposable PR checkout only.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import {spawnSync} from "node:child_process";
import {chromium} from "playwright";
assert.equal(process.env.GITHUB_ACTIONS,"true");
assert.equal(process.env.AKERSELVA_DISPOSABLE_PREVIEW,"1");
assert.ok(process.env.RUNNER_TEMP);
const root=process.cwd(),id="sagene_kirke";
const out=path.resolve(process.env.RUNNER_TEMP,"sagene-kirke-placecard-preview");
assert.ok(!out.startsWith(root+path.sep)&&out!==root);
fs.mkdirSync(out,{recursive:true});
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const backups=new Map();
function save(p,v){
 if(!backups.has(p))backups.set(p,fs.readFileSync(path.join(root,p)));
 fs.writeFileSync(path.join(root,p),JSON.stringify(v,null,2)+"\n");
}
function append(a,v){if(!a.includes(v))a.push(v)}
function build(name){
 const x=spawnSync("npm",["run",name],{cwd:root,stdio:"inherit"});
 assert.equal(x.status,0,name);
}
const file="places/religion/oslo/sagene_kirke/sagene_kirke.json";
const personFile="people/religion/oslo/sagene_kirke/christian_furst.json";
const collections=["people","objects","brands","productions"];
const report={status:"disposable_preview_not_publication",publicationAllowed:false,placeId:id,excludedPeople:["christen_brun"],screens:[]};
let browser,server;
try{
 const place=read("data/"+file);
 assert.equal(place.id,id);
 assert.equal(place.place_card_profile,undefined,"unexpected canonical profile");
 assert.equal(place.objects.length,2);
 assert.equal(place.productions.length,3);
 const person=read("data/"+personFile);
 assert.equal(person.id,"christian_furst");
 assert.equal(person.imageMeta.reviewStatus,"manually_approved");
 assert.ok(fs.existsSync(person.image));
 const manifest=read("data/places/manifest.json"),people=read("data/people/manifest.json");
 assert.ok(!manifest.files.includes(file)&&!people.files.includes(personFile));
 append(manifest.files,file);append(people.files,personFile);
 save("data/places/manifest.json",manifest);save("data/people/manifest.json",people);
 const master=read("data/brands/brands_master.json"),mapping=read("data/brands/brands_by_place.json");
 const brand=master.find(b=>b.id==="den_norske_kirke");
 assert.ok(brand&&brand.imageMeta.reviewStatus==="manually_approved"&&fs.existsSync(brand.logo));
 assert.ok(!mapping[id]);
 append(brand.place_ids,id);
 append(brand.source_urls,"https://www.kirken.no/nb-NO/fellesrad/kirkeneioslo/menigheter/sageneogiladalen/omoss/om-sagene-kirke/");
 mapping[id]=[brand.id];
 save("data/brands/brands_master.json",master);save("data/brands/brands_by_place.json",mapping);
 // Candidate overlay only: never write verifiedAt to the checked-in source.
 place.place_card_profile={schema:"history_go_place_card_profile_v2",collection_ids:collections,reason:"Midlertidig nettleserprøve av kildebelagte samlinger; ikke redaksjonell godkjenning.",verifiedAt:"2026-12-14"};
 assert.equal(place.year,1891,"documented consecration year");
 const lex=read("data/leksikon/manifest.json");
 const lexFile="data/leksikon/places/oslo/religion/leksikon_oslo_religion_sagene_kirke.json";
 assert.ok(fs.existsSync(lexFile));append(lex.files,lexFile);save("data/leksikon/manifest.json",lex);
 const registry=read("data/fagverk/fagverk_registry.json");
 assert.ok(!registry.placeLinks[id]);
 place.fagverk={...place.fagverk,status:"curated"};
 registry.placeLinks[id]={sourceFile:file,field:"fagverk",schema:place.fagverk.schema,level:place.fagverk.level,status:"curated"};
 save("data/fagverk/fagverk_registry.json",registry);
 save("data/"+file,place);
 build("places:index:build");build("epoker:places:build");build("place-open:build");
 const payload=read("data/runtime/place-open/"+id+".json");
 assert.deepEqual(payload.place.place_card_profile.collection_ids,collections);
 assert.deepEqual(payload.place.objects.map(x=>x.id),place.objects.map(x=>x.id));
 assert.deepEqual(payload.place.productions.map(x=>x.id),place.productions.map(x=>x.id));
 assert.ok(payload.people.some(x=>x.id===person.id&&x.image===person.image));
 assert.ok(payload.brands.some(x=>x.id===brand.id));
 const expected={people:[person.image],objects:place.objects.map(x=>x.image),brands:[brand.logo],productions:place.productions.map(x=>x.image)};
 const mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".webp":"image/webp",".jpg":"image/jpeg",".png":"image/png",".woff2":"font/woff2"};
 server=http.createServer((req,res)=>{
  let file;try{const u=decodeURIComponent(new URL(req.url,"http://localhost").pathname);file=path.resolve(root,"."+(u==="/"?"/index.html":u));}catch{res.writeHead(400).end();return}
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
  res.writeHead(200,{"content-type":mime[path.extname(file).toLowerCase()]||"application/octet-stream"});fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 for(const view of [{width:390,height:844,mobile:true},{width:1024,height:768,mobile:true},{width:1440,height:960,mobile:false}]){
  const tag=String(view.width),context=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:view.mobile,hasTouch:view.mobile,locale:"nb-NO"});
  const page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await context.addInitScript(()=>{localStorage.setItem("hg_onboarding_shown_v1","1");localStorage.setItem("HG_TEST_MODE","1");localStorage.setItem("hg_lang","nb")});
  try{
   await page.goto("http://127.0.0.1:"+server.address().port+"/index.html?hgTest=1#/place/"+id,{waitUntil:"domcontentloaded",timeout:90000});
   await page.waitForFunction(()=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&document.getElementById("placeCard")?.dataset.currentPlaceId==="sagene_kirke",null,{timeout:90000});
   const selectors={people:"#pcPeopleIcon",objects:"#pcObjectsIcon",brands:"#pcBrandsIcon",productions:"#pcCategoryCollectionIcon"};
   await page.waitForFunction(({selectors,expected})=>{
    const card=document.querySelector("#placeCard");
    return card?.dataset.collectionCount==="4"&&/^place_card_profile_v2/.test(card.dataset.collectionProfileSource||"")&&Object.entries(selectors).every(([k,s])=>{
     const el=document.querySelector(s),img=el?.querySelector("img");
     return el&&!el.hidden&&Number(el.dataset.collectionItemCount)>0&&img?.complete&&img.naturalWidth>0&&expected[k].some(p=>decodeURIComponent(img.currentSrc).endsWith("/"+p));
    })&&["#pcFrontImage","#pcHeaderImage"].every(s=>{const img=document.querySelector(s);return img?.complete&&img.naturalWidth>0});
   },{selectors,expected},{timeout:60000});
   const state=await page.evaluate(selectors=>Object.fromEntries(Object.entries(selectors).map(([k,s])=>{const el=document.querySelector(s),img=el.querySelector("img");return [k,{count:Number(el.dataset.collectionItemCount),image:img.currentSrc,loaded:img.naturalWidth>0}]})),selectors);
   assert.equal(state.objects.count,2);assert.equal(state.productions.count,3);
   await page.locator("#placeCard").screenshot({path:path.join(out,tag+".png"),timeout:20000});
   const gallery=page.locator('[data-pc-round-gallery-item="pcCategoryCollectionIcon"]');
   await gallery.waitFor({state:"visible",timeout:30000});
   await gallery.scrollIntoViewIfNeeded({timeout:20000});
   await page.screenshot({path:path.join(out,tag+"-collections.png"),fullPage:false});
   const epoch=await page.evaluate(()=>window.HGTimeResolver?.resolvePlaceTime(window.PLACES?.find(p=>p.id==="sagene_kirke")||{}));
   assert.equal(epoch?.year,1891,"time resolver year");
   // Click the genuine gallery entry, not an invisible source icon.
   await page.evaluate(()=>{const orig=window.showPlaceCardRoundPopup;window.showPlaceCardRoundPopup=payload=>{window.__sagenePopup={kind:payload.kind,html:payload.html};return orig?.(payload)}});
   await gallery.click({timeout:20000});
   await page.waitForFunction(()=>window.__sagenePopup?.kind==="productions",null,{timeout:30000});
   const popup=await page.evaluate(()=>window.__sagenePopup);
   for(const item of place.productions)assert.ok(popup.html.includes(item.name)&&popup.html.includes(item.image),"missing ritual member "+item.id);
   await page.screenshot({path:path.join(out,tag+"-rituals.png"),fullPage:false});
   assert.equal(errors.length,0,"browser errors "+errors.join("; "));
   report.screens.push({width:view.width,collections:state,epoch,ritualPopupMembers:place.productions.length,pageErrors:errors});
  }finally{await context.close()}
 }
 report.passed=true;
}catch(e){report.passed=false;report.error=e.stack||String(e);process.exitCode=1}
finally{
 if(browser)await browser.close();
 if(server)await new Promise(resolve=>server.close(resolve));
 for(const [f,bytes] of backups)fs.writeFileSync(path.join(root,f),bytes);
 report.sourceRestored=[...backups].every(([f,bytes])=>fs.readFileSync(path.join(root,f)).equals(bytes));
 if(!report.sourceRestored)process.exitCode=1;
 fs.writeFileSync(path.join(out,"result.json"),JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));
}
