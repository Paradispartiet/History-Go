import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const preview=JSON.parse(read("reports/fauna/butterflies-083-086-browser-preview-20261210.json"));
const original=read("js/ui/nature-fauna-approved.js");
const sandbox={window:{}};vm.runInNewContext(original,sandbox);
const registry=sandbox.window.HG_NATURE_FAUNA_APPROVED;
assert.equal(registry.count,preview.baselineApprovedCount);
assert.equal(preview.status,"browser_test_only_not_approved");
assert(!read("finn-fauna.html").includes("browser-preview"),"Preview must never load in production");
const entries=Object.fromEntries(preview.items.map(x=>[x.id,{src:x.src,scientificName:x.scientificName,exampleLabel:x.exampleLabel,gitBlobSha:x.gitBlobSha}]));
for(const item of preview.items){
 assert.equal(registry.get(item.id),null,"Pending candidates must not be publicly approved");
 const bytes=fs.readFileSync(path.join(root,item.src));
 assert.equal(bytes.length,item.sizeBytes);
 assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),item.sha256);
 assert.equal(crypto.createHash("sha1").update(Buffer.concat([Buffer.from("blob "+bytes.length+"\0"),bytes])).digest("hex"),item.gitBlobSha);
}
const overlay=original+"\n;(()=>{const old=window.HG_NATURE_FAUNA_APPROVED;const p="+JSON.stringify(entries)+";const get=id=>p[String(id)]||old.get(id);window.HG_NATURE_FAUNA_APPROVED=Object.freeze({get,has:id=>Boolean(get(id)),count:old.count+Object.keys(p).length});})();";
const artifacts=path.join(root,"artifacts","fauna-candidate-preview");fs.mkdirSync(artifacts,{recursive:true});
const mime={".html":"text/html",".js":"application/javascript",".json":"application/json",".css":"text/css",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml"};
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url||"/","http://127.0.0.1").pathname),file=path.resolve(root,"."+pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream"});fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
const auth='document.documentElement.classList.add("hg-auth-verified");';
let browser;
try{
 browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 for(const width of [390,1440])for(const broken of [false,true]){
  const context=await browser.newContext({viewport:{width,height:900}});
  try{
   for(const pattern of ["**/js/aha.js","**/js/auth/require-login.js*"])await context.route(pattern,r=>r.fulfill({contentType:"application/javascript",body:auth}));
   await context.route("**/js/ui/nature-fauna-approved.js*",r=>r.fulfill({contentType:"application/javascript",body:overlay}));
   if(broken)for(const item of preview.items)await context.route("**/"+item.src,r=>r.abort("failed"));
   const page=await context.newPage();await page.goto(origin+"/finn-fauna.html",{waitUntil:"domcontentloaded"});
   await page.locator("#natureGrid .ne-card").first().waitFor({timeout:20000});
   assert((await page.locator("#natureStats").innerText()).startsWith(preview.expectedRuntimeCount+" oppføringer"));
   assert.equal(await page.evaluate(()=>window.HG_NATURE_FAUNA_APPROVED.count),86);
   const initialUnlocks=await page.evaluate(()=>localStorage.getItem("hg_nature_unlocks_v2"));
   for(const item of preview.items){
    for(const query of item.number===83?["Skoghvitvinge","Enghvitvinge","Leptidea juvernica"]:[item.title,item.scientificName]){
     await page.locator("#natureSearch").fill(query);
     const card=page.locator("#natureGrid").getByRole("button",{name:item.title+", ikke samlet",exact:true});
     await card.waitFor({timeout:10000});assert.equal(await card.count(),1);
    }
    const card=page.locator("#natureGrid").getByRole("button",{name:item.title+", ikke samlet",exact:true});
    assert(await card.getByText(item.exampleLabel,{exact:true}).isVisible());
    if(broken){await card.getByText("Illustrasjon utilgjengelig").waitFor();assert.equal(await card.locator("img").count(),0);}
    else{
     const img=card.locator("img");await img.scrollIntoViewIfNeeded();await img.evaluate(el=>el.decode());
     assert.equal(await img.evaluate(el=>el.naturalWidth),1536);assert.equal(await img.evaluate(el=>el.naturalHeight),1024);
     assert((await img.getAttribute("src")).endsWith(item.src));assert((await img.getAttribute("alt")).includes(item.exampleLabel));
     assert.equal(await img.evaluate(el=>getComputedStyle(el).objectFit),"contain");
     assert.equal(await card.locator(".ne-photo").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(0, 0, 0)");
     await card.screenshot({path:path.join(artifacts,item.number+"-card-"+width+".png")});
    }
    await card.click();const dialog=page.locator("#natureDialog");await dialog.waitFor({state:"visible"});
    assert(await dialog.getByRole("heading",{name:item.title,exact:true}).isVisible());
    assert(await dialog.getByText(item.exampleLabel,{exact:true}).isVisible());
    assert(await dialog.getByRole("heading",{name:"Når kan du se arten?"}).isVisible());
    const sources=await dialog.locator("a[href]").evaluateAll(els=>els.map(e=>e.getAttribute("href")));
    assert.deepEqual(sources,item.sourceReferences);
    if(broken){await dialog.getByText("Illustrasjon utilgjengelig").waitFor();assert.equal(await dialog.locator("img").count(),0);}
    else{
     const img=dialog.locator(".ne-dialog-image");await img.scrollIntoViewIfNeeded();await img.evaluate(el=>el.decode());
     assert((await img.getAttribute("src")).endsWith(item.src));assert.equal(await img.evaluate(el=>getComputedStyle(el).objectFit),"contain");
     const b=await dialog.boundingBox();assert(b&&b.width<=width);
     await dialog.screenshot({path:path.join(artifacts,item.number+"-detail-"+width+".png")});
    }
    await page.locator("#natureClose").click();await dialog.waitFor({state:"hidden"});
   }
   await page.locator("#natureSearch").fill("Vespula-veps");
   const legacy=page.locator("#natureGrid").getByRole("button",{name:/^Vespula-veps,/i}).first();await legacy.waitFor();
   assert((await legacy.locator("img").getAttribute("src")).startsWith("data:image/svg+xml"));
   assert.equal(await page.evaluate(()=>localStorage.getItem("hg_nature_unlocks_v2")),initialUnlocks);
   console.log("Candidate browser "+width+"px "+(broken?"fallback":"normal")+": 4 cards/dialogs, sources, aliases and quiz storage checked");
  }finally{await context.close();}
 }
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
