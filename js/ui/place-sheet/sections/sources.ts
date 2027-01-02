import { resolvePlaceKnowledgeContext } from "../place-section-context";

type SourceLike = Record<string, any>;
type PlaceLike = Record<string, any>;
type SourceLink = { type: string; label: string; url: string; previewImage?: string; previewAlt?: string; credit?: string; license?: string; rightsBasis?: string; assetSha256?: string };

type PlaceSheetSourcesApi = {
  renderHtml: (place: PlaceLike, articles?: SourceLike[]) => string;
  adopt: (placeId: string) => HTMLElement | null;
};

type MapIllustrationCredit = {
  src: string; creator: string; license: string; licenseUrl: string | null;
  references: readonly string[]; reviewNote: string;
  symbolicDisclosure?: Readonly<{ nb: string; pt: string }>;
};

type PlaceSheetSourcesRuntime = Window & typeof globalThis & {
  HGPlaceMapLogos?: { load?: () => Promise<void>; getCredit?: (id: string) => MapIllustrationCredit | null };
  HGPlaceSnlLinks?: { get: (id: string) => string | null };
  PLACES?: PlaceLike[];
  HGPlaceOpen?: { getPlace?: (place: unknown) => PlaceLike | null };
  HG_I18N?: {
    getLang?: () => string;
    localizePlace?: (place: PlaceLike) => PlaceLike | null | undefined;
    localizeMediaLabel?: (place: PlaceLike, asset: string, field: string) => unknown;
    hasMediaLabels?: (place: PlaceLike) => boolean;
  };
  HGPlaceSheetSections?: Record<string, unknown> & { sources?: PlaceSheetSourcesApi };
};

const runtime = window as PlaceSheetSourcesRuntime;
let hydrationGeneration = 0;
let sourceCardObserver: MutationObserver | null = null;
const sourcesBySlot = new WeakMap<HTMLElement, { place: PlaceLike; articles: SourceLike[]; localized: boolean }>();

function sourcePresentation(place: PlaceLike): PlaceLike {
  try { return runtime.HG_I18N?.localizePlace?.(place) || place; } catch { return place; }
}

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
// Original explanatory graphics are distinct from openly licensed documentary photos.
// Never use this lane to fetch or relabel an external photograph.
function safeLocalSourceIllustration(value: unknown): string {
  const src = text(value);
  return /^bilder\/(?:illustrasjoner\/places|steder\/criciuma)\/[a-z0-9_-]+\.webp$/i.test(src) ? src : "";
}
function editorialSource(link: SourceLink): boolean {
  return link.type === "illustration_source" && !!link.previewImage && !!link.credit
    && link.license === "project_asset" && link.rightsBasis === "original_editorial_vector_art_no_third_party_photo"
    && /^[a-f0-9]{64}$/i.test(link.assetSha256 || "");
}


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

function renderMapIllustrationCredit(place: PlaceLike): string {
  const credit = runtime.HGPlaceMapLogos?.getCredit?.(text(place?.id));
  if (!credit) return "";
  const pt = runtime.HG_I18N?.getLang?.() === "pt";
  const label = (nb: string, portuguese: string) => pt ? portuguese : nb;
  const projectAsset = credit.license === "project_asset";
  const licence = projectAsset
    ? label("Prosjektillustrasjon (ingen åpen lisens oppgitt).", "Ilustração do projeto (sem licença aberta indicada).")
    : `${label("Registrert lisens:", "Licença registrada:")} <a href="${escapeHtml(credit.licenseUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(credit.license)}</a>`;
  return `<article class="hg-place-image-credit" data-image-credit="mapIllustration">
    <h5>${label("Kartillustrasjon", "Ilustração do mapa")}</h5>
    <p>${escapeHtml(credit.creator)}</p>
    <p>${licence}</p>
    <p class="hg-place-image-disclosure">${label("Illustrasjon – ikke fotografi.", "Ilustração – não é fotografia.")}</p>
    ${credit.symbolicDisclosure ? `<p class="hg-place-image-disclosure" data-map-symbolic-disclosure>${escapeHtml(pt ? credit.symbolicDisclosure.pt : credit.symbolicDisclosure.nb)}</p>` : ""}
    <details class="hg-map-credit-references"><summary>${projectAsset ? label("Referansekilder", "Referências") : label("Opphav, bearbeiding og referanser", "Autoria, adaptação e referências")} (${credit.references.length})</summary>
      ${projectAsset ? "" : `<p>${label("Motivgrunnlag og bearbeiding:", "Referências e adaptação (nota original):")} ${escapeHtml(credit.reviewNote)}</p>`}
      <ul>${credit.references.map((url, index) => `<li><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label("Åpne referansekilde", "Abrir referência")} ${index + 1} ↗</a></li>`).join("")}</ul>
    </details>
  </article>`;
}

function renderPlaceImageCredits(place: PlaceLike): string {
  // Keep each asset's attribution separate: the portrait may be a different work.
  const showEditorialNotes = /^criciuma_[a-z0-9_]+$/.test(text(place?.id));
  const pt = showEditorialNotes && runtime.HG_I18N?.hasMediaLabels?.(place) === true;
  const label = (nb: string, portuguese: string) => pt ? portuguese : nb;
  const assets = [
    { label: label("Hovedbilde", "Imagem principal"), image: place?.image, meta: place?.imageMeta, flat: true, field: "image" },
    { label: label("Portrettbilde", "Imagem vertical"), image: place?.frontImage, meta: place?.frontImageMeta, flat: false, field: "frontImage" }
  ];
  const credits = assets.flatMap(asset => {
    if (!text(asset.image)) return [];
    const meta = asset.meta && typeof asset.meta === "object" ? asset.meta : {};
    const mediaText = (field: string) => text(runtime.HG_I18N?.localizeMediaLabel?.(place, asset.field, field) ?? meta[field]);
    const credit = mediaText("credit") || text(meta.creator || (asset.flat ? place.imageCredit : ""));
    const license = text(meta.license || (asset.flat ? place.imageLicense : ""));
    const sourceUrl = safeHttpsUrl(meta.sourcePage || (asset.flat ? place.imageSourceUrl : ""));
    const transformation = mediaText("transformation");
    const disclosure = showEditorialNotes ? mediaText("disclosure") : "";
    const representation = showEditorialNotes ? mediaText("representationScope") : "";
    if (!credit && !license && !sourceUrl && !transformation) return [];
    // Only exact, versioned labels can supply a missing license URL.
    const cc = /^CC (BY(?:-SA)?) (\d\.\d)(?: (no))?$/.exec(license);
    const licenseUrl = safeHttpsUrl(meta.licenseUrl) || (cc
      ? `https://creativecommons.org/licenses/${cc[1].toLowerCase()}/${cc[2]}/${cc[3] ? "no/" : ""}`
      : license === "CC0 1.0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : "");
    const versionMissing = /^CC (?:BY|BY-SA)$/.test(license);
    return [`<article class="hg-place-image-credit" data-image-credit="${asset.flat ? "image" : "frontImage"}">
      <h5>${asset.label}</h5>
      ${credit ? `<p>${escapeHtml(credit)}</p>` : ""}
      ${license ? `<p>${label("Lisens:", "Licença:")} ${licenseUrl ? `<a href="${escapeHtml(licenseUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(license)}</a>` : escapeHtml(license)}${versionMissing ? label(" (versjon ikke oppgitt i kilden)", " (versão não informada na fonte)") : ""}</p>` : ""}
      ${sourceUrl ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">${label("Åpne originalkilde ↗", "Abrir fonte original ↗")}</a>` : ""}
      ${transformation ? `<p>${label("Bearbeiding:", "Edição:")} ${escapeHtml(transformation)}</p>` : ""}
      ${disclosure && disclosure !== transformation ? `<p class="hg-place-image-disclosure">${escapeHtml(disclosure)}</p>` : ""}
      ${representation && representation !== transformation && representation !== disclosure ? `<p class="hg-place-image-representation">${escapeHtml(representation)}</p>` : ""}
    </article>`];
  });
  const mapCredit = renderMapIllustrationCredit(place);
  if (mapCredit) credits.push(mapCredit);
  return credits.length ? `<section class="hg-place-image-credits"><h4>${mapCredit && runtime.HG_I18N?.getLang?.() === "pt" ? "Créditos das imagens" : label("Bildekreditering", "Créditos das imagens")}</h4>${credits.join("")}</section>` : "";
}

export function renderCanonicalSourcesHtml(place: PlaceLike, articles: SourceLike[] = []): string {
  return renderSourceView(sourcePresentation(place), articles);
}

function renderSourceView(place: PlaceLike, articles: SourceLike[] = []): string {
  const imageCredits = renderPlaceImageCredits(place);
  const sourceProfile = place?.source_summary && typeof place.source_summary === "object"
    ? place.source_summary
    : (place?.sourceSummary || {});
  const comparisonSources = strings(place?.for_na?.sources || place?.for_na?.kilder || place?.for_na?.source);
  const labels = uniqueBy([...strings(sourceProfile?.safe_sources || sourceProfile?.sources), ...comparisonSources.filter(value => !/^https:\/\//i.test(value))], value => value);
  const configuredLinks: SourceLink[] = [place, ...list(articles)].flatMap(value => list(value?.externalLinks)).map(link => ({
    type: text(link?.type || "source"),
    label: text(link?.label || link?.title),
    url: safeHttpsUrl(link?.url),
    previewImage: text(link?.type) === "illustration_source" ? safeLocalSourceIllustration(link?.previewImage) : safeLocalSourcePhoto(link?.previewImage),
    previewAlt: text(link?.previewAlt),
    credit: text(link?.credit),
    license: text(link?.license),
    rightsBasis: text(link?.rightsBasis),
    assetSha256: text(link?.assetSha256)
  }));
  const beforeAfterLinks: SourceLink[] = [
    ...comparisonSources.filter(value => /^https:\/\//i.test(value)),
    text(place?.for_na?.beforeImageMeta?.sourcePage || place?.for_na?.beforeImageMeta?.sourceUrl || place?.for_na?.before_image_meta?.sourcePage || place?.for_na?.before_image_meta?.sourceUrl),
    text(place?.for_na?.nowImageMeta?.sourcePage || place?.for_na?.nowImageMeta?.sourceUrl || place?.for_na?.now_image_meta?.sourcePage || place?.for_na?.now_image_meta?.sourceUrl)
  ].map(url => ({ type: "image_source", label: "Bilde- og sammenligningskilde", url: safeHttpsUrl(url) }));
  const snlUrl = safeHttpsUrl(runtime.HGPlaceSnlLinks?.get(text(place.id)));
  const snlLinks: SourceLink[] = snlUrl ? [{ type: "source", label: "Store norske leksikon", url: snlUrl }] : [];
  const links: SourceLink[] = uniqueBy([...configuredLinks, ...beforeAfterLinks, ...snlLinks].filter(link => link.url), link => link.url);
  const photos = links.filter(link =>
    link.type === "image_source" && link.previewImage && link.credit && sourcePhotoLicenses.has(link.license));
  const illustrations = links.filter(editorialSource);
  const portuguese = runtime.HG_I18N?.getLang?.() === "pt";
  const figureLabel = (nb: string, pt: string) => portuguese ? pt : nb;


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
      ${illustrations.length ? `<section class="hg-section hg-place-section hg-place-tab-section pc-sheet-editorial-illustrations">
        <h4>${figureLabel("Fagillustrasjoner", "Ilustrações explicativas")}</h4>
        <p class="hg-place-source-photo-note">${figureLabel("Original fagillustrasjon – ikke fotografi eller kart.", "Ilustração explicativa original – não é fotografia nem mapa.")}</p>
        <div class="hg-place-source-photo-grid">${illustrations.map(figure => `
          <figure class="hg-place-source-photo">
            <img src="${escapeHtml(figure.previewImage)}" alt="${escapeHtml(figure.previewAlt || figure.label)}" loading="lazy" decoding="async">
            <figcaption><strong>${escapeHtml(figure.label)}</strong><span>${escapeHtml(figure.credit)}</span><a href="${escapeHtml(figure.url)}" target="_blank" rel="noopener noreferrer">${figureLabel("Åpne fagkilden", "Abrir a fonte científica")} ↗</a></figcaption>
          </figure>`).join("")}</div>
      </section>` : ""}
      ${labels.length ? `<section class="hg-section hg-place-section hg-place-tab-section"><h4>Kilder i stedprofilen</h4><ul class="hg-place-source-list">${labels.map(label => `<li>${escapeHtml(label)}</li>`).join("")}</ul></section>` : ""}
      ${links.length ? `<section class="hg-section hg-place-section hg-place-tab-section"><h4>Kilder og eksterne oppslag</h4><div class="hg-place-source-link-list">${links.map(link => `<a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(link.label || link.url)}</strong><span>${escapeHtml(humanize(link.type))} ↗</span></a>`).join("")}</div></section>` : ""}
      ${!labels.length && !links.length && !imageCredits ? '<div class="hg-place-tab-empty">Ingen brukerrettede kilder er registrert for dette stedet ennå.</div>' : ""}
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
  link.href = "css/place-sheet-sources.css?v=20261216-popup2";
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
  sourcesBySlot.delete(slot);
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
  invalidate(slot);
  const context = await resolvePlaceKnowledgeContext(place);
  if (generation !== hydrationGeneration || !slot.isConnected) return;
  const shellId = text(shell()?.dataset.placeId);
  if (shellId && shellId !== id) return;
  const view = sourcePresentation(place);
  slot.innerHTML = `<button type="button" class="pc-sources-close" data-hg-place-sources-close autofocus aria-label="Lukk kilder">Lukk ×</button>` + renderSourceView(view, context.visibleArticles);
  sourcesBySlot.set(slot, { place, articles: context.visibleArticles, localized: view.externalLinks !== place.externalLinks || runtime.HG_I18N?.hasMediaLabels?.(place) === true });
  slot.dataset.placeId = id;
  slot.hidden = false;
  // The registry is already loaded by the map resolver; do not block Kilder
  // while it is in flight. Refresh only the still-current source subtree.
  const mapLogos = runtime.HGPlaceMapLogos;
  if (!mapLogos?.getCredit?.(id)) void mapLogos?.load?.().then(() => {
    if (!mapLogos.getCredit?.(id) || generation !== hydrationGeneration || !slot.isConnected
        || slot.hidden || text(slot.dataset.placeId) !== id || text(shell()?.dataset.placeId) !== id) return;
    const state = sourcesBySlot.get(slot);
    const owner = slot.querySelector<HTMLElement>('[data-hg-place-sheet-owner="sources"]');
    if (!state || !owner || owner.querySelector('[data-image-credit="mapIllustration"]')) return;
    const creditHtml = renderMapIllustrationCredit(sourcePresentation(state.place));
    if (!creditHtml) return;
    const existing = owner.querySelector(".hg-place-image-credits");
    if (existing) existing.insertAdjacentHTML("beforeend", creditHtml);
    else {
      const heading = runtime.HG_I18N?.getLang?.() === "pt" ? "Créditos das imagens" : "Bildekreditering";
      const section = `<section class="hg-place-image-credits"><h4>${heading}</h4>${creditHtml}</section>`;
      const title = owner.querySelector("h3");
      if (title) title.insertAdjacentHTML("afterend", section);
      else owner.insertAdjacentHTML("afterbegin", section);
    }
    // A late registry response must not replace existing links, focus or dialog.
    owner.querySelector(".hg-place-tab-empty")?.remove();
  }).catch(() => {});
}

export function adoptCanonicalSources(placeId: string): HTMLElement | null {
  const id = text(placeId);
  const slot = ensureSlot();
  if (!id || !(slot instanceof HTMLElement)) return null;
  const owner = slot.querySelector<HTMLElement>('[data-hg-place-sheet-owner="sources"]');
  if (!slot.hidden && text(slot.dataset.placeId) === id && owner instanceof HTMLElement) return slot;
  void hydrate(id);
  return null;
}

function onUnifiedReady(event: Event): void {
  const id = text((event as CustomEvent<{ placeId?: string }>).detail?.placeId);
  if (id) adoptCanonicalSources(id);
}

function onLanguageChange(): void {
  const slot = document.querySelector<HTMLElement>('#placeCard > [data-hg-place-sheet-sources="1"]');
  const owner = slot?.querySelector<HTMLElement>('[data-hg-place-sheet-owner="sources"]');
  const state = slot && sourcesBySlot.get(slot);
  if (!state || !slot || !owner || slot.hidden || text(slot.dataset.placeId) !== text(state.place.id)) return;
  const view = sourcePresentation(state.place);
  const localized = view.externalLinks !== state.place.externalLinks || runtime.HG_I18N?.hasMediaLabels?.(state.place) === true;
  // Change only the display subtree; never invalidate or close the dialog.
  if (localized || state.localized || runtime.HGPlaceMapLogos?.getCredit?.(text(state.place.id))) owner.outerHTML = renderSourceView(view, state.articles);
  state.localized = localized;
}

ensureStylesheet();
runtime.addEventListener("hg:place-unified-ready", onUnifiedReady);
runtime.addEventListener("hg:langchange", onLanguageChange);

runtime.HGPlaceSheetSections = {
  ...(runtime.HGPlaceSheetSections || {}),
  sources: { renderHtml: renderCanonicalSourcesHtml, adopt: adoptCanonicalSources }
};
