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
const cases=["nationaltheatret","stortinget","akershus_festning","torggata","youngstorget"];
const devices=[["phone",390,844],["tablet",820,1180]];
const deviceArg=process.argv.find(arg=>arg.startsWith("--device="))?.slice(9);
assert.ok(!deviceArg||devices.some(([id])=>id===deviceArg),"unknown device");
const datasets=cases.map(id=>{
  const payload=JSON.parse(fs.readFileSync("data/runtime/place-open/"+id+".json","utf8"));
  const configured=payload.place.people_groups;
  assert.equal(payload.place.id,id);
  assert.ok(configured.length>=3,id+" requires curated groups");
  // Independent expected memberships: all curated groups must remain visible.
  // Reviewed releases are place-scoped; unrelated holds still apply.
  const released = new Set(({
    torggata: ["thoger_binneballe","ludvig_christian_jensen","adelsten_jensen","peter_marinius_jensen","karl_a_jensen","thorvald_jensen","nanna_broch","wulff_becker","martin_heinz_zilsel","alexander_claes","therese_hurwitz","jenny_hurwitz","fredrik_hurwitz","moritz_glott","don_martin","tommy_tee","christopher_nielsen","kjetil_rolness"],
    youngstorget: ["marcus_thrane","martin_tranmael","haakon_lie","reiulf_steen","einar_gerhardsen","trygve_bratteli","betzy_kjelsberg","fernanda_nissen","sverre_iversen","don_martin","tommy_tee","christopher_nielsen","kjetil_rolness"]
  })[id] || []);
  const heldIds=payload.people.filter(person=>Array.isArray(person.roundHoldbacks)&&person.roundHoldbacks.includes(id)&&!released.has(person.id)).map(person=>person.id);
  const held=new Set(heldIds);
  const eligible=payload.people.filter(person=>!held.has(person.id)).map(person=>person.id);
  const groups=configured.map(group=>({...group,person_ids:group.person_ids.filter(personId=>!held.has(personId))})).filter(group=>group.person_ids.length);
  const suppressed=configured.filter(group=>group.person_ids.every(personId=>held.has(personId))).map(group=>group.title);
  assert.equal(groups.length,configured.length,id+" every configured historical group has visible members");
  const selected=groups.find(g=>g.section==="history"&&g.person_ids.length>1)||groups.find(g=>g.person_ids.length>1)||groups[0];
  const person=payload.people.find(p=>p.id===selected.person_ids[0]);
  assert.ok(person?.name,id+" target has a canonical profile");
  return {id,groups,person,selected,heldIds,eligible,suppressed};
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
let browser;
const failures=[];
let passed=0;
try {
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
  for(const [device,width,height] of devices.filter(([name])=>!deviceArg||name===deviceArg)) {
    for(const {id,groups,person,selected,heldIds,eligible,suppressed} of datasets) {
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
        const snapshotHandle=await page.waitForFunction(expected=>{
          const shell=document.querySelector('#placeCard [data-hg-place-sheet-shell="1"]');
          if(!shell||shell.dataset.placeId!==expected.id)return false;
          // Resolve all DOM rows and their owning sections in the same browser
          // task. Separate locator handles can be detached by a legitimate
          // same-place hydration between selection and evaluateAll.
          const anchors=["about","history","stories","before-after","language","learning"].filter(section=>
            section==="about"?shell.querySelector(".pc-sheet-explore-grid"):shell.querySelector('[data-hg-place-sheet-section="'+section+'"]'));
          const actual=[...shell.querySelectorAll(".pc-people-context-group")].map(row=>({
            title:row.querySelector(".pc-people-context-title")?.firstChild?.textContent,
            section:row.closest("[data-pc-people-context-section]")?.dataset.pcPeopleContextSection,
            ids:[...row.querySelectorAll("[data-pc-people-context-person]")].map(n=>n.dataset.pcPeopleContextPerson)
          }));
          const visibleIds=new Set(actual.flatMap(row=>row.ids));
          if(!expected.eligible.every(id=>visibleIds.has(id)))return false;
          if(!expected.groups.every(group=>actual.some(row=>{
            const section=[group.section,"about","history","stories","before-after","language","learning"].find(s=>anchors.includes(s));
            return row.title===group.title && row.section===section &&
              JSON.stringify(row.ids)===JSON.stringify(group.person_ids);
          })))return false;
          const canonical=[...new Set([...document.querySelectorAll("#pcPeopleList button[data-person]")].map(n=>n.dataset.person))];
          return {actual,anchors,canonical};
        },{id,groups,eligible},{timeout:90000});
        const {actual,anchors,canonical}=await snapshotHandle.jsonValue();
        await snapshotHandle.dispose();
        const shell=page.locator('#placeCard [data-hg-place-sheet-shell="1"]');
        const allIds=actual.flatMap(g=>g.ids);
        assert.equal(new Set(allIds).size,allIds.length,label+" no duplicate person across contextual groups");
        assert.ok(heldIds.every(id=>!allIds.includes(id)),label+" editorially held profiles must stay out of contextual rounds");
        assert.ok(suppressed.every(title=>!actual.some(group=>group.title===title)),label+" groups with no eligible profiles must not render");
        assert.ok(eligible.every(id=>allIds.includes(id)),label+" every eligible payload profile appears");
        for(const group of groups) {
          const row=actual.find(x=>x.title===group.title);
          assert.deepEqual(row.ids,group.person_ids,label+" "+group.title+" member order");
          const expectedSection=[group.section,"about","history","stories","before-after","language","learning"].find(s=>anchors.includes(s));
          assert.equal(row.section,expectedSection,label+" "+group.title+" section placement");
        }
        assert.ok(heldIds.every(id=>!canonical.includes(id)),label+" canonical People owner preserves editorial holdbacks");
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
        passed++;
        console.log(label+": "+groups.length+" eligible curated groups, "+allIds.length+" linked profiles, "+heldIds.length+" editorial holdbacks preserved, exact memberships, section placement, touch and canonical PersonCard PASS");
      } catch(error) {
        await page.screenshot({path:artifactDir+"/"+label+"-failure.png"}).catch(()=>{});
        const snapshot=await page.evaluate(()=>({
          currentPlace:document.querySelector("#placeCard")?.dataset.currentPlaceId,
          shell:document.querySelector('#placeCard [data-hg-place-sheet-shell="1"]')?.dataset.placeId,
          canonical:[...document.querySelectorAll("#pcPeopleList button[data-person]")].map(n=>n.dataset.person),
          groups:[...document.querySelectorAll("#placeCard .pc-people-context-group")].map(row=>({title:row.querySelector(".pc-people-context-title")?.firstChild?.textContent,section:row.closest("[data-pc-people-context-section]")?.dataset.pcPeopleContextSection,ids:[...row.querySelectorAll("[data-pc-people-context-person]")].map(n=>n.dataset.pcPeopleContextPerson)}))
        })).catch(()=>null);
        const diagnostic={label,error:String(error),expected:{groups,heldIds,eligible,suppressed},snapshot,pageErrors:errors};
        fs.writeFileSync(artifactDir+"/"+label+"-diagnostic.json",JSON.stringify(diagnostic,null,2)+"\n");
        console.error(label+" failed:",JSON.stringify(diagnostic));
        failures.push(new Error(label+": "+String(error)));
      } finally { await context.close(); }
    }
  }
} finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
console.log("Curated People real PlaceCards: "+passed+" passed, "+failures.length+" failed");
if(failures.length)throw new AggregateError(failures,"Curated People acceptance failed");
