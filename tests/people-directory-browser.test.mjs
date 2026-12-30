import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import fs from "node:fs";
const people = JSON.parse(fs.readFileSync("data/runtime/place-open/bjorvika.json","utf8")).people;
const art = "data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#b39873"/></svg>');
// Real popup renderer, canonical IDs/descriptions and CSS. The photo is a
// geometry fixture; no image ownership or portrait validity is inferred.
const html = people.map(p=>`<button class="pc-person" data-person="${p.id}">${p.id==="kjetil_traedal_thorsen"||p.image?`<img src="${p.id==="haakon_nyhuus"?"data:image/png;base64,broken":art}" class="pc-person-img" alt="">`:""}<div class="pc-person-meta"><div class="pc-person-name-row"><span class="pc-person-name">${p.name}</span><span class="pc-person-year">${p.year||""}</span></div><div class="pc-person-desc">${p.desc||""}</div></div></button>`).join("");
for(const [name,engine] of [["chromium",chromium],["webkit",webkit]].filter(([name])=>!process.env.HG_PEOPLE_CHROMIUM_ONLY||name==="chromium")){
 const browser=await engine.launch({headless:true,...(name==="chromium"&&process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN,args:["--no-sandbox"]}:{})});
 try{
  for(const [width,height] of [[320,700],[390,844],[820,1180],[1440,960]]){
   const page=await browser.newPage({viewport:{width,height},hasTouch:width<=820,isMobile:width<=820});
   await page.setContent('<!doctype html><html lang="nb"><meta name="viewport" content="width=device-width, initial-scale=1"><body class="hg-app" style="margin:0;font-family:system-ui,sans-serif;background:#777"></body></html>');
   await page.addStyleTag({path:"css/popups.css"});
   await page.addScriptTag({path:"js/ui/popup-utils.js"});
   await page.evaluate(({people,html})=>{
    window.PEOPLE=people; window.showPersonPopup=p=>window.clicked=p.id;
    window.showPlaceCardRoundPopup({title:"People",subtitle:"Bjørvika",kind:"people",html});
   },{people,html});
   const modal=page.locator(".pc-round-popup-people");
   await modal.waitFor({state:"visible"});
   await page.waitForTimeout(300);
   assert.equal(await modal.locator("button[data-person]").count(),people.length);
   const broken=modal.locator('[data-person="haakon_nyhuus"]');
   await broken.locator('.pc-person-img').waitFor({state:"hidden"});
   assert.ok(await broken.evaluate(n=>n.classList.contains("is-portrait-unavailable")&&n.querySelector(".pc-person-meta").getBoundingClientRect().width>=n.getBoundingClientRect().width-6));
   const geo=await modal.evaluate(el=>{
    const r=n=>n.getBoundingClientRect();
    const no=el.querySelector('[data-person="ellen_de_vibe"]');
    const yes=el.querySelector('[data-person="kjetil_traedal_thorsen"]');
    const parent=el.closest(".hg-popup-inner");
    return {no:{row:r(no).width,meta:r(no.querySelector(".pc-person-meta")).width,height:r(no).height,desc:r(no.querySelector(".pc-person-desc")).width},yes:{row:r(yes).width,meta:r(yes.querySelector(".pc-person-meta")).width}, modal:r(parent).width,viewport:innerWidth,background:getComputedStyle(parent).backgroundColor,overflow:el.querySelector(".pc-round-popup-body").scrollWidth-el.querySelector(".pc-round-popup-body").clientWidth};
   });
   assert.ok(geo.no.meta>=geo.no.row-6,JSON.stringify(geo));
   assert.ok(geo.no.desc>=geo.no.row-6,JSON.stringify(geo));
   assert.ok(geo.yes.meta>=geo.yes.row-90,JSON.stringify(geo));
   assert.ok(geo.modal<=geo.viewport&&geo.overflow<=1,JSON.stringify(geo));
   assert.equal(geo.background,"rgb(0, 0, 0)");
   if(width<=390) assert.ok(geo.no.height<220,JSON.stringify(geo));
   if(process.env.HG_PEOPLE_SCREENSHOTS==="1") await page.screenshot({path:`people-directory-${name}-${width}.png`});
   const person=modal.locator('[data-person="ellen_de_vibe"]');
   if(width<=820) await person.tap();else await person.click();
   assert.equal(await page.evaluate(()=>window.clicked),"ellen_de_vibe");
   assert.equal(await modal.count(),0);
   console.log("PEOPLE_DIRECTORY_PASS",name,width,geo.no.meta,geo.no.height,geo.yes.meta);
   await page.close();
  }
 }finally{await browser.close();}
}
