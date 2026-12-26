import test from "node:test";
import "./home-favorite-map-picker-visibility.test.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const json = relative => JSON.parse(read(relative));

const source = read("js/map.ts");
const legacy = read("js/map.js");
const dist = read("dist/web/map.js");
const buildIndex = read("tools/build_places_index.mts");
const checkIndex = read("tools/check_places_index_sync.mts");

test("kart-LOD skiller semantisk placeScope fra avledet mapLod", () => {
  assert.match(source, /PLACE_SCOPE_AREA\s*=\s*"area"/);
  assert.match(source, /PLACE_MAP_LOD_OVERVIEW\s*=\s*"overview"/);
  assert.match(source, /PLACE_MAP_LOD_AREA\s*=\s*"area"/);
  assert.match(source, /PLACE_MAP_LOD_DETAIL\s*=\s*"detail"/);
  assert.match(source, /function getMapLod\(place\)/);
  assert.match(source, /return isAreaPlace\(place\) \? PLACE_MAP_LOD_AREA : PLACE_MAP_LOD_DETAIL/);

  const areaFn = source.match(/function isAreaPlace\(place\) \{[\s\S]*?\n  \}/)?.[0] || "";
  assert.match(areaFn, /placeScope/);
  assert.doesNotMatch(areaFn, /coordRole|coordType|area_anchor|district_anchor/);
});

test("places_index bevarer placeScope og materialiserer mapLod for områder", () => {
  for (const code of [buildIndex, checkIndex]) {
    assert.match(code, /placeScope/);
    assert.match(code, /mapLod/);
    assert.match(code, /placeScope === 'area'/);
    assert.match(code, /out\.mapLod = 'area'/);
  }

  const index = json("data/places/places_index.json");
  const byId = new Map(index.map(place => [place.id, place]));
  for (const id of ["sagene", "bjorvika", "torshov", "ullern", "skoyen"]) {
    const place = byId.get(id);
    assert.ok(place, "mangler " + id + " i places_index");
    assert.equal(place.placeScope, "area", id + ": placeScope gikk tapt i runtime-index");
    assert.equal(place.mapLod, "area", id + ": mapLod ble ikke materialisert");
  }
});

test("kartet har separate område- og detaljlag med gradvis detaljövergang", () => {
  assert.match(source, /L_AREA_DOTS\s*=\s*"hg-place-areas-dots"/);
  assert.match(source, /L_AREA_LAB\s*=\s*"hg-place-areas-label"/);
  assert.match(source, /PLACE_DETAIL_MIN_ZOOM\s*=\s*9\.8/);
  assert.match(source, /PLACE_DETAIL_HIT_MIN_ZOOM\s*=\s*9\.8/);
  assert.match(source, /PLACE_DETAIL_LABEL_MIN_ZOOM\s*=\s*15\.0/);
  assert.match(source, /PLACE_AREA_LABEL_MIN_ZOOM\s*=\s*15\.0/);
  assert.match(source, /PLACE_DETAIL_BADGE_MIN_ZOOM\s*=\s*15\.8/);
  assert.match(source, /getPlaceDetailVisibility/);
  assert.match(source, /function getPlaceDetailVisibility\(opacity\?: number \| unknown\[\]\)/);
  assert.match(source, /PLACE_DETAIL_FULL_ZOOM, opacity === undefined \? 1\.0 : opacity/);
  assert.match(source, /filter: PLACE_AREA_LOD_FILTER/);
  assert.match(source, /PLACE_DETAIL_LOD_FILTER/);
  assert.match(source, /id: L_GLOW,[\s\S]*?minzoom: PLACE_DETAIL_MIN_ZOOM,[\s\S]*?filter: PLACE_DETAIL_LOD_FILTER/);
  assert.match(source, /id: L_DOTS,[\s\S]*?minzoom: PLACE_DETAIL_MIN_ZOOM,[\s\S]*?filter: PLACE_DETAIL_LOD_FILTER/);
  assert.match(source, /id: L_LAB,[\s\S]*?minzoom: PLACE_DETAIL_LABEL_MIN_ZOOM,[\s\S]*?filter: PLACE_DETAIL_LOD_FILTER/);
  assert.match(source, /id: L_HIT,[\s\S]*?minzoom: PLACE_DETAIL_HIT_MIN_ZOOM,[\s\S]*?filter: PLACE_DETAIL_LOD_FILTER/);
  assert.doesNotMatch(source, /PLACE_DETAIL_(?:POINT|HIT|LABEL)_FILTER/);
});

test("områdeetiketter prioriteres som eget symbol-lag og begge hit-lag er klikkbare", () => {
  assert.match(source, /id: L_AREA_LAB,[\s\S]*?minzoom: PLACE_AREA_LABEL_MIN_ZOOM,[\s\S]*?layout: getPlaceLabelLayout\(true\)/);
  assert.match(source, /const hoverLayers = \[L_AREA_HIT, L_HIT\]\.filter\(hasLayer\)/);
  assert.match(source, /PLACE_HIT_LAYERS = \[L_AREA_HIT, L_HIT/);
  assert.match(source, /PLACE_HIT_PRIORITY = \[L_AREA_HIT, L_HIT/);
});

test("TypeScript source og committed runtime-builds inneholder LOD v2", () => {
  for (const [name, code] of [["source", source], ["legacy", legacy], ["dist", dist]]) {
    assert.match(code, /hg-place-areas-dots/, name + ": mangler områdeprikker");
    assert.match(code, /mapLod/, name + ": mangler mapLod");
    assert.match(code, /9\.8/, name + ": mangler detaljfade-start");
  }
});

test("kartetiketter bevarer original skrivemåte og bruker lesbar Open Sans med tydelig nivåhierarki", () => {
  for (const [name, code] of [["source", source], ["legacy", legacy], ["dist", dist]]) {
    const layoutCode = code.match(/function getPlaceLabelLayout\(isArea = false\) \{[\s\S]*?\n\s*\};\s*\n\s*\}/)?.[0];
    assert.ok(layoutCode, name + ": mangler etikettlayout");
    const layout = vm.runInNewContext("(" + layoutCode + ")");
    for (const isArea of [false, true]) {
      const style = layout(isArea);
      assert.equal(style["text-transform"], "none");
      assert.equal(JSON.stringify(style["text-field"]), '["get","name"]');
      assert.equal(style["text-font"][0], isArea ? "Open Sans Semibold" : "Open Sans Regular");
      assert.equal(style["text-font"][1], "Arial Unicode MS Regular");
      assert.equal(style["text-allow-overlap"], false);
      assert.equal(style["text-ignore-placement"], false);
    }
  }
  const css = read("css/map.css");
  const label = css.match(/body\.hg-app #map \.hg-place-area-marker \.hg-place-detail-label \{([^}]*)\}/)?.[1] || "";
  assert.match(label, /font-family:\s*"Open Sans", "Avenir Next", system-ui/);
  assert.match(label, /text-transform:\s*none/);
  assert.match(label, /font-weight:\s*500/);
  assert.match(label, /pointer-events:\s*none/);
  assert.match(label, /overflow-wrap:\s*anywhere/);
  assert.match(label, /max-width:\s*154px/);
});

test("detaljprikker beholdes sammen med stedsnavn og er mindre enn gammel profil", () => {
  const dotFn = source.match(/function getPlaceDotPaint\(isArea = false\) \{[\s\S]*?\n  \}/)?.[0] || "";
  assert.ok(dotFn, "mangler getPlaceDotPaint");
  assert.doesNotMatch(dotFn, /getPlaceDetailVisibility/, "selve detaljprikken skal ikke fades bort av LOD-overgangen");
  assert.match(dotFn, /9\.8, \["\+", 3\.1/);
  assert.match(dotFn, /14, \["\+", 4\.2/);
  assert.match(dotFn, /18, \["\+", 6\.0/);
  assert.match(dotFn, /getPlaceMarkerStrokeWidth\(false\)/);

  assert.match(source, /function getPlaceMarkerStrokeWidth\(isArea = false\)/);
  assert.match(source, /if \(isArea\) return isStandardMapStyle\(\) \? 2\.4 : 1\.8/);
  assert.match(source, /return isStandardMapStyle\(\) \? 1\.45 : 1\.15/);

  const detailZoom = Number(source.match(/PLACE_DETAIL_MIN_ZOOM\s*=\s*([0-9.]+)/)?.[1]);
  const labelZoom = Number(source.match(/PLACE_DETAIL_LABEL_MIN_ZOOM\s*=\s*([0-9.]+)/)?.[1]);
  assert.ok(Number.isFinite(detailZoom) && Number.isFinite(labelZoom));
  assert.ok(detailZoom < labelZoom, "detaljprikken må være aktiv før stedsnavnet kan vises");
});

test("områdemarkører er mindre firkanter uten å redusere hitflaten", () => {
  assert.match(source, /PLACE_AREA_MARKER_CLASS\s*=\s*"hg-place-area-marker"/);
  assert.match(source, /function syncPlaceAreaDomMarkers\(features\)/);
  assert.match(source, /new maplibregl\.Marker\(\{ element, anchor: "center" \}\)/);
  assert.match(source, /element\.style\.borderRadius = "0"/);
  assert.match(source, /element\.style\.pointerEvents = "none"/);
  assert.match(source, /element\.style\.backgroundColor = feature\.properties\.fill/);
  assert.match(source, /entry\.element\.style\.borderColor = !markerBorder/);
  assert.match(source, /syncPlaceAreaDomMarkers\(features\);[\s\S]*?const src = MAP\.getSource\(SRC\)/);
  assert.doesNotMatch(source, /addImage|areaSquareImage|sdf:\s*true/, "områdefirkanten skal være en ekte DOM-markør, ikke et spriteikon");
  assert.match(source, /\[7, 7\.0\]/);
  assert.match(source, /\[12, 9\.5\]/);
  assert.match(source, /\[18, 12\.5\]/);

  const app = read("js/app.js");
  const index = read("index.html");
  assert.match(app, /loadScriptOnce\("js\/map\.js\?v=20\d{6}-[a-z0-9-]+"\)/);
  assert.match(index, /(?:\.\/)?js\/app\.js\?v=[A-Za-z0-9._-]+/);

  assert.doesNotMatch(source, /id: L_AREA_(?:GLOW|DOTS),/);
  assert.match(source, /id: L_DOTS,[\s\S]*?type: "circle",[\s\S]*?paint: getPlaceDotPaint\(false\)/);
  assert.match(source, /id: L_AREA_HIT,[\s\S]*?type: "circle",[\s\S]*?paint: getPlaceHitPaint\(true\)/);
});

test("runtime lager en synlig DOM-firkant over kartcanvaset", () => {
  const markers = [];
  const layers = new Map([["base", { id: "base", type: "background", paint: {} }]]);
  const sources = new Map();
  const writes = { paint: 0, layout: 0, move: 0 };
  const canvas = { addEventListener() {}, removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };

  class FakeMarker {
    constructor(options) { this.element = options.element; this.anchor = options.anchor; }
    setLngLat(coordinates) { this.coordinates = coordinates; return this; }
    addTo(map) { this.map = map; markers.push(this); return this; }
    remove() { this.removed = true; }
  }

  class FakeMap {
    addControl() {}
    on(event, layerOrHandler, maybeHandler) {
      const handler = typeof layerOrHandler === "function" ? layerOrHandler : maybeHandler;
      if (event === "load") handler();
      return this;
    }
    once(_event, handler) { handler(); return this; }
    off() { return this; }
    resize() {}
    isStyleLoaded() { return true; }
    getStyle() { return { layers: [...layers.values()] }; }
    getCanvas() { return canvas; }
    getZoom() { return 10; }
    getSource(id) { return sources.get(id); }
    addSource(id, source) {
      sources.set(id, { ...source, writes: 0, setData(data) { this.writes++; this.data = data; } });
    }
    removeSource(id) { sources.delete(id); }
    getLayer(id) { return layers.get(id); }
    addLayer(layer) { layers.set(layer.id, layer); }
    removeLayer(id) { layers.delete(id); }
    moveLayer(id) { const layer = layers.get(id); if (layer) { layers.delete(id); layers.set(id, layer); writes.move++; } }
    getPaintProperty(id, prop) { return layers.get(id)?.paint?.[prop]; }
    setPaintProperty(id, prop, value) { const layer = layers.get(id); (layer.paint ||= {})[prop] = value; writes.paint++; }
    getLayoutProperty(id, prop) { return layers.get(id)?.layout?.[prop]; }
    setLayoutProperty(id, prop, value) { const layer = layers.get(id); (layer.layout ||= {})[prop] = value; writes.layout++; }
  }

  const mapElement = { dataset: {}, setAttribute() {} };
  const document = {
    getElementById: id => id === "map" ? mapElement : null,
    querySelector: () => null,
    createElement: () => ({ className: "", dataset: {}, style: {}, children: [], setAttribute() {}, addEventListener() {}, appendChild(child) { this.children.push(child); return child; }, remove() { this.removed = true; } })
  };
  const context = {
    console,
    document,
    localStorage: { getItem: key => key === "hg_map_marker_mode" ? "badges" : null, setItem() {} },
    maplibregl: { Map: FakeMap, Marker: FakeMarker, NavigationControl: class {} },
    setTimeout,
    clearTimeout
  };
  context.window = context;
  context.addEventListener = () => {};
  context.catSecondaryColor = () => "#112233";
  vm.createContext(context);
  vm.runInContext(legacy, context, { filename: "js/map.js" });

  context.HGMap.initMap();
  context.HGMap.setCatColor(() => "#445566");
  context.HGMap.setPlaces([{
    id: "runtime-area",
    name: "Runtime area",
    category: "historie",
    placeScope: "area",
    mapLod: "area",
    lat: 59.9139,
    lon: 10.7522,
    r: 100
  }]);

  assert.equal(markers.length, 1, "området skal opprette én DOM-markør");
  const marker = markers[0];
  assert.equal(marker.anchor, "center");
  assert.equal(JSON.stringify(marker.coordinates), JSON.stringify([10.7522, 59.9139]));
  assert.equal(marker.element.className, "hg-place-area-marker");
  assert.equal(marker.element.dataset.placeId, "runtime-area");
  assert.equal(marker.element.style.borderRadius, "0");
  assert.equal(marker.element.style.pointerEvents, "none");
  assert.equal(marker.element.style.backgroundColor, "#445566");
  assert.equal(marker.element.style.borderColor, "#112233");
  assert.equal(marker.element.style.width, "8.30px");
  assert.equal(marker.element.style.height, "8.30px");
  assert.equal(marker.element.style.borderWidth, "2px");
  assert.equal(marker.element.style.zIndex, "12");
  assert.equal(layers.has("hg-place-areas-dots"), false, "det gamle symbollaget skal ikke finnes");

  const placeSource = sources.get("hg-places");
  assert.ok(placeSource);
  const beforeCatalog = placeSource.writes;
  context.BADGES = [{ id: "historie", image: "badge.webp" }];
  context.HGMap.refreshMarkers();
  assert.equal(placeSource.writes, beforeCatalog + 1, "new catalog availability should update GeoJSON once");
  assert.equal(placeSource.data.features[0].properties.badgeAvailable, 1);
  const before = placeSource.writes;
  const canonical = JSON.stringify(placeSource.data);
  const styleBefore = JSON.stringify(writes);
  for (const mode of ["dots", "badges", "dots", "dots", "badges", "badges", "dots", "badges"]) {
    assert.equal(context.HGMap.setMarkerMode(mode), mode);
    assert.equal(sources.get("hg-places"), placeSource, "visual mode may not replace source");
    assert.equal(placeSource.writes, before, "visual mode may not restart tile generation");
    assert.equal(JSON.stringify(placeSource.data), canonical, "catalog availability must not depend on visual mode");
    assert.equal(JSON.stringify(writes), styleBefore, "unchanged layer order, paint and visibility must not churn MapLibre style");
  }
  context.HGMap.refreshMarkers();
  context.HGMap.refreshMarkers();
  assert.equal(placeSource.writes, before, "identiske markørdata skal ikke restarte GeoJSON-kilden");
  assert.equal(JSON.stringify(writes), styleBefore, "unchanged refreshes must not mutate style");
  const map = context.HGMap.getMap();
  map.setPaintProperty("base", "background-color", "#ffffff");
  map.addLayer({ id: "foreign", type: "background" });
  const beforeRepair = { ...writes };
  context.HGMap.refreshMarkers();
  assert.equal(map.getPaintProperty("base", "background-color"), "#f2e8d5", "palette heals a real change");
  assert.equal(writes.paint, beforeRepair.paint + 2, "only altered/new backgrounds are painted");
  assert.ok(writes.move > beforeRepair.move, "marker stack is repaired when another layer is on top");
  assert.equal([...layers.keys()].at(-1), "hg-place-areas-hit");
  const repaired = JSON.stringify(writes);
  context.HGMap.refreshMarkers();
  assert.equal(JSON.stringify(writes), repaired, "repaired style becomes stable again");
  context.HGMap.setVisited({ "runtime-area": true });
  assert.equal(placeSource.writes, before + 1, "reell endring skal oppdatere kilden");
  assert.equal(placeSource.data.features[0].properties.visited, 1);
  context.HGMap.refreshMarkers();
  assert.equal(placeSource.writes, before + 1);
  sources.delete("hg-places");
  context.HGMap.refreshMarkers();
  const rebuilt = sources.get("hg-places");
  assert.notEqual(rebuilt, placeSource);
  assert.equal(rebuilt.data.features[0].properties.visited, 1);
  context.HGMap.setVisited({});
  assert.equal(rebuilt.writes, 1, "ny kilde må fortsatt motta endringer");
  assert.equal(rebuilt.data.features[0].properties.visited, 0);
});


test("Badge-markører vises på alle zoom, og gamle prikker er reversible", () => {
  const css = read("css/map.css");
  for (const [name, code] of [["TypeScript", source], ["legacy", legacy], ["web", dist]]) {
    assert.match(code, /MARKER_MODE_STORAGE_KEY/, name + ": mangler vedvarende modus");
    assert.match(code, /hg_map_marker_mode/, name + ": mangler lagringsnøkkel");
    assert.match(code, /function setMarkerMode\(nextMode\)/, name + ": kan ikke rulle tilbake");
    assert.match(code, /function mapBadgeDiameter\(zoom\)/, name + ": mangler skalerbare badges");
    assert.match(code, /badgeAvailable/, name + ": behold kategoriinformasjon i kilden");
    assert.doesNotMatch(code, /\["==", \["get", "badgeAvailable"\], 1\]/, name + ": skjul aldri reserveprikk bare fordi katalogen har et badge");
    assert.match(code, /const badgesReady = isBadgeMarkerMode\(\) && placeBadgeImages.size > 0/, name + ": må beholde prikkefallback");
    assert.match(code, /\.has\((?:badgeCategoryId\(feature\.properties\.category\)|\(?feature\.properties\.badgeKey \|\| badgeCategoryId\(feature\.properties\.category\)\)?)\)/, name + ": badger må knyttes til riktig kategori eller geografisk avgrenset bymerke");
    assert.match(code, /getMarkerMode: \(\) => markerMode/, name + ": tilbakekobling må kunne bekreftes");
  }
  assert.match(source, /const showBadge = !showLogo && isBadgeMarkerMode\(\) && !!entry.badgeImage\?\.complete/);
  assert.match(source, /function getPlaceDotPaint\(isArea = false\)/, "prikkemotoren skal bevares");
  assert.match(source, /function interpolatePlaceAreaMarkerSide\(zoom, isVisited\)/, "områdefirkantene skal bevares");
  assert.match(css, /\.hg-place-area-marker\.has-category-badge/);
  assert.match(css, /\.hg-place-detail-marker\.has-category-badge/);
});


test("Ordinære badges bruker én kontinuerlig og begrenset 8–64 px kurve", () => {
  for (const [name, code] of [["TypeScript", source], ["legacy", legacy], ["web", dist]]) {
    const functionCode = code.match(/function mapBadgeDiameter\(zoom\) \{[\s\S]*?\n\s*\}/)?.[0];
    const nativeCode = code.match(/function nativeDetailBadgeDiameter\(zoom\) \{[\s\S]*?\n\s*\}/)?.[0];
    assert.ok(functionCode, name + ": missing Badge sizing function");
    assert.ok(nativeCode, name + ": missing native Badge sizing function");
    const size = vm.runInNewContext("(" + functionCode + ")");
    const nativeSize = vm.runInNewContext("(" + nativeCode + ")", { mapBadgeDiameter: size });
    let previous = 8;
    for (let zoom = -8; zoom <= 30; zoom += 0.125) {
      const diameter = size(zoom);
      assert.ok(Number.isFinite(diameter) && diameter >= 8 && diameter <= 64, name + ": bounds at " + zoom);
      assert.ok(diameter >= previous, name + ": monotone at " + zoom);
      assert.equal(nativeSize(zoom), diameter, name + ": identical native curve at " + zoom);
      previous = diameter;
    }
    for (const [zoom, expected] of [[0, 8], [5, 8], [8, 8], [10, 16], [12, 24], [15, 36], [18, 48], [22, 64], [24, 64], [100, 64], [NaN, 8]]) {
      assert.equal(size(zoom), expected, name + ": expected diameter at " + zoom);
      assert.equal(nativeSize(zoom), expected, name + ": expected native diameter at " + zoom);
    }
    for (const zoom of [8, 22]) {
      assert.ok(Math.abs(size(zoom - 0.0001) - size(zoom + 0.0001)) < 0.001, name + ": continuous clamp");
    }
    assert.equal((code.match(/element\.style\.boxSizing = "border-box"/g) || []).length, 2,
      name + ": area and detail badges include their borders within the specified size");
  }
  assert.match(source, /function setMarkerMode\(nextMode\)/, "dot rollback must remain available");
});


test("områdemarkører bruker faktisk Badge-kurven ved utzooming", () => {
  const css = read("css/map.css");
  const block = css.match(/body\.hg-app #map \.hg-place-area-marker\.has-category-badge \{([^}]*)\}/)?.[1] || "";
  assert.match(block, /border-radius:\s*0\s*!important/, "områdebadge skal fortsatt være kvadratisk");
  assert.doesNotMatch(block, /border:\s*0|border-width:\s*0/, "områdebadge skal beholde en synlig ramme");
  assert.match(block, /box-shadow:\s*none\s*!important/, "visuell skygge må ikke forstørre zoomede Badges");
  for (const [name, code] of [["TypeScript", source], ["legacy", legacy], ["web", dist]]) {
    assert.match(code, /const side = showBadge \? mapBadgeDiameter\(zoom\) : interpolatePlaceAreaMarkerSide\(zoom, entry\.visited\)/,
      name + ": områdebadge må ikke låses til gammel minimumsstørrelse");
    assert.match(code, /entry\.element\.style\.borderWidth = showBadge \?/,
      name + ": liten områdebadge må bruke skalert ramme");
    assert.match(code, /side < 6 \? "0px"/, name + ": ingen tykk ramme rundt svært små Badges");
    assert.match(code, /const noBadgeGlow =/, name + ": glow må skjules ved kategori-Badge");
    assert.match(code, /function setMarkerMode\(nextMode\)/,
      name + ": gammelt prikkesystem må fortsatt være reverserbart");
  }
});

test("kartet henter nye JS- og CSS-ressurser etter Badge-oppdatering", () => {
  const app = read("js/app.js");
  const html = read("index.html");
  const currentMapVersion = app.match(/js\/map\.js\?v=(20\d{6})-[a-z0-9-]+/);
  assert.ok(currentMapVersion && Number(currentMapVersion[1]) >= 20261028,
    "kartmodulen må få en cacheversjon fra eller etter badge-oppdateringen");
  // Startmodulen kan få en nyere cacheversjon når andre funksjoner publiseres etter Badge-oppdateringen.
  const appVersion = html.match(/js\/app\.js\?v=(20\d{6})-[a-z0-9-]+/);
  assert.ok(appVersion && Number(appVersion[1]) >= 20261028, "startmodulen må få en oppdatert cacheversjon");
  const mapStyleVersion = html.match(/css\/map\.css\?v=(20\d{6})-[a-z0-9-]+/);
  assert.ok(mapStyleVersion && Number(mapStyleVersion[1]) >= 20261028,
    "kartstilen må få en cacheversjon fra eller etter badge-oppdateringen");
});


test("merkene oppdaterer størrelse under faktisk zoom på både område- og detaljmarkører", () => {
  for (const [name, code] of [["TypeScript", source], ["legacy", legacy], ["web", dist]]) {
    assert.match(code, /MAP\.on\("zoom", updatePlaceAreaDomMarkerSizes\)/, name + ": område-Badges må følge zoom");
    assert.match(code, /MAP\.on\("zoom", updateNativeDetailDotSizes\)/, name + ": detalj-Badges må følge zoom");
    assert.match(code, /const side = showBadge \? mapBadgeDiameter\(zoom\)/, name + ": område-Badges må bruke felles størrelseskurve");
    assert.match(code, /function nativeDetailBadgeDiameter\(zoom\) \{\s*return mapBadgeDiameter\(zoom\);\s*\}/, name + ": detalj-Badges må bruke samme kurve");
  }
});


test("forsidekartet filtrerer til favoritter og gjenoppretter alle steder", () => {
  const allLayers = new Map();
  const allSources = new Map();
  const allMarkers = [];
  const favorites = new Set(["fav-a"]);
  const storage = new Map();
  const makeElement = () => ({
    className: "", dataset: {}, style: {}, children: [],
    classList: { toggle() {} },
    addEventListener() {}, setAttribute() {},
    appendChild(child) { this.children.push(child); return child; },
    insertBefore(child) { this.children.push(child); return child; },
    remove() { this.removed = true; }
  });
  class Marker {
    constructor({ element }) { this.element = element; }
    setLngLat(coords) { this.coords = coords; return this; }
    addTo() { allMarkers.push(this); return this; }
    remove() { this.removed = true; }
  }
  class MapLibre {
    on(event, handlerOrLayer, handler) {
      if (event === "load") (handler || handlerOrLayer)();
      return this;
    }
    once() { return this; }
    off() {}
    resize() {}
    getZoom() { return 13; }
    getCenter() { return { lng: 10.75, lat: 59.91 }; }
    getBounds() { return { contains: () => true }; }
    getCanvas() { return { addEventListener() {} }; }
    isStyleLoaded() { return true; }
    getStyle() { return { layers: [] }; }
    getSource(id) { return allSources.get(id); }
    addSource(id, source) {
      allSources.set(id, { data: source.data, setData(data) { this.data = data; } });
    }
    removeSource(id) { allSources.delete(id); }
    getLayer(id) { return allLayers.get(id); }
    addLayer(layer) { allLayers.set(layer.id, layer); }
    removeLayer(id) { allLayers.delete(id); }
    moveLayer() {}
    setLayoutProperty() {}
    setPaintProperty() {}
    addControl() {}
  }
  const mapElement = { dataset: {}, setAttribute() {} };
  const document = {
    getElementById: id => id === "map" ? mapElement : null,
    querySelector: () => null,
    createElement: makeElement
  };
  const context = {
    console, document, setTimeout, clearTimeout,
    localStorage: {
      getItem(key) { return storage.get(key) || null; },
      setItem(key, value) { storage.set(key, value); }
    },
    maplibregl: { Map: MapLibre, Marker, NavigationControl: class {} },
    navigator: { maxTouchPoints: 1 }, innerWidth: 700,
    addEventListener() {},
    HGFavoritePlaces: { has: id => favorites.has(id) }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(legacy, context, { filename: "js/map.js" });
  context.HGMap.initMap();
  assert.equal(context.HGMap.getMarkerMode(), "dots", "new and legacy sessions default to dots");
  context.HGMap.setPlaces([
    { id: "fav-a", name: "A", category: "historie", lat: 59.914, lon: 10.752, r: 50 },
    { id: "other-b", name: "B", category: "historie", lat: 59.915, lon: 10.753, r: 50 }
  ]);
  const ids = () => Array.from(allSources.get("hg-places").data.features, item => item.properties.id);
  assert.deepEqual(ids(), ["fav-a", "other-b"]);
  context.HGMap.setFavoriteViewOnly(true);
  assert.deepEqual(ids(), ["fav-a"]);
  context.HGMap.setFavoriteMarkerStyle("star");
  assert.equal(context.HGMap.getFavoriteMarkerStyle(), "star");
  assert.ok(allMarkers.some(marker => marker.element.children.some(el => el.className === "hg-place-favorite-symbol")));
  favorites.clear();
  context.HGMap.refreshMarkers();
  assert.deepEqual(ids(), [], "tom favorittliste må fjerne gamle markører");
  context.HGMap.setFavoriteViewOnly(false);
  assert.deepEqual(ids(), ["fav-a", "other-b"]);
});


test("overview dots cover detail places below 9.8 independently of touch renderer", () => {
  for (const code of [source, legacy, dist]) {
    assert.match(code, /const L_OVERVIEW_DOTS = "hg-places-overview-dots"/);
    assert.match(code, /REQUIRED_PLACE_LAYERS = \[L_OVERVIEW_DOTS,/);
    const layer = code.match(/id: L_OVERVIEW_DOTS,[\s\S]*?\n\s*\}\);/)?.[0] || "";
    assert.match(layer, /maxzoom: PLACE_DETAIL_MIN_ZOOM/);
    assert.match(layer, /filter: PLACE_DETAIL_LOD_FILTER/);
    assert.match(layer, /"circle-radius": \["interpolate", \["linear"\], \["zoom"\], 0, 2\.2/);
    assert.doesNotMatch(layer, /useNativeTouchDetailMarkers/);
    assert.match(layer, /favoriteSymbolMode\(\) \? "none" : "visible"/);
    assert.doesNotMatch(layer, /isBadgeMarkerMode/);
    assert.match(code, /setLayoutProperty\(L_OVERVIEW_DOTS, "visibility"/);
  }
});


test("KART-09 uses a shared invisible 44px touch target and nearest visible place", () => {
  for (const [name, code] of [["source", source], ["legacy", legacy], ["dist", dist]]) {
    const from=code.indexOf("function getPlaceFeatureFromEvent(");
    const to=code.indexOf("function bindPlaceLayerHandlers(",from);
    assert.ok(from>=0&&to>from);
    const point=(id,x,y,layer="detail",lod="detail",trust="verified")=>({properties:{id,mapLod:lod,coordinateTrust:trust},geometry:{type:"Point",coordinates:[x,y]},layer:{id:layer}});
    const marker=(x,y,size=8,opacity="1",labelOnly=false)=>({element:{style:{opacity},isConnected:true,classList:{contains:()=>labelOnly},getBoundingClientRect:()=>({left:x-size/2+10,right:x+size/2+10,top:y-size/2+20,bottom:y+size/2+20,width:size,height:size})}});
    const run=({areas=[],details=[],features=[],zoom=13,native=true,touch=true,x=100,y=100,missingStyle=false,failQuery=false,originalEvent={pointerType:touch?"touch":"mouse"}}={})=>{
      let queried;
      const MAP={getCanvas:()=>({getBoundingClientRect:()=>({left:10,top:20,width:400,height:400})}),getZoom:()=>zoom,project:([x,y])=>({x,y}),queryRenderedFeatures:(area)=>{queried=area;if(failQuery)throw Error("style");return features}};
      const pick=vm.runInNewContext(code.slice(from,to)+"\ngetPlaceFeatureFromEvent", {MAP,START:{zoom:13},placeAreaMarkers:new Map(areas),placeDetailMarkers:new Map(details),getPointFromOriginalEvent:()=>null,PLACE_TAP_TOLERANCE_PX:22,PLACE_HIT_LAYERS:["area","detail","overview"],PLACE_HIT_PRIORITY:["area","detail","overview"],hasLayer:()=>!missingStyle,useNativeTouchDetailMarkers:()=>native,favoriteSymbolMode:()=>false,L_OVERVIEW_DOTS:"overview",PLACE_DETAIL_MIN_ZOOM:9.8,PLACE_MAP_LOD_DETAIL:"detail"});
      const result=pick({point:{x,y},originalEvent});
      return {id:result&&result.properties.id,queried};
    };
    assert.equal(run({details:[["a",marker(122,100)]]}).id,"a",name+" boundary");
    assert.equal(run({details:[["a",marker(123,100)]]}).id,null,name+" outside");
    assert.equal(run({details:[["a",marker(120,120)]]}).id,null,name+" no square-corner false hit");
    assert.equal(run({details:[["a",marker(122,100)]],touch:false}).id,null,name+" mouse stays exact");
    assert.equal(run({details:[["a",marker(104,100)]],touch:false}).id,"a",name+" exact mouse");
    assert.equal(run({areas:[["area",marker(115,100)]],details:[["detail",marker(104,100)]]}).id,"detail",name+" nearest overrides area");
    assert.equal(run({details:[["z",marker(110,100)],["a",marker(90,100)]]}).id,"a",name+" stable tie");
    assert.equal(run({details:[["a",marker(90,100)],["z",marker(110,100)]]}).id,"a");
    assert.equal(run({details:[["hidden",marker(100,100,8,"0")],["a",marker(110,100)]]}).id,"a");
    assert.equal(run({details:[["a",marker(120,100)]],missingStyle:true}).id,"a",name+" cold style DOM");
    assert.equal(run({details:[["a",marker(120,100)]],failQuery:true}).id,"a",name+" style query throws");
    assert.equal(run({features:[point("hidden",100,100)],native:true}).id,null,name+" invisible native vector");
    assert.equal(run({features:[point("a",121,100)],native:false}).id,"a",name+" desktop touch");
    assert.equal(run({features:[point("a",123,100)],native:false}).id,null);
    assert.equal(run({features:[point("area",110,100,"area","area"),point("detail",103,100)],areas:[["area",marker(110,100)]],native:false}).id,"detail");
    assert.equal(run({features:[point("a",110,100,"overview")],zoom:8}).id,"a",name+" overview tap");
    assert.equal(run({features:[point("a",110,100,"overview")],zoom:13}).id,null);
    assert.equal(run({features:[point("a",100,100,"detail","detail","invalid")],native:false}).id,null);
    assert.equal(run({details:[["label",marker(100,100,8,"1",true)]],features:[point("a",110,100)],native:false}).id,"a");
    assert.equal(run({details:[["art",marker(129,100,68)]]}).id,"art",name+" large art keeps visible footprint");
    assert.equal(run({details:[["a",marker(120,100)]],originalEvent:{pointerType:"pen"}}).id,"a");
    assert.equal(JSON.stringify(run({}).queried),JSON.stringify([[78,78],[122,122]]));
  }
});

test("KART-09 native and canvas clicks share the same gesture and duplicate guard", () => {
  for (const [name, code] of [["source", source], ["legacy", legacy], ["dist", dist]]) {
    const from=code.indexOf("function bindPlaceLayerHandlers(");
    const to=code.indexOf("function moveMarkersOnTop(",from);
    const logic=code.slice(from,to).replace("(window as any)","window");
    function fixture() {
      let now=1000,opened=[];
      const capture=new Map(),released=new Map(),mapEvents=new Map();
      const container={addEventListener:(name,fn,opts)=>{assert.equal(opts.capture,true);capture.set(name,fn)},removeEventListener:(name)=>capture.delete(name)};
      const win={addEventListener:(name,fn,opts)=>{assert.equal(opts.capture,true);released.set(name,fn)},removeEventListener:(name)=>released.delete(name)};
      const canvas={style:{},addEventListener(){throw Error("must capture native markers too")}};
      const MAP={getCanvas:()=>canvas,getCanvasContainer:()=>container,on:(event,...args)=>{if(args.length===1)mapEvents.set(event,args[0])},off:(event)=>mapEvents.delete(event)};
      const bind=vm.runInNewContext(logic+"\nbindPlaceLayerHandlers",{MAP,window:win,PLACES:[],Date:{now:()=>now},L_AREA_HIT:"area",L_HIT:"detail",hasLayer:()=>true,PLACE_GESTURE_COOLDOWN_MS:180,PLACE_POINTER_MOVE_TOLERANCE_PX:7,getPlaceFeatureFromEvent:()=>({properties:{id:"a"}}),useNativeTouchDetailMarkers:()=>true,onPlaceClick:id=>opened.push(id)});
      bind();bind();
      assert.equal(capture.size,2);
      assert.equal(released.size,2);
      const event=(pointerId=1,x=100,y=100,isPrimary=true)=>({pointerId,clientX:x,clientY:y,pointerType:"touch",isPrimary,preventDefault(){},stopPropagation(){}});
      return {opened,capture,mapEvents,advance:()=>now+=200,down:(...args)=>capture.get("pointerdown")(event(...args)),move:(...args)=>capture.get("pointermove")(event(...args)),up:(...args)=>released.get("pointerup")(event(...args)),cancel:(...args)=>released.get("pointercancel")(event(...args)),nativeClick:()=>MAP.__hgPlaceHandlers.handlePlaceClick({originalEvent:event(),nativeId:"a"}),mapClick:()=>mapEvents.get("click")({originalEvent:event()})};
    }
    let f=fixture();f.down();f.up();f.nativeClick();f.mapClick();assert.deepEqual(f.opened,["a"],name+" native/canvas duplicate");
    f=fixture();f.down();f.move(1,111,100);f.up();f.nativeClick();assert.equal(f.opened.length,0,name+" drag native");
    f=fixture();f.down();f.down(2,120,120,false);f.up(2);f.up();f.mapClick();assert.equal(f.opened.length,0,name+" pinch");
    f=fixture();f.down();f.cancel();f.nativeClick();assert.equal(f.opened.length,0,name+" cancel");
    f=fixture();f.down();f.mapEvents.get("zoomstart")();f.up();f.mapEvents.get("zoomend")();f.nativeClick();assert.equal(f.opened.length,0,name+" zoom");
    f.advance();f.down();f.up();f.mapClick();assert.deepEqual(f.opened,["a"],name+" next deliberate tap");
    f=fixture();f.down();f.nativeClick();assert.equal(f.opened.length,0,name+" active pointer");
    f=fixture();f.down();f.move(1,106,100);f.up();f.nativeClick();assert.deepEqual(f.opened,["a"],name+" small natural movement");
    f=fixture();f.down();f.up(99);f.nativeClick();assert.equal(f.opened.length,0,name+" unrelated release cannot clear active touch");
    f=fixture();f.down();f.up(1,900,900);f.advance();f.down();f.up();f.mapClick();assert.deepEqual(f.opened,["a"],name+" release outside map permits subsequent tap");
    assert.match(code,/handlePlaceClick\(\{ originalEvent: event, nativeId: id \}\)/);
  }
});

import "./map-glow-expression.test.mjs";


test("glow opacity keeps zoom at the top-level MapLibre expression", () => {
  for (const [name, code] of [["source", source], ["legacy", legacy], ["dist", dist]]) {
    const grab = (fn) => {
      const start=code.indexOf("function "+fn+"(");
      assert.ok(start>=0,name+": missing "+fn);
      const next=code.indexOf("\n"+(name==="source"?"  ":"    ")+"function ",start+1);
      assert.ok(next>start,name+": function end "+fn);
      return code.slice(start,next).replace("opacity?: number | unknown[]","opacity");
    };
    const program=grab("getPlaceDetailVisibility")+"\n"+grab("getPlaceGlowPaint")+"\n({paint:getPlaceGlowPaint,fade:getPlaceDetailVisibility})";
    for (const standard of [true,false]) {
      const {paint:get,fade}=vm.runInNewContext(program,{PLACE_DETAIL_MIN_ZOOM:9.8,PLACE_DETAIL_FULL_ZOOM:12.7,isStandardMapStyle:()=>standard});
      assert.deepEqual(JSON.parse(JSON.stringify(fade())),["interpolate",["linear"],["zoom"],9.8,0,12.7,1]);
      const expression=JSON.parse(JSON.stringify(get(false)["circle-opacity"]));
      assert.deepEqual(expression.slice(0,5),["interpolate",["linear"],["zoom"],9.8,0]);
      assert.equal(expression[5],12.7);
      assert.equal(expression[6][0],"*");
      assert.equal(JSON.stringify(expression[6]).includes('"zoom"'),false);
      assert.deepEqual(expression[6][1],standard?["case",["in",["get","coordinateTrust"],["literal",["review","unknown"]]],0.12,0.24]:0.45);
      assert.deepEqual(expression[6][2],["case",["boolean",["feature-state","illustrated"],false],0,1]);
      assert.deepEqual(JSON.parse(JSON.stringify(get(true)["circle-opacity"])),expression[6]);
    }
  }
});

import "./map-marker-image-frame.test.mjs";


test("new dot defaults survive the old saved badge mode and high zoom cannot force badges", () => {
  for (const [name, code] of [["TypeScript", source], ["legacy", legacy], ["web", dist]]) {
    assert.match(code, /MARKER_MODE_STORAGE_KEY = "hg_map_marker_mode_v2"/, name);
    assert.match(code, /let markerMode = "dots"/, name);
    assert.doesNotMatch(code, /isBadgeMarkerMode\(\) \|\| zoom >= PLACE_DETAIL_BADGE_MIN_ZOOM/, name+": no forced high-zoom badges");
    assert.match(code, /!favoriteViewOnly && markerMode === "badges"/, name);
    assert.match(code, /!showLogo && !showStandard && !favoriteSymbolMode\(\) && isBadgeMarkerMode\(\)/, name);
    assert.match(code, /const badgeSrc = .*isBadgeMarkerMode\(\)/, name);
  }
  const picker=read("js/ui/home-favorite-map-picker.js");
  assert.match(picker, /\["dots", "●", "Prikker"\]/);
  assert.doesNotMatch(picker, /\["badges",/);
  assert.match(source, /let favoriteMarkerStyle = "dots"/);
  assert.match(source, /favoriteMarkerStyle = FAVORITE_SYMBOLS\[storedStyle\] \? storedStyle : "dots"/);
});

test("actual shipped area/detail marker sizing prefers loaded art, then standards, then native dots at all zooms", () => {
  for (const code of [legacy, dist]) {
    const area = code.slice(code.indexOf('function updatePlaceAreaDomMarkerSizes()'),code.indexOf('function mapLogoVisible('));
    const detail = code.slice(code.indexOf('function updateNativeDetailDotSizes()'),code.indexOf('function syncPlaceDetailDomMarkers('));
    const standard = code.slice(code.indexOf('function mapStandardIconSize('), code.indexOf('function mapLogoFallbackSide('));
    let zoom=8, mode='dots', favorites=false, native=true;
    const mk=(standard=false,gold=false)=>{
      const classes=new Set();return {gold,visited:false,badgeImage:{complete:true,naturalWidth:64,dataset:{}},standardImage:standard?{complete:true,naturalWidth:64}:null,element:{classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k)}},style:{}},classes};
    };
    const dot=mk(),std=mk(true),gold=mk(true,true),entries=new Map([['dot',dot],['standard',std],['gold',gold]]);
    const ctx={MAP:{getZoom:()=>zoom},START:{zoom:13},placeAreaMarkers:entries,placeDetailMarkers:entries,lastPlaceMarkerFeatures:[],PLACE_MAP_LOGO_MIN_ZOOM:11.5,
      get favoriteViewOnly(){return favorites;},isBadgeMarkerMode:()=>mode==='badges'&&!favorites,favoriteSymbolMode:()=>false,
      selectMapLogoEntries:(arr,_,z)=>new Map(arr.filter(e=>e.gold&&z>=11.5&&!favorites).map(e=>[e,70])),
      mapBadgeDiameter:()=>38,nativeDetailBadgeDiameter:()=>38,nativeDetailDotDiameter:()=>10,interpolatePlaceAreaMarkerSide:()=>9, syncMapLogoFeatureState(){},useNativeTouchDetailMarkers:()=>native,scheduleNativeDetailLabelLayout(){}};
    const f=vm.runInNewContext(area+standard+detail+'\n({area:updatePlaceAreaDomMarkerSizes,detail:updateNativeDetailDotSizes})',ctx);
    for (const z of [8,11.4,11.5,15.8,18]) {
      zoom=z; mode='dots'; favorites=false;
      for(const update of [f.area,f.detail]) {
        update(); assert.equal(dot.classes.has('has-category-badge'),false,'fallback stays dot at '+z);
        assert.equal(dot.classes.has('has-standard-map-icon'),false);
        assert.equal(dot.classes.has('has-place-illustration'),false);
        assert.equal(std.classes.has('has-category-badge'),false);
        assert.equal(std.classes.has('has-standard-map-icon'),z>=11.5);
        assert.equal(gold.classes.has('has-place-illustration'),z>=11.5);
        assert.equal(gold.classes.has('has-category-badge'),false);
        assert.equal(gold.classes.has('has-standard-map-icon'),false);
      }
    }
    favorites=true;f.area();f.detail();assert.ok([...entries.values()].every(e=>!e.classes.has('has-category-badge')&&!e.classes.has('has-place-illustration')&&!e.classes.has('has-standard-map-icon')));
    // Dormant explicit legacy mode remains reversible; only a deliberate opt-in can show badges.
    favorites=false;mode='badges';f.area();f.detail();assert.ok(dot.classes.has('has-category-badge'));mode='dots';f.area();f.detail();assert.ok(!dot.classes.has('has-category-badge'));
  }
});
