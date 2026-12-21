// Actual-app church and six-site collection previews, in the disposable PR checkout only.
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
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
const backups=new Map(),created=new Set(),quizCards=new Map(),fullQuizzes=new Map();
function save(p,v){
 if(!backups.has(p))backups.set(p,fs.readFileSync(path.join(root,p)));
 fs.writeFileSync(path.join(root,p),JSON.stringify(v,null,2)+"\n");
}
function append(a,v){if(!a.includes(v))a.push(v)}
function frontDimensions(p){
 if(!p.frontImage)return null;
 const meta=p.frontImageMeta;
 assert.ok(meta?.sourcePage&&meta.credit&&meta.license&&meta.sourceSha256&&p.imageMeta?.sourceSha256,p.id+": front provenance");
 assert.notEqual(meta.sourceSha256,p.imageMeta.sourceSha256,p.id+": independent original");
 assert.notEqual(meta.sourcePage,p.imageMeta.sourcePage,p.id+": independent source");
 assert.notEqual(p.frontImage,p.image,p.id+": independent asset");
 const dims=String(meta.outputDimensions||"").split("x").map(Number);
 assert.ok(dims.length===2&&dims.every(n=>Number.isInteger(n)&&n>0)&&dims[1]>dims[0],p.id+": declared portrait dimensions");
 return dims;
}
async function verifyFront(page,p){
 const expected=frontDimensions(p);
 if(!expected)return null;
 const actual=await page.locator("#pcFrontImage").evaluate(img=>({width:img.naturalWidth,height:img.naturalHeight,src:decodeURIComponent(img.currentSrc)}));
 assert.deepEqual([actual.width,actual.height],expected,p.id+": decoded front dimensions");
 assert.ok(actual.src.endsWith("/"+p.frontImage),p.id+": decoded front source");
 return actual;
}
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
 // Reviewed assets in disposable overlay only; no canonical approval.
 const extraByPlace=new Map();
 function addExtra(placeId,kind,item,image){
  const rows=extraByPlace.get(placeId)||[];
  rows.push({kind,id:item.id,image});extraByPlace.set(placeId,rows);
 }
 for(const [placeId,relative,personId] of [
  ["sagene_brannstasjon","people/by/oslo/sagene_brannstasjon/balthazar_lange.json","balthazar_lange"],
  ["bjoelsen_skole","people/utdanning/oslo/bjoelsen_skole/ove_ekman.json","ove_ekman"]
 ]){
  const item=read("data/"+relative);
  assert.equal(item.id,personId);assert.equal(item.imageMeta.reviewStatus,"manually_approved");
  assert.ok(item.places.includes(placeId)&&fs.existsSync(item.image)&&!people.files.includes(relative));
  append(people.files,relative);addExtra(placeId,"people",item,item.image);
 }
 save("data/people/manifest.json",people);
 const plan=read("docs/research/akerselva-nine-sites-20261210/brand-materialization-v84.json");
 assert.deepEqual(plan.recordCandidates.map(x=>x.id).sort(),["bjoelsen_skoles_musikkorps","oslo_badstuforening"]);
 for(const item of plan.recordCandidates){
  assert.equal(item.imageMeta.reviewStatus,"visually_reviewed_pending_runtime");
  assert.ok(item.imageMeta.noEndorsement&&item.imageMeta.usageContext==="referential_identification"&&fs.existsSync(item.logo));
  assert.equal(createHash("sha256").update(fs.readFileSync(item.logo)).digest("hex"),item.imageMeta.sha256);
  const placeId=item.place_ids[0];assert.ok(!mapping[placeId]&&!master.some(x=>x.id===item.id));
  master.push({...item,state:"catalog",status:"active",verification:"verified",verified_at:"2026-12-14"});
  mapping[placeId]=[item.id];addExtra(placeId,"brands",item,item.logo);
 }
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
 // Test existing embedded members and selected reviewed external previews only.
 // Missing fronts and withheld People/Brands remain unresolved; no final profile.
 const targets=[
  ["by","bentsebrua",1901,["objects"]],
  ["by","grunerbrua",1953,["objects"]],
  ["by","voyenbrua",1950,["objects"]],
  ["by","sagene_brannstasjon",1914,["objects"]],
  ["utdanning","bjoelsen_skole",1886,["objects","productions"]],
  ["historie","sagene_folkebad",1900,["historical_events"]]
 ].map(([cat,targetId,year,kinds])=>{
  const relative="places/"+cat+"/oslo/"+targetId+"/"+targetId+".json";
  const p=read("data/"+relative);
  assert.equal(p.id,targetId);assert.equal(p.year,year);
  assert.equal(p.place_card_profile,undefined);
  assert.ok(!manifest.files.includes(relative));
  for(const k of kinds){
   assert.ok(Array.isArray(p[k])&&p[k].length>0,targetId+":"+k);
   for(const member of p[k])assert.ok(member.id&&member.name&&member.image&&fs.existsSync(member.image),targetId+":"+member.id);
  }
  const extras=extraByPlace.get(targetId)||[];
  const profileKinds=[...new Set([...extras.map(x=>x.kind),...kinds])];
  assert.ok(profileKinds.length<=4);
  p.place_card_profile={schema:"history_go_place_card_profile_v2",collection_ids:profileKinds,reason:"Midlertidig prøve av eksisterende samlingsmedlemmer; ingen redaksjonell godkjenning.",verifiedAt:"2026-12-14"};
  assert.equal(p.fagverk?.status,"in_production");
  assert.ok(!registry.placeLinks[targetId]);
  p.fagverk={...p.fagverk,status:"curated"};
  registry.placeLinks[targetId]={sourceFile:relative,field:"fagverk",schema:p.fagverk.schema,level:p.fagverk.level,status:"curated"};
  append(manifest.files,relative);save("data/"+relative,p);
  return {id:targetId,year,kinds,profileKinds,extras,place:p};
 });
 save("data/places/manifest.json",manifest);
 save("data/fagverk/fagverk_registry.json",registry);
 // Use only the exact generated review export from the earlier CI step.
 const candidateRoot=path.resolve(process.env.RUNNER_TEMP,"akerselva-preview","candidate");
 const candidateManifest=JSON.parse(fs.readFileSync(path.join(candidateRoot,"CANDIDATE_ONLY.json"),"utf8"));
 assert.equal(candidateManifest.status,"REVIEW_CANDIDATE_NOT_ACTIVATED");
 assert.equal(candidateManifest.publication_allowed,false);
 assert.equal(candidateManifest.checkoutHead,spawnSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).stdout.trim());
 const hashes=new Map(candidateManifest.files.map(f=>[f.path,f.sha256]));
 const cardsByCategory=new Map();
 for(const p of [place,...targets.map(t=>t.place)]){
  const cardPath="data/quizcards/"+p.category+"/"+p.id+"_quizkort_v1.json";
  const bytes=fs.readFileSync(path.join(candidateRoot,cardPath));
  assert.equal(createHash("sha256").update(bytes).digest("hex"),hashes.get(cardPath));
  const collection=JSON.parse(bytes);
  assert.equal(collection.cards.length,1);
  const card=collection.cards[0];assert.equal(card.targetId,p.id);assert.equal(card.categoryId,p.category);assert.equal(card.questions.length,10);
  const fullPath=card.sourceFile,fullBytes=fs.readFileSync(path.join(candidateRoot,fullPath));
  assert.equal(createHash("sha256").update(fullBytes).digest("hex"),hashes.get(fullPath));
  const full=JSON.parse(fullBytes);
  assert.equal(full.targetId,p.id);assert.equal(full.categoryId,p.category);
  // The prior disposable generator writes fullquizzes and Knowledge to this
  // checkout. Verify these exact bytes and manifest binding before gameplay.
  assert.equal(createHash("sha256").update(fs.readFileSync(path.join(root,fullPath))).digest("hex"),hashes.get(fullPath));
  const quizManifest=read("data/quiz/manifest.json");
  assert.equal(quizManifest.sets.filter(x=>x.targetId===p.id&&x.categoryId===p.category&&x.file===fullPath).length,1);
  assert.equal(full.sets.length,3);assert.ok(full.sets.every(x=>x.questions.length===7));
  fullQuizzes.set(p.id,full);
  const qById=new Map(full.sets.flatMap(set=>set.questions).map(q=>[q.id,q]));
  assert.equal(qById.size,21);
  for(const q of card.questions){const actual=qById.get(q.sourceQuestionId);assert.ok(actual);assert.equal(q.question,actual.question);assert.deepEqual(q.options,actual.options);assert.equal(q.answer,actual.answer)}
  const dest=path.join(root,cardPath);assert.ok(!fs.existsSync(dest));created.add(dest);fs.writeFileSync(dest,bytes);
  const categoryManifest="data/quizcards/"+p.category+"/manifest.json";
  if(!cardsByCategory.has(categoryManifest))cardsByCategory.set(categoryManifest,read(categoryManifest));
  const m=cardsByCategory.get(categoryManifest);assert.ok(!m.collections.includes(path.basename(cardPath)));m.collections.push(path.basename(cardPath));
  quizCards.set(p.id,card);
 }
 for(const [f,m] of cardsByCategory)save(f,m);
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
   const decodedFront=await verifyFront(page,place);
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
   report.screens.push({width:view.width,collections:state,decodedFront,epoch,ritualPopupMembers:place.productions.length,pageErrors:errors});
  }finally{await context.close()}
 }
 // Same real app, same server, same three widths; independently open each
 // source-owned collection. Keep going if one target fails so the artifact
 // reports all observed blockers rather than only the first.
 report.additionalSites=[];
 const selectorsByKind={objects:"pcObjectsIcon",productions:"pcCategoryCollectionIcon",historical_events:"pcCategoryCollectionIcon"};
 for(const target of targets){
  const result={id:target.id,expectedYear:target.year,frontSourcePresent:Boolean(target.place.frontImage),screens:[]};
  report.additionalSites.push(result);
  const targetPayload=read("data/runtime/place-open/"+target.id+".json"),p=targetPayload.place;
  assert.deepEqual(p.place_card_profile.collection_ids,target.profileKinds);
  for(const item of target.extras){
   const rows=targetPayload[item.kind]||[];
   assert.ok(rows.some(row=>row.id===item.id&&(item.kind==="brands"?row.logo:row.image)===item.image),"extra runtime identity "+item.id);
  }
  for(const k of target.kinds)assert.deepEqual(p[k].map(x=>x.id),target.place[k].map(x=>x.id));
  for(const view of [{width:390,height:844,mobile:true},{width:1024,height:768,mobile:true},{width:1440,height:960,mobile:false}]){
   const screen={width:view.width,collections:[],errors:[]};result.screens.push(screen);
   const context=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:view.mobile,hasTouch:view.mobile,locale:"nb-NO"});
   await context.addInitScript(()=>{localStorage.setItem("hg_onboarding_shown_v1","1");localStorage.setItem("HG_TEST_MODE","1");localStorage.setItem("hg_lang","nb")});
   try{
    for(const kind of target.kinds){
     const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
     const members=target.place[kind],sourceId=selectorsByKind[kind],tag=target.id+"-"+view.width+"-"+kind;
     try{
      await page.goto("http://127.0.0.1:"+server.address().port+"/index.html?hgTest=1#/place/"+target.id,{waitUntil:"domcontentloaded",timeout:90000});
      await page.waitForFunction(({id,count,sourceId,images,memberCount})=>{
       const card=document.querySelector("#placeCard"),el=document.getElementById(sourceId),img=el?.querySelector("img");
       return window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&card?.dataset.currentPlaceId===id&&Number(card.dataset.collectionCount)===count&&/^place_card_profile_v2/.test(card.dataset.collectionProfileSource||"")&&el&&!el.hidden&&Number(el.dataset.collectionItemCount)===memberCount&&img?.complete&&img.naturalWidth>0&&images.some(x=>decodeURIComponent(img.currentSrc).endsWith("/"+x));
      },{id:target.id,count:target.profileKinds.length,sourceId,images:members.map(m=>m.image),memberCount:members.length},{timeout:90000});
      await page.waitForFunction(({extras,hero,front})=>{
       const matches=(img,image)=>Boolean(img?.complete&&img.naturalWidth>0&&decodeURIComponent(img.currentSrc).endsWith("/"+image));
       return extras.every(item=>{
        const el=document.getElementById(item.kind==="people"?"pcPeopleIcon":"pcBrandsIcon");
        return el&&!el.hidden&&matches(el.querySelector("img"),item.image);
       })&&matches(document.querySelector("#pcHeaderImage"),hero)&&(!front||matches(document.querySelector("#pcFrontImage"),front));
      },{extras:target.extras,hero:target.place.image,front:target.place.frontImage||null},{timeout:60000});
      screen.externalPreviews=target.extras.map(item=>({...item,loaded:true}));
      screen.heroLoaded=true;screen.frontLoaded=Boolean(target.place.frontImage);
      screen.decodedFront=await verifyFront(page,target.place);
      const epoch=await page.evaluate(id=>window.HGTimeResolver?.resolvePlaceTime(window.PLACES?.find(p=>p.id===id)||{}),target.id);
      assert.ok(epoch?.year===target.year||(target.id==="voyenbrua"&&epoch?.year===1949),"epoch "+JSON.stringify(epoch));
      if(target.id==="voyenbrua"){assert.equal(p.start_year,1949);assert.equal(p.end_year,1950)}
      const gallery=page.locator('[data-pc-round-gallery-item="'+sourceId+'"]');
      await gallery.waitFor({state:"visible",timeout:30000});await gallery.scrollIntoViewIfNeeded();
      await page.screenshot({path:path.join(out,tag+"-gallery.png"),fullPage:false});
      await page.evaluate(()=>{const orig=window.showPlaceCardRoundPopup;window.showPlaceCardRoundPopup=payload=>{window.__sitePopup={kind:payload.kind,html:payload.html};return orig?.(payload)}});
      await gallery.click({timeout:20000});
      await page.waitForFunction(kind=>window.__sitePopup?.kind===kind,kind,{timeout:30000});
      // The canonical renderer prefers title over name. Check the exact row
      // identity and visible title, and match the image within that same row.
      const actual=await page.evaluate(()=>{
       const d=new DOMParser().parseFromString(window.__sitePopup.html,"text/html");
       return [...d.querySelectorAll("[data-visual-round-item]")].map(row=>({
        id:row.getAttribute("data-visual-round-item"),
        title:row.querySelector(".pc-person-name")?.textContent.trim(),
        images:[...row.querySelectorAll("img")].map(img=>img.getAttribute("src"))
       }));
      });
      assert.deepEqual(actual.map(row=>row.id).sort(),members.map(member=>member.id).sort(),"popup identity set "+target.id+":"+kind);
      for(const member of members){
       const row=actual.find(x=>x.id===member.id);
       const title=String(member.title||member.name||member.label||member.id).trim();
       assert.equal(row.title,title,"visible title for "+member.id);
       assert.ok(row.images.some(x=>x&&(x===member.image||x.endsWith("/"+member.image))),"missing image in row "+member.id);
      }
      await page.screenshot({path:path.join(out,tag+"-popup.png"),fullPage:false});
      assert.equal(errors.length,0,errors.join("; "));
      screen.collections.push({kind,count:members.length,epoch,passed:true});
     }catch(e){screen.errors.push({kind,error:e.stack||String(e),pageErrors:errors});await page.screenshot({path:path.join(out,tag+"-failure.png"),fullPage:false}).catch(()=>{})}
     finally{await page.close()}
    }
   }finally{await context.close()}
   screen.passed=screen.errors.length===0&&screen.collections.length===target.kinds.length;
  }
 }
 report.additionalSitesPassed=report.additionalSites.length===6&&report.additionalSites.every(x=>x.screens.length===3&&x.screens.every(y=>y.passed));
 assert.ok(report.additionalSitesPassed,"one or more six-site collection previews failed; inspect retained result.json");
 // The canonical Fagverk page is a separate entry point, not a data-only
 // approximation. All seven curated states exist only in the disposable overlay.
 // Exercise the real front/back interaction and enlargement, not a DOM fixture.
 report.quizCardPages=[];
 for(const p of [place,...targets.map(t=>t.place)]){
  const card=quizCards.get(p.id),result={id:p.id,screens:[]};report.quizCardPages.push(result);
  for(const view of [{width:390,height:844,mobile:true},{width:1024,height:768,mobile:true},{width:1440,height:960,mobile:false}]){
   const screen={width:view.width,passed:false};result.screens.push(screen);
   const context=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:view.mobile,hasTouch:view.mobile,locale:"nb-NO"});
   await context.addInitScript(()=>{localStorage.setItem("hg_onboarding_shown_v1","1");localStorage.setItem("HG_TEST_MODE","1");localStorage.setItem("hg_lang","nb")});
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.addInitScript(()=>{
    window.__quizFlipTransitions=[];
    new MutationObserver(rows=>{
     for(const row of rows){
      const el=row.target;
      if(!["pcFrontCardFlip","pcQuizCardContent","placeCard","pcQuizExpanded"].includes(el.id))continue;
      const value=el.getAttribute(row.attributeName);
      if(row.oldValue===value)continue;
      window.__quizFlipTransitions.push({id:el.id,attribute:row.attributeName,old:row.oldValue,value,at:performance.now()});
     }
     if(window.__quizFlipTransitions.length>120)window.__quizFlipTransitions.splice(0,window.__quizFlipTransitions.length-120);
    }).observe(document,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:["class","hidden","data-place-id","data-current-place-id","aria-label"]});
   });
   const tag=p.id+"-quizcard-"+view.width;
   try{
    await page.goto("http://127.0.0.1:"+server.address().port+"/index.html?hgTest=1#/place/"+p.id,{waitUntil:"domcontentloaded",timeout:90000});
    await page.waitForFunction(id=>document.getElementById("placeCard")?.dataset.currentPlaceId===id&&document.getElementById("pcFrontCardFlip")?.classList.contains("has-quiz-card")&&document.querySelectorAll("#pcQuizCardContent .pc-rendered-quiz-list li").length===10,p.id,{timeout:90000});
    const flip=page.locator("#pcFrontCardFlip");await flip.scrollIntoViewIfNeeded();await flip.click();
    await page.waitForFunction(()=>document.getElementById("pcFrontCardFlip")?.classList.contains("is-flipped"),null,{timeout:10000});
    const verify=async rootSelector=>{
     const observed=await page.locator(rootSelector).evaluate(el=>({title:el.querySelector("h3")?.textContent.trim(),questions:[...el.querySelectorAll(".pc-rendered-quiz-list li")].map(li=>({question:li.firstChild?.textContent.trim(),options:[...li.querySelectorAll(".pc-rendered-quiz-option")].map(option=>({label:option.querySelector(".pc-rendered-quiz-option-label")?.textContent.trim(),text:option.lastElementChild?.textContent.trim()}))})),key:[...(el.querySelector(".pc-rendered-quiz-answer-key")?.childNodes||[])].filter(node=>node.nodeType===3).map(node=>node.textContent).join("").trim()}));
     assert.equal(observed.title,card.title);assert.equal(observed.questions.length,10);
     for(let i=0;i<10;i++){const q=card.questions[i];assert.equal(observed.questions[i].question,q.question);assert.deepEqual(observed.questions[i].options,q.options.map((o,j)=>({label:"ABCD"[j],text:o})))}
     assert.equal(observed.key,card.answerKey.map(q=>q.number+". "+q.answer).join(" · "),"complete ordered answer key");
     return observed;
    };
    screen.observed=await verify("#pcQuizCardContent");
    await page.locator("#pcQuizExpandBtn").click();await page.locator("#pcQuizExpanded").waitFor({state:"visible"});
    await verify("#pcQuizExpandedContent");await page.screenshot({path:path.join(out,tag+".png"),fullPage:false});
    await page.locator("#pcQuizExpandedClose").click();await page.locator("#pcQuizExpanded").waitFor({state:"hidden"});
    await flip.click();await page.waitForFunction(()=>!document.getElementById("pcFrontCardFlip")?.classList.contains("is-flipped"),null,{timeout:10000});
    assert.equal(errors.length,0,errors.join("; "));screen.passed=true;
   }catch(e){screen.error=e.stack||String(e);screen.pageErrors=errors;screen.flipTransitions=await page.evaluate(()=>window.__quizFlipTransitions||[]).catch(()=>[]);screen.finalQuizState=await page.evaluate(()=>{const flip=document.getElementById("pcFrontCardFlip"),content=document.getElementById("pcQuizCardContent"),btn=document.getElementById("pcQuizExpandBtn");return {flipClass:flip?.className,flipOwner:flip?.dataset.currentPlaceId,contentOwner:content?.dataset.placeId,contentHidden:content?.hidden,questionCount:content?.querySelectorAll(".pc-rendered-quiz-list li").length,expandDisplay:btn?getComputedStyle(btn).display:null,expandVisibility:btn?getComputedStyle(btn).visibility:null}}).catch(()=>null);await page.screenshot({path:path.join(out,tag+"-failure.png"),fullPage:false}).catch(()=>{})}
   finally{await context.close()}
  }
 }
 report.quizCardPagesPassed=report.quizCardPages.length===7&&report.quizCardPages.every(p=>p.screens.length===3&&p.screens.every(s=>s.passed));
 // Continue independently even if one surface fails; final verdict includes every gate.
 report.fagverkPages=[];
 for(const p of [place,...targets.map(t=>t.place)]){
  const fv=p.fagverk;
  const result={id:p.id,screens:[]};report.fagverkPages.push(result);
  for(const view of [{width:390,height:844,mobile:true},{width:1024,height:768,mobile:true},{width:1440,height:960,mobile:false}]){
   const screen={width:view.width,passed:false};result.screens.push(screen);
   const context=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:view.mobile,hasTouch:view.mobile,locale:"nb-NO"});
   const page=await context.newPage(),errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   const tag=p.id+"-fagverk-"+view.width;
   try{
    await page.goto("http://127.0.0.1:"+server.address().port+"/fagverk-sted.html?place="+encodeURIComponent(p.id),{waitUntil:"domcontentloaded",timeout:90000});
    await page.waitForFunction(()=>!document.getElementById("fagverkPlaceContent")?.hidden||!document.getElementById("fagverkPlaceError")?.hidden,null,{timeout:90000});
    const actual=await page.evaluate(()=>{
     const text=id=>document.getElementById(id)?.textContent.trim();
     const texts=selector=>[...document.querySelectorAll(selector)].map(x=>x.textContent.trim());
     const links=selector=>[...document.querySelectorAll(selector)].map(x=>x.href);
     return {id:document.body.dataset.placeId,error:document.getElementById("fagverkPlaceError")?.hidden?"":text("fagverkPlaceError"),title:text("fagverkPlaceTitle"),intro:text("fagverkPlaceLead"),
      level:document.getElementById("fagverkPlaceCoverageStatus")?.dataset.level,
      unfinished:!document.getElementById("fagverkPlaceUnfinished")?.hidden,
      article:texts("#fagverkPlaceArticle > p"),lenses:texts("#fagverkPlaceLenses a h3"),lensLinks:links("#fagverkPlaceLenses a"),
      questions:texts("#fagverkPlaceQuestions li"),traces:texts("#fagverkPlaceTraces article strong"),traceLinks:links("#fagverkPlaceTraces article a"),
      emneLinks:links("#fagverkPlaceEmner a"),chapterLinks:links("#fagverkPlaceChapters a"),sourceLinks:links("#fagverkPlaceSources a"),
      mapLink:document.getElementById("fagverkPlaceMapLink")?.href,
      overflow:document.documentElement.scrollWidth>innerWidth+2};
    });
    screen.observed=actual;
    assert.equal(actual.error,"");assert.equal(actual.id,p.id);assert.equal(actual.title,p.name);assert.equal(actual.intro,fv.intro.trim());
    assert.equal(actual.level,fv.level);assert.equal(actual.unfinished,false);
    assert.deepEqual(actual.article,fv.article.map(x=>x.trim()));
    assert.deepEqual(actual.lenses,fv.lenses.map(x=>x.title.trim()));
    assert.deepEqual(actual.questions,fv.guiding_questions.map(x=>x.trim()));
    assert.deepEqual(actual.traces,fv.observable_traces.map(x=>x.title.trim()));
    const params=href=>new URL(href).searchParams;
    for(const lens of fv.lenses)assert.ok(actual.lensLinks.some(h=>params(h).get("emne")===lens.emne_id&&params(h).get("place")===p.id),"lens route "+lens.emne_id);
    for(const emne of fv.emne_ids)assert.ok(actual.emneLinks.some(h=>params(h).get("emne")===emne),"emne route "+emne);
    for(const chapter of fv.chapter_ids)assert.ok(actual.chapterLinks.some(h=>params(h).get("chapter")===chapter),"chapter route "+chapter);
    for(const source of fv.source_urls)assert.ok(actual.sourceLinks.includes(new URL(source).href),"source link "+source);
    for(const trace of fv.observable_traces)for(const source of trace.source_urls)assert.ok(actual.traceLinks.includes(new URL(source).href),"trace source "+source);
    assert.ok(actual.mapLink.endsWith("#/place/"+p.id));
    await page.waitForFunction(()=>{const img=document.getElementById("fagverkPlaceImage");return img&&!img.hidden&&img.complete&&img.naturalWidth>0},null,{timeout:30000});
    assert.equal(errors.length,0,errors.join("; "));
    assert.equal(actual.overflow,false,"horizontal page overflow");
    await page.screenshot({path:path.join(out,tag+".png"),fullPage:true});
    screen.passed=true;
   }catch(e){screen.error=e.stack||String(e);screen.pageErrors=errors;await page.screenshot({path:path.join(out,tag+"-failure.png"),fullPage:true}).catch(()=>{})}
   finally{await context.close()}
  }
 }
 report.fagverkPagesPassed=report.fagverkPages.length===7&&report.fagverkPages.every(p=>p.screens.length===3&&p.screens.every(s=>s.passed));
 // Retain independent Fagverk and gameplay results in the same run.
 // Complete each three-set quiz by ordinary answer clicks in a fresh,
 // isolated browser context. No auto-complete hook, fabricated progress,
 // shortened feedback or intercepted data. Use one tablet-size screen per site.
 report.fullQuizGameplay=[];
 for(const p of [place,...targets.map(t=>t.place)]){
  const full=fullQuizzes.get(p.id),result={id:p.id,width:1024,sets:[],passed:false};
  report.fullQuizGameplay.push(result);
  const context=await browser.newContext({viewport:{width:1024,height:768},isMobile:true,hasTouch:true,locale:"nb-NO"});
  await context.addInitScript(()=>{
   localStorage.setItem("hg_onboarding_shown_v1","1");
   localStorage.setItem("HG_TEST_MODE","1");localStorage.setItem("hg_lang","nb");
   window.__akerselvaQuizCompletions=[];
   window.addEventListener("hg:quizCompleted",e=>window.__akerselvaQuizCompletions.push(e.detail));
  });
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  try{
   await page.goto("http://127.0.0.1:"+server.address().port+"/index.html?hgTest=1#/place/"+p.id,{waitUntil:"domcontentloaded",timeout:90000});
   await page.waitForFunction(id=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&document.getElementById("placeCard")?.dataset.currentPlaceId===id&&window.QuizEngine?.getTargetSummary,p.id,{timeout:90000});
   const before=await page.evaluate(id=>window.QuizEngine.getTargetSummary(id),p.id);
   assert.equal(before.mode,"sets");assert.equal(before.totalSets,3);assert.equal(before.completedSets,0);
   await page.locator("#pcQuiz").click();
   for(const [si,set] of full.sets.entries()){
    const expected=new Map(set.questions.map(q=>[q.question.trim(),q]));
    assert.equal(expected.size,7);
    const seen=new Set(),answers=[];
    for(let i=0;i<7;i++){
     await page.waitForFunction(({n,setId})=>document.getElementById("quizModal")?.style.display==="flex"&&localStorage.getItem("hg_active_set")===setId&&document.getElementById("quizProgress")?.textContent.trim().endsWith(n+"/7")&&document.querySelectorAll("#quizChoices button:not([disabled])").length===4,{n:i+1,setId:set.set_id},{timeout:30000});
     const observed=await page.locator("#quizQuestion").innerText(),q=expected.get(observed.trim());
     assert.ok(q,"unknown runtime question "+observed);assert.ok(!seen.has(q.id),"repeated question "+q.id);seen.add(q.id);
     const options=await page.locator("#quizChoices button").allTextContents();
     assert.deepEqual(options.map(x=>x.trim()).sort(),q.options.map(x=>x.trim()).sort(),"answer option set "+q.id);
     assert.equal(options.filter(x=>x.trim()===q.answer.trim()).length,1);
     await page.locator("#quizChoices").getByRole("button",{name:q.answer,exact:true}).click();
     answers.push({id:q.id,answer:q.answer});
    }
    await page.waitForFunction(({setId,n})=>{
     const progress=JSON.parse(localStorage.getItem("hg_quiz_sets_v1")||"{}");
     return progress[setId]?.completed===true&&window.__akerselvaQuizCompletions.length===n&&document.getElementById("quizSummaryModal")?.style.display==="flex"&&!document.getElementById("quizSummaryModal")?.classList.contains("fade-out");
    },{setId:set.set_id,n:si+1},{timeout:30000});
    const stored=await page.evaluate(setId=>({progress:JSON.parse(localStorage.getItem("hg_quiz_sets_v1"))[setId],completion:window.__akerselvaQuizCompletions.at(-1)}),set.set_id);
    assert.equal(stored.progress.score,7);assert.equal(stored.progress.total,7);
    assert.equal(stored.completion.targetId,p.id);assert.equal(stored.completion.correct,7);assert.equal(stored.completion.total,7);
    const summary=await page.evaluate(id=>window.QuizEngine.getTargetSummary(id),p.id);
    assert.equal(summary.completedSets,si+1);assert.equal(summary.remainingSets,2-si);
    result.sets.push({setId:set.set_id,answers,score:stored.progress.score,completion:stored.completion,summary});
    await page.screenshot({path:path.join(out,p.id+"-fullquiz-set-"+(si+1)+".png"),fullPage:false});
    if(si<2)await page.locator("#quizSummaryPrimary").click();
   }
   assert.equal(result.sets.flatMap(x=>x.answers).length,21);
   assert.equal(result.sets.at(-1).summary.isComplete,true);
   assert.equal(errors.length,0,errors.join("; "));result.passed=true;
  }catch(e){result.error=e.stack||String(e);result.pageErrors=errors;await page.screenshot({path:path.join(out,p.id+"-fullquiz-failure.png"),fullPage:false}).catch(()=>{})}
  finally{await context.close()}
 }
 report.fullQuizGameplayPassed=report.fullQuizGameplay.length===7&&report.fullQuizGameplay.every(p=>p.passed);
 assert.ok(report.quizCardPagesPassed&&report.fagverkPagesPassed&&report.fullQuizGameplayPassed,"QuizCard, Fagverk or interactive fullquiz evidence incomplete; inspect result.json");
 report.passed=true;
}catch(e){report.passed=false;report.error=e.stack||String(e);process.exitCode=1}
finally{
 if(browser)await browser.close();
 if(server)await new Promise(resolve=>server.close(resolve));
 for(const [f,bytes] of backups)fs.writeFileSync(path.join(root,f),bytes);
 for(const f of created)fs.rmSync(f,{force:true});
 report.sourceRestored=[...backups].every(([f,bytes])=>fs.readFileSync(path.join(root,f)).equals(bytes))&&[...created].every(f=>!fs.existsSync(f));
 if(!report.sourceRestored)process.exitCode=1;
 fs.writeFileSync(path.join(out,"result.json"),JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));
}
