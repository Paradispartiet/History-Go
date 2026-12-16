import { resolvePlaceKnowledgeContext } from "../place-section-context";
import { canonicalStoriesForPlace } from "./stories";
import { canonicalBeforeAfterData } from "./before-after";
import { collectPlaceContextSourceGroups, collectRelationSourceGroups } from "./source-context-inventory";
import { restoreInlineSourcePresentation, syncInlineSourcePresentation } from "./source-inline-presentation";

type SourceLike = Record<string, any>;
type PlaceLike = Record<string, any>;
type SourceLink = { type: string; label: string; url: string; previewImage?: string; previewAlt?: string; credit?: string; license?: string };

type PlaceSheetSourcesApi = {
  renderHtml: (place: PlaceLike, articles?: SourceLike[]) => string;
  adopt: (placeId: string) => HTMLElement | null;
};

type PlaceSheetSourcesRuntime = Window & typeof globalThis & {
  PLACES?: PlaceLike[];
  getRelationsForPlace?: (id: string) => unknown[];
  filterCuratedRels?: (rows: unknown[]) => unknown[];
  HGPlaceOpen?: { getPlace?: (place: unknown) => PlaceLike | null };
  HGPlaceSheetSections?: Record<string, unknown> & { sources?: PlaceSheetSourcesApi };
};

const runtime = window as PlaceSheetSourcesRuntime;
let hydrationGeneration = 0;
let sourceCardObserver: MutationObserver | null = null;
let sourcePresentationObserver: MutationObserver | null = null;
let observedPresentationRoot: HTMLElement | null = null;

function text(value: unknown): string {
  return String(value == null ? "" : value).trim();
}

function list<T = SourceLike>(value: unknown): T[] {
  return Array.isArray(value) ? value.filter(Boolean) as T[] : [];
}

function strings(value: unknown): string[] {
  return list<unknown>(value).map(text).filter(Boolean);
}

function escapeHtml(value: unknown): string {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function safeHttpsUrl(value: unknown): string {
  const raw = text(value);
  if (!raw) return "";
  try {
    const parsed = new URL(raw, runtime.location?.origin || undefined);
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

// Only an already stored, credited, openly licensed local photo may be inline.
// Publisher-hosted photographs stay external source links, never automatic copies.
function safeLocalSourcePhoto(value: unknown): string {
  const src = text(value);
  return /^bilder\/objects\/[a-z0-9_/-]+\.webp$/i.test(src) && !src.includes("..") ? src : "";
}

const sourcePhotoLicenses = new Set(["CC BY-SA 4.0", "CC BY-SA 3.0", "CC BY 4.0", "CC0 1.0"]);

function uniqueBy<T>(values: T[], key: (value: T) => string): T[] {
  const seen = new Set<string>();
  return values.filter(value => {
    const id = key(value);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function humanize(value: unknown): string {
  const raw = text(value).replace(/_/g, " ").replace(/\s+/g, " ");
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "";
}

function renderPlaceImageCredits(place: PlaceLike): string {
  // Keep each asset's attribution separate: the portrait may be a different work.
  const comparison = canonicalBeforeAfterData(place) || {};
  const assets = [
    { key: "image", label: "Hovedbilde", image: place?.image, meta: place?.imageMeta, flat: true },
    { key: "frontImage", label: "Portrettbilde", image: place?.frontImage, meta: place?.frontImageMeta, flat: false },
    { key: "beforeImage", label: "Før/etter – " + text(comparison.beforeImageLabel || comparison.before_image_label || "Før"), image: comparison.beforeImage || comparison.before_image || comparison.imageBefore, meta: comparison.beforeImageMeta || comparison.before_image_meta, flat: false },
    { key: "nowImage", label: "Før/etter – " + text(comparison.nowImageLabel || comparison.now_image_label || "Nå"), image: comparison.nowImage || comparison.now_image || comparison.imageNow, meta: comparison.nowImageMeta || comparison.now_image_meta, flat: false }
  ];
  const credits = assets.flatMap(asset => {
    if (!text(asset.image)) return [];
    const meta = asset.meta && typeof asset.meta === "object" ? asset.meta : {};
    const credit = text(meta.credit || meta.creator || meta.author || (asset.flat ? place.imageCredit : ""));
    const license = text(meta.license || (asset.flat ? place.imageLicense : ""));
    const sourceUrl = safeHttpsUrl(meta.sourcePage || meta.sourceUrl || (asset.flat ? place.imageSourceUrl : ""));
    const transformation = text(meta.transformation);
    if (!credit && !license && !sourceUrl && !transformation) return [];
    // Only exact, versioned labels can supply a missing license URL.
    const cc = /^CC (BY(?:-SA)?) (\d\.\d)(?: (no))?$/.exec(license);
    const licenseUrl = safeHttpsUrl(meta.licenseUrl) || (cc
      ? `https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2]}/${cc[3] ? "no/" : ""}`
      : license === "CC0 1.0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : "");
    const versionMissing = /^CC (?:BY|BY-SA)$/.test(license);
    return [`<article class="hg-place-image-credit" data-image-credit="${escapeHtml(asset.key)}">
      <h5>${escapeHtml(asset.label)}</h5>
      ${credit ? `<p>${escapeHtml(credit)}</p>` : ""}
      ${license ? `<p>Lisens: ${licenseUrl ? `<a href="${escapeHtml(licenseUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(license)}</a>` : escapeHtml(license)}${versionMissing ? " (versjon ikke oppgitt i kilden)" : ""}</p>` : ""}
      ${sourceUrl ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Åpne originalkilde ↗</a>` : ""}
      ${transformation ? `<p>Bearbeiding: ${escapeHtml(transformation)}</p>` : ""}
    </article>`];
  });
  return credits.length ? `<section class="hg-place-image-credits"><h4>Bildekreditering</h4>${credits.join("")}</section>` : "";
}

function curatedRelationsForSources(place: PlaceLike): unknown[] {
  const id = text(place?.id);
  if (!id || typeof runtime.getRelationsForPlace !== "function") return [];
  try {
    const rows = runtime.getRelationsForPlace(id);
    if (!Array.isArray(rows)) return [];
    return typeof runtime.filterCuratedRels === "function" ? runtime.filterCuratedRels(rows) : rows;
  } catch { return []; }
}

export function renderCanonicalSourcesHtml(place: PlaceLike, articles: SourceLike[] = [], chronologyArticles: SourceLike[] = articles): string {
  const imageCredits = renderPlaceImageCredits(place);
  const id = text(place?.id);
  const contextGroups = [...collectPlaceContextSourceGroups(id, canonicalStoriesForPlace(place), articles).filter(group => group.kind !== "chronology"), ...collectPlaceContextSourceGroups(id, [], chronologyArticles).filter(group => group.kind === "chronology"), ...collectRelationSourceGroups(curatedRelationsForSources(place))];
  const sourceProfile = place?.source_summary && typeof place.source_summary === "object"
    ? place.source_summary
    : (place?.sourceSummary || {});
  const comparison = canonicalBeforeAfterData(place) || {};
  const comparisonSources = strings(comparison.sources || comparison.kilder || comparison.source);
  const labels = uniqueBy([...strings(sourceProfile?.safe_sources || sourceProfile?.sources), ...comparisonSources.filter(value => !/^https:\/\//i.test(value))], value => value);
  const configuredLinks: SourceLink[] = [place, ...list(articles)].flatMap(value => list(value?.externalLinks)).map(link => ({
    type: text(link?.type || "source"),
    label: text(link?.label || link?.title),
    url: safeHttpsUrl(link?.url),
    previewImage: safeLocalSourcePhoto(link?.previewImage),
    previewAlt: text(link?.previewAlt),
    credit: text(link?.credit),
    license: text(link?.license)
  }));
  const beforeAfterLinks: SourceLink[] = [
    ...comparisonSources.filter(value => /^https:\/\//i.test(value)),
    text(comparison?.beforeImageMeta?.sourcePage || comparison?.beforeImageMeta?.sourceUrl || comparison?.before_image_meta?.sourcePage || comparison?.before_image_meta?.sourceUrl),
    text(comparison?.nowImageMeta?.sourcePage || comparison?.nowImageMeta?.sourceUrl || comparison?.now_image_meta?.sourcePage || comparison?.now_image_meta?.sourceUrl)
  ].map(url => ({ type: "image_source", label: "Bilde- og sammenligningskilde", url: safeHttpsUrl(url) }));
  const links: SourceLink[] = uniqueBy([...configuredLinks, ...beforeAfterLinks].filter(link => link.url), link => link.url);
  const photos = links.filter(link =>
    link.type === "image_source" && link.previewImage && link.credit && sourcePhotoLicenses.has(link.license));

  return `
    <section class="hg-section hg-place-sources-section pc-sheet-canonical-sources" data-hg-place-sheet-owner="sources">
      <h3>Kilder</h3>
      ${imageCredits}
      ${photos.length ? `<section class="hg-section hg-place-section hg-place-tab-section pc-sheet-documentary-photos">
        <h4>Dokumenterte kildebilder</h4>
        <p class="hg-place-source-photo-note">Dokumentarfoto – ikke en ferdig Objects-samling.</p>
        <div class="hg-place-source-photo-grid">${photos.map(photo => `
          <figure class="hg-place-source-photo">
            <img src="${escapeHtml(photo.previewImage)}" alt="${escapeHtml(photo.previewAlt || photo.label)}" loading="lazy" decoding="async">
            <figcaption>
              <strong>${escapeHtml(photo.label)}</strong>
              <span>${escapeHtml(photo.credit)} · ${escapeHtml(photo.license)}</span>
              <a href="${escapeHtml(photo.url)}" target="_blank" rel="noopener noreferrer">Åpne originalkilde ↗</a>
            </figcaption>
          </figure>`).join("")}</div>
      </section>` : ""}
      ${labels.length ? `<section class="hg-section hg-place-section hg-place-tab-section"><h4>Kilder i stedprofilen</h4><ul class="hg-place-source-list">${labels.map(label => `<li>${escapeHtml(label)}</li>`).join("")}</ul></section>` : ""}
      ${links.length ? `<section class="hg-section hg-place-section hg-place-tab-section"><h4>Kilder og eksterne oppslag</h4><div class="hg-place-source-link-list">${links.map(link => `<a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(link.label || link.url)}</strong><span>${escapeHtml(humanize(link.type))} ↗</span></a>`).join("")}</div></section>` : ""}
      ${contextGroups.map(group => `<section class="hg-section hg-place-section hg-place-tab-section pc-context-sources" data-source-context-kind="${group.kind}" data-source-context-id="${escapeHtml(group.id)}"><h4>${group.kind === "story" ? "Fortelling" : group.kind === "chronology" ? "Kronologi" : group.kind === "relation" ? "Relasjon" : "Artikkel og nyhet"}: ${escapeHtml(group.title)}</h4><ul class="hg-place-source-list">${group.sources.map(source => `<li>${source.url ? `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.label)} ↗</a>` : escapeHtml(source.label)}${source.detail ? `<small> · ${escapeHtml(source.detail)}</small>` : ""}</li>`).join("")}</ul></section>`).join("")}
      ${!labels.length && !links.length && !imageCredits && !contextGroups.length ? '<div class="hg-place-tab-empty">Ingen brukerrettede kilder er registrert for dette stedet ennå.</div>' : ""}
    </section>
  `;
}

function shell(): HTMLElement | null {
  return document.querySelector<HTMLElement>('#placeCard [data-hg-place-sheet-shell="1"]');
}

function ensureStylesheet(): void {
  if (document.querySelector('link[data-hg-place-sheet-sources-style="1"]')) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "css/place-sheet-sources.css?v=20261216-context1";
  link.setAttribute("data-hg-place-sheet-sources-style", "1");
  document.head.appendChild(link);
}

function ensureSlot(): HTMLElement | null {
  const root = shell();
  if (!(root instanceof HTMLElement)) return null;
  const host = root.closest<HTMLElement>("#placeCard");
  if (!host) return null;
  let slot = host.querySelector<HTMLElement>(':scope > [data-hg-place-sheet-sources="1"]');
  if (!(slot instanceof HTMLElement)) {
    slot = document.createElement("dialog");
    slot.className = "pc-sheet-sources";
    slot.setAttribute("aria-label", "Kilder");
    const dialog = slot as HTMLDialogElement;
    dialog.addEventListener("click", event => {
      if (event.target instanceof Element && event.target.closest("[data-hg-place-sources-close]")) dialog.close("close-button");
    });
    sourceCardObserver?.disconnect();
    // The dialog belongs to the persistent card frame, not the scrolling/repainted sheet.
    // A transient bottom-sheet layout change must not close a live modal.
    let pendingClose: number | undefined;
    sourceCardObserver = new MutationObserver(() => {
      if (!dialog.open) return;
      if (text(host.dataset.currentPlaceId) !== text(dialog.dataset.placeId)
          || host.dataset.userCollapsedPlaceId === dialog.dataset.placeId) {
        dialog.close("place-changed-or-collapsed");
        return;
      }
      if (pendingClose !== undefined) runtime.clearTimeout(pendingClose);
      if (host.getAttribute("aria-hidden") === "true" || !host.classList.contains("is-open")) {
        pendingClose = runtime.setTimeout(() => {
          if (dialog.open && (host.getAttribute("aria-hidden") === "true" || !host.classList.contains("is-open"))) dialog.close("card-hidden");
        }, 250);
      }
    });
    sourceCardObserver.observe(host, { attributes: true, attributeFilter: ["aria-hidden", "class", "data-current-place-id", "data-user-collapsed-place-id"] });
    slot.setAttribute("data-hg-place-sheet-sources", "1");
    slot.setAttribute("data-hg-place-sheet-section", "sources");
    slot.hidden = true;
    host.appendChild(slot);
  }
  return slot;
}

function placeFor(placeId: string): PlaceLike | null {
  const id = text(placeId);
  if (!id) return null;
  try {
    const resolved = runtime.HGPlaceOpen?.getPlace?.(id);
    if (resolved && typeof resolved === "object") return resolved;
  } catch {}
  return (Array.isArray(runtime.PLACES) ? runtime.PLACES : []).find(place => text(place?.id) === id) || null;
}

function invalidate(slot: HTMLElement): void {
  if (slot instanceof HTMLDialogElement && slot.open) slot.close("sources-invalidated");
  slot.replaceChildren();
  slot.hidden = true;
  delete slot.dataset.placeId;
}

async function hydrate(placeId: string): Promise<void> {
  const id = text(placeId);
  const place = placeFor(id);
  const slot = ensureSlot();
  if (!id || !place || !(slot instanceof HTMLElement)) return;
  const generation = ++hydrationGeneration;
  const previousRoot = shell();
  if (previousRoot) restoreInlineSourcePresentation(previousRoot);
  invalidate(slot);
  const context = await resolvePlaceKnowledgeContext(place);
  if (generation !== hydrationGeneration || !slot.isConnected) return;
  const shellId = text(shell()?.dataset.placeId);
  if (shellId && shellId !== id) return;
  slot.innerHTML = `<button type="button" class="pc-sources-close" data-hg-place-sources-close autofocus aria-label="Lukk kilder">Lukk ×</button>` + renderCanonicalSourcesHtml(place, context.visibleArticles, context.articles);
  slot.dataset.placeId = id;
  slot.hidden = false;
  syncLanguageSources();
  observeInlinePresentation();
}

export function adoptCanonicalSources(placeId: string): HTMLElement | null {
  const id = text(placeId);
  const slot = ensureSlot();
  if (!id || !(slot instanceof HTMLElement)) return null;
  const owner = slot.querySelector<HTMLElement>('[data-hg-place-sheet-owner="sources"]');
  if (!slot.hidden && text(slot.dataset.placeId) === id && owner instanceof HTMLElement) {
    syncLanguageSources();
    observeInlinePresentation();
    return slot;
  }
  void hydrate(id);
  return null;
}

// Language is loaded asynchronously by its own canonical owner. Copy only its
// rendered documentation references, not atlas navigation or other links.
// Only hide an inline reference after confirming that its exact destination is present.
function syncLanguageSources(): void {
  const root = shell();
  const id = text(root?.dataset.placeId);
  const language = root?.querySelector<HTMLElement>('[data-hg-place-sheet-section="language"]');
  const dialog = root?.closest("#placeCard")?.querySelector<HTMLElement>('dialog[data-hg-place-sheet-sources="1"]');
  const owner = dialog?.querySelector<HTMLElement>('[data-hg-place-sheet-owner="sources"]');
  if (!id || !owner || !dialog || text(dialog.dataset.placeId) !== id) return;
  const previous = owner.querySelector('[data-source-context-kind="language"]');
  const groups: string[] = [];
  if (language && !language.hidden && text(language.dataset.placeId) === id) {
    language.querySelectorAll<HTMLElement>(".hg-language-sources").forEach(container => {
      const context = container.closest("article, .hg-language-hero, section");
      const title = text(context?.querySelector("h2,h3,h4,strong")?.textContent) || "Språk";
      const sources = Array.from(container.querySelectorAll<HTMLAnchorElement>("a[href]"))
        .map(link => ({ url: safeHttpsUrl(link.href), label: text(link.textContent) }))
        .filter(link => link.url);
      if (!sources.length) return;
      groups.push(`<h5>${escapeHtml(title)}</h5><ul class="hg-place-source-list">${sources.map(link => `<li><a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.label)}</a></li>`).join("")}</ul>`);
    });
  }
  if (groups.length) {
    const html = `<section class="hg-section hg-place-section hg-place-tab-section pc-context-sources" data-source-context-kind="language"><h4>Språkkilder</h4>${groups.join("")}</section>`;
    if (previous) previous.outerHTML = html;
    else owner.insertAdjacentHTML("beforeend", html);
    owner.querySelector(".hg-place-tab-empty")?.remove();
  } else {
    previous?.remove();
    if (!owner.querySelector(".hg-place-source-list li, .hg-place-source-link-list a, .hg-place-image-credit, .hg-place-tab-empty")) {
      owner.insertAdjacentHTML("beforeend", '<div class="hg-place-tab-empty">Ingen brukerrettede kilder er registrert for dette stedet ennå.</div>');
    }
  }
  syncInlineSourcePresentation(root!, owner, id);
}

function observeInlinePresentation(): void {
  const root = shell();
  if (!root) return;
  if (observedPresentationRoot === root) return;
  sourcePresentationObserver?.disconnect();
  observedPresentationRoot = root;
  sourcePresentationObserver = new MutationObserver(() => {
    if (!root.isConnected) { sourcePresentationObserver?.disconnect(); observedPresentationRoot = null; return; }
    const id = text(root.dataset.placeId);
    const dialog = root.closest("#placeCard")?.querySelector<HTMLElement>(\'dialog[data-hg-place-sheet-sources="1"]\');
    if (!dialog || text(dialog.dataset.placeId) !== id) { restoreInlineSourcePresentation(root); return; }
    syncLanguageSources();
  });
  sourcePresentationObserver.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-place-id", "hidden"] });
}

function onUnifiedReady(event: Event): void {
  const id = text((event as CustomEvent<{ placeId?: string }>).detail?.placeId);
  if (id) adoptCanonicalSources(id);
}

ensureStylesheet();
runtime.addEventListener("hg:place-unified-ready", onUnifiedReady);
runtime.addEventListener("hg:place-sheet-language-sources-ready", syncLanguageSources);

runtime.HGPlaceSheetSections = {
  ...(runtime.HGPlaceSheetSections || {}),
  sources: { renderHtml: renderCanonicalSourcesHtml, adopt: adoptCanonicalSources }
};
