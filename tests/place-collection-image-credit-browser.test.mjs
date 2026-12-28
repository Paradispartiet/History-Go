import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, webkit } from "playwright";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const engine=process.env.HG_BROWSER_ENGINE==="webkit"?webkit:chromium;
const browser=await engine.launch(process.env.HG_BROWSER_EXECUTABLE?{headless:true,executablePath:process.env.HG_BROWSER_EXECUTABLE,args:engine===chromium?["--no-sandbox"]:[]}:{headless:true});
const icons=["People","Badges","Brands","Nature","Works","Details","Spots","CivicationStore","ForNa","Fortellinger","Leksikon","Play","Training","Tasks"];
const cases=[
  ["trefoldighetskirken","objects","trefoldighetskirken_dapsengel"],
  ["hausmannsbrua","structures","hausmannsbrua_1892"],
  ["borsen_oslo","historical_events","borsen_oslo_2019"],
  ["trefoldighetskirken","productions","trefoldighetskirken_fredsbonn"]
];
const samples=[];
function find(o,id){
  if(!o||typeof o!=="object")return null;
  if(o.id===id&&o.imageMeta&&o.image)return o;
  for(const v of Object.values(o)){const h=find(v,id);if(h)return h}
  return null;
}
for(const [placeId,kind,id] of cases){
  const runtime=JSON.parse(fs.readFileSync(path.join(root,"data/runtime/place-open",placeId+".json"),"utf8"));
  let item=find(runtime,id);
  // These canonical IDs can include the object-type prefix. Resolve the
  // historically documented current image path, never synthetic metadata.
  if(!item){
    const suffix=({objects:"trefoldighetskirken_dapsengel.webp",structures:"hausmannsbrua_1892.webp",historical_events:"borsen_oslo_2019.webp",productions:"trefoldighetskirken_fredsbonn.webp"})[kind];
    function byImage(o){if(!o||typeof o!=="object")return null;if(o.imageMeta&&typeof o.image==="string"&&o.image.endsWith(suffix))return o;for(const v of Object.values(o)){const h=byImage(v);if(h)return h}return null}
    item=byImage(runtime);
  }
  assert(item,placeId+"/"+kind);
  samples.push({runtime,kind,item});
}
const mime={".webp":"image/webp",".jpg":"image/jpeg",".jpeg":"image/jpeg",".png":"image/png",".svg":"image/svg+xml"};
const viewports=[{width:390,height:844},{width:768,height:1024},{width:1440,height:900}];
let count=0;
try {
  for(const viewport of viewports) for(const {runtime,kind,item} of samples){
    const page=await browser.newPage({viewport,locale:"nb-NO"});
    const errors=[];
    page.on("pageerror",e=>errors.push(String(e)));
    await page.route("http://history-go.test/**",async route=>{
      try {
        const p=path.resolve(root,"."+decodeURIComponent(new URL(route.request().url()).pathname));
        if(p.startsWith(root+path.sep)&&fs.existsSync(p)&&fs.statSync(p).isFile())return route.fulfill({path:p,contentType:mime[path.extname(p)]||"application/octet-stream"});
      }catch{}
      return route.fulfill({status:404,body:"Missing fixture file"});
    });
    await page.setContent(`<!doctype html><html><head><base href="http://history-go.test/"></head><body><div id="placeCard" data-current-place-id="${runtime.place.id}"><div class="pc-body"><div class="pc-title-row"><h2 id="pcTitle"></h2></div><div class="pc-icons-quad">${icons.map(x=>`<div id="pc${x}Icon" class="pc-round" hidden></div>`).join("")}</div><div id="pcPeopleList"></div><div id="pcBadgesList"></div><div id="pcBrandsList"></div><div id="pcWorksList"></div><div id="pcCivicationStoreList"></div></div></div><button id="pcQuiz" hidden>Ta quiz</button></body></html>`);
    for(const file of ["css/theme.css","css/base.css","css/layout.css","css/components.css","css/overlay.css","css/placeCard.css","css/popups.css","css/popup-polish.css","css/place-rounds-fill-layout.css"])await page.addStyleTag({path:path.join(root,file)});
    await page.evaluate(data=>{window.PLACES=[data.place];window.PEOPLE=data.people||[];window.BRANDS=data.brands||[];},runtime);
    await page.addScriptTag({path:path.join(root,"js/ui/popup-utils.js")});
    await page.addScriptTag({path:path.join(root,"js/ui/place-rounds-visual-collections.js")});
    await page.evaluate(async()=>window.HGPlaceCardCollections.apply(window.PLACES[0]));
    await page.locator(kind==="objects"?"#pcObjectsIcon":"#pcCategoryCollectionIcon").click();
    const popup=page.locator(".hg-popup.placecard-round-popup");
    await popup.waitFor({state:"visible"});
    const row=popup.locator('[data-visual-round-item="'+item.id+'"]');
    await row.waitFor({state:"attached"});
    const member=kind==="objects"?row:row.locator("..");
    const meta=item.imageMeta;
    const state=await member.evaluate((el,m)=>{
      const links=Array.from(el.querySelectorAll("a"));
      const source=links.find(a=>a.getAttribute("href")===m.sourcePage);
      const license=links.find(a=>a.getAttribute("href")===m.licenseUrl);
      const image=el.querySelector("img");
      const text=el.textContent;
      return {credit:text.includes(m.credit.replace(/^(?:foto|illustrasjon):\s*/i,"")),creator:text.includes(m.creator),transform:text.includes(m.transformation)||(/without crop|without cropping/i.test(m.transformation)&&text.includes("Tilpasset WebP uten beskjæring")),source:!!source,license:!!license,linksOutsideButtons:!!source&&!!license&&!source.closest("button")&&!license.closest("button"),scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,image:!!image};
    },meta);
    for(const field of ["credit","creator","transform","source","license","linksOutsideButtons","image"])assert.equal(state[field],true,`${viewport.width} ${kind} ${field}`);
    assert.ok(state.scrollWidth<=state.clientWidth+2,`${viewport.width} ${kind} horizontal overflow`);
    await row.locator("img").evaluate(img=>img.decode());
    assert.equal(errors.length,0,JSON.stringify(errors));
    if(process.env.HG_CREDIT_SCREENSHOTS){
      fs.mkdirSync(process.env.HG_CREDIT_SCREENSHOTS,{recursive:true});
      await member.scrollIntoViewIfNeeded();
      await member.screenshot({path:path.join(process.env.HG_CREDIT_SCREENSHOTS,`${engine.name()}-${viewport.width}-${kind}.png`)});
    }
    console.log(`${engine.name()} ${viewport.width}px ${kind} exact attribution and popup layout PASS`);
    count++;
    await popup.locator("[data-close-popup]").click();
    await popup.waitFor({state:"detached"});
    await page.close();
  }
}finally{await browser.close()}
assert.equal(count,12);
