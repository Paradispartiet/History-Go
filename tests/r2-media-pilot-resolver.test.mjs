import test from "node:test";
import assert from "node:assert/strict";
import { resolvePilotImage, resolvePngPilotImage, loadPilotImage, createPilotImageBinding } from "../js/core/r2-media-pilot.mjs";

const path = "bilder/merker/musikk-brodert-v1.webp";
const sha256 = "a".repeat(64);
const key = `media/v1/${sha256}/musikk-brodert-v1.webp`;
const origin = "https://pub-abe2a64010c3432ca0c0f4bb0e8fa547.r2.dev";
const row = { key, sha256, bytes: 123, content_type: "image/webp" };
const manifest = { version: 1, scope: "music-pilot", production_enabled: false,
  test_origin: origin, images: { [path]: row } };
const enabled = { enabled: true };
const local = { primary: path, fallback: null };
test("default and missing register remain local", () => {
  assert.deepEqual(resolvePilotImage(path, manifest), local);
  assert.deepEqual(resolvePilotImage(path, null, enabled), local);
});
test("explicit pilot resolves verified key and retains local path", () => {
  assert.deepEqual(resolvePilotImage(path, manifest, enabled),
    { primary: origin + "/" + key, fallback: path });
});
test("rejects unapproved origins, production flags and malformed keys", () => {
  for (const bad of [
    { ...manifest, test_origin: "https://example.com" },
    { ...manifest, production_enabled: true },
    { ...manifest, images: { [path]: { ...row, key: "../x" } } },
    { ...manifest, images: { [path]: { ...row, sha256: "no" } } },
    { ...manifest, images: { [path]: { ...row, bytes: 0 } } },
  ]) assert.deepEqual(resolvePilotImage(path, bad, enabled), local);
  const other = "bilder/merker/historie.PNG";
  assert.deepEqual(resolvePilotImage(other, manifest, enabled), { primary: other, fallback: null });
});
test("image error falls back once", () => {
  const img = new EventTarget();
  loadPilotImage(img, resolvePilotImage(path, manifest, enabled));
  assert.equal(img.src, origin + "/" + key);
  img.dispatchEvent(new Event("error"));
  assert.equal(img.src, path);
  img.dispatchEvent(new Event("error"));
  assert.equal(img.src, path);
});
test("successful load leaves remote source in place", () => {
  const img = new EventTarget();
  loadPilotImage(img, resolvePilotImage(path, manifest, enabled));
  img.dispatchEvent(new Event("load"));
  img.dispatchEvent(new Event("error"));
  assert.equal(img.src, origin + "/" + key);
});
test("timeout restores local image", async () => {
  const img = new EventTarget();
  loadPilotImage(img, resolvePilotImage(path, manifest, enabled), { timeoutMs: 1 });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(img.src, path);
});
test("cancellation prevents later fallback", () => {
  const img = new EventTarget();
  const cancel = loadPilotImage(img, resolvePilotImage(path, manifest, enabled));
  cancel();
  img.src = "new-image.webp";
  img.dispatchEvent(new Event("error"));
  assert.equal(img.src, "new-image.webp");
});

test("reused badge element cancels an old timeout before changing badge", async () => {
  const img = new EventTarget();
  const binding = createPilotImageBinding(img);
  binding.set(path, manifest, {enabled: true, timeoutMs: 1});
  binding.set("bilder/merker/historie.PNG", manifest, enabled);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(img.src, "bilder/merker/historie.PNG");
});
test("reused badge element keeps local source by default", () => {
  const img = new EventTarget();
  const binding = createPilotImageBinding(img);
  assert.deepEqual(binding.set(path, manifest), local);
  assert.equal(img.src, path);
});
test("disposing reused badge binding cancels pending fallback", async () => {
  const img = new EventTarget();
  const binding = createPilotImageBinding(img);
  binding.set(path, manifest, {enabled: true, timeoutMs: 1});
  binding.dispose();
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(img.src, origin + "/" + key);
});


// Synthetic manifest only: exercises the staged resolver without claiming that
// the four PNG files have been uploaded or approved.
const pngPaths = ["bilder/merker/historie.PNG", "bilder/merker/sport.PNG",
  "bilder/merker/politikk.PNG", "bilder/merker/Subkultur3.PNG"];
const pngRows = Object.fromEntries(pngPaths.map(p => {
  const k = `media/v1/${sha256}/${p.split("/").pop()}`;
  return [p, {key:k, sha256, bytes:123, content_type:"image/png", verified_url:origin+"/"+k}];
}));
const pngManifest = {version:1, scope:"png-parent-pilot", production_enabled:false,
  test_origin:origin, images:pngRows};

test("staged PNG resolver accepts only four exact parent paths with explicit opt-in", () => {
  for (const p of pngPaths) {
    const fallback = {primary:p, fallback:null};
    assert.deepEqual(resolvePngPilotImage(p,pngManifest),fallback);
    assert.deepEqual(resolvePilotImage(p,pngManifest,enabled),fallback);
    assert.deepEqual(resolvePngPilotImage(p,manifest,enabled),fallback);
    assert.deepEqual(resolvePngPilotImage(p,pngManifest,enabled),
      {primary:pngRows[p].verified_url,fallback:p});
  }
});

test("PNG pilot rejects invalid scope, origin, metadata and non-allowlisted paths", () => {
  const p=pngPaths[0], row=pngRows[p], local={primary:p,fallback:null};
  for (const bad of [null,{...pngManifest,version:2},{...pngManifest,scope:"music-pilot"},
    {...pngManifest,production_enabled:true},{...pngManifest,test_origin:"https://example.com"},
    {...pngManifest,images:{}},{...pngManifest,images:Object.create(pngRows)}]) {
    assert.deepEqual(resolvePngPilotImage(p,bad,enabled),local);
  }
  for(const changed of [{content_type:"image/webp"},{sha256:"bad"},{bytes:0},{bytes:1.5},
    {key:"../x"},{key:row.key.toLowerCase()},{verified_url:undefined},
    {verified_url:"https://example.com/"+row.key},{verified_url:row.verified_url+"?x=1"}]){
    assert.deepEqual(resolvePngPilotImage(p,{...pngManifest,images:{[p]:{...row,...changed}}},enabled),local);
  }
  for(const other of ["bilder/merker/other.PNG","bilder/merker/historie.png",
    "bilder/merker/../historie.PNG",path]){
    assert.deepEqual(resolvePngPilotImage(other,{...pngManifest,images:{[other]:row}},enabled),
      {primary:other,fallback:null});
  }
});

test("staged PNG uses the existing error and timeout local fallback", async () => {
  for (const p of pngPaths) {
    const img = new EventTarget();
    loadPilotImage(img,resolvePngPilotImage(p,pngManifest,enabled));
    assert.equal(img.src,pngRows[p].verified_url);
    img.dispatchEvent(new Event("error"));
    assert.equal(img.src,p);
  }
  const p=pngPaths[0], img=new EventTarget();
  loadPilotImage(img,resolvePngPilotImage(p,pngManifest,enabled),{timeoutMs:1});
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(img.src,p);
});
