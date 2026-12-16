import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

// Isolated browser acceptance test: actual profile HTML/CSS/identity runtime,
// synthetic account and earned badges. No live authentication or remote writes.
const root = process.cwd();
const out = path.resolve(process.env.PROFILE_BROWSER_ARTIFACTS || "profile-browser-review");
fs.mkdirSync(out,{recursive:true});
const mime = {".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp",".svg":"image/svg+xml",".woff2":"font/woff2"};
const server = http.createServer((req,res)=>{
  try {
    const file = path.resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
    if(!file.startsWith(root+path.sep)||!fs.statSync(file).isFile())throw Error("not found");
    res.setHeader("Content-Type",mime[path.extname(file).toLowerCase()]||"application/octet-stream");
    if(file===path.join(root,"profile.html")){
      // Test harness only: deliberately skip unrelated remote app bootstrap.
      res.end(fs.readFileSync(file,"utf8").replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,""));
    } else fs.createReadStream(file).pipe(res);
  }catch{res.writeHead(404);res.end("not found");}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true});
const results=[];
// Real catalog artwork; only ownership and test identity remain synthetic.
const badgeIds=["historie","religion","vitenskap","filosofi","kunst"];
const badgeFixtures=badgeIds.map(id=>{
  const badge=JSON.parse(fs.readFileSync(path.join(root,"data/badges",id+".json"),"utf8"));
  const image=badge.image||badge.icon||badge.img||badge.imageCard;
  assert.equal(badge.id,id);
  assert(typeof image==="string" && image.length>0 && fs.existsSync(path.resolve(root,image)),"missing real badge artwork: "+id);
  return {id:badge.id,name:badge.name,image,points:10};
});
const fixture=await sharp({create:{width:1600,height:1200,channels:3,background:"#45678a"}})
  .composite([{input:Buffer.from('<svg width="1600" height="1200"><circle cx="800" cy="600" r="380" fill="#d8b24f"/><path d="M0 900L1600 300" stroke="#e6e6e6" stroke-width="70"/></svg>')}])
  .jpeg({quality:95}).toBuffer();
try{
  for(const width of [320,375,768,1024,1440]){
    const context=await browser.newContext({viewport:{width,height:width<600?740:900}});
    try{
      const page=await context.newPage();
      await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
      await page.addInitScript(badges=>{
        localStorage.setItem("aha_profile_id","browser-test-a");
        localStorage.setItem("aha_profile_cache_v1",JSON.stringify({display_name:"Testspiller"}));
        window.BADGES=badges;
        window.HGProfileEarnedBadges=()=>window.BADGES;
      },badgeFixtures);
      async function mount(){
        await page.evaluate(()=>document.documentElement.classList.add("hg-auth-verified"));
        await page.addScriptTag({url:base+"/js/profileIdentity.js"});
        await page.waitForFunction(()=>document.querySelector("#hgPersonalProfileButton")?.dataset.personalBound==="true");
      }
      await page.goto(base+"/profile.html",{waitUntil:"load"});
      await mount();
      const button=page.locator("#hgPersonalProfileButton");
      const modal=page.locator("#hgPersonalProfileDialog");
      const fit=async locator=>{
        const rect=await locator.boundingBox();
        assert(rect && rect.width>0 && rect.height>0,"visible layout");
        assert(rect.x>=-1 && rect.x+rect.width<=width+1,"horizontal containment at "+width);
        return rect;
      };
      await fit(button);
      await fit(page.locator(".site-header"));
      await page.screenshot({path:path.join(out,width+"-profile.png")});
      await button.click();
      await modal.waitFor({state:"visible"});
      await fit(modal);
      assert(await modal.locator("[data-personal-form]").isHidden());
      await modal.locator("[data-personal-edit]").click();
      const close = modal.locator("[data-personal-close]");
      const save = modal.locator('button[type="submit"]');
      assert(await close.evaluate(el=>el===document.activeElement),"focus starts at dialog top");
      assert.equal(await modal.evaluate(el=>el.scrollTop),0,"edit starts at top");
      await modal.locator("[data-personal-bio]").fill("Historie, kultur og byvandringer.");
      await modal.locator("[data-personal-interests]").fill("Arkitektur og museer");
      for(let i=0;i<4;i++)await modal.locator("[data-personal-featured] input").nth(i).check();
      assert(await modal.locator("[data-personal-featured] input").nth(4).isDisabled());
      await page.waitForFunction(()=>{
        const images=[...document.querySelectorAll("[data-personal-featured] img")];
        return images.length===5 && images.every(img=>img.complete&&img.naturalWidth>0);
      });
      const columns=await modal.locator("[data-personal-featured]").evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
      assert.equal(columns,width<=350?1:2,"responsive badge columns");
      await modal.locator("[data-personal-featured] input").nth(3).uncheck();
      assert(await modal.locator("[data-personal-featured] input").nth(4).isEnabled());
      await modal.locator("[data-personal-featured] input").nth(3).check();
      await modal.locator("[data-personal-photo]").setInputFiles({name:"fixture.jpg",mimeType:"image/jpeg",buffer:fixture});
      await page.waitForFunction(()=>{
        const img=document.querySelector("[data-popup-avatar] img");
        return img?.complete&&img.naturalWidth===512&&img.naturalHeight===512;
      });
      await fit(modal);
      await modal.evaluate(el=>{el.scrollTop=0;});
      const fullyInside = async locator => {
        const r = await locator.boundingBox(), m = await modal.boundingBox();
        assert(r && m && r.y >= m.y-1 && r.y+r.height <= m.y+m.height+1,"control fully within dialog at "+width);
      };
      await fullyInside(close);
      await fullyInside(save);
      await page.screenshot({path:path.join(out,width+"-edit.png")});
      await modal.evaluate(el=>{el.scrollTop=el.scrollHeight;});
      await fullyInside(save);
      await page.screenshot({path:path.join(out,width+"-edit-bottom.png")});
      await save.click();
      await modal.waitFor({state:"detached"});
      await page.reload({waitUntil:"load"});
      await mount();
      await button.click();
      await modal.waitFor({state:"visible"});
      assert.equal(await modal.locator("[data-view-bio]").textContent(),"Historie, kultur og byvandringer.");
      assert.equal(await modal.locator("[data-view-badges] > span").count(),4);
      await page.waitForFunction(()=>{
        const images=[...document.querySelectorAll("[data-view-badges] img")];
        const strip=[...document.querySelectorAll("[data-personal-featured-strip] img")];
        return images.length===4 && strip.length===4 && [...images,...strip].every(img=>img.complete&&img.naturalWidth>0);
      });
      await page.waitForFunction(()=>document.querySelector("[data-popup-avatar] img")?.naturalWidth===512);
      await page.screenshot({path:path.join(out,width+"-player-card.png")});
      await page.keyboard.press("Escape");
      await modal.waitFor({state:"detached"});
      assert(await button.evaluate(el=>el===document.activeElement),"focus restored after Escape");
      await button.click();
      await modal.locator("[data-personal-edit]").click();
      await modal.locator("[data-personal-remove]").click();
      await modal.locator('button[type="submit"]').click();
      await modal.waitFor({state:"detached"});
      assert.equal(await button.locator("[data-personal-avatar] img").count(),0);
      await button.click();
      await page.evaluate(()=>{
        localStorage.setItem("aha_profile_id","browser-test-b");
        window.HGUserProfile.applyProfileToDom();
      });
      await modal.waitFor({state:"detached"});
      await button.click();
      assert(await modal.locator("[data-view-bio]").isHidden());
      await modal.locator("[data-personal-close]").click();
      results.push({width,status:"passed",checks:["profile containment","native dialog","edit mode","four badges","real JPEG processing","reload persistence","Escape","removal","account switch","edit starts at top","visible save action","focus restoration","real badge artwork","badge replacement capacity","responsive badge columns"]});
      console.log("Profile Chromium acceptance passed:",width);
    }catch(error){
      results.push({width,status:"failed",error:String(error)});
      const page=context.pages()[0];
      if(page)await page.screenshot({path:path.join(out,width+"-failure.png")}).catch(()=>{});
      console.error(width,error);
    }finally{await context.close();}
  }
}finally{
  await browser.close();server.close();
  fs.writeFileSync(path.join(out,"results.json"),JSON.stringify({head:process.env.GITHUB_SHA||null,scope:"isolated profile browser; synthetic identity and photo; real catalog badge artwork",results},null,2));
}
assert.equal(results.filter(row=>row.status==="passed").length,5,"all five profile viewports must pass");
