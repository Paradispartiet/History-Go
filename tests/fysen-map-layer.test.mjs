import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const runtime = fs.readFileSync(new URL("../dist/web/fysen-map-layer.js", import.meta.url), "utf8");
const good = {
  schemaVersion: 1, source: "fysen-catalog", sourceCommit: "a".repeat(40),
  city: "Oslo", catalogCount: 2, restaurants: [
    { slug: "test-one-oslo", name: "Restaurant One", address: "Test gate 1", latitude: 59.91, longitude: 10.75 },
    { slug: "test-two-oslo", name: "Restaurant Two", address: "Test gate 2", latitude: 59.92, longitude: 10.76 }
  ]
};

function fixture(fetchImpl = async () => ({ ok: true, json: async () => good })) {
  const sources = new Map(), layers = new Map(), handlers = new Map(), requests = [], notices = [], events = [], images = new Map(), filters = [];
  const map = {
    getStyle: () => ({}), getSource: id => sources.get(id), getLayer: id => layers.get(id),
    addSource: (id, source) => sources.set(id, source), addLayer: layer => layers.set(layer.id, layer),
    removeLayer: id => layers.delete(id), removeSource: id => sources.delete(id),
    hasImage: id => images.has(id), addImage: (id, image, options) => images.set(id, { image, options }),
    setFilter: (id, filter) => { layers.get(id).filter = filter; filters.push(id); },
    project: coords => ({ x: coords[0] * 100, y: coords[1] * 100 }),
    on: (event, handler) => handlers.set(event, handler), off: event => handlers.delete(event),
    queryRenderedFeatures: () => [], getZoom: () => 12, easeTo: () => {}
  };
  const window = { HGMap: { getMap: () => map }, showToast: value => notices.push(value),
    dispatchEvent: event => events.push(event.type) };
  vm.runInNewContext(runtime, {
    window, CustomEvent: class { constructor(type) { this.type = type; } },
    AbortController, Blob, console: { warn() {} },
    URL: { createObjectURL: () => "blob:fixture", revokeObjectURL() {} },
    Image: class { constructor() { this.naturalWidth = 48; this.naturalHeight = 48; } async decode() {} },
    document: { createElement: () => ({ getContext: () => ({ beginPath() {}, arc() {}, fill() {}, clip() {}, drawImage() {}, getImageData: () => ({ width: 48, height: 48 }) }) }) },
    fetch: async (url, options) => { requests.push({ url, options }); return fetchImpl(url, options); }
  });
  return { api: window.HGFysenMap, map, sources, layers, handlers, requests, notices, events, images, filters };
}

test("Fysen map is opt-in, restores after style changes, and removes only its own layers", async () => {
  const f = fixture();
  assert.equal(f.api.isEnabled(), false);
  assert.equal(f.requests.length, 0);
  f.layers.set("history-place-layer", { id: "history-place-layer" });
  assert.equal(await f.api.setEnabled(true), true);
  assert.equal(f.api.isEnabled(), true);
  assert.equal(f.requests.length, 1);
  const req = f.requests[0];
  assert.equal(req.url, "https://raw.githubusercontent.com/fysenApp/fysen/fysen-public-restaurant-map/restaurants.json");
  assert.equal(req.options.credentials, "omit");
  assert.equal(req.options.referrerPolicy, "no-referrer");
  assert.equal(f.sources.get("hg-fysen-restaurants").cluster, false);
  assert.equal(f.layers.has("hg-fysen-clusters"), false);
  assert.equal(f.layers.has("hg-fysen-cluster-count"), false);
  assert.equal(f.sources.get("hg-fysen-restaurants").data.features.length, 2);
  assert.equal(f.layers.has("hg-fysen-points"), true);
  f.sources.clear();
  f.layers.clear();
  f.handlers.get("style.load")();
  assert.equal(f.layers.has("hg-fysen-points"), true);
  f.layers.set("history-place-layer", { id: "history-place-layer" });
  assert.equal(await f.api.setEnabled(false), false);
  assert.equal(f.sources.size, 0);
  assert.deepEqual([...f.layers.keys()], ["history-place-layer"]);
  assert.equal(f.api.isEnabled(), false);
  assert.equal(await f.api.setEnabled(true), true);
  assert.equal(f.requests.length, 1, "Reuse only validated public catalog during the session");
});

test("invalid public catalog fails closed without hiding normal map", async () => {
  const f = fixture(async () => ({ ok: true, json: async () => ({
    ...good, restaurants: [{ ...good.restaurants[0], latitude: null }]
  }) }));
  assert.equal(await f.api.setEnabled(true), false);
  assert.equal(f.api.isEnabled(), false);
  assert.equal(f.sources.size, 0);
  assert.ok(f.notices.some(n => n.includes("ikke tilgjengelig")));
  assert.throws(() => f.api.parseCatalog({ ...good, restaurants: [good.restaurants[0], good.restaurants[0]] }));
  assert.throws(() => f.api.parseCatalog({ ...good, city: "Bergen" }));
  const parsed = f.api.parseCatalog(good);
  assert.equal(parsed.features[0].geometry.coordinates[0], 10.75);
  assert.equal(parsed.features[0].geometry.coordinates[1], 59.91);
});

test("switching back to historical badges cancels pending Fysen fetch", async () => {
  let resolve;
  const f = fixture(() => new Promise(r => { resolve = r; }));
  const pending = f.api.setEnabled(true);
  assert.equal(f.requests.length, 1);
  await f.api.setEnabled(false);
  assert.equal(f.requests[0].options.signal.aborted, true);
  resolve({ ok: true, json: async () => good });
  assert.equal(await pending, false);
  assert.equal(f.sources.size, 0);
});

test("map picker integration preserves canonical places and explicit Fysen opt-in", () => {
  const controls = fs.readFileSync(new URL("../js/map-controls-runtime.ts", import.meta.url), "utf8");
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(controls, /if \(win\.HGFysenMap && win\.HGFysenMap\.isEnabled\(\)\) return \[\]/);
  assert.match(controls, /win\.HGFysenMap\.decorateOptions\(options, trigger, logos, label\)/);
  assert.match(controls, /hg:fysen-map-change/);
  assert.match(html, /dist\/web\/fysen-map-layer\.js/);
});

test("only approved shared logo paths are resolved to the catalog source commit", () => {
  const f = fixture();
  const parsed = f.api.parseCatalog({ ...good, restaurants: [
    { ...good.restaurants[0], logoPath: "/restaurants/egon-byporten/logo.svg" },
    { ...good.restaurants[1], logoPath: "https://example.com/logo.png" }
  ] });
  assert.equal(parsed.features[0].properties.logoUrl,
    "https://raw.githubusercontent.com/fysenApp/fysen/" + good.sourceCommit + "/apps/web/public/restaurants/egon-byporten/logo.svg");
  assert.equal(parsed.features[1].properties.logoKey, undefined);
});

test("restaurant popup links to the exact public Fysen card", () => {
  assert.match(runtime, /link\.href = APP_URL \+ "kart\?restaurant=" \+ encodeURIComponent\(properties\.slug \|\| ""\)/);
});


test("logos are primary only when registered; failed and absent artwork retain green points", async () => {
  const rows = [
    { ...good.restaurants[0], logoPath: "/restaurants/shared/logo.svg" },
    { ...good.restaurants[1], logoPath: "/restaurants/shared/logo.svg" },
    { ...good.restaurants[0], slug: "missing-logo-oslo", logoPath: "/restaurants/broken/logo.jpg" },
    { ...good.restaurants[1], slug: "no-logo-oslo" }
  ];
  let repair = false;
  const f = fixture(async url => {
    if (url.endsWith("restaurants.json")) return { ok: true, json: async () => ({ ...good, catalogCount: 4, restaurants: rows }) };
    if (url.endsWith("broken/logo.jpg") && !repair) return { ok: false };
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
  });
  const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
  assert.equal(await f.api.setEnabled(true), true);
  await settle();
  const features = f.sources.get("hg-fysen-restaurants").data.features;
  const readyKey = features[0].properties.logoKey;
  const brokenKey = features[2].properties.logoKey;
  const logos = () => JSON.parse(JSON.stringify(f.layers.get("hg-fysen-logos").filter));
  const dots = () => JSON.parse(JSON.stringify(f.layers.get("hg-fysen-points").filter));
  const match = keys => ["in", ["get", "logoKey"], ["literal", keys]];
  assert.ok(readyKey.includes(good.sourceCommit));
  assert.equal(features[1].properties.logoKey, readyKey);
  assert.equal(features[3].properties.logoKey, undefined);
  assert.equal(f.images.has(readyKey), true, "shared logo registered");
  assert.equal(f.images.has(brokenKey), false, "failed logo not registered");
  assert.deepEqual(logos(), match([readyKey]));
  assert.deepEqual(dots(), ["!", match([readyKey])]);
  assert.equal(f.requests.filter(r => r.url.endsWith("shared/logo.svg")).length, 1);
  assert.equal(f.requests.filter(r => r.url.endsWith("broken/logo.jpg")).length, 1);
  const filterCount = f.filters.length;
  f.handlers.get("idle")();
  await settle();
  assert.equal(f.filters.length, filterCount, "do not reapply unchanged filters on idle");
  assert.equal(f.requests.length, 3, "no continuous retry of failed image");
  f.sources.clear(); f.layers.clear(); f.images.clear();
  f.handlers.get("style.load")();
  await settle();
  assert.deepEqual(logos(), match([readyKey]));
  assert.deepEqual(dots(), ["!", match([readyKey])]);
  assert.equal(f.requests.length, 3, "decoded logos survive style reload without network");
  assert.equal(await f.api.setEnabled(false), false);
  repair = true;
  assert.equal(await f.api.setEnabled(true), true);
  await settle();
  const keys = [readyKey, brokenKey].sort();
  assert.deepEqual(logos(), match(keys));
  assert.deepEqual(dots(), ["!", match(keys)]);
  assert.equal(f.requests.filter(r => r.url.endsWith("broken/logo.jpg")).length, 2, "retry on explicit reactivation");
  assert.equal(f.sources.get("hg-fysen-restaurants").data.features.length, 4);
});

test("JPEG artwork uses the same pinned trusted path; unsafe paths remain ordinary points", () => {
  const f = fixture();
  for (const extension of ["svg", "png", "webp", "jpg", "jpeg"]) {
    const parsed = f.api.parseCatalog({ ...good, restaurants: [
      { ...good.restaurants[0], logoPath: "/restaurants/approved/logo." + extension }
    ] });
    assert.equal(parsed.features[0].properties.logoUrl,
      "https://raw.githubusercontent.com/fysenApp/fysen/" + good.sourceCommit + "/apps/web/public/restaurants/approved/logo." + extension);
  }
  for (const path of ["/restaurants/../logo.jpg", "/restaurants/a/logo.gif", "https://evil.example/logo.jpg", "/restaurants/a/logo.png?x=1"]) {
    const parsed = f.api.parseCatalog({ ...good, restaurants: [{ ...good.restaurants[0], logoPath: path }] });
    assert.equal(parsed.features[0].properties.logoKey, undefined);
  }
});


test("Fysen labels use compact mixed-case typography and logos reserve label space", async () => {
  const f = fixture(async url => url.endsWith("restaurants.json")
    ? { ok: true, json: async () => ({ ...good, restaurants: [{ ...good.restaurants[0], logoPath: "/restaurants/shared/logo.svg" }] }) }
    : { ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  assert.equal(await f.api.setEnabled(true), true);
  const label = JSON.parse(JSON.stringify(f.layers.get("hg-fysen-labels").layout));
  assert.deepEqual(label["text-font"], ["Open Sans Regular", "Arial Unicode MS Regular"]);
  assert.deepEqual(label["text-size"], ["interpolate", ["linear"], ["zoom"], 15, 11, 18, 12.5]);
  assert.equal(label["text-transform"], "none");
  assert.equal(label["text-allow-overlap"], false);
  assert.equal(label["text-ignore-placement"], false);
  assert.equal(f.layers.get("hg-fysen-logos").layout["icon-ignore-placement"], false);
});
