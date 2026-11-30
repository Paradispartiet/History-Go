import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const root=new URL("../",import.meta.url);
const read=p=>readFile(new URL(p,root));
const badge=JSON.parse(await read("data/badges/musikk.json"));
const manifest=JSON.parse(await read("docs/R2_MEDIA_VERIFIED_PILOT.json"));
const images=new Map();
for(const [p,row] of Object.entries(manifest.images)){
  const body=await read(p);
  images.set("/"+p,body);
  images.set("/"+row.key,body);
}
const html=`<!doctype html><style>img{width:64px;height:64px}article{display:inline-block;margin:2px}</style><div id="fagverkIaProgresjonContent" hidden><div class="fagverk-ia-progress-actions"></div></div><script>window.HGFagverkSubjectModel={load:async()=>({subject:{id:'musikk',title:'Musikk',routes:{subject:'fagverk.html?subject=musikk'}},source:{},places:[],domainsById:new Map(),emnersById:new Map()}),readProgress:()=>({points:42,tier:{label:'Nybegynner'},visited:new Set()}),domainUrl:()=>''};</script><script src="js/fagverk-ia-v3-badge-progress.js"></script>`;
const browser=await chromium.launch({headless:true});
try{
  for(const scenario of [{host:"localhost",enabled:false},{host:"localhost",enabled:true},{host:"localhost",enabled:true,fail:true},{host:"published.example",enabled:true}]){
    const page=await browser.newPage({viewport:{width:1280,height:1000}});
    const remoteRequests=new Set();
    let registers=0;
    await page.route("**/*",async route=>{
      const u=new URL(route.request().url());
      if(u.origin===manifest.test_origin){
        remoteRequests.add(u.pathname);
        return scenario.fail?route.abort():route.fulfill({body:images.get(u.pathname),contentType:"image/webp"});
      }
      if(u.hostname!==scenario.host)return route.abort();
      if(u.pathname==="/")return route.fulfill({body:html,contentType:"text/html"});
      if(images.has(u.pathname))return route.fulfill({body:images.get(u.pathname),contentType:"image/webp"});
      if(u.pathname==="/data/badges/musikk.json")return route.fulfill({json:badge});
      if(u.pathname==="/docs/R2_MEDIA_VERIFIED_PILOT.json"){registers++;return route.fulfill({json:manifest});}
      if(["/js/core/r2-media-pilot.mjs","/js/fagverk-ia-v3-badge-progress.js"].includes(u.pathname))return route.fulfill({body:await read(u.pathname.slice(1)),contentType:"text/javascript"});
      return route.abort();
    });
    await page.goto("http://"+scenario.host+"/?subject=musikk"+(scenario.enabled?"&r2pilot=1":""));
    await page.waitForFunction(()=>document.querySelectorAll(".fagverk-ia-badge-card img").length===10);
    await page.waitForTimeout(100);
    assert.equal(remoteRequests.size,0,"Hidden progression must not start R2");
    assert.equal(registers,0);
    assert.equal(await page.locator(".fagverk-ia-underbadge-art[loading=lazy]").count(),9);
    await page.evaluate(()=>document.getElementById("fagverkIaProgresjonContent").hidden=false);
    const enabled=scenario.host==="localhost"&&scenario.enabled;
    if(enabled){
      for(let i=0;i<200&&remoteRequests.size<10;i++)await new Promise(r=>setTimeout(r,50));
      assert.equal(remoteRequests.size,10);
    }
    const expected=Object.entries(manifest.images).map(([path,row])=>enabled&&!scenario.fail?manifest.test_origin+"/"+row.key:path);
    await page.waitForFunction(expected=>{
      const imgs=[...document.querySelectorAll(".fagverk-ia-badge-card img")];
      return imgs.length===10&&imgs.every(img=>expected.includes(img.getAttribute("src"))&&img.complete&&img.naturalWidth>0);
    },expected);
    assert.equal(registers,enabled?1:0);
    assert.equal(remoteRequests.size,enabled?10:0);
    assert.equal(await page.locator(".fagverk-ia-badge-now article").first().locator("strong").textContent(),"42");
    console.log("R2_FAGVERK_PROGRESS_PASS",JSON.stringify(scenario));
    await page.close();
  }
}finally{await browser.close();}
