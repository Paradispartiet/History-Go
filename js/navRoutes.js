// js/navRoutes.js — Ekte gangrute: brukerposisjon -> valgt sted (ORS)
// Krever:
// - window.getPos() (fra pos.js)
// - window.MAP eller window.HGMap.getMap() (MapLibre)
// - window.showToast(msg) (valgfritt)

(function () {
  "use strict";

  function tUI(key, fallback = "") {
    try {
      return window.HG_I18N?.t?.(key, fallback) || fallback;
    } catch {
      return fallback;
    }
  }

  function tfUI(key, fallback = "", vars = {}) {
    const template = tUI(key, fallback);
    return String(template).replace(/\{(\w+)\}/g, (_, name) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : `{${name}}`
    );
  }

  // --- konfig ---
  function getORS() {
  return {
    baseUrl: "https://api.openrouteservice.org",
    apiKey: window.HG_ORS?.apiKey || "",
    profile: window.HG_ORS?.profile || "foot-walking"
  };
}

  // MapLibre ids
  const NAV_SRC = "hg-nav-route";
  const NAV_LINE = "hg-nav-route-line";

  function getMap() {
    return window.MAP || (window.HGMap && typeof window.HGMap.getMap === "function" ? window.HGMap.getMap() : null);
  }

  function clearNavRoute() {
    const map = getMap();
    if (!map) return;

    try {
      if (map.getLayer(NAV_LINE)) map.removeLayer(NAV_LINE);
      if (map.getSource(NAV_SRC)) map.removeSource(NAV_SRC);
    } catch (e) {
      // ignorer (map kan være midt i style reload)
    }
  }

  async function fetchRouteGeoJSON(from, to) {
  const ORS = getORS();

  if (!ORS.apiKey) throw new Error("ORS apiKey mangler");

    const url = `${ORS.baseUrl}/v2/directions/${encodeURIComponent(ORS.profile)}/geojson`;
    const body = {
      coordinates: [
        [Number(from.lon), Number(from.lat)],
        [Number(to.lon), Number(to.lat)]
      ]
    };

    const r = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": ORS.apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!r.ok) {
      const txt = await r.text().catch(() => "");
      throw new Error(`ORS ${r.status}: ${txt || "request failed"}`);
    }

    return await r.json(); // GeoJSON
  }

  function drawRoute(geojson, { fit = true } = {}) {
    const map = getMap();
    if (!map) return;

    clearNavRoute();

    map.addSource(NAV_SRC, { type: "geojson", data: geojson });

    map.addLayer({
      id: NAV_LINE,
      type: "line",
      source: NAV_SRC,
      paint: {
        "line-color": "#00d1ff",
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 3, 14, 5, 18, 8],
        "line-opacity": 0.95
      }
    });

    if (fit) {
      // Finn bounds fra LineString
      const coords =
        geojson?.features?.find(f => f?.geometry?.type === "LineString")?.geometry?.coordinates || [];

      if (coords.length) {
        const b = coords.reduce(
          (bb, c) => bb.extend(c),
          new maplibregl.LngLatBounds(coords[0], coords[0])
        );
        map.fitBounds(b, { padding: 60, maxZoom: 17 });
      }
    }
  }

  async function showNavRouteToPlace(place, opts = {}) {
    if (place?.physicalVisitDisabled === true) {
      window.showToast?.(tUI("ui.routes.digitalOnly", "Dette stedet har ikke besøksrute."));
      return;
    }
    const map = getMap();
    if (!map) {
      window.showToast?.(tUI("ui.routes.mapNotReady", "Kart ikke klart ennå."));
      return;
    }

    const pos = window.getPos?.();
    if (!pos) {
      window.showToast?.(tUI("ui.position.notFoundYet", "Fant ingen posisjon ennå."));
      return;
    }

    const toLat = Number(place?.lat);
    const toLon = Number(place?.lon);
    if (!Number.isFinite(toLat) || !Number.isFinite(toLon)) {
      window.showToast?.(tUI("ui.routes.placeMissingCoordinates", "Sted mangler koordinater."));
      return;
    }

    try {
      window.showToast?.(tUI("ui.routes.calculatingWalkingRoute", "Beregner gangrute…"));
      const geo = await fetchRouteGeoJSON(pos, { lat: toLat, lon: toLon });
      drawRoute(geo, { fit: true });

      // (valgfritt) litt info hvis ORS gir distance/duration
      const seg = geo?.features?.[0]?.properties?.segments?.[0];
      const distM = seg?.distance;
      const durS = seg?.duration;

      if (Number.isFinite(distM) && Number.isFinite(durS)) {
        const km = (distM / 1000).toFixed(1);
        const min = Math.round(durS / 60);
        window.showToast?.(tfUI("ui.routes.walkingRouteEstimate", "Gangrute: {km} km · ca {min} min", { km, min }));
      } else {
        window.showToast?.(tUI("ui.routes.walkingRouteShown", "Gangrute vist på kartet"));
      }
    } catch (e) {
      console.warn("[navRoutes]", e);
      window.showToast?.(tUI("ui.routes.noRouteFound", "Fant ingen rute ennå (ORS-feil)."));
    }
  }

  // --- expose ---
  window.HGNavRoutes = {
    clear: clearNavRoute,
    showToPlace: showNavRouteToPlace
  };

  // Dette er funksjonen popup-utils.js nå prøver først:
  window.showNavRouteToPlace = (place, opts) => showNavRouteToPlace(place, opts);

})();
