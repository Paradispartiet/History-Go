import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import vm from "node:vm";
import "./place-map-icon-tiers.test.mjs";
import "./place-map-logo-placement.test.mjs";
const code = fs.readFileSync("js/ui/place-map-logos.js","utf8");
const registry = JSON.parse(fs.readFileSync("data/places/map-logos.json","utf8"));
const index = fs.readFileSync("index.html","utf8");
const css = fs.readFileSync("css/place-map-logos.css","utf8");

function resolver(data, ok = true) {
  let requests = 0;
  const window = {};
  vm.runInNewContext(code, {
    window, document:{getElementById:()=>null},
    fetch: async () => { requests++; return {ok, json:async()=>data}; }
  });
  return {api:window.HGPlaceMapLogos, requests:()=>requests};
}
test("shared resolver only exposes unique approved entries and safe asset paths", async () => {
  const {api,requests} = resolver({version:1,approved:[
    {placeId:"a",src:"bilder/kart/steder/a.webp"},
    {placeId:"b",src:"bilder/kart/steder/b.webp"},
    {placeId:"b",src:"bilder/kart/steder/b2.webp"},
    {placeId:"c",src:"https://example.com/c.webp"},
    {placeId:"d",src:"bilder/kart/steder/../d.webp"}
  ],candidates:[{placeId:"e",src:"bilder/kart/steder/e.webp"}]});
  assert.equal(api.get("a"),null);
  await Promise.all([api.load(),api.load()]);
  assert.equal(requests(),1);
  assert.equal(api.get("a").src,"bilder/kart/steder/a.webp");
  for (const id of ["b","c","d","e","__proto__","unknown"]) assert.equal(api.get(id),null);
});
test("failed or incompatible registry does not expose images", async () => {
  for (const [data,ok] of [[{version:2,approved:[{placeId:"a",src:"bilder/kart/steder/a.webp"}]},true],[null,false]]) {
    const {api}=resolver(data,ok);
    await api.load();
    assert.equal(api.get("a"),null);
  }
});
test("approved register only references existing, unique local files", () => {
  assert.equal(registry.version,1);
  const ids=new Set();
  for(const entry of registry.approved){
    assert.ok(!ids.has(entry.placeId));
    ids.add(entry.placeId);
    assert.match(entry.src,/^bilder\/kart\/steder\/[a-z0-9_-]+\.webp$/);
    assert.ok(fs.existsSync(entry.src),entry.src);
  }
});
test("presentation has a dedicated stylesheet and remains hidden before image load", () => {
  assert.match(index,/css\/place-map-logos\.css\?v=/);
  assert.match(index,/js\/ui\/place-map-logos\.js\?v=/);
  assert.match(code,/node\.hidden = true/);
  assert.match(code,/current\(\)\?\.id === place\.id/);
  assert.match(code,/shell\.querySelector\("\[data-hg-place-sheet-about\]"\)/);
  assert.match(code,/place\.anchor\.after\(node\)/);
  assert.match(css,/object-fit: contain/);
  assert.match(css,/\.pc-map-logo\[hidden\]/);
});

test("ordinary map modes share the approved source from city zoom; favorites stay separate", async () => {
  const {api} = resolver({version:1,approved:[{placeId:"a",src:"bilder/kart/steder/a.webp"}]});
  await api.load();
  for (const badges of [false, true]) for (const zoom of [11.5, 12, 13, 15.79, 15.8, 16, 22]) assert.equal(api.getMapSource("a",zoom,badges,false),api.get("a").src);
  for (const [zoom,badges,favorites] of [[0,false,false],[0,true,false],[11.49,false,false],[11.49,true,false],[12,false,true],[12,true,true],[16,true,true],[16,false,true]]) assert.equal(api.getMapSource("a",zoom,badges,favorites),"");
  assert.equal(api.getMapSource("missing",16,false,false),"");
});

test("staged candidates retain exact local files and are not activated by candidate status", async () => {
  const {api}=resolver(registry);
  await api.load();
  const approved=new Set(registry.approved.map(x=>x.placeId));
  const ids=new Set();
  for(const entry of registry.candidates ?? []) {
    assert.ok(!ids.has(entry.placeId)); ids.add(entry.placeId);
    assert.ok(fs.existsSync(entry.src),entry.src);
    assert.ok(fs.existsSync(entry.placeFile),entry.placeFile);
    assert.match(entry.gitBlob,/^[0-9a-f]{40}$/);
    if (!approved.has(entry.placeId)) assert.equal(api.get(entry.placeId),null);
  }
});

test("desktop map hides a vector dot only while artwork is actually visible", () => {
  const mapCode=fs.readFileSync("js/map.js","utf8");
  function extract(name){const start=mapCode.indexOf("    function "+name+"(");const end=mapCode.indexOf("\n    }",start)+6;assert.ok(start>=0);return mapCode.slice(start,end);}
  const actions=[];
  const MAP={getSource:()=>true,setFeatureState:()=>actions.push("set"),removeFeatureState:()=>actions.push("remove")};
  const {syncMapLogoFeatureState,removeMapLogoDetailMarker}=new Function("MAP","SRC",extract("syncMapLogoFeatureState")+"\n"+extract("removeMapLogoDetailMarker")+"\nreturn {syncMapLogoFeatureState,removeMapLogoDetailMarker}")(MAP,"places");
  const entry={element:{dataset:{placeId:"a"}},marker:{remove:()=>actions.push("marker removed")}};
  syncMapLogoFeatureState(entry,true);syncMapLogoFeatureState(entry,false);syncMapLogoFeatureState(entry,false);syncMapLogoFeatureState(entry,true);removeMapLogoDetailMarker(entry);
  assert.deepEqual(actions,["set","remove","set","remove","marker removed"]);
  const make=new Function("favoriteViewOnly","PLACE_MAP_LOGO_MIN_ZOOM",extract("mapLogoVisible")+"\nreturn mapLogoVisible");
  const visible=make(false,11.5);
  const image={complete:true,naturalWidth:100,dataset:{placeMapLogo:"1"}};
  assert.equal(visible({logoImage:image},16),true);
  assert.equal(visible({logoImage:image},11.49),false);
  assert.equal(visible({logoImage:image},11.5),true);
  assert.equal(visible({logoImage:image},13),true);
  assert.equal(visible({logoImage:{...image,naturalWidth:0}},16),false);
  assert.equal(visible({logoImage:{...image,complete:false}},16),false);
  assert.equal(make(true,11.5)({logoImage:image},16),false);
  assert.equal(visible({badgeImage:image},16),false);
});

function reviewedVariant(register, entry) {
  const matches = [...(register.candidates ?? []), ...(register.intakeVariants ?? [])]
    .filter(candidate => candidate.placeId === entry.placeId && candidate.src === entry.src);
  if (matches.length !== 1) return null;
  const candidate = matches[0];
  return candidate.placeId && candidate.placeFile && candidate.visualReview?.approved === true
    && candidate.visualReview?.reviewedGitBlob === candidate.gitBlob
    && typeof candidate.visualReview?.reference === "string"
    && candidate.visualReview.reference.trim()
    ? candidate : null;
}

test("approved artwork must have explicit visual approval and match the reviewed binary", () => {
  const variants = [...(registry.candidates ?? []), ...(registry.intakeVariants ?? [])];
  const paths = new Set();
  for (const candidate of variants) {
    assert.match(candidate.src,/^bilder\/kart\/steder\/[a-z0-9_-]+\.webp$/);
    assert.ok(!paths.has(candidate.src), "duplicate variant path: " + candidate.src);
    paths.add(candidate.src);
    const bytes = fs.readFileSync(candidate.src);
    const blob = crypto.createHash("sha1").update(Buffer.from("blob " + bytes.length + "\0")).update(bytes).digest("hex");
    assert.equal(blob, candidate.gitBlob, "reviewed artwork bytes changed: " + candidate.src);
    if (candidate.placeId == null) {
      assert.notEqual(candidate.visualReview?.approved, true);
      continue;
    }
    assert.match(candidate.placeFile, /^data\/places\/[\p{L}\p{N}_/-]+\.json$/u);
    assert.ok(!candidate.placeFile.split("/").some(part => part === "." || part === ".."), "Place path must not traverse directories");
    const raw = JSON.parse(fs.readFileSync(candidate.placeFile, "utf8"));
    const place = Array.isArray(raw) ? raw.find(x => x.id === candidate.placeId) : raw;
    assert.equal(place?.id, candidate.placeId);
    assert.equal(place?.name ?? place?.title, candidate.canonicalName);
  }
  for (const entry of registry.approved) {
    assert.ok(reviewedVariant(registry, entry), "missing exact approved review: " + entry.placeId + " " + entry.src);
  }
});

test("new artwork can be selected independently of the preserved legacy version", () => {
  const legacy = {placeId:"a",src:"bilder/kart/steder/a.webp",gitBlob:"old",placeFile:"data/places/a.json",visualReview:{approved:false}};
  const newer = {placeId:"a",src:"bilder/kart/steder/a-v2.webp",gitBlob:"new",placeFile:"data/places/a.json",visualReview:{approved:true,reviewedGitBlob:"new",reference:"verified-reference"}};
  const entry = {placeId:"a",src:newer.src};
  const register = {candidates:[legacy],intakeVariants:[newer]};
  assert.equal(reviewedVariant(register,entry),newer);
  assert.equal(reviewedVariant(register,{placeId:"a",src:legacy.src}),null);
  assert.equal(reviewedVariant(register,{placeId:"b",src:newer.src}),null);
  assert.equal(reviewedVariant({...register,intakeVariants:[{...newer,gitBlob:"replaced"}]},entry),null);
  assert.equal(reviewedVariant({...register,intakeVariants:[{...newer,visualReview:{...newer.visualReview,reference:""}}]},entry),null);
  assert.equal(reviewedVariant({...register,intakeVariants:[newer,newer]},entry),null);
  assert.equal(reviewedVariant({...register,intakeVariants:[{...newer,placeFile:null}]},entry),null);
});


test("city illustration size grows continuously to readable close zoom", () => {
  for (const path of ["js/map.ts", "js/map.js", "dist/web/map.js"]) {
    const code = fs.readFileSync(path, "utf8");
    const fn = code.match(/function mapLogoSize\(zoom\) \{[\s\S]*?\n\s*\}/)?.[0];
    assert.ok(fn);
    const size = new Function("PLACE_MAP_LOGO_MIN_ZOOM", "PLACE_DETAIL_BADGE_MIN_ZOOM", fn + "\nreturn mapLogoSize")(11.5, 15.8);
    assert.equal(size(11.5), 24);
    assert.ok(size(13) > 24 && size(13) < size(15));
    assert.ok(Math.abs(size(15.7999) - size(15.8)) < .001);
    assert.equal(size(15.8), 60);
    assert.ok(Math.abs(size(18) - 126) < .0001);
    assert.equal(size(22), 220);
    assert.match(code, /zoom < PLACE_DETAIL_LABEL_MIN_ZOOM && !mapLogoSrc/);
  }
});


test("city collisions reserve minimum art first, expand safely and keep a deterministic plan", () => {
  for (const path of ["js/map.ts", "js/map.js", "dist/web/map.js"]) {
    const code = fs.readFileSync(path, "utf8");
    const start = code.indexOf("function mapLogoFallbackSide(");
    const end = code.indexOf("function mapLogoSrc(", start);
    const fn = code.slice(start, end);
    const point = (id, x, y = 0, lod = "detail", trust = "verified") => ({properties:{id,mapLod:lod,visited:0,coordinateTrust:trust},geometry:{coordinates:[x,y]}});
    const entry = (id, loaded = true) => ({loaded,element:{dataset:{placeId:id},style:{}}});
    const make = (touch = true, badges = true, target = 26) => new Function("MAP", "mapLogoVisible", "PLACE_MAP_LOD_DETAIL", "interpolatePlaceAreaMarkerSide", "nativeDetailDotDiameter", "mapLogoSrc", "mapLogoSize", "isBadgeMarkerMode", "mapBadgeDiameter", "PLACE_DETAIL_BADGE_MIN_ZOOM", "useNativeTouchDetailMarkers", "getPlaceMarkerStrokeWidth", "mapStandardSrc", "mapStandardIconSize", fn + "\nreturn {choose:selectMapLogoEntries,fallback:mapLogoFallbackSide}")({project: ([x,y]) => ({x,y})}, e => e.loaded, "detail", () => 10, () => 6, id => !id.startsWith("plain"), () => target, () => badges, () => 7.5, 15.8, () => touch, () => 1.45, () => "", () => 24);
    const {choose,fallback}=make();
    const a=entry("a"), b=entry("b"), area=entry("area");
    const sizes = plan => [...plan].map(([e,size])=>[e.element.dataset.placeId,size]).sort(([a],[b])=>a.localeCompare(b));
    const pair = [point("a",0),point("b",23)];
    assert.deepEqual(sizes(choose([a,b],pair,13)),[["a",22],["b",18]]); 
    assert.deepEqual(sizes(choose([b,a],[...pair].reverse(),13)),sizes(choose([a,b],pair,13)));
    assert.deepEqual(sizes(choose([a,b],[point("a",0),point("b",40)],13)),[["a",26],["b",26]]);
    assert.deepEqual(sizes(choose([a,b],[point("a",0),point("b",0)],13)),[]);
    assert.deepEqual(sizes(choose([a],[point("a",0),point("plain",10)],13)),[]);
    assert.deepEqual(sizes(choose([a,area],[point("a",0),point("area",19,0,"area")],13)).map(([id])=>id),["area"]);
    assert.deepEqual(sizes(choose([entry("a",false),b],pair,13)),sizes(choose([a,b],pair,13)).filter(([id])=>id==="b"));
    assert.deepEqual(sizes(choose([a],[point("a",0),point("plain-invalid",0,0,"detail","invalid")],13)),[["a",26]]);
    assert.deepEqual(sizes(choose([b],pair,13)),sizes(choose([a,b],pair,13)).filter(([id])=>id==="b"));
    const line = Array.from({length:12},(_,i)=>point("p"+String(i).padStart(2,"0"),i*23));
    const lineEntries=line.map(p=>entry(p.properties.id));
    assert.equal(choose(lineEntries,line,13).size,12,"dense line reserves all twelve minimum illustrations");
    // Test across grid-cell boundaries, modes, sizes and 2-D layouts.
    for (const touch of [false,true]) for (const badges of [false,true]) for (const target of [18,26,40,68,126,220]) {
      const {choose,fallback}=make(touch,badges,target);
      const features=Array.from({length:80},(_,i)=>point((i%7===0?"plain":"p")+String(i).padStart(2,"0"),-97+(i%10)*23,-82+Math.floor(i/10)*24,i%11===0?"area":"detail"));
      const entries=features.map(p=>entry(p.properties.id));
      const plan=choose(entries,features,13);
      const planned=new Map(sizes(plan));
      assert.deepEqual(sizes(choose([...entries].reverse(),[...features].reverse(),13)),sizes(plan));
      const min=Math.min(target,Math.max(18,target*0.55));
      for (const [id,size] of planned) {
        assert.ok(size>=min-1e-9 && size<=target+1e-9);
        assert.ok(!id.startsWith("plain"));
        const own=features.find(p=>p.properties.id===id);
        for (const other of features) {
          if (other===own) continue;
          const d=Math.max(Math.abs(own.geometry.coordinates[0]-other.geometry.coordinates[0]),Math.abs(own.geometry.coordinates[1]-other.geometry.coordinates[1]));
          assert.ok(d+1e-9>=size/2+(planned.get(other.properties.id)||fallback(other,13))/2+3, "art must preserve other footprints");
        }
      }
      assert.match(code,/const logoSide = selectedLogos.get\(entry\) \|\| 0/);
      assert.match(code,/showLogo \? logoSide :/);
    }
  }
});

test("category badge and approved illustration load independently and preserve fallback", () => {
  for (const path of ["js/map.ts", "js/map.js", "dist/web/map.js"]) {
    const code = fs.readFileSync(path, "utf8");
    const imageStart = code.indexOf("function syncMapMarkerImage(");
    const helperStart = code.indexOf("const pendingMapMarkerImageRefreshes =");
    const start = helperStart >= 0 ? helperStart : imageStart;
    const end = code.indexOf("function syncPlaceAreaDomMarkers(", start);
    assert.ok(start >= 0 && end > start);
    const fn = code.slice(start, end).replace("entry: any, kind: string, src: string, badgeClass: string, onChange: () => void", "entry, kind, src, badgeClass, onChange").replace("onChange: () => void","onChange").replace("new Set<() => void>()","new Set()");
    let changes = 0;
    const images = [];
    const document = {createElement: () => {
      const img = {dataset:{}, handlers:{}, removed:false, addEventListener(name,fn){this.handlers[name]=fn;}, remove(){this.removed=true;}};
      images.push(img);
      return img;
    }};
    const sync = new Function("document", "loadMapBadgeImage", fn + "\nreturn syncMapMarkerImage")(document, (img,src)=>{img.src=src;});
    const entry = {element:{appendChild(){}}, badgeSrc:"", badgeImage:null};
    const changed = () => { changes++; };
    sync(entry,"badge","category.webp","hg-place-detail-badge",changed);
    const badge = entry.badgeImage;
    sync(entry,"logo","approved.webp","hg-place-detail-badge",changed);
    const logo = entry.logoImage;
    assert.notEqual(badge,logo);
    assert.equal(badge.src,"category.webp");
    assert.equal(badge.className,"hg-place-detail-badge");
    assert.equal(logo.className,"hg-place-map-illustration");
    assert.equal(logo.dataset.placeMapLogo,"1");
    assert.equal(badge.removed,false);
    logo.handlers.error();
    assert.equal(changes,1);
    assert.equal(entry.badgeImage,badge);
    sync(entry,"logo","approved.webp","hg-place-detail-badge",changed);
    assert.equal(images.length,2,"do not reload a failed image on each redraw");
    sync(entry,"logo","","hg-place-detail-badge",changed);
    assert.equal(logo.removed,true);
    assert.equal(entry.logoImage,null);
    assert.equal(entry.badgeImage,badge);
    logo.handlers.load();
    assert.equal(changes,1,"ignore stale events after removal");
    badge.handlers.load();
    assert.equal(changes,2);
    assert.match(code,/syncMapLogoFeatureState\(entry, \(showLogo \|\| showStandard \|\| showBadge\) && !useNativeTouchDetailMarkers\(\)\)/);
    assert.doesNotMatch(code,/\["==", \["get", "badgeAvailable"\], 1\]/,"catalog availability must not hide the vector fallback");
  }
});

