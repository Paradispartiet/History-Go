// Real PNG bytes, intercepted requests only. No external network or R2 writes.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { chromium, webkit } from "playwright";

const root = new URL("../", import.meta.url);
const read = p => readFile(new URL(p, root));
const origin = "https://pub-abe2a64010c3432ca0c0f4bb0e8fa547.r2.dev";
const local = "http://localhost:8765";
const history = JSON.parse(await read("docs/R2_HISTORY_ARTWORK_EVIDENCE_20261212.json"));
const parents = JSON.parse(await read("docs/R2_REMAINING_PARENT_ARTWORK_EVIDENCE_20261212.json"));
const rows = [...history.files, ...parents.files].filter(row => row.content_type === "image/png");
assert.deepEqual(new Set(rows.map(row => row.path)), new Set([
  "bilder/merker/historie.PNG", "bilder/merker/sport.PNG",
  "bilder/merker/politikk.PNG", "bilder/merker/Subkultur3.PNG"
]));
assert.equal(rows.length, 4);
const images = {}, bodies = new Map();
for (const row of rows) {
  const body = await read(row.path);
  assert.equal(body.length, row.bytes);
  assert.equal(createHash("sha256").update(body).digest("hex"), row.sha256);
  assert.equal(body.subarray(0,8).toString("hex"), "89504e470d0a1a0a");
  const key = `media/v1/${row.sha256}/${row.path.split("/").pop()}`;
  images[row.path] = {key, sha256:row.sha256, bytes:row.bytes, content_type:"image/png", verified_url:origin+"/"+key};
  bodies.set(local+"/"+row.path, body);
  bodies.set(origin+"/"+key, body);
}
const manifest = {version:1, scope:"png-parent-pilot", production_enabled:false,
  test_origin:origin, images};
const moduleBytes = await read("js/core/r2-media-pilot.mjs");
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr))}img{width:100%;height:auto}</style><main></main>
<script type="module">
import {resolvePngPilotImage,loadPilotImage} from "/js/core/r2-media-pilot.mjs";
const manifest=${JSON.stringify(manifest)};
window.render = (enabled, timeoutMs=8000) => {
  document.querySelector("main").replaceChildren();
  for(const path of Object.keys(manifest.images)){
    const img=document.createElement("img");img.alt=path;
    document.querySelector("main").append(img);
    loadPilotImage(img,resolvePngPilotImage(path,manifest,{enabled}),{timeoutMs});
  }
};
window.ready=true;
</script>`;
const isWebKit = process.argv.includes("--webkit");
const browser = await (isWebKit ? webkit : chromium).launch({headless:true});
try {
  for(const viewport of [{width:768,height:1024},{width:1024,height:768}]){
    for(const scenario of ["default","remote","error","timeout","both-fail"]){
      const page = await browser.newPage({viewport, ...(isWebKit ? {isMobile:true,hasTouch:true,deviceScaleFactor:2} : {})});
      const requests = [], errors = [];
      page.on("pageerror",e=>errors.push(e.message));
      try {
        await page.route("**/*",async route=>{
          const url=route.request().url();
          if(url===local+"/") return route.fulfill({body:html,contentType:"text/html"});
          if(url===local+"/js/core/r2-media-pilot.mjs") return route.fulfill({body:moduleBytes,contentType:"application/javascript"});
          if(!bodies.has(url)) return route.abort();
          requests.push(url);
          if(url.startsWith(origin+"/")){
            if(scenario==="timeout"){
              await new Promise(resolve=>setTimeout(resolve,1500));
              try { await route.abort(); } catch {} // canceled after switching to local
              return;
            }
            if(scenario==="error"||scenario==="both-fail") return route.abort();
          } else if(scenario==="both-fail") return route.abort();
          return route.fulfill({body:bodies.get(url),contentType:"image/png",headers:{"Cache-Control":"no-store"}});
        });
        await page.goto(local+"/");
        await page.waitForFunction(()=>window.ready===true);
        await page.evaluate(({scenario})=>window.render(scenario!=="default",scenario==="timeout"?250:8000),{scenario});
        const remoteExpected=scenario==="remote";
        const failed=scenario==="both-fail";
        await page.waitForFunction(({remoteExpected,failed,origin,local})=>{
          const imgs=[...document.querySelectorAll("img")];
          return imgs.length===4 && imgs.every(img=>img.complete &&
            (failed ? img.naturalWidth===0 : img.naturalWidth>0 && img.naturalHeight>0) &&
            img.src.startsWith((remoteExpected?origin:local)+"/"));
        },{remoteExpected,failed,origin,local});
        assert.equal(requests.filter(url=>url.startsWith(origin+"/")).length, scenario==="default"?0:4);
        assert.equal(requests.filter(url=>url.startsWith(local+"/")).length, remoteExpected?0:4);
        assert.deepEqual(errors,[]);
        const widths=await page.locator("img").evaluateAll(nodes=>nodes.map(n=>n.naturalWidth));
        if(!failed) assert.ok(widths.every(n=>n>0));
        console.log(`${isWebKit?"WebKit":"Chromium"} PNG ${viewport.width}x${viewport.height} ${scenario}: PASS`);
      } finally { await page.close(); }
    }
  }
} finally { await browser.close(); }
