import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Run the actual visibility, sizing and collision functions together for the
// source and both shipped builds. Only the map projection and registry lookup
// are fixtures. The independent badge/standard images are deliberately present.
function cases(source) {
  const start = source.indexOf("function mapLogoVisible(");
  const end = source.indexOf("function mapLogoSrc(", start);
  assert.ok(start >= 0 && end > start);
  const approved = new Set(["a", "b", "area"]);
  const ctx = {
    MAP: { project: ([x,y]) => ({ x,y }) },
    favoriteViewOnly: false,
    PLACE_MAP_LOGO_MIN_ZOOM: 11.5,
    PLACE_DETAIL_BADGE_MIN_ZOOM: 15.8,
    PLACE_MAP_LOD_DETAIL: "detail",
    isBadgeMarkerMode: () => false,
    mapBadgeDiameter: () => 12,
    interpolatePlaceAreaMarkerSide: () => 20,
    nativeDetailDotDiameter: () => 8,
    useNativeTouchDetailMarkers: () => true,
    getPlaceMarkerStrokeWidth: () => 1.45,
    mapLogoSrc: (id,zoom) => approved.has(id) && zoom >= 11.5 ? "approved" : "",
    mapStandardSrc: id => id === "standard" ? "standard" : "",
  };
  const choose = runInNewContext(source.slice(start,end) + "\nselectMapLogoEntries", ctx);
  const point = (id,x,y=0,lod="detail",trust="verified") => ({
    properties: { id,mapLod:lod,coordinateTrust:trust,visited:0 },
    geometry: { coordinates:[x,y] },
  });
  const entry = (id,{loaded=true,hasLogo=true,hidden=false}={}) => ({
    element: { dataset:{placeId:id},style:{opacity:hidden ? "0" : "1"} },
    logoImage: hasLogo ? {dataset:{placeMapLogo:"1"},complete:loaded,naturalWidth:loaded ? 100 : 0} : null,
    badgeImage: {dataset:{placeMapLogo:"1"},complete:true,naturalWidth:80},
    standardImage: {complete:true,naturalWidth:64},
  });
  const a=entry("a"),b=entry("b"),area=entry("area"),single=[point("a",0)];
  const ids = plan => [...plan.keys()].map(e=>e.element.dataset.placeId).sort();
  const expect = (entries,points,zoom,wanted) => assert.deepEqual(ids(choose(entries,points,zoom)),wanted);
  expect([a],single,11.49,[]);
  expect([a],single,11.5,["a"]);
  assert.equal(choose([a],single,11.5).get(a),24);
  assert.equal(choose([a],single,15.8).get(a),60);
  assert.ok(choose([a],single,17).get(a)>60);
  expect([a],single,22,["a"]);
  assert.equal(choose([a],single,22).get(a),220);

  // A loaded badge is not a substitute for the approved artwork image.
  expect([entry("a",{hasLogo:false})],single,17,[]);
  expect([entry("a",{loaded:false})],single,17,[]);
  expect([entry("a",{hidden:true})],single,17,[]);
  expect([entry("plain")],[point("plain",0)],17,[]);
  expect([a],[point("a",0,0,"detail","invalid")],17,[]);

  // Neighboring dots, areas and standard symbols retain their footprint;
  // colliding pictures reserve a readable minimum before expansion.
  const together=[point("a",0),point("b",40)];
  expect([a,b],together,17,["a"]);
  expect([b,a],[...together].reverse(),17,["a"]);
  expect([a,b],[point("a",0),point("b",200)],17,["a","b"]);
  expect([a],[point("a",0),point("plain",10)],17,[]);
  expect([a],[point("a",0),point("plain-area",20,0,"area")],17,[]);
  expect([a],[point("a",0),point("standard",20)],17,[]);
  expect([a,area],[point("a",0),point("area",40,0,"area")],17,["area"]);
  expect([a],[point("a",0),point("plain",0,0,"detail","invalid")],17,["a"]);

  // Badge mode and approved art coexist; favorite-only mode suppresses art.
  ctx.isBadgeMarkerMode = () => true;
  expect([a],single,17,["a"]);
  ctx.favoriteViewOnly = true;
  expect([a],single,17,[]);
  ctx.favoriteViewOnly = false;
  ctx.isBadgeMarkerMode = () => false;
  ctx.useNativeTouchDetailMarkers = () => false;
  expect([a],single,17,["a"]);
  ctx.MAP = {};
  expect([a],single,17,[]);
}
for(const path of ["js/map.ts","js/map.js","dist/web/map.js"]) {
  test(path+" approved native artwork visibility and collision selection",()=>cases(readFileSync(new URL("../"+path,import.meta.url),"utf8")));
}

// Lisbon's public artwork is source-reviewed and credited; the approved
// pointer must resolve to the exact reviewed derivative's attribution.
test("every approved Lisboa illustration resolves its own registered credit", async () => {
  const registry = JSON.parse(readFileSync(new URL("../data/places/map-logos.json", import.meta.url), "utf8"));
  const resolverSource = readFileSync(new URL("../js/ui/place-map-logos.js", import.meta.url), "utf8");
  const window = {};
  runInNewContext(resolverSource, {
    window, URL, document: {getElementById: () => null},
    fetch: async () => ({ok: true, json: async () => registry})
  });
  const api = window.HGPlaceMapLogos;
  await api.load();
  const lisboa = registry.approved.filter(entry => entry.placeId?.startsWith("lisbon_"));
  assert.ok(lisboa.length >= 128);
  for (const entry of lisboa) {
    const credit = api.getCredit(entry.placeId);
    assert.equal(api.get(entry.placeId)?.src, entry.src, entry.placeId);
    assert.ok(credit, "missing credit for " + entry.placeId);
    assert.equal(credit.src, entry.src, entry.placeId);
    const variant = [...(registry.intakeVariants ?? []), ...(registry.candidates ?? [])].find(
      v => v.placeId === entry.placeId && v.src === entry.src
    );
    assert.equal(credit.creator, variant.creator.trim(), entry.placeId);
    assert.equal(credit.license, variant.license, entry.placeId);
    assert.equal(credit.licenseUrl, variant.licenseUrl ?? null, entry.placeId);
  }
});

test("the four repaired Lisboa assets have exact reviewed gold variants", async () => {
  const { createMapIconTierPolicy } = await import("../js/ui/place-map-icon-tiers.mjs");
  const tiers = JSON.parse(readFileSync(new URL("../data/places/map-icon-tiers.json", import.meta.url), "utf8"));
  const registry = JSON.parse(readFileSync(new URL("../data/places/map-logos.json", import.meta.url), "utf8"));
  const policy = createMapIconTierPolicy(tiers);
  for (const id of ["lisbon_casa_dos_bicos", "lisbon_elevador_de_santa_justa", "lisbon_padrao_dos_descobrimentos", "lisbon_torre_de_belem"]) {
    const entry = registry.approved.find(v => v.placeId === id);
    assert.ok(entry);
    assert.equal(policy.classify(id, entry.src)?.tier, "gold", id);
    const exact = tiers.variants.filter(v => v.placeId === id && v.src === entry.src);
    const reviewed = registry.intakeVariants.find(v => v.placeId === id && v.src === entry.src);
    assert.equal(exact.length, 1, id);
    assert.equal(exact[0].gitBlob, reviewed.gitBlob, id);
    assert.equal(exact[0].sha256, reviewed.sha256, id);
  }
});
