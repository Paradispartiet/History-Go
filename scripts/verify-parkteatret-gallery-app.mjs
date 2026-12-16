import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const root=process.cwd();
const place=JSON.parse(fs.readFileSync("data/runtime/place-open/parkteatret.json","utf8")).place;
assert.equal(place.mediaGallery.length,89);
const out=path.join(root,"artifacts/parkteatret-gallery-app");
fs.mkdirSync(out,{recursive:true});
const mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",".svg":"image/svg+xml",".woff2":"font/woff2",".woff":"font/woff"};
const server=http.createServer((req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
    const file=path.resolve(root,"."+(pathname==="/" ? "/index.html" : pathname));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
    res.writeHead(200,{"content-type":mime[path.extname(file).toLowerCase()]||"application/octet-stream"});
    fs.createReadStream(file).pipe(res);
  }catch{res.writeHead(400);res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
const results=[];
let browser;
try{
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const width of [390,1440]){
    const context=await browser.newContext({viewport:{width,height:width===390?844:1000},isMobile:width===390,hasTouch:width===390});
    const page=await context.newPage();
    const errors=[];
    const result={width,status:"FAIL",imagesVerified:0,pageErrors:errors};
    results.push(result);
    page.on("pageerror",e=>errors.push(String(e)));
    try{
      await page.addInitScript(()=>{
        try{localStorage.setItem("hg_onboarding_shown_v1","1");localStorage.setItem("HG_TEST_MODE","1");}catch{}
        const audit=[];
        Object.defineProperty(window,"__parkteatretGalleryAudit",{value:audit});
        const record=(action,node)=>{
          if(node?.id==="pcMediaGalleryDialog")audit.push({action,placeId:document.getElementById("placeCard")?.dataset.currentPlaceId,stack:new Error().stack});
        };
        const remove=Element.prototype.remove;
        Element.prototype.remove=function(){record("remove",this);return remove.call(this);};
        const close=HTMLDialogElement.prototype.close;
        HTMLDialogElement.prototype.close=function(...args){record("close",this);return close.apply(this,args);};
      });
      await page.goto(base+"/index.html?hgTest=1#/place/parkteatret",{waitUntil:"domcontentloaded",timeout:60000});
      await page.waitForFunction(()=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true,null,{timeout:90000});
      await page.waitForFunction(()=>document.getElementById("placeCard")?.dataset?.currentPlaceId==="parkteatret",null,{timeout:60000});
      const trigger=page.locator("#pcMediaGalleryButton");
      await trigger.waitFor({state:"visible",timeout:30000});
      assert.equal(await trigger.innerText(),"Bilder (89)");
      await page.screenshot({path:path.join(out,width+"-placecard.png")});
      await trigger.click();
      const dialog=page.locator("#pcMediaGalleryDialog");
      await dialog.waitFor({state:"visible"});
      const figure=dialog.locator("figure img");
      const next=dialog.getByRole("button",{name:"Neste",exact:true});
      for(let i=0;i<place.mediaGallery.length;i++){
        const row=place.mediaGallery[i];
        assert.equal(await figure.getAttribute("src"),row.image);
        await figure.evaluate(async img=>{await img.decode();if(!img.naturalWidth)throw Error("empty photo");});
        assert.match(await dialog.locator("figcaption").innerText(),new RegExp(row.imageMeta.license.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&")));
        assert.equal(await dialog.getByRole("link",{name:"Kilde"}).getAttribute("href"),row.imageMeta.sourcePage);
        result.imagesVerified++;
        if(i<place.mediaGallery.length-1)await next.click();
      }
      assert.equal(await next.isDisabled(),true);
      await dialog.getByRole("combobox",{name:"Velg bildeserie"}).selectOption("standup2016");
      assert.equal(await figure.getAttribute("src"),place.mediaGallery.find(r=>r.section==="standup2016").image);
      await page.screenshot({path:path.join(out,width+"-gallery.png")});
      await dialog.getByRole("button",{name:"Lukk",exact:true}).click();
      await dialog.waitFor({state:"detached"});
      assert.equal(await trigger.isVisible(),true);
      result.status="PASS";
    }catch(e){result.error=String(e);await page.screenshot({path:path.join(out,width+"-failure.png")}).catch(()=>{});}
    finally{result.dialogAudit=await page.evaluate(()=>window.__parkteatretGalleryAudit||[]).catch(()=>[]);await context.close();}
  }
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
  fs.writeFileSync(path.join(out,"report.json"),JSON.stringify({scope:"Actual app deep link, static checkout, test mode; not deployed production or final closeout",results},null,2)+"\n");
}
assert.equal(results.length,2);
assert.ok(results.every(r=>r.status==="PASS"&&r.imagesVerified===89),JSON.stringify(results));
console.log("Parkteatret full app gallery: 178/178 photo views verified");
