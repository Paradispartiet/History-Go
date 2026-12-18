#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const root=process.cwd();
const artifactDir="artifacts/placecard-curated-people";
fs.mkdirSync(artifactDir,{recursive:true});
const mime={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".woff2":"font/woff2"};
const server=http.createServer((req,res)=>{
  let file;
  try {const url=decodeURIComponent(new URL(req.url,"http://localhost").pathname); file=path.resolve(root,"."+(url==="/"?"/index.html":url));}
  catch {res.writeHead(400);res.end();return;}
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end("not found");return;}
  res.writeHead(200,{"content-type":mime[path.extname(file).toLowerCase()]||"application/octet-stream"});
  fs.createReadStream(file).pipe(res);
});
const cases=["nationaltheatret","stortinget","akershus_festning","torggata"];
const datasets=cases.map(id=>{
  const payload=JSON.parse(fs.readFileSync("data/runtime/place-open/"+id+".json","utf8"));
  const groups=payload.place.people_groups;
  assert.equal(payload.place.id,id);
  assert.ok(groups.length>=3,id+" requires curated groups");
  const selected=groups.find(g=>g.section==="history"&&g.person_ids.length>1);
  const person=payload.people.find(p=>p.id===selected.person_ids[0]);
  assert.ok(person?.name,id+" target has a canonical profile");
  return {id,groups,person,selected};
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
let browser;
try {
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const [device,width,height] of [["phone",390,844],["tablet",820,1180]]) {
    for(const {id,groups,person,selected} of datasets) {
      const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,locale:"nb-NO"});
      await context.addInitScript(()=>{localStorage.setItem("hg_onboarding_shown_v1","1");localStorage.setItem("HG_TEST_MODE","1");});
      const page=await context.newPage(),errors=[];
      page.on("pageerror",e=>errors.push(String(e)));
      const label=device+"-"+id;
      try {
        await page.goto(base+"/index.html?hgTest=1#/place/"+id,{waitUntil:"domcontentloaded",timeout:90000});
        await page.waitForFunction(placeId=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&document.querySelector("#placeCard")?.dataset.currentPlaceId===placeId,id,{timeout:90000});
        // Wait for the actual app's asynchronously hydrated canonical list and
        // contextual gallery, not a mock fixture or hardcoded artificial people.
        await page.waitForFunction(expected=>{
          const shell=document.querySelector('#placeCard [data-hg-place-sheet-shell="1"]');
          if(!shell||shell.dataset.placeId!==expected.id)return false;
          const rows=[...shell.querySelectorAll(".pc-people-context-group")];
          return expected.groups.every(group=>rows.some(row=>{
            const title=row.querySelector(".pc-people-context-title")?.firstChild?.textContent;
            const members=[...row.querySelectorAll("[data-pc-people-context-person]")].map(n=>n.dataset.pcPeopleContextPerson);
            return title===group.title&&JSON.stringify(members)===JSON.stringify(group.person_ids);
          }));
        },{id,groups},{timeout:90000});
        const shell=page.locator('#placeCard [data-hg-place-sheet-shell="1"]');
        const actual=await shell.locator(".pc-people-context-group").evaluateAll(rows=>rows.map(row=>({
          title:row.querySelector(".pc-people-context-title")?.firstChild?.textContent,
          section:row.closest("[data-pc-people-context-section]")?.dataset.pcPeopleContextSection,
          ids:[...row.querySelectorAll("[data-pc-people-context-person]")].map(n=>n.dataset.pcPeopleContextPerson)
        })));
        const allIds=actual.flatMap(g=>g.ids);
        assert.equal(new Set(allIds).size,allIds.length,label+" no duplicate person across contextual groups");
        const anchors=await shell.evaluate(el=>["about","history","stories","before-after","language","learning"].filter(section=>section==="about"?el.querySelector(".pc-sheet-explore-grid"):el.querySelector('[data-hg-place-sheet-section="'+section+'"]')));
        for(const group of groups) {
          const row=actual.find(x=>x.title===group.title);
          assert.deepEqual(row.ids,group.person_ids,label+" "+group.title+" member order");
          const expectedSection=[group.section,"about","history","stories","before-after","language","learning"].find(s=>anchors.includes(s));
          assert.equal(row.section,expectedSection,label+" "+group.title+" section placement");
        }
        const canonical=await page.locator("#pcPeopleList button[data-person]").evaluateAll(rows=>[...new Set(rows.map(n=>n.dataset.person))]);
        assert.deepEqual([...new Set(allIds)].sort(),canonical.sort(),label+" all canonical people remain represented");
        const group=shell.locator(".pc-people-context-group").filter({has:page.locator("summary .pc-people-context-title").filter({hasText:selected.title})});
        assert.equal(await group.count(),1,label+" one selected historical round");
        await group.locator("summary").tap({timeout:30000});
        await page.waitForFunction(id=>document.querySelector('[data-pc-people-context-person="'+id+'"]')?.closest("details")?.open===true,person.id,{timeout:15000});
        const member=group.locator('[data-pc-people-context-person="'+person.id+'"]');
        const geometry=await member.locator(".pc-people-context-portrait").boundingBox();
        assert.ok(geometry&&geometry.width>=44&&Math.abs(geometry.width-geometry.height)<=1,label+" circular touch target");
        await page.screenshot({path:artifactDir+"/"+label+"-group.png"});
        await member.tap({timeout:30000});
        const popup=page.locator(".hg-popup.person-popup.person-popup-v2.visible");
        await popup.waitFor({state:"visible",timeout:30000});
        await page.waitForFunction(name=>document.querySelector(".hg-popup.person-popup.person-popup-v2.visible .hg-modal-title")?.textContent?.trim()===name,person.name,{timeout:30000});
        assert.equal(await page.locator("#placeCard").getAttribute("data-current-place-id"),id,label+" keeps current PlaceCard");
        await page.screenshot({path:artifactDir+"/"+label+"-person.png"});
        assert.deepEqual(errors,[],label+" no page errors");
        console.log(label+": "+groups.length+" curated groups, "+allIds.length+" linked profiles, exact memberships, section placement, touch and canonical PersonCard PASS");
      } catch(error) {
        await page.screenshot({path:artifactDir+"/"+label+"-failure.png"}).catch(()=>{});
        console.error(label+" failed:",String(error));
        throw error;
      } finally { await context.close(); }
    }
  }
} finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
