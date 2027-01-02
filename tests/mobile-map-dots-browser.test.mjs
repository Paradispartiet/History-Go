import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, webkit } from "playwright";
import http from "node:http";

// Run the actual browser bundle, not a VM approximation, through cold start
// with a zero-sized/hidden map and then a Detaljert style switch.
const bundle = readFileSync(new URL("../js/map.js", import.meta.url), "utf8");
const mapViewCode = readFileSync(new URL("../js/views/MapView.js", import.meta.url), "utf8");
const displayPilot = JSON.parse(readFileSync(new URL("../data/places/places_index.json", import.meta.url), "utf8"))
  .filter(place => ["lisbon_pink_street", "lisbon_praca_do_municipio", "lambertseter_gard"].includes(place.id));
assert.equal(displayPilot.length, 3);

const mapCss = readFileSync(new URL("../css/map.css", import.meta.url), "utf8");
const fixture = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;width:100%;height:100%}#map{position:relative;width:100%;height:100%;background:#f3efe5;overflow:hidden}.maplibregl-marker{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}</style></head><body class="hg-app"><div id="map"></div><div class="map-controls"></div></body></html>';
const server = http.createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(fixture);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
let browser;
try {
  for (const engine of [chromium, webkit]) {
    browser = await engine.launch({ headless: true });
    // iPad Pro landscape can exceed the tablet-width breakpoint.
    for (const { width, touch } of [
      { width: 390, touch: true },
      { width: 820, touch: true },
      { width: 1024, touch: true },
      { width: 1194, touch: true },
      { width: 1366, touch: true },
      { width: 1440, touch: false }
    ]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: touch });
    await page.goto("http://127.0.0.1:" + address.port + "/");
    await page.addStyleTag({ content: mapCss });
    await page.evaluate(() => {
      const container = document.getElementById("map");
      window.maplibregl = {
        NavigationControl: class {},
        Map: class {
          constructor() {
            this.layers = new Map();
            this.sources = new Map();
            this.handlers = new Map();
            this.styleReady = false;
            this.zoom = 13;
            this.nativeMarkers = [];
            this.container = container;
            window.__testMap = this;
          }
          on(type, callback) {
            if (typeof callback !== "function") return;
            const handlers = this.handlers.get(type) || [];
            handlers.push(callback);
            this.handlers.set(type, handlers);
          }
          off(type, callback) {
            this.handlers.set(type, (this.handlers.get(type) || []).filter(fn => fn !== callback));
          }
          emit(type) { for (const callback of this.handlers.get(type) || []) callback(); }
          resize() { this.wasResized = true; }
          getZoom() { return this.zoom; }
          getBounds() { return { contains: () => this.wasResized === true }; }
          getCenter() { return { lng: 10.75, lat: 59.91 }; }
          getCanvas() { return this.container; }
          getStyle() { return { layers: [] }; }
          isStyleLoaded() { return this.styleReady; }
          queryRenderedFeatures() { return []; }
          getLayer(id) { return this.layers.get(id) || null; }
          addLayer(obj) { this.layers.set(obj.id, obj); }
          setLayoutProperty(id, key, value) { this.layers.get(id).layout[key] = value; }
          removeLayer(id) { this.layers.delete(id); }
          getSource(id) { return this.sources.get(id) || null; }
          addSource(id, config) {
            this.sources.set(id, { ...config, setData(data) { this.data = data; } });
          }
          removeSource(id) { this.sources.delete(id); }
          moveLayer() {}
          addControl() {}
          setStyle(url) {
            this.lastStyle = url;
            this.styleReady = false;
            this.layers.clear();
            this.sources.clear();
          }
          finishStyle() {
            this.styleReady = true;
            this.emit("style.load");
            this.emit("load");
            this.emit("idle");
          }
        },
        Marker: class {
          constructor({ element }) {
            this.element = element;
            element.classList.add("maplibregl-marker");
            this.setCount = 0;
          }
          setLngLat(coords) { this.coords = coords; this.setCount++; return this; }
          addTo(map) {
            this.map = map;
            map.nativeMarkers.push(this);
            map.container.appendChild(this.element);
            return this;
          }
          remove() { this.element.remove(); }
        }
      };
      localStorage.clear();
      window.HG_MAPTILER_KEY = "test-only";
    });
    await page.addScriptTag({ content: bundle });
    await page.evaluate(() => {
      window.HGMap.initMap();
      window.HGMap.setPlaces([{
        id: "torggata", name: "Torggata", category: "by",
        lat: 59.917, lon: 10.7533, r: 180
      }, {
        id: "sentrum-area", name: "Sentrum", category: "by",
        placeScope: "area", mapLod: "area", lat: 59.916, lon: 10.75, r: 500
      }]);
    });
    const usesNativeDots = width <= 1199 || touch;
    const settleLabels = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await settleLabels();
    const first = await page.evaluate(() => {
      const el = document.querySelector(".hg-place-detail-marker");
      const rect = el?.getBoundingClientRect();
      const css = el ? getComputedStyle(el) : null;
      return {
        count: document.querySelectorAll(".hg-place-detail-marker").length,
        width: rect?.width, opacity: css?.opacity,
        outline: css?.borderTopColor,
        name: el?.querySelector(".hg-place-detail-label")?.textContent,
        nameDisplay: el?.querySelector(".hg-place-detail-label")?.style.display,
        nameColor: el?.querySelector(".hg-place-detail-label") ? getComputedStyle(el.querySelector(".hg-place-detail-label")).color : null,
        nameTextTransform: el?.querySelector(".hg-place-detail-label") ? getComputedStyle(el.querySelector(".hg-place-detail-label")).textTransform : null,
        nameFontFamily: el?.querySelector(".hg-place-detail-label") ? getComputedStyle(el.querySelector(".hg-place-detail-label")).fontFamily : null,
        nameFontWeight: el?.querySelector(".hg-place-detail-label") ? getComputedStyle(el.querySelector(".hg-place-detail-label")).fontWeight : null,
        nameShadow: el?.querySelector(".hg-place-detail-label") ? getComputedStyle(el.querySelector(".hg-place-detail-label")).textShadow : null,
        nameBackground: el?.querySelector(".hg-place-detail-label") ? getComputedStyle(el.querySelector(".hg-place-detail-label")).backgroundColor : null,
        namePadding: el?.querySelector(".hg-place-detail-label") ? getComputedStyle(el.querySelector(".hg-place-detail-label")).padding : null,
        markerCssPosition: css?.position,
        nameCssPosition: el?.querySelector(".hg-place-detail-label")
          ? getComputedStyle(el.querySelector(".hg-place-detail-label")).position : null,
        vector: !!window.__testMap.getLayer("hg-places-dots")
      };
    });
    assert.equal(first.count, usesNativeDots ? 1 : 0, "dot before style.load, width=" + width);
    if (usesNativeDots) {
      assert.ok(first.width >= 3 && first.width <= 7, "compact dot visible on phone and iPad at zoom 13");
      assert.equal(first.opacity, "1");
      assert.notEqual(first.outline, "rgb(255, 255, 255)", "contrasting outline");
      assert.equal(first.vector, false, "native renderer does not await vector style");
      assert.equal(first.name, "Torggata", "a visible place name must accompany native dots");
      assert.equal(first.nameDisplay, "none", "touch name must stay hidden below zoom 15 before style.load");
      assert.equal(first.nameColor, "rgb(0, 0, 0)", "phone and iPad names must render in actual black, not white");
      assert.equal(first.nameTextTransform, "none", "phone and iPad must preserve mixed-case place names for readability");
      assert.match(first.nameFontFamily, /Open Sans/);
      assert.equal(first.nameFontWeight, "500");
      assert.equal(first.nameShadow, "none", "place name must not have the white halo that made text look white");
      assert.equal(first.nameBackground, "rgba(0, 0, 0, 0)", "touch labels must not have a visible background");
      assert.equal(first.namePadding, "0px", "touch labels must not have a padded box");
      assert.equal(first.nameCssPosition, "absolute", "label is anchored to marker without changing dot size");
      assert.equal(first.markerCssPosition, "absolute", "MapLibre must retain absolute coordinates");
    }
    await page.evaluate(() => {
      window.__originalDot = document.querySelector(".hg-place-detail-marker");
      window.__testMap.finishStyle();
    });
    const area = await page.evaluate(() => {
      const el = document.querySelector(".hg-place-area-marker");
      const style = el ? getComputedStyle(el) : null;
      return { count: document.querySelectorAll(".hg-place-area-marker").length,
        width: el ? Number.parseFloat(el.style.width) : 0,
        radius: style?.borderRadius, border: style?.borderTopWidth, zIndex: style?.zIndex };
    });
    assert.equal(area.count, 1, "area square must remain visible on touch and desktop");
    assert.ok(area.width >= 9, "area square must be legible on mobile");
    assert.equal(area.radius, "0px", "area marker stays square");
    assert.equal(area.border, "2px");
    assert.equal(area.zIndex, "12", "area square stays above nearby dots");
    const firstStyle = await page.evaluate(() => ({
      visibility: window.__testMap.getLayer("hg-places-dots")?.layout?.visibility,
      dotCount: document.querySelectorAll(".hg-place-detail-marker").length,
      vectorLabelVisibility: window.__testMap.getLayer("hg-places-label")?.layout?.visibility,
      detailTextTransform: window.__testMap.getLayer("hg-places-label")?.layout?.["text-transform"],
      areaTextTransform: window.__testMap.getLayer("hg-place-areas-label")?.layout?.["text-transform"],
      detailFont: window.__testMap.getLayer("hg-places-label")?.layout?.["text-font"],
      areaFont: window.__testMap.getLayer("hg-place-areas-label")?.layout?.["text-font"],
      areaMinZoom: window.__testMap.getLayer("hg-place-areas-label")?.minzoom,
      detailMinZoom: window.__testMap.getLayer("hg-places-label")?.minzoom
    }));
    assert.equal(firstStyle.detailTextTransform, "none");
    assert.deepEqual(firstStyle.detailFont, ["Open Sans Regular", "Arial Unicode MS Regular"]);
    assert.equal(firstStyle.areaTextTransform, "none");
    assert.deepEqual(firstStyle.areaFont, ["Open Sans Semibold", "Arial Unicode MS Regular"]);
    assert.equal(firstStyle.areaMinZoom, 15, "area names appear earlier at zoom 15");
    assert.equal(firstStyle.detailMinZoom, 15, "detail names appear earlier at zoom 15");
    assert.equal(firstStyle.visibility, usesNativeDots ? "none" : "visible");
    assert.equal(firstStyle.dotCount, usesNativeDots ? 1 : 0);
    assert.equal(firstStyle.vectorLabelVisibility, "none",
      "do not overlap native touch names with duplicate WebGL labels");
    if (usesNativeDots) {
      const zoomSizes = await page.evaluate(async () => {
        const map = window.__testMap;
        const dot = document.querySelector(".hg-place-detail-marker");
        const widths = [];
        const nameDisplay = [];
        for (const zoom of [10, 12, 14, 15.9, 16, 17]) {
          map.zoom = zoom;
          map.emit("zoom");
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          widths.push(Number(dot.style.width.replace("px", "")));
          nameDisplay.push(dot.querySelector(".hg-place-detail-label")?.style.display);
        }
        return { widths, nameDisplay, setCount: map.nativeMarkers.find(m =>
          m.element.classList.contains("hg-place-detail-marker")).setCount };
      });
      assert.ok(zoomSizes.widths.every((v, i, a) => i === 0 || v > a[i - 1]),
        "dots grow smoothly when zooming in on phone and iPad");
      assert.ok(zoomSizes.widths[0] < 5 && zoomSizes.widths.at(-1) <= 8.5,
        "dots shrink into smaller points when zoomed out");
      assert.equal(zoomSizes.setCount, 1, "zoom does not reposition or recreate markers");
      assert.deepEqual(zoomSizes.nameDisplay, ["none", "none", "none", "block", "block", "block"],
        "place names show from zoom 15 without marker recreation");

      await page.evaluate(() => {
        window.HGMap.resize();
        window.HGMap.refreshMarkers();
        document.querySelector('.hg-map-style-btn[data-mode="satellite"]').click();
        if (!window.__testMap.lastStyle?.includes("maptiler.com")) {
          throw new Error("Detaljert click never requested a real style switch");
        }
        window.__testMap.finishStyle();
        window.HGMap.refreshMarkers();
      });
      await settleLabels();
      const after = await page.evaluate(() => ({
        sameDot: document.querySelector(".hg-place-detail-marker") === window.__originalDot,
        count: document.querySelectorAll(".hg-place-detail-marker").length,
        calls: window.__testMap.nativeMarkers.find(m =>
          m.element.classList.contains("hg-place-detail-marker")).setCount,
        visibility: window.__testMap.getLayer("hg-places-dots")?.layout?.visibility,
        label: document.querySelector(".hg-place-detail-marker .hg-place-detail-label")?.textContent,
        labelVisible: document.querySelector(".hg-place-detail-marker .hg-place-detail-label")?.style.display,
        labelColor: getComputedStyle(document.querySelector(".hg-place-detail-marker .hg-place-detail-label")).color
      }));
      assert.deepEqual(after, {
        sameDot: true, count: 1, calls: 1, visibility: "none",
        label: "Torggata", labelVisible: "block", labelColor: "rgb(0, 0, 0)"
      },
        "style changes must not blink or duplicate dots at width=" + width);
    }
    // The real application bundle uses an independent low-zoom layer even on touch.
    const overview = await page.evaluate(() => {
      const map = window.__testMap;
      const result = [];
      for (const mode of ["badges", "dots"]) {
      window.HGMap.setMarkerMode(mode);
      for (const zoom of [0, 2, 5, 8, 9.79, 9.8, 12]) {
        map.zoom = zoom;
        map.emit("zoom");
        map.emit("zoomend");
        window.HGMap.refreshMarkers();
        const layer = map.getLayer("hg-places-overview-dots");
        const source = map.getSource("hg-places");
        result.push({ mode, zoom, visible: layer.layout.visibility === "visible" && zoom < layer.maxzoom, filter:layer.filter, hasDetail:source.data.features.some(f=>f.properties.id==="torggata") });
      }
      }
      return result;
    });
    assert.equal(overview.length, 14);
    for (const level of overview) {
      assert.equal(level.visible, level.zoom < 9.8, "overview/detail handover in " + level.mode + " at " + level.zoom);
      assert.equal(level.hasDetail,true,"isolated detail stays in source");
      assert.deepEqual(level.filter,["==",["get","mapLod"],"detail"]);
    }
    // In the real Chromium/WebKit bundle and each existing viewport, the
    // explicitly approved digital markers must differ from (and not mutate) GPS.
    await page.addScriptTag({ content: mapViewCode });
    const lisboa = await page.evaluate(places => {
      window.PLACES = places;
      const originalGps = places.map(p => [p.id,p.lat,p.lon,p.r]);
      window.HGMap.setPlaces(places);
      const map=window.__testMap;
      map.zoom=17;
      map.emit("zoom"); window.HGMap.refreshMarkers();
      const vectors = map.getSource("hg-places").data.features.map(f => ({
        id:f.properties.id,coordinates:f.geometry.coordinates,displayOnly:f.properties.mapDisplayOnly,
        trust:f.properties.coordinateTrust
      }));
      const native = map.nativeMarkers.filter(m=>m.element.isConnected && places.some(p=>p.id===m.element.dataset.placeId))
        .map(m=>({id:m.element.dataset.placeId,coordinates:m.coords}));
      map.isMoving=()=>false;
      let flights=0;map.flyTo=()=>flights++;
      let opened=null;window.openPlaceCard=p=>{opened=p.id};
      window.HGPlaceOpen={preload:async()=>null};
      const cameraChecks=[];
      for(const pilot of places){
        const target=pilot.mapDisplayCoordinate;
        map.getCenter=()=>({lat:target.lat,lng:target.lon});
        opened=null;flights=0;
        const openedOk=window.HGMapView.openPlace(pilot.id);
        cameraChecks.push({id:pilot.id,flights,opened,openedOk});
      }
      return {vectors,native,originalGps,afterGps:places.map(p=>[p.id,p.lat,p.lon,p.r]),cameraChecks};
    },displayPilot);
    assert.equal(lisboa.vectors.length,3);
    for(const p of displayPilot){
      const expected=[p.mapDisplayCoordinate.lon,p.mapDisplayCoordinate.lat];
      const feature=lisboa.vectors.find(f=>f.id===p.id);
      assert.deepEqual(feature.coordinates,expected);
      assert.equal(feature.trust,"verified");assert.equal(feature.displayOnly,true);
      if(usesNativeDots)assert.deepEqual(lisboa.native.find(m=>m.id===p.id)?.coordinates,expected);
    }
    assert.deepEqual(lisboa.afterGps,lisboa.originalGps,"GPS fields must not change in the actual browser");
    for(const p of displayPilot) {
      const camera=lisboa.cameraChecks.find(c=>c.id===p.id);assert.ok(camera);
      assert.equal(camera.openedOk,true);assert.equal(camera.opened,p.id);
      assert.equal(camera.flights,0,"centered digital marker opens without a fly to the retired GPS point");
    }
    await page.close();
    }
    await browser.close();
    browser = null;
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
