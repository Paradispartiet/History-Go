/* Shared approved map-logo resolver and PlaceCard identity image.
 * Map consumers must use the same get(placeId) API; candidate artwork is not live. */
(function () {
  "use strict";
  const card = document.getElementById("placeCard");
  const registryUrl = "data/places/map-logos.json";
  const entries = new Map();
  let pending;
  function get(placeId) { return entries.get(String(placeId || "")) || null; }
  function load() {
    if (!pending) pending = fetch(registryUrl, { cache: "no-cache" })
      .then(response => {
        if (!response.ok) throw new Error("Map logo registry unavailable");
        return response.json();
      })
      .then(data => {
        if (data?.version !== 1 || !Array.isArray(data.approved)) return;
        const counts = new Map();
        for (const entry of data.approved) {
          const id = entry?.placeId;
          counts.set(id, (counts.get(id) || 0) + 1);
        }
        for (const entry of data.approved) {
          if (typeof entry?.placeId !== "string" || !entry.placeId.trim()
              || counts.get(entry.placeId) !== 1
              || typeof entry.src !== "string"
              || !/^bilder\/kart\/steder\/[a-z0-9_-]+\.webp$/.test(entry.src)) continue;
          entries.set(entry.placeId, Object.freeze({ src: entry.src }));
        }
      }).catch(() => {});
    return pending;
  }
  function getMapSource(placeId, zoom, badges, favorites) {
    return !favorites && Number(zoom) >= 11.5 ? (get(placeId)?.src || "") : "";
  }
  window.HGPlaceMapLogos = Object.freeze({ get, load, getMapSource });
  void load().then(() => window.HGMap?.refreshMarkers?.());
  if (!card) return;

  let image = null;
  let activeKey = "";
  let failedKey = "";
  let scheduled = false;

  function clear() {
    if (image) image.remove();
    image = null;
    activeKey = "";
  }
  function current() {
    const id = card.dataset.currentPlaceId || "";
    const shell = card.querySelector('[data-hg-place-sheet-shell="1"]');
    const hero = card.querySelector("#pcHeaderHero");
    if (!id || card.getAttribute("aria-hidden") === "true"
        || !card.classList.contains("is-unified-place")
        || !card.classList.contains("is-place-sheet-direct")
        || !shell || shell.dataset.placeId !== id || !hero || !shell.contains(hero)) return null;
    // The illustration belongs AFTER the canonical About text, in its
    // existing section. Never fall back to the sticky hero or title cluster.
    const about = shell.querySelector("[data-hg-place-sheet-about]");
    const anchor = about?.querySelector('[data-hg-place-sheet-owner="about"]');
    if (!about || about.hasAttribute("hidden") || !anchor || anchor.hasAttribute("hidden") || !about.contains(anchor)) return null;
    return { id, anchor };
  }
  function sync() {
    const place = current();
    if (!place) { clear(); failedKey = ""; return; }
    const entry = get(place.id);
    if (!entry) { clear(); failedKey = ""; return; }
    const key = place.id + "\n" + entry.src;
    if (failedKey === key) { clear(); return; }
    if (activeKey === key && image && image.previousElementSibling === place.anchor) return;
    clear();
    failedKey = "";
    activeKey = key;
    const node = document.createElement("img");
    node.className = "pc-map-logo";
    node.alt = ""; // Decorative: the existing About text identifies the place.
    node.hidden = true;
    node.decoding = "async";
    node.draggable = false;
    node.addEventListener("load", () => {
      if (image === node && current()?.id === place.id && current()?.anchor === place.anchor && activeKey === key) node.hidden = false;
    }, { once: true });
    node.addEventListener("error", () => {
      if (image === node && activeKey === key) { failedKey = key; clear(); }
    }, { once: true });
    image = node;
    place.anchor.after(node);
    node.src = entry.src;
  }
  function schedule() {
    if (image && current()?.id !== activeKey.split("\n")[0]) clear();
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (current()) void load().then(sync);
      else sync();
    });
  }
  new MutationObserver(schedule).observe(card, {
    subtree: true, childList: true, attributes: true,
    attributeFilter: ["data-current-place-id", "data-place-id", "aria-hidden", "class", "hidden"]
  });
  window.addEventListener("hg:place-unified-ready", schedule);
  window.addEventListener("hg:place-selected", schedule);
  schedule();
})();
