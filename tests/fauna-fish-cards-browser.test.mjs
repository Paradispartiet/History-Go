import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium, webkit } from "playwright";

const root=process.cwd();
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json",".css":"text/css",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml"};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
  res.writeHead(404);res.end();return;
 }
 res.setHeader("content-type",mime[path.extname(file).toLowerCase()]||"application/octet-stream");
 res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
const seed=JSON.stringify({collected:{fauna:["emne_fauna_laks"]}});
try{
 for(const [label,engine,viewport,touch] of [
  ["Chromium desktop",chromium,{width:1440,height:900},false],
  ["WebKit tablet",webkit,{width:820,height:1180},true],
  ["WebKit mobile",webkit,{width:390,height:844},true]
 ]){
  await test(label+" – actual fauna page and runtime",async()=>{
   const browser=await engine.launch({headless:true});
   try{
    const context=await browser.newContext({viewport,hasTouch:touch});
    await context.addInitScript(value=>localStorage.setItem("hg_nature_unlocks_v2",value),seed);
    const page=await context.newPage();
    // Keep CI hermetic; real local HTML, CSS, scripts, runtime and illustrations.
    await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
    const errors=[];page.on("pageerror",err=>errors.push(err.message));
    await page.goto(base+"/finn-fauna.html");
    await page.locator(".ne-card").first().waitFor();
    assert.match(await page.locator("#natureStats").textContent(),/oppføringer/);
    assert.equal(await page.evaluate(()=>window.HGLoginGate.allowed),true);
    await page.locator("#natureSearch").fill("Salmo salar");
    const card=page.getByRole("button",{name:"Laks, samlet",exact:true});
    await card.waitFor();
    if(touch)await card.tap();else await card.click();
    const dialog=page.locator("#natureDialog");
    await dialog.waitFor({state:"visible"});
    assert.equal(await dialog.locator("h2").textContent(),"Laks");
    assert.equal(await dialog.locator(".ne-redlist-code").textContent(),"NT");
    assert.match(await dialog.locator(".ne-species-summary").textContent(),/150 cm/);
    assert.match(await dialog.locator(".ne-reproduction").textContent(),/gyte om høsten/);
    assert.equal(await dialog.locator(".ne-reproduction a").first().getAttribute("href"),"https://snl.no/laks");
    await page.locator("#natureExpand").click();
    assert.equal(await page.locator("#natureExpand").getAttribute("aria-pressed"),"true");
    const bounds=await dialog.boundingBox();
    assert.ok(Math.abs(bounds.x)<=1 && Math.abs(bounds.y)<=1,JSON.stringify(bounds));
    assert.ok(Math.abs(bounds.width-viewport.width)<=2 && Math.abs(bounds.height-viewport.height)<=2,JSON.stringify(bounds));
    const horizontal=await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1);
    assert.equal(horizontal,true,"No horizontal dialog overflow");
    const options=dialog.locator(".ne-practice-option");
    assert.equal(await options.count(),3);
    const answer=options.filter({hasText:/^Salmonidae$/});
    assert.equal(await answer.count(),1);
    await options.filter({hasNotText:/^Salmonidae$/}).first().click();
    assert.match(await dialog.locator(".ne-practice-feedback").textContent(),/Ikke riktig/);
    await answer.click();
    assert.match(await dialog.locator(".ne-practice-feedback").textContent(),/Riktig!/);
    assert.equal(await page.evaluate(()=>localStorage.getItem("hg_nature_unlocks_v2")),seed);
    await page.locator("#natureExpand").click();
    assert.equal(await page.locator("#natureExpand").getAttribute("aria-pressed"),"false");
    await page.locator("#natureExpand").click();
    await page.locator("#natureClose").click();
    await dialog.waitFor({state:"hidden"});
    await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Laks, samlet");
    // Newly added fish is read from the real generated runtime.
    await page.locator("#natureSearch").fill("Belone belone");
    await page.getByRole("button",{name:"Horngjel, ikke samlet",exact:true}).click();
    assert.match(await dialog.locator(".ne-species-summary").textContent(),/90 cm/);
    assert.match(await dialog.locator(".ne-reproduction").textContent(),/trådlignende utvekster/);
    assert.match(await dialog.locator(".ne-reproduction a").first().getAttribute("href"),/Belone-belone/);
    assert.equal(await page.locator("#natureExpand").getAttribute("aria-pressed"),"false");
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    // Check illustration rendering with a previously approved original, independent of fish artwork coverage.
    await page.locator("#natureSearch").fill("Pieris rapae");
    await page.locator(".ne-card").first().click();
    await page.locator("#natureExpand").click();
    const img=dialog.locator("img.ne-dialog-image");
    await img.waitFor({state:"visible"});
    await page.waitForFunction(()=>{const i=document.querySelector("#natureDialog img.ne-dialog-image");return i?.complete&&i.naturalWidth>0;});
    assert.equal(await img.evaluate(el=>getComputedStyle(el).objectFit),"contain");
    await page.locator("#natureClose").click();
    assert.equal(await page.evaluate(()=>localStorage.getItem("hg_nature_unlocks_v2")),seed);
    assert.deepEqual(errors,[]);
   }finally{await browser.close();}
  });
 }
}finally{await new Promise(resolve=>server.close(resolve));}
