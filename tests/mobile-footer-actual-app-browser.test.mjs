import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import {chromium} from "playwright";
const root=process.cwd();
const types={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".json":"application/json",".css":"text/css",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".svg":"image/svg+xml",".woff2":"font/woff2",".woff":"font/woff"};
test("actual History Go Bislett PlaceCard and footer share one effective bottom inset", {timeout:180000}, async()=>{
 const server=http.createServer((req,res)=>{
  let n;try{n=decodeURIComponent(new URL(req.url,"http://local").pathname);}catch{res.writeHead(400).end();return;}
  const f=path.resolve(root,"."+(n==="/"?"/index.html":n));
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{"content-type":types[path.extname(f).toLowerCase()]||"application/octet-stream"});fs.createReadStream(f).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 let browser;
 try{
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--enable-unsafe-swiftshader"]});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:"nb-NO"});
  await context.addInitScript(()=>{localStorage.setItem("hg_onboarding_shown_v1","1");localStorage.setItem("HG_TEST_MODE","1");localStorage.setItem("hg_lang","nb");localStorage.setItem("hg_map_marker_mode","dots");});
  const page=await context.newPage();
  await page.goto("http://127.0.0.1:"+server.address().port+"/index.html?hgTest=1#/map",{waitUntil:"domcontentloaded",timeout:60000});
  await page.waitForFunction(()=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&window.HGMap?.getMap?.(),null,{timeout:60000});
  await page.evaluate(()=>window.HGAppRouter.toPlace("bislett_stadion",{replace:true}));
  await page.waitForFunction(()=>document.getElementById("placeCard")?.dataset.currentPlaceId==="bislett_stadion"&&document.getElementById("placeCard").getAttribute("aria-hidden")!=="true",null,{timeout:30000});
  // Opening the PlaceCard animates from below the viewport (280 ms).
  // Measure the settled visible card, not its intermediate translated bounds.
  await page.waitForFunction(()=>{
   const card=document.getElementById("placeCard"),style=getComputedStyle(card);
   return !card.classList.contains("is-hidden")&&!card.classList.contains("is-collapsed")&&style.transform==="none"&&card.getBoundingClientRect().height>0;
  },null,{timeout:30000});
  for(const [reported,expected] of [[0,0],[20,20],[56,34],[0,0]]){
   const x=await page.evaluate(value=>{
    document.documentElement.style.setProperty("--hg-reported-safe-area-bottom",value+"px");
    const footer=document.querySelector(".app-footer"),f=footer.getBoundingClientRect(),a=footer.querySelector(".app-actions").getBoundingClientRect(),c=document.getElementById("placeCard").getBoundingClientRect();
    const controls=Array.from(footer.querySelectorAll("button")).filter(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return s.display!=="none"&&s.visibility!=="hidden"&&r.height>0&&r.width>0}).map(el=>{const r=el.getBoundingClientRect();return {id:el.id,top:r.top,bottom:r.bottom,height:r.height}});
    return {phone:document.body.classList.contains("hg-phone"),runtimeHeight:window.HGViewport.footerHeight,footer:{top:f.top,bottom:f.bottom,height:f.height},actions:{top:a.top,bottom:a.bottom,height:a.height},cardBottom:c.bottom,cardTop:c.top,cardHeight:c.height,cardTransform:getComputedStyle(document.getElementById("placeCard")).transform,cardMaxHeight:getComputedStyle(document.getElementById("placeCard")).maxHeight,viewportBottom:window.innerHeight,controls,style:getComputedStyle(footer).paddingBottom};
   },reported);
   assert.equal(x.phone,true);
   assert.equal(x.runtimeHeight,55);
   assert.ok(Math.abs(x.footer.height-(55+expected))<1.5,"one row + only effective inset "+JSON.stringify(x));
   assert.ok(Math.abs(x.footer.bottom-x.viewportBottom)<1.5,"footer anchored");
   assert.ok(x.cardBottom<=x.footer.top+1,"PlaceCard must not be covered by footer "+JSON.stringify(x));
   assert.ok(x.controls.filter(c=>c.id==="pcQuiz"||c.id==="pcVisit"||c.id==="hgAreaPortalButton").every(c=>c.height>=44),"existing control hit targets");
   assert.ok(x.footer.bottom-x.actions.bottom-expected<=8,"no surplus black row");
   console.log("ACTUAL_BISLETT_FOOTER_PASS",reported,x.footer.height,x.cardBottom,x.footer.top,x.style);
  }
  const here=page.locator('#hgAreaPortalButton');
  assert.equal(await page.locator('.app-actions > #hgAreaPortalButton').count(),1);
  assert.equal(await here.locator('[data-i18n="ui.area.hereNow"]').evaluate(el=>getComputedStyle(el).display),"none");
  assert.ok(await here.getAttribute('aria-label'));
  const delta=await page.locator(".app-actions").evaluate(el=>{
   el.scrollLeft=0;const icon=el.querySelector("#hgAreaPortalButton"),left=icon.getBoundingClientRect().left;
   el.scrollLeft=el.scrollWidth;const moved=left-icon.getBoundingClientRect().left;el.scrollLeft=0;return moved;
  });
  assert.ok(delta>0,'Here now scrolls with row');
  await here.tap();
  const dialog=page.locator('#hgAreaPortal');
  await dialog.waitFor({state:'visible',timeout:15000});
  const firstHeading=await dialog.locator('h1').textContent();
  await dialog.locator('header button').click();
  await dialog.waitFor({state:'hidden',timeout:15000});
  await page.locator('#headerMenuButton').tap();
  await page.locator('#btnHereNow').tap();
  await dialog.waitFor({state:'visible',timeout:15000});
  assert.equal(await dialog.count(),1,'same canonical area dialog');
  assert.equal(await dialog.locator('h1').textContent(),firstHeading,'same place/area context');
  await dialog.locator('header button').click();
  await dialog.waitFor({state:'hidden',timeout:15000});
  const notesUrl='https://echonetaha.github.io/AHA-EchoNet/notes.html';
  let requestedNotes=null;
  await page.route(notesUrl,async route=>{
   requestedNotes=route.request().url();
   await route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>AHA notes destination fixture</title>'});
  });
  const note=page.locator('#pcNote');
  await note.scrollIntoViewIfNeeded();
  await Promise.all([page.waitForURL(notesUrl,{timeout:15000}),note.tap()]);
  assert.equal(requestedNotes,notesUrl,'actual navigation request goes to existing AHA notes, not old popup');
  console.log('ACTUAL_HERE_NOW_AND_AHA_NOTES_PASS',delta,requestedNotes);
  await context.close();
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});
