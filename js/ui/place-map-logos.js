/* Shared approved map-logo resolver and PlaceCard identity image.
 * Map consumers must use the same get(placeId) API; candidate artwork is not live. */
(function () {
  "use strict";
  const card = document.getElementById("placeCard");
  const registryUrl = "data/places/map-logos.json";
  const entries = new Map();
  const credits = new Map();
  let pending;
  function get(placeId) { return entries.get(String(placeId || "")) || null; }
  function getCredit(placeId) { return credits.get(String(placeId || "")) || null; }

  // A credit describes the active reviewed derivative, not any earlier variant.
  // Display exact registered CC or project-owned attribution; missing rights stay held.
  function creditFor(variant) {
    const review = variant?.visualReview;
    if (variant?.approved !== true || review?.approved !== true
        || !/^[a-f0-9]{40}$/.test(variant.gitBlob || "")
        || !/^[a-f0-9]{64}$/.test(variant.sha256 || "")
        || review.reviewedGitBlob !== variant.gitBlob
        || typeof variant.creator !== "string" || !variant.creator.trim()
        || typeof review.reference !== "string" || !review.reference.trim()
        || typeof review.note !== "string" || !review.note.trim()) return null;
    let licenseUrl = null;
    if (variant.license === "project_asset") {
      // A project asset label is attribution, not a grant of public reuse rights.
      if (variant.creator !== "History Go" || variant.licenseUrl
          || !/^[a-f0-9]{64}$/.test(variant.originalSha256 || "")) return null;
    } else {
      const cc = /^CC (BY(?:-SA)?) (2\.0|2\.5|3\.0|4\.0)(?: (NO))?$/.exec(variant.license || "");
      if (!cc || (cc[3] && cc[2] !== "3.0")) return null;
      licenseUrl = `https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2]}/${cc[3] ? "no/" : ""}`;
      if (variant.licenseUrl !== licenseUrl) return null;
    }
    let symbolicDisclosure;
    if (Object.prototype.hasOwnProperty.call(variant, "symbolicDisclosure")) {
      const value = variant.symbolicDisclosure;
      if (!value || typeof value.nb !== "string" || !value.nb.trim()
          || typeof value.pt !== "string" || !value.pt.trim()) return null;
      symbolicDisclosure = Object.freeze({ nb: value.nb.trim(), pt: value.pt.trim() });
    }
    const references = [];
    for (const raw of review.reference.split(";")) {
      try {
        const url = new URL(raw.trim());
        if (url.protocol !== "https:" || url.username || url.password) return null;
        references.push(url.href);
      } catch { return null; }
    }
    return Object.freeze({
      src: variant.src, creator: variant.creator.trim(), license: variant.license,
      licenseUrl, references: Object.freeze([...new Set(references)]),
      reviewNote: review.note.trim(),
      ...(symbolicDisclosure ? { symbolicDisclosure } : {})
    });
  }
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
        const variants = [
          ...(Array.isArray(data.candidates) ? data.candidates : []),
          ...(Array.isArray(data.intakeVariants) ? data.intakeVariants : [])
        ];
        for (const [placeId, entry] of entries) {
          const matches = variants.filter(variant => variant?.placeId === placeId && variant?.src === entry.src);
          const symbolic = matches.some(variant => Object.prototype.hasOwnProperty.call(variant, "symbolicDisclosure"));
          const credit = matches.length === 1 ? creditFor(matches[0]) : null;
          // A symbolic variant must not appear without its exact bilingual limitation.
          if (symbolic && !credit?.symbolicDisclosure) {
            entries.delete(placeId);
            continue;
          }
          if (credit) credits.set(placeId, credit);
        }
      }).catch(() => {});
    return pending;
  }
  function getMapSource(placeId, zoom, badges, favorites) {
    return !favorites && Number(zoom) >= 11.5 ? (get(placeId)?.src || "") : "";
  }
  window.HGPlaceMapLogos = Object.freeze({ get, load, getMapSource, getCredit });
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
    // Reuse the existing top-right title cluster, beside the live Badges control.
    // No duplicated heading or below-About fallback; CSS offsets the sticky crop.
    const row = hero.querySelector(".pc-title-row");
    if (!row || !shell.contains(row)) return null;
    return { id, row };
  }
  function sync() {
    const place = current();
    if (!place) { clear(); failedKey = ""; return; }
    const entry = get(place.id);
    if (!entry) { clear(); failedKey = ""; return; }
    const key = place.id + "\n" + entry.src;
    if (failedKey === key) { clear(); return; }
    if (activeKey === key && image && image.parentElement === place.row) {
      // A load can finish while the sheet is transiently hidden or rebuilding.
      // When the same current row owns the decoded image again, reveal it.
      if (image.hidden && image.complete && image.naturalWidth > 0) image.hidden = false;
      return;
    }
    clear();
    failedKey = "";
    activeKey = key;
    const node = document.createElement("img");
    node.className = "pc-map-logo";
    node.alt = ""; // Decorative: the adjacent heading identifies the place.
    node.hidden = true;
    node.decoding = "async";
    node.draggable = false;
    node.addEventListener("load", () => {
      if (image === node && current()?.id === place.id && current()?.row === place.row && activeKey === key) node.hidden = false;
    }, { once: true });
    node.addEventListener("error", () => {
      if (image === node && activeKey === key) { failedKey = key; clear(); }
    }, { once: true });
    image = node;
    place.row.append(node);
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
