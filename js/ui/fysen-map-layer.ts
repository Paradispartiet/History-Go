// Fysen catalog records are external map features, not canonical History Go Places.
type MapFeature = {
  type?: string;
  geometry: { type: string; coordinates: [number, number] };
  properties: { slug?: string; name?: string; address?: string; logoKey?: string; logoUrl?: string; };
};
type MapCatalog = { type: "FeatureCollection"; features: MapFeature[] };
type MapEvent = { point?: { x: number; y: number } };
type FysenMap = {
  getStyle: () => unknown;
  getLayer: (id: string) => unknown;
  getSource: (id: string) => unknown;
  hasImage: (id: string) => boolean;
  addImage: (id: string, image: ImageData, options: { pixelRatio: number }) => unknown;
  addSource: (id: string, source: Record<string, unknown>) => unknown;
  addLayer: (layer: Record<string, unknown>) => unknown;
  setFilter: (id: string, filter: unknown[]) => unknown;
  removeLayer: (id: string) => unknown;
  removeSource: (id: string) => unknown;
  on: (event: string, handler: (event: MapEvent) => void) => unknown;
  off: (event: string, handler: (event: MapEvent) => void) => unknown;
  queryRenderedFeatures: (point: unknown, options: { layers: string[] }) => MapFeature[];
  project: (coordinates: [number, number]) => { x: number; y: number };

};
type FysenPopup = {
  remove: () => unknown;
  setLngLat: (coords: [number, number]) => FysenPopup;
  setDOMContent: (node: HTMLElement) => FysenPopup;
  addTo: (map: FysenMap) => FysenPopup;
};
type FysenWindow = Omit<Window, "HGMap" | "maplibregl"> & {
  HGMap?: { getMap?: () => FysenMap | null };
  showToast?: (message: string) => unknown;
  maplibregl?: { Popup: new (options: { closeButton: boolean; maxWidth: string }) => FysenPopup };
  HGFysenMap?: { isEnabled: () => boolean; setEnabled: (value: boolean) => Promise<boolean>; decorateOptions: typeof decorateOptions; parseCatalog: typeof parseCatalog };
};
const win = window as unknown as FysenWindow;

const DATA_URL = "https://raw.githubusercontent.com/fysenApp/fysen/fysen-public-restaurant-map/restaurants.json";
const APP_URL = "https://fysen.vercel.app/";
const SOURCE = "hg-fysen-restaurants";
const POINTS = "hg-fysen-points";
const LABELS = "hg-fysen-labels";
const LOGOS = "hg-fysen-logos";
const layers = [LABELS, LOGOS, POINTS];
let enabled = false;
let loading = false;
let generation = 0;
let request: AbortController | null = null;
let catalog: MapCatalog | null = null;
let boundMap: FysenMap | null = null;
let popup: FysenPopup | null = null;
const logoCache = new Map<string, ImageData>();
const pendingLogos = new Set<string>();
const failedLogos = new Set<string>();
let filterSource: unknown = null;
let filterSignature: string | null = null;

function validText(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}
function parseCatalog(raw: unknown): MapCatalog {
  if (!raw || typeof raw !== "object") throw new Error("Invalid Fysen catalog");
  const data = raw as Record<string, unknown>;
  if (data?.schemaVersion !== 1 || data.source !== "fysen-catalog" || data.city !== "Oslo" ||
      typeof data.sourceCommit !== "string" || !/^[a-f0-9]{40}$/.test(data.sourceCommit) ||
      typeof data.catalogCount !== "number" || !Number.isSafeInteger(data.catalogCount) || data.catalogCount < 1 || data.catalogCount > 10000 ||
      !Array.isArray(data.restaurants) || !data.restaurants.length ||
      data.restaurants.length > data.catalogCount) throw new Error("Invalid Fysen catalog");
  const seen = new Set<string>();
  const features = data.restaurants.map((rawRow: unknown): MapFeature => {
    if (!rawRow || typeof rawRow !== "object") throw new Error("Invalid Fysen restaurant");
    const row = rawRow as Record<string, unknown>;
    if (!validText(row?.slug, 160) || !/^[a-z0-9][a-z0-9-]*$/.test(row.slug) ||
        seen.has(row.slug) || !validText(row.name, 240) || !validText(row.address, 500) ||
        typeof row.latitude !== "number" || !Number.isFinite(row.latitude) || row.latitude < 59.7 || row.latitude > 60.2 ||
        typeof row.longitude !== "number" || !Number.isFinite(row.longitude) || row.longitude < 10.4 || row.longitude > 11.1) {
      throw new Error("Invalid Fysen restaurant");
    }
    seen.add(row.slug);
    const logoPath = typeof row.logoPath === "string" && /^\/restaurants\/[a-z0-9-]+\/logo\.(svg|png|webp|jpe?g)$/u.test(row.logoPath) ? row.logoPath : null;
    return {
      type: "Feature",
      geometry: { type: "Point", coordinates: [row.longitude, row.latitude] },
      properties: { slug: row.slug, name: row.name, address: row.address, ...logoPath ? { logoKey: "hg-fysen-logo:" + data.sourceCommit + ":" + logoPath, logoUrl: "https://raw.githubusercontent.com/fysenApp/fysen/" + data.sourceCommit + "/apps/web/public" + logoPath } : {} }
    };
  });
  return { type: "FeatureCollection", features };
}
function notify() {
  win.dispatchEvent(new CustomEvent("hg:fysen-map-change"));
}
function toast(message: string) { win.showToast?.(message); }
function removePopup() { popup?.remove(); popup = null; }
function clearLayers(map: FysenMap | null) {
  if (!map) return;
  for (const id of layers) if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(SOURCE)) map.removeSource(SOURCE);
  filterSource = null;
  filterSignature = null;
}
async function loadLogo(url: string): Promise<ImageData | null> {
  try {
    const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", mode: "cors", redirect: "error" });
    if (!response.ok) return null;
    const type = url.endsWith(".svg") ? "image/svg+xml" : url.endsWith(".png") ? "image/png" : /\.jpe?g$/.test(url) ? "image/jpeg" : "image/webp";
    const objectUrl = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type }));
    try {
      const img = new Image();
      img.src = objectUrl;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 48;
      const ctx = canvas.getContext("2d");
      if (!ctx || !img.naturalWidth || !img.naturalHeight) return null;
      ctx.beginPath();
      ctx.arc(24, 24, 23, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.clip();
      const scale = Math.min(38 / img.naturalWidth, 38 / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, (48 - w) / 2, (48 - h) / 2, w, h);
      return ctx.getImageData(0, 0, 48, 48);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}
function syncLogoFilters(map: FysenMap) {
  if (!catalog || !map.getLayer(LOGOS) || !map.getLayer(POINTS)) return;
  const source = map.getSource(SOURCE);
  const keys = new Set<string>();
  for (const feature of catalog.features) {
    const key = feature.properties.logoKey;
    if (key && map.hasImage(key)) keys.add(key);
  }
  const ready = [...keys].sort();
  const signature = ready.join("\n");
  if (filterSource === source && filterSignature === signature) return;
  const matches = ["in", ["get", "logoKey"], ["literal", ready]];
  map.setFilter(LOGOS, matches);
  map.setFilter(POINTS, ["!", matches]);
  filterSource = source;
  filterSignature = signature;
}
function syncLogoImages(map: FysenMap) {
  if (!catalog) return;
  const seen = new Set<string>();
  for (const feature of catalog.features) {
    const { logoKey, logoUrl } = feature.properties;
    if (!logoKey || !logoUrl || seen.has(logoKey)) continue;
    seen.add(logoKey);
    if (map.hasImage(logoKey)) continue;
    const cached = logoCache.get(logoUrl);
    if (cached) {
      try {
        map.addImage(logoKey, cached, { pixelRatio: 2 });
      } catch (error) {
        console.warn("[HGFysenMap] logo registration deferred", logoKey, error);
      }
      continue;
    }
    if (pendingLogos.has(logoUrl) || failedLogos.has(logoUrl)) continue;
    const ticket = generation;
    pendingLogos.add(logoUrl);
    void loadLogo(logoUrl).then(image => {
      pendingLogos.delete(logoUrl);
      if (image) logoCache.set(logoUrl, image);
      else if (ticket === generation) failedLogos.add(logoUrl);
      if (enabled) syncLayers();
    });
  }
}
function syncLayers() {
  const map = boundMap;
  if (!map || !enabled || !catalog || !map.getStyle?.()) return;
  try {
    if (!map.getSource(SOURCE)) {
      map.addSource(SOURCE, { type: "geojson", data: catalog, cluster: false });
    }
    if (!map.getLayer(POINTS)) map.addLayer({
      id: POINTS, type: "circle", source: SOURCE,
      paint: { "circle-color": "#3e985d", "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 3.5, 16, 5], "circle-stroke-color": "#fff", "circle-stroke-width": 1 }
    });
    if (catalog.features.some(feature => feature.properties.logoKey)) {
      if (!map.getLayer(LOGOS)) {
        map.addLayer({
          id: LOGOS, type: "symbol", source: SOURCE, filter: ["in", ["get", "logoKey"], ["literal", []]],
          layout: { "icon-image": ["get", "logoKey"], "icon-size": ["interpolate", ["linear"], ["zoom"], 10, 0.42, 16, 0.58], "icon-allow-overlap": true, "icon-ignore-placement": false, "icon-padding": 2 }
        });
        filterSignature = null;
      }
      syncLogoImages(map);
      syncLogoFilters(map);
    }
    if (!map.getLayer(LABELS)) map.addLayer({
      id: LABELS, type: "symbol", source: SOURCE, minzoom: 15,
      layout: { "text-field": ["get", "name"], "text-transform": "none", "text-font": ["Open Sans Regular", "Arial Unicode MS Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 15, 11, 18, 12.5], "text-anchor": "top", "text-offset": [0, 1.25], "text-max-width": 12, "text-allow-overlap": false, "text-ignore-placement": false, "text-padding": 3 },
      paint: { "text-color": "#173825", "text-halo-color": "#fff", "text-halo-width": 1 }
    });
  } catch (error) {
    // The next style.load/idle restores layers if a basemap is still loading.
    console.warn("[HGFysenMap] map layers not ready", error);
  }
}
function restoreLayers() {
  filterSignature = null;
  syncLayers();
}
function openRestaurant(feature: MapFeature) {
  const properties = feature.properties;
  if (!properties || !win.maplibregl?.Popup) return;
  removePopup();
  const card = document.createElement("div");
  card.className = "hg-fysen-map-popup";
  const heading = document.createElement("strong");
  heading.textContent = properties.name;
  const address = document.createElement("p");
  address.textContent = properties.address;
  const note = document.createElement("small");
  note.textContent = "Registrert i Fysen. Åpningstid og dagens meny er ikke bekreftet.";
  const link = document.createElement("a");
  link.href = APP_URL + "kart?restaurant=" + encodeURIComponent(properties.slug || "");
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Åpne Fysen ↗";
  card.append(heading, address, note, link);
  popup = new win.maplibregl.Popup({ closeButton: true, maxWidth: "270px" })
    .setLngLat(feature.geometry.coordinates).setDOMContent(card).addTo(boundMap);
}
function handleClick(event: MapEvent) {
  if (!enabled || !boundMap || !event.point) return;
  const map = boundMap;
  const activeLayers = [LOGOS, POINTS].filter(id => map.getLayer(id));
  if (!activeLayers.length) return;
  const point = event.point;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
  const candidates = map.queryRenderedFeatures([[point.x - 22, point.y - 22], [point.x + 22, point.y + 22]], { layers: activeLayers });
  let best: MapFeature | null = null;
  let distance = Infinity;
  for (const feature of candidates) {
    if (!feature.properties.slug || typeof map.project !== "function") continue;
    const center = map.project(feature.geometry.coordinates);
    const d = Math.hypot(center.x - point.x, center.y - point.y);
    if (!Number.isFinite(d) || d > 22) continue;
    if (d < distance || (d === distance && best && String(feature.properties.slug) < String(best.properties.slug))) {
      distance = d;
      best = feature;
    }
  }
  if (best) openRestaurant(best);
}
function bindMap(map: FysenMap) {
  if (boundMap === map) return;
  if (boundMap) {
    removePopup();
    clearLayers(boundMap);
    boundMap.off("style.load", restoreLayers);
    boundMap.off("idle", syncLayers);
    boundMap.off("click", handleClick);
  }
  boundMap = map;
  map.on("style.load", restoreLayers);
  map.on("idle", syncLayers);
  map.on("click", handleClick);
}
async function setEnabled(value: boolean): Promise<boolean> {
  if (!value) {
    if (!enabled && !loading) return false;
    generation += 1;
    request?.abort();
    request = null;
    enabled = false;
    loading = false;
    removePopup();
    clearLayers(boundMap);
    notify();
    return false;
  }
  if (enabled || loading) return enabled;
  failedLogos.clear();
  const map = win.HGMap?.getMap?.();
  if (!map) { toast("Kartet er ikke tilgjengelig ennå."); return false; }
  const ticket = ++generation;
  loading = true;
  notify();
  try {
    if (!catalog) {
      request = new AbortController();
      const response = await fetch(DATA_URL, {
        method: "GET", credentials: "omit", referrerPolicy: "no-referrer",
        mode: "cors", redirect: "error", signal: request.signal
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const parsed = parseCatalog(await response.json());
      if (ticket !== generation) return false;
      catalog = parsed;
    }
    if (ticket !== generation) return false;
    bindMap(map);
    enabled = true;
    loading = false;
    request = null;
    syncLayers();
    notify();
    toast(catalog.features.length + " restauranter fra Fysen");
    return true;
  } catch (error) {
    if (ticket !== generation) return false;
    enabled = false;
    loading = false;
    request = null;
    console.warn("[HGFysenMap] catalog unavailable", error);
    notify();
    toast("Fysen-kartet er ikke tilgjengelig akkurat nå.");
    return false;
  }
}
function foodLogo() {
  const img = document.createElement("img");
  img.className = "hg-map-category-logo";
  img.src = "bilder/merker/fysen-mat.svg";
  img.alt = "";
  return img;
}
function decorateOptions(options: HTMLElement, trigger: HTMLButtonElement, logos: HTMLElement, label: HTMLElement) {
  const button = document.createElement("button");
  button.className = "hg-map-category-option hg-fysen-map-option" + (enabled ? " is-active" : "");
  button.type = "button";
  button.setAttribute("role", "menuitemcheckbox");
  button.setAttribute("aria-checked", String(enabled));
  button.setAttribute("aria-label", loading ? "Mat · Fysen, laster" : "Mat · Fysen");
  button.title = "Mat · Fysen";
  button.disabled = loading;
  const logoBox = document.createElement("span");
  logoBox.className = "hg-map-category-option-logos";
  logoBox.append(foodLogo());
  const text = document.createElement("span");
  text.className = "hg-map-category-option-label hg-fysen-map-option-label";
  text.textContent = loading ? "Laster…" : "Mat · Fysen";
  const check = document.createElement("span");
  check.className = "hg-map-category-option-check";
  check.textContent = "✓";
  check.setAttribute("aria-hidden", "true");
  button.append(logoBox, text, check);
  button.addEventListener("click", event => {
    event.stopPropagation();
    void setEnabled(!enabled);
  });
  options.prepend(button);
  if (enabled) {
    for (const item of options.querySelectorAll("[data-map-category]")) {
      item.classList.remove("is-active");
      item.setAttribute("aria-checked", "false");
    }
    logos.replaceChildren(foodLogo());
    label.textContent = "Mat · Fysen";
    trigger.title = "Viser restauranter fra Fysen";
    trigger.setAttribute("aria-label", "Filter aktivt: Mat · Fysen");
  }
}
win.HGFysenMap = Object.freeze({
  isEnabled: () => enabled, setEnabled, decorateOptions, parseCatalog
});

export {};
