// @ts-nocheck
// js/ui/place-popup-tabs.js
// Samler stedets kunnskapsflater i én fanebasert popup uten å flytte source-data.
(function installPlacePopupTabs(global) {
  "use strict";

  const INSTALL_FLAG = "__HG_PLACE_POPUP_TABS_INSTALLED__";
  const DECORATED_ATTR = "data-hg-place-tabs";
  const readingByPopup = new WeakMap();
  const chronologyByPopup = new WeakMap();
  const leksikonByPopup = new WeakMap();
  const sourcesByPopup = new WeakMap();
  const comparisonsByPopup = new WeakMap();
  const TAB_DEFS = Object.freeze([
    ["about", "Om"],
    ["history", "Historie"],
    ["stories", "Fortellinger"],
    ["before-after", "Før/etter"],
    ["news", "Nyheter"],
    ["reading", "Lesespor"],
    ["sources", "Kilder"],
    ["more", "Mer"]
  ]);

  const text = value => String(value == null ? "" : value).trim();
  const list = value => Array.isArray(value) ? value : [];
  const esc = value => String(value == null ? "" : value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

  function uniqueBy(values, keyFn) {
    const seen = new Set();
    return values.filter(value => {
      const key = keyFn(value);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function strings(values) {
    return list(values).map(text).filter(Boolean);
  }

  function humanize(value) {
    const cleaned = text(value).replaceAll("_", " ").replace(/\s+/g, " ");
    return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : "";
  }

  function safeHttpsUrl(value) {
    const raw = text(value);
    if (!raw) return "";
    try {
      const parsed = new URL(raw, global.location?.origin || undefined);
      return parsed.protocol === "https:" ? parsed.href : "";
    } catch {
      return "";
    }
  }

  // Local source previews require a recorded license and a safe local image path.
  function safeLocalSourcePhoto(value) {
    const src = text(value);
    return /^bilder\/objects\/[a-z0-9_/-]+\.webp$/i.test(src) && !src.includes("..") ? src : "";
  }

  // A separately typed, original local explanatory figure is not a documentary photograph.
  function safeLocalSourceIllustration(value) {
    const src = text(value);
    return /^bilder\/(?:illustrasjoner\/places|steder\/criciuma)\/[a-z0-9_-]+\.webp$/i.test(src) ? src : "";
  }
  function editorialSource(link) {
    return link.type === "illustration_source" && !!link.previewImage && !!link.credit
      && link.license === "project_asset" && link.rightsBasis === "original_editorial_vector_art_no_third_party_photo"
      && /^[a-f0-9]{64}$/i.test(link.assetSha256 || "");
  }

  function section(title, body, extraClass = "") {
    if (!text(body)) return "";
    return `<section class="hg-section hg-place-section hg-place-tab-section ${esc(extraClass)}"><h3>${esc(title)}</h3>${body}</section>`;
  }

  function cards(items, compact = false) {
    const rows = list(items).filter(Boolean);
    if (!rows.length) return "";
    return `<div class="hg-place-tab-card-list">${rows.map(item => {
      const title = text(item?.title || item?.name || item?.label || item?.term || item?.id || "Oppføring");
      const meta = [item?.period || item?.year || item?.date, item?.type || item?.kind || item?.category]
        .map(text).filter(Boolean).join(" · ");
      const summary = text(item?.summary?.one_liner || item?.popupDesc || item?.desc || item?.description || item?.meaning);
      return `<article class="hg-place-tab-card${compact ? " is-compact" : ""}"><strong>${esc(title)}</strong>${meta ? `<span>${esc(meta)}</span>` : ""}${summary ? `<p>${esc(summary)}</p>` : ""}</article>`;
    }).join("")}</div>`;
  }

  async function loadLeksikon(placeId) {
    if (Object.prototype.hasOwnProperty.call(global.LEKSIKON_BY_PLACE || {}, placeId)) {
      return list(global.LEKSIKON_BY_PLACE[placeId]);
    }
    try { await global.HGLeksikon?.init?.(); } catch (error) {
      if (global.DEBUG) console.warn("[place-popup-tabs] Leksikon", error);
    }
    return list(global.LEKSIKON_BY_PLACE?.[placeId]);
  }

  async function loadStories(placeId) {
    if (Object.prototype.hasOwnProperty.call(global.HGStories?.byPlace || {}, placeId)) {
      return list(global.HGStories.byPlace[placeId]);
    }
    try { await global.HGStories?.init?.(); } catch {}
    try { return list(global.HGStories?.getByPlace?.(placeId)); } catch { return []; }
  }

  function mergeLesesporSources(...sources) {
    return uniqueBy(sources.flatMap(list), item => text(item?.id)
      || [item?.title, item?.author, item?.publication, item?.year || item?.date].map(text).join("|"));
  }

  function placeOpenLesespor(placeId) {
    return list(global.HGPlaceOpen?.get?.(placeId)?.lesespor);
  }

  async function loadLesespor(placeId) {
    const canonical = placeOpenLesespor(placeId);
    if (canonical.length) return mergeLesesporSources(global.LESESPOR, canonical);
    if (Array.isArray(global.LESESPOR)) return global.LESESPOR;
    try {
      const value = await global.DataHub?.loadLesespor?.({ cache: "default" });
      const aggregate = Array.isArray(value?.items) ? value.items : list(value);
      return mergeLesesporSources(aggregate, placeOpenLesespor(placeId));
    } catch {
      return mergeLesesporSources(global.LESESPOR, placeOpenLesespor(placeId));
    }
  }

  async function loadLanguage(placeId) {
    if (Object.prototype.hasOwnProperty.call(global.HG_PLACE_OPEN_LANGUAGE || {}, placeId)) {
      return global.HG_PLACE_OPEN_LANGUAGE[placeId];
    }
    try {
      const manifestResponse = await fetch("data/leksikon/sprak/manifest.json", { cache: "default" });
      if (!manifestResponse.ok) return null;
      const manifest = await manifestResponse.json();
      const path = text(manifest?.place_files?.[placeId]);
      if (!path) return null;
      const response = await fetch(path, { cache: "default" });
      if (!response.ok) return null;
      const article = await response.json();
      return text(article?.place_id) === placeId ? article : null;
    } catch {
      return null;
    }
  }

  function mainArticle(articles, place) {
    // Explicit news records must never be consumed as the main place article.
    const newsTypes = new Set(["historical_news", "gamle_nyheter", "gamle nyheter", "avisnotis", "newspaper", "old_news", "news_note", "nyere_notis", "nyere notis"]);
    const rows = list(articles).filter(article => ![article?.type, article?.kind, article?.category]
      .some(value => newsTypes.has(text(value).toLowerCase())));
    const placeName = text(place?.name).toLowerCase();
    return rows.find(article => text(article?.title || article?.name).toLowerCase() === placeName)
      || rows.find(article => /hoved|main|primary/.test([article?.id, article?.type, article?.kind].map(value => text(value).toLowerCase()).join(" ")))
      || rows[0]
      || null;
  }

  function visibleArticlesForPopup(articles, main) {
    const rows = list(articles).filter(Boolean);
    if (main?.suppress_untitled_legacy_articles !== true) return rows;
    return rows.filter(article => (
      article === main || Boolean(text(article?.title || article?.name || article?.label))
    ));
  }

  function classifyArticle(article) {
    const signals = [
      article?.id, article?.title, article?.name, article?.type, article?.kind,
      article?.category, article?.popupDesc, article?.summary?.one_liner,
      ...strings(article?.tags), ...strings(article?.summary?.themes)
    ].map(value => text(value).toLowerCase()).join(" ");
    const has = terms => terms.some(term => signals.includes(term));
    if (has(["historical_news", "gamle_nyheter", "gamle nyheter", "avisnotis", "newspaper", "moralpanikk", "old_news"])) return "historical_news";
    if (has(["news_note", "nyere_notis", "nyere notis", "incident", "brann", "politi", "drap"])) return "news_notes";
    if (has(["arrangement", "event", "competition", "sports_event", "stevne", "rekord", "resultat", "statistikk"])) return "events";
    if (has(["object", "objekt", "artifact", "anlegg", "facility", "installation", "infrastructure", "dekke"])) return "objects";
    return "history";
  }

  function renderAbout(article, currentPopupText, localized = false) {
    if (!article) return "";
    const current = text(currentPopupText).replace(/\s+/g, " ");
    const wiki = (Array.isArray(article?.wikiText) ? article.wikiText : [article?.wikiText])
      .map(text).filter(value => value && value.replace(/\s+/g, " ") !== current);
    const facts = list(article?.facts);
    const built = article?.built_environment && typeof article.built_environment === "object" ? article.built_environment : {};
    const builtRows = [
      built.original_function ? `<p><strong>${localized ? "Função original:" : "Opprinnelig funksjon:"}</strong> ${esc(built.original_function)}</p>` : "",
      built.current_function ? `<p><strong>${localized ? "Função atual:" : "Funksjon i dag:"}</strong> ${esc(built.current_function)}</p>` : "",
      ...list(built.changes).map(change => localized && typeof change === "string" ? `<p>${esc(change)}</p>` : `<p><strong>${esc(change?.label || change?.year || "Endring")}:</strong> ${esc(change?.desc || "")}</p>`)
    ].filter(Boolean).join("");
    const factHtml = facts.length ? `<div class="hg-place-tab-facts">${facts.map(fact => `<div><strong>${esc(fact?.label || fact?.id || "Fakta")}</strong><p>${esc(fact?.desc || "")}</p></div>`).join("")}</div>` : "";
    return [
      wiki.length ? section(localized ? "Artigo do léxico" : "Leksikonartikkel", wiki.map(value => `<p>${esc(value)}</p>`).join("")) : "",
      factHtml ? section(localized ? "Fatos" : "Fakta", factHtml) : "",
      builtRows ? section(localized ? "Ambiente construído e função" : "Bygd miljø og funksjon", builtRows) : ""
    ].join("");
  }

  function renderTimeline(rows, placeId) {
    const normalized = uniqueBy(list(rows).filter(Boolean), row => [row?.date, row?.year, row?.period, row?.desc].map(text).join("|"))
      .sort((a, b) => (Number(a?.year || String(a?.date || "").slice(0, 4)) || 0) - (Number(b?.year || String(b?.date || "").slice(0, 4)) || 0));
    if (!normalized.length) return "";
    return `<div class="hg-place-tab-timeline">${normalized.map(source => {
      const row = global.HG_I18N?.localizeChronology?.(source, placeId) || source;
      const when = text(row?.date || row?.year || row?.period || "Tidslag");
      const title = text(row?.title || row?.label || (row?.period !== when ? row?.period : ""));
      const desc = text(row?.desc || row?.summary || row?.description);
      return `<article class="hg-place-tab-timeline-item"><span>${esc(when)}</span><div>${title ? `<strong>${esc(title)}</strong>` : ""}${desc ? `<p>${esc(desc)}</p>` : ""}</div></article>`;
    }).join("")}</div>`;
  }

  function chronologyLocalized(rows, placeId) {
    return rows.some(row => row && global.HG_I18N?.localizeChronology && global.HG_I18N.localizeChronology(row, placeId) !== row);
  }

  function renderTimelineSection(rows, placeId) {
    const title = chronologyLocalized(rows, placeId) ? global.HG_I18N?.t?.("ui.place.timeline", "Tidslinje") || "Tidslinje" : "Tidslinje";
    return section(title, renderTimeline(rows, placeId));
  }

  function renderStories(stories, legacyStories, translatedLegacy = null) {
    const canonical = list(stories);
    const canonicalTitles = new Set(canonical.map(story => text(story?.title || story?.name).toLowerCase()).filter(Boolean));
    // Deduplicate on canonical titles, then apply the display view. Localization
    // must not make an already-present legacy story appear a second time.
    const legacy = list(legacyStories).flatMap((story, index) => {
      if (canonicalTitles.has(text(story?.title || story?.name).toLowerCase())) return [];
      const view = translatedLegacy?.[index];
      return [view && view !== story ? {...view, summary: view.summary || {one_liner: view.one_liner}} : story];
    });
    const canonicalHtml = canonical.length ? `<div class="hg-place-story-list">${canonical.map(source => {
      const story = global.HG_I18N?.localizeStory?.(source) || source;
      const meta = [story?.type, story?.year].map(text).filter(Boolean).join(" · ");
      const summary = text(story?.summary || story?.story);
      return `<article class="hg-place-story-card"><strong>${esc(story?.title || story?.name || story?.id || "Fortelling")}</strong>${meta ? `<span>${esc(meta)}</span>` : ""}${summary ? `<p>${esc(summary)}</p>` : ""}</article>`;
    }).join("")}</div>` : "";
    return canonicalHtml + (legacy.length ? section("Eldre leksikonspor", cards(legacy, true)) : "")
      || `<div class="hg-place-tab-empty">Ingen fortellinger for dette stedet ennå.</div>`;
  }

  function renderBeforeAfter(place) {
    place = global.HG_I18N?.localizePlace?.(place) || place;
    const shared = global.HGPlaceSheetSections?.beforeAfter?.renderContentHtml;
    if (typeof shared === "function") {
      try {
        const html = String(shared(place) || "");
        if (html) return html;
      } catch {}
    }
    const data = place?.for_na && typeof place.for_na === "object" ? place.for_na : null;
    if (!data) return `<div class="hg-place-tab-empty">Ingen før/etter-innhold for dette stedet ennå.</div>`;
    const images = [
      {
        label: text(data.beforeImageLabel || data.before_image_label || "Før"),
        url: data.beforeImage || data.before_image || data.imageBefore,
        meta: data.beforeImageMeta || data.before_image_meta
      },
      {
        label: text(data.nowImageLabel || data.now_image_label || "Nå"),
        url: data.nowImage || data.now_image || data.imageNow,
        meta: data.nowImageMeta || data.now_image_meta
      }
    ].filter(item => safeHttpsUrl(item.url) || text(item.url).startsWith("bilder/") || text(item.url).startsWith("assets/"));
    const imageHtml = images.length ? `<div class="hg-place-before-after-media">${images.map(item => {
      const credit = text(item.meta?.credit || item.meta?.author);
      const license = text(item.meta?.license);
      const sourcePage = safeHttpsUrl(item.meta?.sourcePage || item.meta?.sourceUrl);
      const attribution = [credit, license].filter(Boolean).join(" · ");
      return `<figure><img src="${esc(item.url)}" alt="${esc(item.label)}: ${esc(place?.name || "stedet")}" loading="lazy"><figcaption><strong>${esc(item.label)}</strong>${attribution ? `<span>${esc(attribution)}</span>` : ""}${sourcePage ? `<a href="${esc(sourcePage)}" target="_blank" rel="noopener noreferrer">Bildekilde ↗</a>` : ""}</figcaption></figure>`;
    }).join("")}</div>` : "";
    const lookFor = strings(data.lookFor || data.look_for || data.observe || data.observer);
    return imageHtml + [
      text(data.before) ? section("Før", `<p>${esc(data.before)}</p>`) : "",
      text(data.now) ? section("Nå", `<p>${esc(data.now)}</p>`) : "",
      text(data.change) ? section("Endring", `<p>${esc(data.change)}</p>`) : "",
      lookFor.length ? section("Se etter i dag", `<ul>${lookFor.map(item => `<li>${esc(item)}</li>`).join("")}</ul>`) : ""
    ].join("");
  }

  function newsCards(items) {
    const rows = list(items).filter(Boolean);
    if (!rows.length) return "";
    return `<div class="hg-place-tab-card-list">${rows.map(item => {
      const title = text(item?.title || item?.name || item?.id || "Notis");
      const meta = [item?.date || item?.year || item?.period, item?.category || item?.type]
        .map(text).filter(Boolean).join(" · ");
      const summary = text(item?.summary?.one_liner || item?.popupDesc || item?.desc || item?.description);
      const rawSource = list(item?.sources)[0];
      const sourceUrl = safeHttpsUrl(typeof rawSource === "string" ? rawSource : rawSource?.url);
      const sourceLabel = text(typeof rawSource === "string" ? "Offisiell kilde" : rawSource?.label || rawSource?.title || "Offisiell kilde");
      return `<article class="hg-place-tab-card"><strong>${esc(title)}</strong>${meta ? `<span>${esc(meta)}</span>` : ""}${summary ? `<p>${esc(summary)}</p>` : ""}${sourceUrl ? `<a class="hg-place-news-source" href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(sourceLabel)} ↗</a>` : ""}</article>`;
    }).join("")}</div>`;
  }

  function renderNews(oldNews, newNews) {
    const shared = global.HGPlaceSheetSections?.news?.renderContentHtml;
    if (typeof shared === "function") {
      try {
        const html = String(shared(oldNews, newNews) || "");
        if (html) return html;
      } catch {}
    }
    return (list(oldNews).length ? section("Gamle nyheter", newsCards(oldNews)) : "")
      + (list(newNews).length ? section("Nyere notiser", newsCards(newNews)) : "")
      || `<div class="hg-place-tab-empty">Ingen nyheter eller notiser knyttet til stedet ennå.</div>`;
  }

  function renderLesespor(items, placeId) {
    const rows = uniqueBy(list(items).filter(item => {
      if (!list(item?.place_ids).map(text).includes(placeId)) return false;
      const access = [item?.access, item?.access_note, item?.note].map(value => text(value).toLowerCase()).join(" ");
      return !["paywall", "subscription", "subscriber", "abonnement", "betalingsmur", "krever abonnement"].some(term => access.includes(term));
    }), item => text(item?.id) || [item?.title, item?.author, item?.publication, item?.year || item?.date].map(text).join("|"));
    if (!rows.length) return `<div class="hg-place-tab-empty">${esc(global.HG_I18N?.t?.("ui.reading.empty", "Ingen åpne Lesespor for dette stedet ennå.") || "Ingen åpne Lesespor for dette stedet ennå.")}</div>`;
    rows.sort((a, b) => (Number(b?.year || String(b?.date || "").slice(0, 4)) || 0) - (Number(a?.year || String(a?.date || "").slice(0, 4)) || 0));
    return `<div class="hg-place-reading-list">${rows.map(source => {
      const item = global.HG_I18N?.localizeReading?.(source) || source;
      const url = safeHttpsUrl(item?.url);
      const meta = [item?.author, item?.publication, item?.year || item?.date, item?.type].map(text).filter(Boolean).join(" · ");
      return `<article class="hg-place-reading-card"><strong>${esc(item?.title || global.HG_I18N?.t?.("ui.reading.untitled", "Uten tittel") || "Uten tittel")}</strong>${meta ? `<span>${esc(meta)}</span>` : ""}${item?.relevance ? `<p>${esc(item.relevance)}</p>` : ""}${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(global.HG_I18N?.t?.("ui.reading.openText", "Les teksten ↗") || "Les teksten ↗")}</a>` : ""}</article>`;
    }).join("")}</div>`;
  }

  // Show credits for the exact active landscape/portrait files, not unrelated
  // source photos. Restrict links to the recorded Commons work and CC license.
  function renderActivePhotoCredits(place) {
    const rows = [["image", "Stedsbilde"], ["frontImage", "Stående bilde"]].map(([field, label]) => {
      const path = text(place?.[field]);
      const meta = place?.[field + "Meta"];
      const license = /^CC BY-SA (3\.0|4\.0)$/.exec(text(meta?.license));
      const transformation = text(meta?.transformation || meta?.localCopyNote || meta?.note);
      const displayTransformation = text(global.HG_I18N?.localizeMediaLabel?.(place, field, "transformation")) || transformation;
      const displayCredit = text(global.HG_I18N?.localizeMediaLabel?.(place, field, "credit")) || text(meta?.credit);
      if (!/^bilder\/places\/[a-z0-9_/-]+\.(webp|png|jpe?g)$/i.test(path) || path.includes("..") ||
          !license || !text(meta?.creator || meta?.author) || !text(meta?.credit) || !transformation) return "";
      let source;
      try {
        const url = new URL(text(meta.sourcePage || meta.source));
        const commons = url.origin === "https://commons.wikimedia.org" && url.pathname.startsWith("/wiki/File:");
        const localHistory = url.origin === "https://lokalhistoriewiki.no" && url.pathname.startsWith("/wiki/Fil:");
        if ((!commons && !localHistory) || url.username || url.password) return "";
        source = url.href;
      } catch { return ""; }
      const illustration = meta.imageKind === "illustration" || meta.source === "history_go_editorial_illustration";
      const disclosure = illustration ? " · Illustrasjon – ikke fotografi" : "";
      const sourceLabel = illustration ? "Fotoreferanse" : "Originalfoto";
      const licenseUrl = `https://creativecommons.org/licenses/by-sa/${license[1]}/`;
      return `<li class="hg-active-photo-credit"><strong>${esc(label)}:</strong> ${esc(displayCredit)}${disclosure} · <a href="${esc(source)}" target="_blank" rel="noopener noreferrer">${sourceLabel}</a> · <a href="${licenseUrl}" target="_blank" rel="noopener noreferrer">${esc(meta.license)}</a><p>${esc(displayTransformation)}</p></li>`;
    }).filter(Boolean);
    return rows.join("");
  }

  function renderSources(place, articles, includeProfileLabels = true) {
    place = global.HG_I18N?.localizePlace?.(place) || place;
    const sourceProfile = place?.source_summary && typeof place.source_summary === "object" ? place.source_summary : (place?.sourceSummary || {});
    const labels = includeProfileLabels ? uniqueBy(strings(sourceProfile?.safe_sources || sourceProfile?.sources), value => value) : [];
    const configuredLinks = [place, ...list(articles)].flatMap(value => list(value?.externalLinks)).map(link => ({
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
    const beforeAfterLinks = [
      ...strings(place?.for_na?.sources || place?.for_na?.kilder || place?.for_na?.source),
      text(place?.for_na?.beforeImageMeta?.sourcePage || place?.for_na?.before_image_meta?.sourcePage),
      text(place?.for_na?.nowImageMeta?.sourcePage || place?.for_na?.now_image_meta?.sourcePage)
    ].map(url => ({ type: "image_source", label: "Bilde- og sammenligningskilde", url: safeHttpsUrl(url) }));
    const links = uniqueBy([...configuredLinks, ...beforeAfterLinks].filter(link => link.url), link => link.url);
    // A documentary source image is not a PlaceCard Objects collection.
    // External publisher images remain links unless the asset is locally cleared.
    const localPhotos = links.filter(link => link.type === "image_source" && link.previewImage && link.credit
      && ["CC BY-SA 4.0", "CC BY-SA 3.0", "CC BY 4.0", "CC0 1.0"].includes(link.license));
    const photoHtml = localPhotos.length ? section("Kildebilder",
      `<p class="hg-place-source-photo-note">Dokumenterte fotografier – ikke en ferdig Objects-samling.</p><div class="hg-place-source-photo-grid">${localPhotos.map(link => `
        <figure class="hg-place-source-photo"><img src="${esc(link.previewImage)}" alt="${esc(link.previewAlt || link.label)}" loading="lazy" decoding="async">
        <figcaption><strong>${esc(link.label)}</strong><span>${esc(link.credit)} · ${esc(link.license)}</span><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">Åpne originalkilde ↗</a></figcaption></figure>`).join("")}</div>`, "hg-place-source-photo-section") : "";
    const figures = links.filter(editorialSource);
    const pt = global.HG_I18N?.getLang?.() === "pt";
    const localLabel = (nb, portuguese) => pt ? portuguese : nb;
    const illustrationHtml = figures.length ? section(localLabel("Fagillustrasjoner", "Ilustrações explicativas"),
      `<p class="hg-place-source-photo-note">${localLabel("Original fagillustrasjon – ikke fotografi eller kart.", "Ilustração explicativa original – não é fotografia nem mapa.")}</p><div class="hg-place-source-photo-grid">${figures.map(figure => `
        <figure class="hg-place-source-photo"><img src="${esc(figure.previewImage)}" alt="${esc(figure.previewAlt || figure.label)}" loading="lazy" decoding="async">
        <figcaption><strong>${esc(figure.label)}</strong><span>${esc(figure.credit)}</span><a href="${esc(figure.url)}" target="_blank" rel="noopener noreferrer">${localLabel("Åpne fagkilden", "Abrir a fonte científica")} ↗</a></figcaption></figure>`).join("")}</div>`, "pc-sheet-editorial-illustrations") : "";
    const activePhotoCredits = renderActivePhotoCredits(place);
    const activePhotoHtml = activePhotoCredits ? section("Bildekreditering", `<ul>${activePhotoCredits}</ul>`) : "";
    return activePhotoHtml + photoHtml + illustrationHtml + (labels.length ? section("Kilder i stedprofilen", `<ul>${labels.map(label => `<li>${esc(label)}</li>`).join("")}</ul>`) : "")
      + (links.length ? section("Kilder og eksterne oppslag", `<div class="hg-place-source-link-list">${links.map(link => `<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer"><strong>${esc(link.label || link.url)}</strong><span>${esc(humanize(link.type))} ↗</span></a>`).join("")}</div>`) : "")
      || `<div class="hg-place-tab-empty">Ingen brukerrettede kilder er registrert for dette stedet ennå.</div>`;
  }

  function languageCards(items) {
    const rows = list(items).filter(Boolean);
    if (!rows.length) return "";
    return `<div class="hg-place-tab-card-list">${rows.map(item => {
      const title = text(item?.term || item?.title || item?.id || "Oppslag");
      const type = humanize(item?.type || "språkoppføring");
      const meaning = text(item?.meaning || item?.desc || item?.description);
      const context = text(item?.context);
      const rawSource = list(item?.sources)[0];
      const sourceUrl = safeHttpsUrl(typeof rawSource === "string" ? rawSource : rawSource?.url);
      const sourceLabel = text(typeof rawSource === "string" ? "Kilde" : rawSource?.label || rawSource?.title || "Kilde");
      return `<article class="hg-place-tab-card hg-place-language-card"><strong>${esc(title)}</strong>${type ? `<span>${esc(type)}</span>` : ""}${meaning ? `<p>${esc(meaning)}</p>` : ""}${context ? `<p class="hg-place-language-context">${esc(context)}</p>` : ""}${sourceUrl ? `<a class="hg-place-more-source" href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(sourceLabel)} ↗</a>` : ""}</article>`;
    }).join("")}</div>`;
  }

  function renderMore(article, objectArticles, languageArticle, localized = false) {
    const interpretation = article?.interpretation && typeof article.interpretation === "object" ? article.interpretation : {};
    const artifacts = [...list(article?.artifacts), ...list(article?.objects), ...list(objectArticles)];
    const languageEntries = list(languageArticle?.entries);
    // The legacy direct-tabs router classifies these three headings verbatim.
    // Keep its canonical routing keys while the article body is localized.
    return [
      artifacts.length ? section("Spor og objekter", cards(artifacts, true)) : "",
      strings(interpretation.what_to_notice).length ? section("Legg merke til", `<ul>${strings(interpretation.what_to_notice).map(value => `<li>${esc(value)}</li>`).join("")}</ul>`) : "",
      strings(interpretation.why_it_matters).length ? section("Hvorfor det betyr noe", `<ul>${strings(interpretation.why_it_matters).map(value => `<li>${esc(value)}</li>`).join("")}</ul>`) : "",
      strings(interpretation.counterpoints).length ? section("Motpunkter", `<ul>${strings(interpretation.counterpoints).map(value => `<li>${esc(value)}</li>`).join("")}</ul>`) : "",
      languageEntries.length ? section("Språkleksikon", languageCards(languageEntries)) : ""
    ].join("");
  }

  function createTabs(body, place) {
    const hero = body.querySelector(":scope > .hg-place-hero");
    const tablist = document.createElement("nav");
    tablist.className = "hg-place-tabs";
    tablist.setAttribute("role", "tablist");
    tablist.setAttribute("aria-label", `Innhold for ${text(place?.name || "stedet")}`);
    const panelWrap = document.createElement("div");
    panelWrap.className = "hg-place-tab-panels";
    const panels = {};

    TAB_DEFS.forEach(([id, label], index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "hg-place-tab";
      button.id = `hg-place-tab-${id}`;
      button.dataset.placeTab = id;
      button.textContent = label;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", `hg-place-panel-${id}`);
      button.setAttribute("aria-selected", index === 0 ? "true" : "false");
      button.tabIndex = index === 0 ? 0 : -1;
      if (id !== "more") tablist.appendChild(button);

      const panel = document.createElement("section");
      panel.className = "hg-place-tab-panel";
      panel.id = `hg-place-panel-${id}`;
      panel.dataset.placePanel = id;
      panel.setAttribute("role", "tabpanel");
      if (id !== "more") panel.setAttribute("aria-labelledby", button.id);
      else {
        panel.dataset.stagingPanel = "more";
        panel.setAttribute("aria-hidden", "true");
      }
      panel.hidden = index !== 0;
      panels[id] = panel;
      panelWrap.appendChild(panel);
    });

    if (hero) hero.insertAdjacentElement("afterend", tablist);
    else body.prepend(tablist);
    tablist.insertAdjacentElement("afterend", panelWrap);

    const activate = (id, focus = false) => {
      const selected = tablist.querySelector(`[data-place-tab="${CSS.escape(id)}"]`);
      if (!selected) return;
      tablist.querySelectorAll("[role=tab]").forEach(button => {
        const active = button === selected;
        button.setAttribute("aria-selected", active ? "true" : "false");
        button.tabIndex = active ? 0 : -1;
      });
      Object.entries(panels).forEach(([panelId, panel]) => { panel.hidden = panelId !== id; });
      if (focus) selected.focus();
    };

    tablist.addEventListener("click", event => {
      const target = event.target instanceof Element ? event.target.closest("[data-place-tab]") : null;
      if (target) activate(target.dataset.placeTab, false);
    });
    tablist.addEventListener("keydown", event => {
      const buttons = [...tablist.querySelectorAll("[role=tab]")];
      const index = buttons.indexOf(document.activeElement);
      if (index < 0) return;
      let next = index;
      if (event.key === "ArrowRight") next = (index + 1) % buttons.length;
      else if (event.key === "ArrowLeft") next = (index - 1 + buttons.length) % buttons.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = buttons.length - 1;
      else return;
      event.preventDefault();
      activate(buttons[next].dataset.placeTab, true);
    });

    return { hero, tablist, panelWrap, panels };
  }

  function isWonderkammerNode(node) {
    if (!(node instanceof Element)) return false;
    const classes = text(node.className).toLowerCase();
    const heading = text(node.querySelector?.("h2,h3,h4")?.textContent).toLowerCase();
    return classes.includes("wonderkammer") || /(^|\s)wk[-_]/.test(classes) || heading.includes("wonderkammer");
  }

  function distributeExisting(body, tabs) {
    [...body.children].filter(node => node !== tabs.hero && node !== tabs.tablist && node !== tabs.panelWrap).forEach(node => {
      if (!(node instanceof Element)) return;
      if (isWonderkammerNode(node) || node.classList.contains("hg-place-people-section")) return node.remove();
      if (node.classList.contains("hg-place-history-section") || node.classList.contains("hg-section-events")) tabs.panels.history.appendChild(node);
      else if (node.classList.contains("hg-section-stories")) tabs.panels.stories.appendChild(node);
      else if (node.classList.contains("hg-place-sources-section")) tabs.panels.sources.appendChild(node);
      else if (node.classList.contains("hg-place-relations-section") || node.classList.contains("hg-place-knowledge-section") || node.classList.contains("hg-place-observations-section")) tabs.panels.more.appendChild(node);
      else tabs.panels.about.appendChild(node);
    });
  }

  function append(panel, html, marker) {
    if (!panel || !text(html)) return;
    const holder = document.createElement("div");
    holder.className = "hg-place-tab-generated";
    if (marker) holder.dataset.generated = marker;
    holder.innerHTML = html;
    panel.appendChild(holder);
  }

  async function hydrate(place, tabs, popup) {
    const placeId = text(place?.id);
    if (!placeId || !popup?.isConnected) return;
    const [articles, stories, lesespor, language] = await Promise.all([
      loadLeksikon(placeId), loadStories(placeId), loadLesespor(placeId), loadLanguage(placeId)
    ]);
    if (!popup.isConnected) return;

    const main = mainArticle(articles, place);
    const visibleArticles = visibleArticlesForPopup(articles, main);
    const extras = visibleArticles.filter(article => article !== main);
    const buckets = { history: [], events: [], historical_news: [], news_notes: [], objects: [] };
    extras.forEach(article => {
      const key = classifyArticle(article);
      (buckets[key] || buckets.history).push(article);
    });

    // Classification and progression use the canonical rows. Only their rendered
    // article prose is localized, never the stored article or bucket selection.
    const mainView = global.HG_I18N?.localizeLeksikon?.(main, placeId) || main;
    const localizedMain = mainView !== main;
    append(tabs.panels.about, renderAbout(mainView, place?.popupDesc || place?.description || place?.desc, localizedMain), "leksikon-about");
    const chronologyRows = [...list(main?.chronology), ...extras.flatMap(article => list(article?.chronology))];
    const timeline = renderTimelineSection(chronologyRows, placeId);
    if (timeline) {
      append(tabs.panels.history, timeline, "chronology");
      chronologyByPopup.set(popup, { panel: tabs.panels.history, rows: chronologyRows, placeId, localized: chronologyLocalized(chronologyRows, placeId) });
    }
    if (buckets.history.length) append(tabs.panels.history, section("Historie og bruksspor", cards(buckets.history)), "history-articles");
    const events = [...list(main?.events?.politics_society), ...buckets.events];
    if (events.length) append(tabs.panels.history, section("Hendelser og samfunn", cards(events)), "events");

    const existingStories = tabs.panels.stories.querySelector(".hg-section-stories");
    const legacyStories = list(main?.stories);
    if (!existingStories || legacyStories.length) append(tabs.panels.stories, renderStories(existingStories ? [] : stories, legacyStories, localizedMain ? list(mainView?.stories) : null), "stories");
    if (!tabs.panels.stories.children.length) append(tabs.panels.stories, renderStories(stories, legacyStories), "stories-empty");

    append(tabs.panels["before-after"], renderBeforeAfter(place), "before-after");
    const comparisonView = global.HG_I18N?.localizePlace?.(place) || place;
    comparisonsByPopup.set(popup, { panel: tabs.panels["before-after"], place, localized: comparisonView.for_na !== place.for_na });
    const unifiedNewsTarget = popup.closest("#pcUnifiedKnowledgeHost")
      ? document.querySelector('#placeCard [data-hg-place-sheet-section="news"]')
      : null;
    let ownsNews = false;
    if (unifiedNewsTarget instanceof HTMLElement && typeof global.HGPlaceSheetSections?.news?.mount === "function") {
      try { ownsNews = Boolean(global.HGPlaceSheetSections.news.mount(unifiedNewsTarget, buckets.historical_news, buckets.news_notes)); } catch {}
    }
    if (ownsNews) {
      tabs.panels.news.hidden = true;
      tabs.panels.news.setAttribute("aria-hidden", "true");
      tabs.panels.news.dataset.hgUnifiedSection = "news";
    } else {
      append(tabs.panels.news, renderNews(buckets.historical_news, buckets.news_notes), "news");
    }
    append(tabs.panels.reading, renderLesespor(lesespor, placeId), "reading");
    readingByPopup.set(popup, { panel: tabs.panels.reading, items: lesespor, placeId });
    const hasExistingSourceProfile = Boolean(tabs.panels.sources.querySelector(".hg-place-sources-section"));
    const sourceView = global.HG_I18N?.localizePlace?.(place) || place;
    append(tabs.panels.sources, renderSources(place, visibleArticles, !hasExistingSourceProfile), "sources");
    sourcesByPopup.set(popup, {
      panel: tabs.panels.sources, place, articles: visibleArticles,
      includeProfileLabels: !hasExistingSourceProfile,
      localized: sourceView.externalLinks !== place.externalLinks || global.HG_I18N?.hasMediaLabels?.(place) === true
    });
    append(tabs.panels.more, renderMore(mainView, buckets.objects, language, localizedMain), "more");
    leksikonByPopup.set(popup, { tabs, main, place, placeId, objects: buckets.objects, language, stories: existingStories ? [] : stories, localized: localizedMain });

    if (visibleArticles.length && typeof global.HGLeksikon?.leksikonReadRecordsForPlace === "function") {
      try {
        global.HGLeksikon.leksikonReadRecordsForPlace(place, placeId)
          .forEach(record => global.HGReads?.recordLeksikon?.(record));
      } catch {}
    }
  }

  function resolvePopupRoot(root = null) {
    if (root instanceof HTMLElement) {
      if (root.matches(".hg-popup.place-popup-v2")) return root;
      const nested = root.querySelector(".hg-popup.place-popup-v2");
      if (nested instanceof HTMLElement) return nested;
      const owner = root.closest?.(".hg-popup.place-popup-v2");
      if (owner instanceof HTMLElement) return owner;
    }
    return document.querySelector(".hg-popup.place-popup-v2");
  }

  function decorate(place, root = null) {
    const popup = resolvePopupRoot(root);
    const article = popup?.querySelector(".hg-place-popup-v2");
    const body = article?.querySelector(":scope > .hg-place-popup-body");
    if (!popup || !article || !body || article.hasAttribute(DECORATED_ATTR)) return;
    // Micro Places own a separate, intentionally small information surface.
    // Never inflate it into the full eight-tab production popup.
    if (article.getAttribute("data-place-tier") === "micro") return;
    article.setAttribute(DECORATED_ATTR, "1");
    const tabs = createTabs(body, place);
    distributeExisting(body, tabs);
    void hydrate(place, tabs, popup);
  }

  function install() {
    if (global[INSTALL_FLAG]) return true;
    const current = global.showPlacePopup;
    if (typeof current !== "function" || current.__hgPlacePopupTabs || current.__hgPlacePopupV2 !== true) return false;
    const wrapped = function showTabbedPlacePopup(place) {
      const result = current.apply(this, arguments);
      if (result && typeof result.then === "function") {
        void result.then(() => decorate(global.HGPlaceOpen?.getPlace?.(place) || place))
          .catch(error => console.warn("[place-popup-tabs]", error));
      } else {
        try { decorate(place); } catch (error) { console.warn("[place-popup-tabs]", error); }
      }
      return result;
    };
    wrapped.__hgPlacePopupTabs = true;
    wrapped.__hgPlacePopupV2 = true;
    wrapped.__previous = current;
    global.showPlacePopup = wrapped;
    global.HGPlacePopupTabs = {
      decoratePopup: decorate,
      resolveLesespor: loadLesespor,
      tabs: TAB_DEFS.map(([id, label]) => ({ id, label }))
    };
    global[INSTALL_FLAG] = true;
    return true;
  }

  global.addEventListener?.("hg:langchange", () => {
    for (const popup of document.querySelectorAll(".hg-popup.place-popup-v2")) {
      const article = leksikonByPopup.get(popup);
      if (article?.main) {
        const view = global.HG_I18N?.localizeLeksikon?.(article.main, article.placeId) || article.main;
        const localized = view !== article.main;
        if (localized || article.localized) {
          const place = global.HG_I18N?.localizePlace?.(article.place) || article.place;
          const about = article.tabs.panels.about.querySelector('[data-generated="leksikon-about"]');
          const more = article.tabs.panels.more.querySelector('[data-generated="more"]');
          if (about?.isConnected) about.innerHTML = renderAbout(view, place?.popupDesc || place?.description || place?.desc, localized);
          if (more?.isConnected) more.innerHTML = renderMore(view, article.objects, article.language, localized);
          const legacy = article.tabs.panels.stories.querySelector('[data-generated="stories"]');
          if (legacy?.isConnected && list(article.main.stories).length) legacy.innerHTML = renderStories(article.stories, article.main.stories, localized ? list(view.stories) : null);
        }
        article.localized = localized;
      }
      const sources = sourcesByPopup.get(popup);
      const sourcesHolder = sources?.panel?.querySelector('[data-generated="sources"]');
      if (sourcesHolder?.isConnected) {
        const view = global.HG_I18N?.localizePlace?.(sources.place) || sources.place;
        const localized = view.externalLinks !== sources.place.externalLinks || global.HG_I18N?.hasMediaLabels?.(sources.place) === true;
        if (localized || sources.localized) sourcesHolder.innerHTML = renderSources(sources.place, sources.articles, sources.includeProfileLabels);
        sources.localized = localized;
      }
      const comparison = comparisonsByPopup.get(popup);
      const comparisonHolder = comparison?.panel?.querySelector('[data-generated="before-after"]');
      if (comparisonHolder?.isConnected) {
        const view = global.HG_I18N?.localizePlace?.(comparison.place) || comparison.place;
        const localized = view.for_na !== comparison.place.for_na;
        if (localized || comparison.localized) comparisonHolder.innerHTML = renderBeforeAfter(comparison.place);
        comparison.localized = localized;
      }
      const chronology = chronologyByPopup.get(popup);
      const timelineHolder = chronology?.panel?.querySelector('[data-generated="chronology"]');
      if (timelineHolder?.isConnected) {
        const localized = chronologyLocalized(chronology.rows, chronology.placeId);
        if (localized || chronology.localized) timelineHolder.innerHTML = renderTimelineSection(chronology.rows, chronology.placeId);
        chronology.localized = localized;
      }
      const reading = readingByPopup.get(popup);
      const holder = reading?.panel?.querySelector('[data-generated="reading"]');
      if (holder?.isConnected) holder.innerHTML = renderLesespor(reading.items, reading.placeId);
    }
  });

  if (!install()) {
    let attempts = 0;
    const timer = global.setInterval(() => {
      attempts += 1;
      if (install() || attempts > 400) global.clearInterval(timer);
    }, 50);
  }
})(window);
