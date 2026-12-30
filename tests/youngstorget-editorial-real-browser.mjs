import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { chromium } from "playwright";

const root=process.cwd();
const place=JSON.parse(fs.readFileSync("data/runtime/place-open/youngstorget.json","utf8")).place;
const out=".tmp/youngstorget-editorial-browser";
fs.mkdirSync(out,{recursive:true});
const mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".jpg":"image/jpeg",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2",".wasm":"application/wasm"};
const server=http.createServer((req,res)=>{
  const file=path.resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{"content-type":mime[path.extname(file).toLowerCase()]||"application/octet-stream"});
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
let browser;
const results=[];
try{
  browser=await chromium.launch({headless:true});
  for(const width of [390,768,1024,1440]){
    const page=await browser.newPage({viewport:{width,height:width===390?844:width===768?1024:900}});
    try{
      await page.goto("http://127.0.0.1:"+server.address().port+"/index.html",{waitUntil:"domcontentloaded"});
      await page.waitForFunction(()=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true,null,{timeout:30000});
      await page.locator("#hgOnboardingModal .hg-onb-primary").click({timeout:1800}).catch(()=>page.evaluate(()=>window.HGOnboarding?.close?.()));
      await page.waitForTimeout(850);
      await page.evaluate(()=>document.querySelector("#hgOnboardingModal .hg-onb-close")?.click());
      await page.evaluate(async p=>{await window.openPlaceCard(p)},place);
      await page.waitForFunction(()=>document.querySelector("#placeCard")?.dataset.pcEditorialRounds==="1",null,{timeout:20000});
      await page.waitForFunction(()=>["#pcHeaderImage","#pcFrontImage"].every(s=>{const img=document.querySelector(s);return img?.complete&&img.naturalWidth>0}),null,{timeout:20000});
      const data=await page.evaluate(()=>{
        const card=document.querySelector("#placeCard"),shell=card.querySelector(".pc-sheet-shell"),article=shell.querySelector(".pc-sheet-hero-media");
        const slots=[...shell.querySelectorAll("[data-pc-editorial-round]")];
        const img=s=>{const x=document.querySelector(s);return {src:x.getAttribute("src"),w:x.naturalWidth,h:x.naturalHeight}};
        return {width:innerWidth,ids:slots.map(x=>x.dataset.pcEditorialRound).sort(),anchors:slots.map(x=>({id:x.dataset.pcEditorialRound,text:x.nextElementSibling?.textContent||""})),labels:slots.map(x=>x.textContent),decodedPreviews:slots.map(x=>{const i=x.querySelector("img");return !!i&&i.complete&&i.naturalWidth>0}),sidebar:getComputedStyle(card.querySelector(".pc-side-stack")).display,articleWidth:article.getBoundingClientRect().width,shellWidth:shell.clientWidth,overflow:shell.scrollWidth>shell.clientWidth+2,hero:img("#pcHeaderImage"),front:img("#pcFrontImage")};
      });
      results.push(data);
      await page.screenshot({path:out+"/"+width+"-placecard.png"});
      assert.deepEqual(data.ids,["pcObjectsIcon","pcPeopleIcon"]);
      assert.equal(data.sidebar,"none");
      assert.ok(data.articleWidth>=data.shellWidth-100,"article must use full available width");
      assert.equal(data.overflow,false);
      assert.ok(data.front.h>data.front.w);
      assert.equal(data.hero.src,place.image);
      assert.equal(data.front.src,place.frontImage);
      assert.ok(data.anchors.some(x=>x.id==='pcObjectsIcon' && /Pioneren|fredsmonument|peace monument/i.test(x.text)));
      assert.ok(data.anchors.some(x=>x.id==='pcPeopleIcon' && /Jørgen Young|kjøpmann|arkitekt|kunstner|merchant|labour movement|arbeiderbevegelse/i.test(x.text)));
      assert.ok(data.labels.some(x=>/Gjenstander · 4/.test(x)));
      await page.waitForFunction(()=>[...document.querySelectorAll("[data-pc-editorial-round] img")].every(i=>i.complete&&i.naturalWidth>0),null,{timeout:15000});
      // Use the actual visible projection button; it must open the canonical popup.
      const objectSlot = page.locator('[data-pc-editorial-round="pcObjectsIcon"]');
      assert.equal(await objectSlot.locator('button.pc-photo-expand').count(),1,"separate image zoom action");
      await objectSlot.locator('button.pc-editorial-round-button > span:last-child').click();
      await page.waitForFunction(()=>[...document.querySelectorAll(".placecard-round-popup")].some(p=>p.getBoundingClientRect().width>0&&/Pioneren/.test(p.textContent)&&/Fontenen|fountain/i.test(p.textContent)),null,{timeout:10000});
      await page.screenshot({path:out+"/"+width+"-objects.png"});
    }finally{await page.close();}
  }
}finally{
  fs.writeFileSync(out+"/audit.json",JSON.stringify(results,null,2)+"\n");
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
console.log("Youngstorget real runtime editorial browser checks passed");
