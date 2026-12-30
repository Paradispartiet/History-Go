#!/usr/bin/env node
// Chromium audit of the real History Go index.html, app boot, canonical PlaceCard
// and actual place-open payloads. No synthetic placeholder images or v1 promotion.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { chromium } from "playwright";

const ROOT=process.cwd();
const OUT=process.env.HG_VISUAL_OUT || "reports/oslo-v1-runtime-visual-20261018";
const TMP=process.env.HG_VISUAL_CAPTURES || ".tmp/oslo-v1-runtime-captures";
const allIds=["groruddammen","svartdalen","alnaparken","alna_bryn",
 "kvaernerbyen_alna","alna_utlop_bjorvika","voienfossen","myralokka",
 "vaterland_historisk_elvelop","vulkan_industriomrade","glads_molle","salt",
 "blaa","rockefeller","john_dee","sentrum_scene"];
const ids=process.env.HG_VISUAL_PLACES ? process.env.HG_VISUAL_PLACES.split(",") : allIds;
if (!ids.length || ids.some(id=>!allIds.includes(id))) throw Error("Unknown visual audit Place ID");
const approvedMapArt=new Map(JSON.parse(fs.readFileSync("data/places/map-logos.json","utf8")).approved.map(entry=>[entry.placeId,entry.src]));
const places=ids.map(id=>{
 const file="data/runtime/place-open/"+id+".json";
 const item=JSON.parse(fs.readFileSync(file,"utf8")).place;
 if(item.id!==id||!item.imageComposition)throw Error("Missing canonical media composition: "+id);
 return item;
});
fs.mkdirSync(OUT,{recursive:true});fs.mkdirSync(TMP,{recursive:true});
const MIME={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",
 ".json":"application/json",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",
 ".jpg":"image/jpeg",".wasm":"application/wasm",".woff2":"font/woff2"};
const server=http.createServer((request,response)=>{
 const pathname=decodeURIComponent(new URL(request.url,"http://localhost").pathname);
 const file=path.resolve(ROOT,"."+pathname);
 if(!(file===ROOT||file.startsWith(ROOT+path.sep))||!fs.existsSync(file)||fs.statSync(file).isDirectory()){
  response.writeHead(404);response.end("not found");return;
 }
 response.writeHead(200,{"content-type":MIME[path.extname(file).toLowerCase()]||"application/octet-stream"});
 fs.createReadStream(file).pipe(response);
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const port=server.address().port;
const report={schema:"history_go_oslo_v1_native_browser_visual_audit_v1",
 source:"Unmodified real index.html boot, real app.js and canonical place-open payloads",
 scope:"Full phone/tablet media audit plus representative landscape iPad/desktop magazine geometry; photo, flip and QuizCard rendering",
 date:"2026-10-18",viewports:[390,768,1024,1440],places:[],blockers:[],v1_approved:0};
let browser;
try{
 browser=await chromium.launch({headless:true});
 for(const width of report.viewports){
  const page=await browser.newPage({viewport:{width,height:width===390?844:width===768?1024:width===1024?768:900},deviceScaleFactor:1});
  const errs=[];
  page.on("pageerror",error=>errs.push(String(error.message).slice(0,240)));
  const criticalFailures=[];
  page.on("requestfailed",request=>{
   const url=new URL(request.url());
   if(url.hostname==="unpkg.com" || url.hostname==="basemaps.cartocdn.com" || url.origin==="http://127.0.0.1:"+port)
    criticalFailures.push({path:url.origin+url.pathname,error:request.failure()?.errorText});
  });
  let booted=false,bootStage="domContentLoaded";
  try{
   await page.goto("http://127.0.0.1:"+port+"/index.html",{waitUntil:"domcontentloaded",timeout:28000});
   bootStage="nativePlaceCard";
   await page.waitForFunction(()=>typeof window.openPlaceCard==="function"&&!!document.getElementById("pcFrontImage"),undefined,{timeout:16000});
   // appReady fires before HGAppRouter.start(): opening the first PlaceCard
   // before routerReady races the initial route render, which closes that card.
   // The normal onboarding flow also requires both readiness signals.
   bootStage="appAndRouterReady";
   await page.waitForFunction(()=>
     window.__HG_APP_READY__===true && window.__HG_ROUTER_STARTED__===true,
     undefined,{timeout:25000});
   booted=true;bootStage="onboarding";
   // Close the actual app onboarding using its public start button before taking screenshots.
   await page.locator("#hgOnboardingModal .hg-onb-primary").click({timeout:1800}).catch(async()=>{
     await page.evaluate(()=>window.HGOnboarding?.close?.());
   });
   // Let app/router startup settle before opening the first place, otherwise
   // a late initial-hide can race with the first PlaceCard request.
   await page.waitForTimeout(850);
   // A delayed first-visit modal can reopen after the first dismissal.
   // Use its actual close control; do not hide it with test-only CSS.
   await page.evaluate(()=>document.querySelector("#hgOnboardingModal .hg-onb-close")?.click());
  }catch(e){
   const readiness=await page.evaluate(()=>({
    documentReady:document.readyState,appReady:window.__HG_APP_READY__??null,
    routerReady:window.__HG_ROUTER_STARTED__??null,openPlaceCard:typeof window.openPlaceCard,
    pcFrontImage:!!document.getElementById("pcFrontImage"),maplibre:typeof window.maplibregl,
    appLoadError:window.__HG_APP_LOAD_ERROR__?.message?.slice(0,500)??null,
    runtimeMissing:window.__HG_INDEX_RUNTIME_MISSING__??null,
    bootStage:window.__HG_BOOT_STAGE__??null,lastErrorLabel:window.__HG_LAST_ERROR__?.label??null,
    firstRouteScripts:Array.from(document.scripts).filter(s=>/\/(hg_unlocks|hgDebates|hgReads|answer-shuffle|quizzes|hgNavigator|nextUpRuntime|historical-routes|routes)\.js(?:\?|$)/.test(s.src)).map(s=>({file:new URL(s.src).pathname,loaded:s.dataset.hgLoaded==="1"}))
   })).catch(()=>null);
   const blocker={width,reason:"Native index/app boot unavailable",stage:bootStage,error:String(e).slice(0,380),pageErrors:errs.slice(0,6),readiness,criticalFailures:criticalFailures.slice(0,10)};
   report.blockers.push(blocker);
   console.error("APP_BOOT_BLOCKER",JSON.stringify(blocker));
  }
  // Preserve every original phone/tablet case; add one real-place wide-layout case at each wider viewport.
  const viewportPlaces=width>768?[places.find(p=>p.id==="myralokka")||places[0]]:places;
  for(const place of viewportPlaces){
   const problems=[],snapshots=[];
   let open=false,media=null,flip=null,magazine=null;
   if(!booted) problems.push("Native app was not ready");
   else{
    try{
     open=await page.evaluate(async place=>{
      window.HG_PLACES_READY=true;
      window.PLACES=[place];
      return await Promise.race([
       window.openPlaceCard(place),
       // First place may require canonical hydration while background data loads.
       // Give it bounded time to render without treating a slow fetch as absence.
       new Promise((_,reject)=>setTimeout(()=>reject(new Error("PlaceCard open timeout")),20000))
      ]);
     },place)!==false;
     if(!open)problems.push("openPlaceCard returned false");
     await page.waitForTimeout(450);
     // Check for a delayed onboarding overlay after each actual PlaceCard open.
     await page.evaluate(()=>document.querySelector("#hgOnboardingModal .hg-onb-close")?.click());
     const overlay=await page.locator("#hgOnboardingModal").evaluate(m=>m.getAttribute("aria-hidden")==="false" && getComputedStyle(m).display!=="none").catch(()=>false);
     if(overlay)problems.push("Welcome modal still obstructs PlaceCard");
    }catch(e){problems.push("openPlaceCard: "+String(e).slice(0,240));}
    try{
     media=await page.evaluate(()=>{
      const get=sel=>{
       const x=document.querySelector(sel);
       if(!x)return null;
       const st=getComputedStyle(x),rect=x.getBoundingClientRect();
       return{source:x.getAttribute("src")||"",decoded:x.complete&&x.naturalWidth>0,
        naturalWidth:x.naturalWidth,naturalHeight:x.naturalHeight,fit:st.objectFit,
        position:st.objectPosition,width:Math.round(rect.width),height:Math.round(rect.height)};
      };
      const title=document.querySelector("#pcTitle")?.getBoundingClientRect();
      const hero=document.querySelector("#pcHeaderHero")?.getBoundingClientRect();
      return{visible:document.querySelector("#placeCard")?.classList.contains("is-open"),
       heroOnScreen:!!hero && hero.width>0 && hero.height>0 &&
        hero.left<window.innerWidth && hero.right>0 &&
        hero.top<window.innerHeight && hero.bottom>0,
       titleVisible:!!title && !!hero && title.width>0 && title.height>0 &&
        title.top>=hero.top-1 && title.bottom<=hero.bottom+1 &&
        title.left>=hero.left-1 && title.right<=hero.right+1,
       hero:get("#pcHeaderImage"),portrait:get("#pcFrontImage"),quiz:get("#pcQuizCardImage")};
     });
     // Test the real canonical PlaceCard, not merely the standalone sticky fixture.
     // Derive the expected artwork independently from the committed approved register.
     const expectedArt=approvedMapArt.get(place.id)||"";
     try {
      await page.waitForFunction(({id,src})=>{
       const card=document.getElementById("placeCard"),shell=card?.querySelector(".pc-sheet-shell");
       if(shell?.dataset.placeId!==id)return false;
       const illustrations=Array.from(card.querySelectorAll(".pc-map-logo"));
       if(!src)return illustrations.length===0;
       const art=illustrations[0],row=card.querySelector("#pcHeaderHero .pc-title-row");
       return illustrations.length===1&&!!row&&art.parentElement===row&&!art.hidden&&art.complete&&art.naturalWidth>0&&art.getAttribute("src")===src;
      },{id:place.id,src:expectedArt},{timeout:6500});
      if(expectedArt){
       const placement=await page.evaluate(()=>{
        const card=document.getElementById("placeCard"),art=card.querySelector(".pc-map-logo"),badge=card.querySelector("#pcBadgesIcon"),hero=card.querySelector(".pc-sheet-hero");
        const box=art.getBoundingClientRect(),b=badge.getBoundingClientRect(),h=hero.getBoundingClientRect(),visible=parseFloat(getComputedStyle(card).getPropertyValue("--pc-visible-hero-height"));
        return {insideHero:hero.contains(art)&&box.top>=h.top-2&&box.bottom<=h.top+(Number.isFinite(visible)?visible:h.height)+2,adjacent:box.right<=b.left+2&&b.left-box.right<=20&&Math.abs(box.top-b.top)<=4,width:box.width,height:box.height};
       });
       if(!placement.insideHero||!placement.adjacent||placement.width<30||placement.height<30)
        problems.push("Map illustration must remain next to Badges in the visible hero: "+JSON.stringify(placement));
       console.log("MAP_ART_STICKY_CORNER",width,place.id,JSON.stringify(placement));
      }
     }catch(e){problems.push("Approved map illustration placement or stale artwork: "+String(e).slice(0,200));}
     magazine=await page.evaluate(()=>{
      const card=document.querySelector("#placeCard"), shell=card?.querySelector(".pc-sheet-shell");
      const hero=shell?.querySelector(".pc-sheet-hero"), article=shell?.querySelector(".pc-sheet-hero-media");
      const collections=shell?.querySelector(".pc-sheet-explore-grid");
      const rect=node=>{if(!node)return null;const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
      const sidebar=collections?.querySelector(".pc-side-stack");
      const sources=Array.from(shell.querySelectorAll('.pc-collection[data-collection-id]:not([hidden]):not([aria-hidden="true"]):not(#pcBadgesIcon)'))
        .filter(node=>node.dataset.collectionItemCount!=="0" && node.querySelector("img[src], .pc-round-emoji"));
      const controls=Array.from(shell.querySelectorAll("[data-pc-editorial-round]"));
      const missing=sources.filter(source=>!controls.some(slot=>slot.dataset.pcEditorialRound===source.id &&
        slot.getBoundingClientRect().width>0 && slot.querySelector(".pc-editorial-round-button"))).map(node=>node.id);
      return {card:rect(card),shell:rect(shell),hero:rect(hero),article:rect(article),collections:rect(collections),
       sidebarWidth:sidebar?.getBoundingClientRect().width,missing,
       inline:controls.map(slot=>slot.dataset.pcEditorialRound),
       heroZoom:!!hero?.querySelector("#pcHeaderHero > .pc-photo-expand"),
       portraitZoom:!!article?.querySelector(":scope > .pc-photo-expand"),
       display:shell&&getComputedStyle(shell).display,
       columns:shell&&getComputedStyle(shell).gridTemplateColumns,
       maxWidth:card&&getComputedStyle(card).maxWidth,
       titleFont:getComputedStyle(document.getElementById("pcTitle")).fontFamily,
       horizontalOverflow:!!shell&&shell.scrollWidth>shell.clientWidth+2};
     });
     if(!magazine.card||!magazine.shell||!magazine.hero||!magazine.article)problems.push("Magazine canonical owners missing");
     else {
      if(magazine.horizontalOverflow)problems.push("Magazine shell has horizontal overflow");
      if(magazine.sidebarWidth!==0 || Math.abs(magazine.article.width-magazine.hero.width)>2)
       problems.push("Article must span the cover width without a collection sidebar");
      if(magazine.missing.length || new Set(magazine.inline).size!==magazine.inline.length)
       problems.push("Missing or duplicate inline collection");
      if(!magazine.heroZoom || !magazine.portraitZoom)problems.push("Missing zoom action on cover or portrait");
      if(width>=740){
       if(magazine.display!=="block"||magazine.maxWidth!=="1200px")problems.push("Full-width article or wide-card rule not applied");
       if(width>=1024&&magazine.card.width<Math.min(width-48,1150))problems.push("Wide PlaceCard still too narrow: "+magazine.card.width);
       if(Math.abs(magazine.hero.width-magazine.shell.width)>100)problems.push("Hero does not span the magazine");
      }else if(magazine.display==="grid")problems.push("Phone must retain single-column layout");
      if(!/Georgia/i.test(magazine.titleFont))problems.push("Magazine title typography not applied");
     }
     console.log("MAGAZINE",width,place.id,JSON.stringify(magazine));
     if(!media.visible)problems.push("PlaceCard not visible");
     if(!media.heroOnScreen)problems.push("PlaceCard hero outside browser viewport");
     if(!media.titleVisible)problems.push("PlaceCard title clipped inside hero after place switch");
     if(!media.hero?.decoded||!media.hero?.source.endsWith(place.image))problems.push("Real hero image did not decode");
     if(!media.portrait?.decoded||!media.portrait?.source.endsWith(place.frontImage))problems.push("Real portrait did not decode");
     // The Oslo v1 canonical imageComposition specifies full-bleed hero crops
     // with independently authored focus points; it also explicitly prohibits
     // cropping documentary QuizCard backs. Do not silently substitute
     // the old all-contain contract or accept arbitrary image positions.
     const composition=place.imageComposition;
     if(composition.heroBehavior!=="cover_with_subject_focal_point")
      problems.push("Unsupported canonical hero composition policy");
     if(composition.portraitRatio!=="3:4")
      problems.push("Unexpected canonical PlaceCard portrait ratio");
     if(composition.quizCardBehavior!=="contain_never_crop")
      problems.push("Canonical QuizCard must remain uncropped");
     if(media.hero?.fit!=="cover")
      problems.push("Hero does not respect authored full-bleed policy");
     if(media.portrait?.fit!=="cover")
      problems.push("PlaceCard portrait does not fill its 3:4 frame");
     for(const [image,label,expected] of [
      [media.hero,"Hero",composition.heroPosition],
      [media.portrait,"Portrait",composition.portraitPosition]
     ]){
      if(!/^\d{1,3}%\s+\d{1,3}%$/.test(expected||""))
       problems.push(label+" has no valid authored focus point");
      else if(image?.position!==expected)
       problems.push(label+" ignores authored focus "+expected+" (actual: "+image?.position+")");
      // A full-bleed crop must not discard a majority of the source area.
      // This is a real geometry check, not an object-fit-only assertion.
      if(image?.decoded&&image?.height>0&&image?.width>0){
       const sourceRatio=image.naturalWidth/image.naturalHeight;
       const frameRatio=image.width/image.height;
       const visibleFraction=Math.min(sourceRatio/frameRatio,frameRatio/sourceRatio);
       const minimum=label==="Hero"?0.5:0.75;
       if(visibleFraction<minimum)
        problems.push(label+" crops too much source content ("+visibleFraction.toFixed(2)+")");
      }
     }
     if(media.visible){
      for(const [selector,label] of [["#pcHeaderHero","hero"],["#pcFrontCardFlip","front"]]){
       try{
        const imagePath=TMP+"/"+place.id+"-"+width+"-"+label+".png";
        // Tablet's fixed app canvas can stall locator.screenshot during its
        // auto-scroll. Capture the viewport without scrolling the document.
        // The heroOnScreen assertion guards actual visual placement above.
        if(width>=768)await page.screenshot({path:imagePath,timeout:8000,animations:"disabled"});
        else await page.locator(selector).screenshot({path:imagePath,timeout:6000});
        snapshots.push(label);
       }catch(e){problems.push("Screenshot "+label+": "+String(e).slice(0,120));}
      }
      try{
       // Exercise both actions on real photos before flipping the same card.
       // Scrolling the source into view can hide it behind the pinned hero.
       const pane=page.locator("#placeCard .pc-body");
       await pane.evaluate(el=>el.scrollTo({top:0,behavior:"instant"}));
       for (const selector of ["#pcHeaderHero", ".pc-sheet-hero-media"]) {
        const zoom=page.locator(selector+" > .pc-photo-expand");
        await zoom.click({timeout:4500,position:{x:Math.max(18,Math.round((await zoom.boundingBox()).width/2)),y:20}}).catch(async error=>{
         const hit=await zoom.evaluate(el=>{
          const rect=el.getBoundingClientRect();
          const target=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
          return target?.id || target?.getAttribute("class") || target?.nodeName;
         });
         throw Error("Zoom "+selector+" intercepted by "+hit+": "+error.message);
        });
        const viewer=page.locator("#pcImageViewer[open]");
        await viewer.waitFor({timeout:2500});
        const opened=await viewer.evaluate(async node=>{
         const img=node.querySelector("img");
         await img.decode();
         return {src:img.currentSrc,fit:getComputedStyle(img).objectFit,caption:node.querySelector("p").textContent};
        });
        const expected=selector==="#pcHeaderHero"?place.image:place.frontImage;
        if(!opened.src.endsWith(expected)||opened.fit!=="contain"||!opened.caption.trim())
         problems.push("Zoom image or caption mismatch: "+selector);
        await page.keyboard.press("Escape");
        await viewer.waitFor({state:"hidden",timeout:2000});
        if(await page.locator("#pcFrontCardFlip.is-flipped").count())problems.push("Zoom triggered flip");
       }
       // DataHub fetches real QuizCard manifests asynchronously. Never click until
       // the first rendered reverse face is ready, or the card can be reset mid-flip.
       await page.waitForFunction(()=>{
         const card=document.querySelector("#pcFrontCardFlip");
         const content=document.querySelector("#pcQuizCardContent");
         return card?.classList.contains("has-quiz-card") && !!content && !content.hidden &&
           !!content.querySelector(".pc-rendered-quiz-card");
       },undefined,{timeout:10000});
       await page.waitForTimeout(250);
       const flipCard=page.locator("#pcFrontCardFlip");
       const bounds=await flipCard.boundingBox();
       if(!bounds)throw Error("QuizCard has no clickable bounds");
       // The pinned hero may cover the card center after screenshot scrolling.
       // Click its visible lower-left area with normal pointer-hit checks.
       await page.locator(".pc-photo-quiz-flip").click({timeout:5500});
       await page.waitForTimeout(500);
       flip=await page.evaluate(()=>{
        const card=document.querySelector("#pcFrontCardFlip");
        const image=document.querySelector("#pcQuizCardImage");
        const content=document.querySelector("#pcQuizCardContent");
        const heading=content?.querySelector(".pc-rendered-quiz-head h3");
        const contentBounds=content?.getBoundingClientRect();
        const headingBounds=heading?.getBoundingClientRect();
        return{flipped:!!card?.classList.contains("is-flipped"),
         image:!!image&&getComputedStyle(image).display!=="none"&&image.naturalWidth>0,
         content:!!content&&!content.hidden&&(content.textContent||"").length>50,
         headingVisible:!!headingBounds&&!!contentBounds&&headingBounds.width>0&&
          headingBounds.height>0&&headingBounds.top>=contentBounds.top-2&&
          headingBounds.bottom<=contentBounds.bottom-8,
         fit:image?getComputedStyle(image).objectFit:null};
       });
       if(!flip.flipped)problems.push("QuizCard flip not activated");
       if(!flip.image&&!flip.content)problems.push("QuizCard reverse empty");
       if(flip.content&&!flip.headingVisible)problems.push("QuizCard heading clipped in compact view");
       if(flip.image&&flip.fit!=="contain")problems.push("QuizCard image cropped");
       const reversePath=TMP+"/"+place.id+"-"+width+"-reverse.png";
       if(width>=768)await page.screenshot({path:reversePath,timeout:8000,animations:"disabled"});
       else await page.locator("#pcFrontCardFlip").screenshot({path:reversePath,timeout:6000});
       snapshots.push("reverse");
      }catch(e){problems.push("Flip: "+String(e).slice(0,200));}
     }
    }catch(e){problems.push("DOM: "+String(e).slice(0,200));}
   }
   report.places.push({id:place.id,width,open,media,flip,magazine,problems,snapshots});
   console.log("VISUAL",width,place.id,problems.length?"BLOCKED "+problems.join(" | "):"PASS");
  }
  if(errs.length)report.blockers.push({width,reason:"App JavaScript errors",count:errs.length,samples:errs.slice(0,12)});
  await page.close();
 }
}finally{
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
report.summary={places:ids.length,checks:report.places.length,
 passed:report.places.filter(x=>!x.problems.length).length,
 blocked:report.places.filter(x=>x.problems.length).length,
 v1_approved:0};
report.status=report.summary.blocked?"BLOCKED":"BROWSER_PASS_VISUAL_EDITORIAL_REVIEW_PENDING";
fs.writeFileSync(OUT+"/report.json",JSON.stringify(report,null,2)+"\n");
console.log("AUDIT_SUMMARY",JSON.stringify(report.summary));
// A real browser failure on any of the sixteen places blocks publication.
if(report.summary.blocked){
 console.error("Oslo browser blockers:",report.places.filter(x=>x.problems.length).map(x=>x.id+"/"+x.width));
 process.exitCode=1;
}
