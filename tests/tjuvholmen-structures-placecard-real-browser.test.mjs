#!/usr/bin/env node
// Real full-app Tjuvholmen Structures click and picture acceptance, without mocks or force-click.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const read = relative => JSON.parse(fs.readFileSync(path.join(root,relative),"utf8"));
const canonical = read("data/places/by/oslo/places/tjuvholmen.json");
const runtime = read("data/runtime/place-open/tjuvholmen.json");
const ids = ["tjuvtitten","tjuvholmen_bystrand","skulpturparken_skjaeret"];
assert.deepEqual(canonical.structures.map(row=>row.id),ids);
assert.deepEqual(runtime.place.structures.map(row=>row.id),ids);
assert.deepEqual(canonical.place_card_profile.collection_ids,["people","objects","brands","structures"]);
assert.equal(runtime.brands.length,3);
assert.equal(runtime.people.length,5);
assert.ok(runtime.people.some(person=>person.id==="renzo_piano"));
for(const structure of canonical.structures){
  assert.ok(fs.existsSync(structure.image),"Missing physical WebP: "+structure.image);
  assert.equal(structure.imageMeta.sourceIsFullOriginal,false);
  assert.equal(structure.imageMeta.fullResolutionOriginalPending,true);
}

const mime = {".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",
 ".json":"application/json",".css":"text/css",".jpg":"image/jpeg",
 ".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",
 ".woff2":"font/woff2"};
const server = http.createServer((request,response)=>{
  let pathname;
  try { pathname=decodeURIComponent(new URL(request.url,"http://localhost").pathname); }
  catch {response.writeHead(400);response.end();return;}
  const file=path.resolve(root,"."+(pathname==="/" ? "/index.html" : pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
    response.writeHead(404);response.end("Not found");return;
  }
  response.writeHead(200,{"content-type":mime[path.extname(file).toLowerCase()]||"application/octet-stream"});
  fs.createReadStream(file).pipe(response);
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
const out=path.join(root,"artifacts","tjuvholmen-structures-browser");
fs.mkdirSync(out,{recursive:true});
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,
    args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const viewport of [{width:390,height:844,mobile:true},{width:1440,height:960,mobile:false}]){
    const tag=viewport.mobile?"mobile":"desktop";
    const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},
      isMobile:viewport.mobile,hasTouch:viewport.mobile,locale:"nb-NO"});
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(String(error.message)));
    await context.addInitScript(()=>{
      localStorage.setItem("hg_onboarding_shown_v1","1");
      localStorage.setItem("HG_TEST_MODE","1");
      localStorage.setItem("hg_lang","nb");
    });
    try{
      await page.goto(base+"/index.html?hgTest=1#/place/tjuvholmen",
        {waitUntil:"domcontentloaded",timeout:90000});
      await page.waitForFunction(()=>window.__HG_APP_READY__===true &&
        window.__HG_ROUTER_STARTED__===true &&
        document.getElementById("placeCard")?.dataset.currentPlaceId==="tjuvholmen",
        null,{timeout:90000});
      await page.waitForFunction(()=>window.PLACES?.find(item=>item.id==="tjuvholmen")?.structures?.length===3 &&
        document.getElementById("pcCategoryCollectionIcon")?.dataset.collectionItemCount==="3" &&
        document.getElementById("pcCategoryCollectionIcon")?.dataset.collectionId==="structures",
        null,{timeout:40000});
      const card=page.locator("#placeCard");
      // Wait for the current v2 collection adapter after canonical hydration.
      // The People collection is displayed separately, so only three of the
      // four configured collections occupy icon-grid slots.
      await page.waitForFunction(()=>{
        const card=document.getElementById("placeCard");
        return card?.dataset.collectionProfileSource==="place_card_profile_v2"
          && card?.dataset.collectionCount==="4"
          && card?.dataset.collectionGridCount==="3";
      },null,{timeout:30000});
      assert.equal(await card.getAttribute("data-collection-profile-source"),
        "place_card_profile_v2",tag+": canonical v2 profile");
      assert.equal(await card.getAttribute("data-collection-count"),"4",tag+": four collections");
      assert.equal(await card.getAttribute("data-collection-grid-count"),"3",tag+": three gallery slots plus People");
      // Verify a late core render cannot replace or hide the canonical four-collection layout.
      const afterCoreReapply=await page.evaluate(async()=>{
        const card=document.getElementById("placeCard");
        const current=window.PLACES?.find(p=>p.id==="tjuvholmen");
        await window.HGPlaceCardCollections.apply(current);
        return {
          source:card?.dataset.collectionProfileSource,
          total:card?.dataset.collectionCount,
          gridCount:card?.dataset.collectionGridCount,
          gridSource:card?.querySelector(".pc-icons-quad")?.dataset.collectionProfileSource
        };
      });
      assert.equal(afterCoreReapply.source,"place_card_profile_v2",tag+": core reapply preserves canonical profile");
      assert.equal(afterCoreReapply.gridSource,"place_card_profile_v2",tag+": gallery source survives core reapply");
      assert.equal(afterCoreReapply.total,"4",tag+": all four collections survive core reapply");
      assert.equal(afterCoreReapply.gridCount,"3",tag+": three canonical grid slots survive core reapply");
      // The direct Place Sheet now exposes the canonical collection as an
      // inline editorial action; the old gallery button is not mounted.
      const actionFor=id=>page.locator('#placeCard [data-hg-place-sheet-shell="1"] [data-pc-editorial-round="'+id+'"] button.pc-editorial-round-button');
      const structuresTile=actionFor("pcCategoryCollectionIcon");
      try {
        await structuresTile.waitFor({state:"visible",timeout:20000});
      }catch(error){
        const diagnostic=await page.evaluate(()=>{
          const card=document.getElementById("placeCard");
          const icon=document.getElementById("pcCategoryCollectionIcon");
          const grid=card?.querySelector(".pc-icons-quad");
          const tile=card?.querySelector('[data-hg-place-sheet-shell="1"] [data-pc-editorial-round="pcCategoryCollectionIcon"] button.pc-editorial-round-button');
          const place=window.PLACES?.find(p=>p.id==="tjuvholmen");
          const report=el=>el?{hidden:el.hidden,ariaHidden:el.getAttribute("aria-hidden"),
            className:el.className,inlineStyle:el.getAttribute("style"),
            computed:{display:getComputedStyle(el).display,visibility:getComputedStyle(el).visibility,opacity:getComputedStyle(el).opacity},
            rect:{width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height},
            parent:el.parentElement?.className}:null;
          return {card:report(card),grid:report(grid),icon:report(icon),tile:report(tile),
            selected:window.HGPlaceCardCollections?.getConfigured?.(place),
            actualProfile:place?.place_card_profile,
            cardData:{...card?.dataset},gridData:{...grid?.dataset},
            html:icon?.outerHTML.slice(0,650)};
        });
        console.error(tag+" STRUCTURES_GALLERY_DIAGNOSTIC",JSON.stringify(diagnostic));
        await page.screenshot({path:path.join(out,tag+"-structures-failed-visible.png"),fullPage:false}).catch(()=>{});
        throw error;
      }
      await actionFor("pcBrandsIcon").waitFor({state:"visible",timeout:15000});
      await actionFor("pcObjectsIcon").waitFor({state:"visible",timeout:15000});
      for (const iconId of ["pcCategoryCollectionIcon","pcBrandsIcon","pcObjectsIcon"]) {
        assert.equal(await actionFor(iconId).count(),1,tag+": exactly one visible editorial action "+iconId);
        await page.waitForFunction(id=>{
          const source=document.getElementById(id);
          const slots=document.querySelectorAll('#placeCard [data-hg-place-sheet-shell="1"] [data-pc-editorial-round="'+id+'"]');
          const button=slots[0]?.querySelector("button.pc-editorial-round-button");
          return slots.length===1 && source?.dataset.pcEditorialSource==="1"
            && getComputedStyle(source).display==="none"
            && button?.getBoundingClientRect().width>0;
        },iconId,{timeout:15000});
      }

      // A same-place canonical refresh must not transiently remove live actions.
      const remount = await page.evaluate(async()=> {
        const place=window.PLACES.find(p=>p.id==="tjuvholmen");
        const sel='[data-hg-place-sheet-shell="1"] [data-pc-editorial-round] button.pc-editorial-round-button';
        const snap=()=>[...document.querySelectorAll(sel)].map(x=>x.closest("[data-pc-editorial-round]").dataset.pcEditorialRound);
        const before=snap();
        await window.HGPlaceUnifiedSurface.ensure(place,{refresh:true});
        return {before,after:snap()};
      });
      for(const id of ["pcObjectsIcon","pcBrandsIcon","pcCategoryCollectionIcon"]){
        assert.equal(remount.before.filter(x=>x===id).length,1,tag+": before refresh "+id);
        assert.equal(remount.after.filter(x=>x===id).length,1,tag+": same-place remount preserves "+id+" immediately");
      }

      await page.waitForFunction(()=>{
        const image=document.querySelector("#pcCategoryCollectionIcon img");
        return image?.complete && image.naturalWidth>0;
      },null,{timeout:30000});
      await page.evaluate(()=>{
        const original=window.showPlaceCardRoundPopup;
        window.showPlaceCardRoundPopup=payload=>{
          window.__tjuvholmenStructuresPopup={title:payload.title,kind:payload.kind,html:payload.html};
          return original?.(payload);
        };
      });
      await structuresTile.locator(":scope > span:last-child").click({timeout:20000});
      await page.waitForFunction(()=>window.__tjuvholmenStructuresPopup?.kind==="structures",
        null,{timeout:20000});
      const popup=await page.evaluate(()=>window.__tjuvholmenStructuresPopup);
      for(const structure of canonical.structures){
        assert.ok(popup.html.includes(structure.name),tag+": missing "+structure.name);
        assert.ok(popup.html.includes(structure.image),tag+": missing image for "+structure.id);
        assert.ok(popup.html.includes(structure.imageMeta.credit),tag+": missing photographer for "+structure.id);
        assert.ok(popup.html.includes(structure.imageMeta.licenseUrl),tag+": missing CC license link for "+structure.id);
        assert.ok(popup.html.includes(structure.imageMeta.sourcePage),tag+": missing Wikimedia file source for "+structure.id);
      }
      assert.equal(await page.locator("#pcCategoryCollectionList .pc-structure-credit").count(),3,
        tag+": visible licensed Structure photo credits");
      assert.equal(await page.locator("#pcCategoryCollectionList [data-visual-round-item]").count(),3,
        tag+": three actual Structures in popup");
      const title=String(popup.title);
      assert.match(title,/Bygg|byrom|anlegg/i,tag+": category title");

      await page.screenshot({path:path.join(out,tag+"-structures-popup.png"),fullPage:false});
      console.log(tag.toUpperCase()+"_TJUVHOLMEN_STRUCTURES_PASS",ids.join(","),JSON.stringify({popup:title,pageErrors:errors}));
    }finally{await context.close();}
  }
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}

