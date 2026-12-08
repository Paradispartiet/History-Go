import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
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
    {placeId:"a",src:"bilder/places/map-logos/a.webp"},
    {placeId:"b",src:"bilder/places/map-logos/b.webp"},
    {placeId:"b",src:"bilder/places/map-logos/b2.webp"},
    {placeId:"c",src:"https://example.com/c.webp"},
    {placeId:"d",src:"bilder/places/map-logos/../d.webp"}
  ],candidates:[{placeId:"e",src:"bilder/places/map-logos/e.webp"}]});
  assert.equal(api.get("a"),null);
  await Promise.all([api.load(),api.load()]);
  assert.equal(requests(),1);
  assert.equal(api.get("a").src,"bilder/places/map-logos/a.webp");
  for (const id of ["b","c","d","e","__proto__","unknown"]) assert.equal(api.get(id),null);
});
test("failed or incompatible registry does not expose images", async () => {
  for (const [data,ok] of [[{version:2,approved:[{placeId:"a",src:"bilder/places/map-logos/a.webp"}]},true],[null,false]]) {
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
    assert.match(entry.src,/^bilder\/places\/map-logos\/[a-z0-9_-]+\.webp$/);
    assert.ok(fs.existsSync(entry.src),entry.src);
  }
});
test("presentation has a dedicated stylesheet and remains hidden before image load", () => {
  assert.match(index,/css\/place-map-logos\.css\?v=/);
  assert.match(index,/js\/ui\/place-map-logos\.js\?v=/);
  assert.match(code,/node\.hidden = true/);
  assert.match(code,/current\(\)\?\.id === place\.id/);
  assert.match(code,/place\.hero\.after\(node\)/);
  assert.match(css,/object-fit: contain/);
  assert.match(css,/\.pc-map-logo\[hidden\]/);
});

test("map mode uses the same approved source at close zoom only", async () => {
  const {api} = resolver({version:1,approved:[{placeId:"a",src:"bilder/places/map-logos/a.webp"}]});
  await api.load();
  assert.equal(api.getMapSource("a",16,true,false),api.get("a").src);
  for (const [zoom,badges,favorites] of [[15.79,true,false],[16,false,false],[16,true,true]]) assert.equal(api.getMapSource("a",zoom,badges,favorites),"");
  assert.equal(api.getMapSource("missing",16,true,false),"");
});
