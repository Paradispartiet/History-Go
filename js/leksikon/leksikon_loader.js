// js/leksikon/leksikon_loader.js
// Minimal JSON-basert leksikonruntime for PlaceCard-rundingen.
// Leser data/leksikon/manifest.json og indekserer artikler på place_id.

(function () {
  "use strict";

  const MANIFEST_URL = "data/leksikon/manifest.json";
  const SPRAK_MANIFEST_URL = "data/leksikon/sprak/manifest.json";
  let initPromise = null;
  let sprakManifestPromise = null;
  let currentLeksikonContext = null;
  // Invalidate older async popup renders whenever the player changes destination.
  let currentLeksikonRequest = 0;
  let wonderkammerReadySeen = !!window.WK_BY_PLACE;
  let wonderkammerInitialWaitDone = !!window.WK_BY_PLACE;
  const sprakByPlace = Object.create(null);

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function norm(value) {
    return String(value ?? "").trim();
  }

  function basePath() {
    const base = document.querySelector("base")?.getAttribute("href");
    if (base) return base.endsWith("/") ? base : `${base}/`;

    const isGitHubPages = location.hostname.includes("github.io");
    if (isGitHubPages) return "/History-Go/";

    return location.pathname.replace(/[^/]+$/, "") || "/";
  }

  function urlFor(path) {
    const clean = String(path || "").replace(/^\/+/, "");
    return `${basePath()}${clean}`.replace(/([^:]\/)\/+/g, "$1");
  }

  async function fetchJSON(path) {
    const res = await fetch(urlFor(path), { cache: "no-store" });
    if (!res.ok) throw new Error(`Fetch failed ${res.status} for ${path}`);
    return res.json();
  }

  function resolvePlaceById(placeId) {
    const id = norm(placeId);
    if (!id) return null;
    return (Array.isArray(window.PLACES) ? window.PLACES : [])
      .find((place) => norm(place?.id) === id) || null;
  }

  function articleTitle(article) {
    const explicitTitle = norm(article?.title || article?.name || article?.label);
    if (explicitTitle) return explicitTitle;

    const place = resolvePlaceById(article?.place_id);

    return place?.name || article?.summary?.one_liner || article?.place_id || "Leksikon";
  }

  function listHtml(items, mapper) {
    if (!Array.isArray(items) || !items.length) return "";
    return items.map(mapper).filter(Boolean).join("");
  }

  function sanitizeExternalUrl(rawUrl) {
    const value = norm(rawUrl);
    if (!value) return "";
    try {
      const parsed = new URL(value, window.location.origin);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
      return parsed.href;
    } catch (_) {
      return "";
    }
  }

  function normalizeExternalLinks(...containers) {
    const rawLinks = containers.flatMap((container) => (
      Array.isArray(container?.externalLinks) ? container.externalLinks : []
    ));

    return rawLinks
      .map((link) => {
        const type = norm(link?.type).toLowerCase();
        const url = sanitizeExternalUrl(link?.url);
        const label = norm(link?.label);
        if (!url) return null;
        return {
          type,
          url,
          label: label || url
        };
      })
      .filter(Boolean);
  }

  function getLesesporYear(item) {
    const year = Number(item?.year);
    if (Number.isFinite(year)) return year;
    const dateYear = Number(String(item?.date || "").slice(0, 4));
    return Number.isFinite(dateYear) ? dateYear : 0;
  }

  function getLesesporStatusRank(item) {
    const status = norm(item?.curation_status);
    if (status === "approved") return 0;
    if (status === "strong_candidate") return 1;
    if (status === "candidate_needs_review" || status === "candidate") return 2;
    return 3;
  }

  function sortLesesporItems(items) {
    return (Array.isArray(items) ? items : [])
      .map((item, index) => ({ item, index }))
      .sort((a, b) => {
        const statusDiff = getLesesporStatusRank(a.item) - getLesesporStatusRank(b.item);
        if (statusDiff) return statusDiff;
        const yearDiff = getLesesporYear(b.item) - getLesesporYear(a.item);
        if (yearDiff) return yearDiff;
        const dateDiff = String(b.item?.date || "").localeCompare(String(a.item?.date || ""));
        if (dateDiff) return dateDiff;
        return a.index - b.index;
      })
      .map(({ item }) => item);
  }

  function dedupeLesesporItems(items) {
    const seen = new Set();
    const deduped = [];
    for (const item of Array.isArray(items) ? items : []) {
      const key = norm(item?.id) || [item?.title, item?.author, item?.publication, item?.year || item?.date].map(norm).join("|");
      if (!key || seen.has(key)) continue;
      seen.add(key);
      deduped.push(item);
    }
    return sortLesesporItems(deduped);
  }

  function getLesesporItemsForPlace(items, placeId) {
    const id = norm(placeId);
    if (!id) return [];
    return dedupeLesesporItems((Array.isArray(items) ? items : []).filter((item) => (
      Array.isArray(item?.place_ids) && item.place_ids.includes(id)
    )));
  }

  async function ensureLesesporItems() {
    if (!Array.isArray(window.LESESPOR) && typeof window.DataHub?.loadLesespor === "function") {
      try {
        const result = await window.DataHub.loadLesespor({ cache: "default" });
        if (Array.isArray(result?.items)) return dedupeLesesporItems(result.items);
      } catch (err) {
        console.warn("[HGLeksikon] Lesespor kunne ikke lastes", err);
      }
    }
    return dedupeLesesporItems(window.LESESPOR);
  }

  function normalizeTextList(values) {
    if (!Array.isArray(values)) return [];
    return values.map((value) => {
      if (typeof value === "string") return norm(value);
      if (value && typeof value === "object") return norm(value.name || value.title || value.label || value.id || value.type);
      return norm(value);
    }).filter(Boolean);
  }

  function lesesporSearchText(item) {
    return [
      item?.title,
      item?.author,
      item?.publication,
      item?.relevance,
      item?.type,
      item?.access,
      ...normalizeTextList(item?.subjects),
      ...normalizeTextList(item?.category_hints),
      ...normalizeTextList(item?.place_ids)
    ].map((value) => norm(value).toLowerCase()).filter(Boolean).join(" ");
  }

  function resolvePlaceLabel(placeId) {
    const id = norm(placeId);
    if (!id) return "";
    const place = (Array.isArray(window.PLACES) ? window.PLACES : [])
      .find((candidate) => norm(candidate?.id) === id);
    return place?.name ? `${place.name} (${id})` : id;
  }

  function renderLesesporMeta(item) {
    return [item?.author, item?.publication, item?.year || item?.date, item?.type, item?.access]
      .map(norm)
      .filter(Boolean)
      .map(esc)
      .join(" · ");
  }

  function renderLesesporSection(items, options = {}) {
    const mode = options.mode === "place" ? "place" : "all";
    const placeId = norm(options.placeId);
    const placeName = norm(options.placeName);
    const rows = mode === "place"
      ? getLesesporItemsForPlace(items, placeId)
      : dedupeLesesporItems(items);
    const categories = [...new Set(rows.flatMap((item) => normalizeTextList(item?.category_hints)))].sort((a, b) => a.localeCompare(b, "nb"));
    const title = mode === "place"
      ? `Lesespor for ${placeName || resolvePlaceLabel(placeId) || "dette stedet"}`
      : "Kuraterte eksterne tekster";
    const subtitle = mode === "place"
      ? "Kjente tekster knyttet til dette stedet"
      : "Metadata og lenker til tekster knyttet til steder, personer og tema i History Go. Fulltekst vises ikke her.";
    const emptyTitle = mode === "place" ? "Ingen Lesespor for dette stedet" : "Ingen Lesespor er lastet ennå";

    return `
      <article class="pc-leksikon-article pc-leksikon-lesespor" data-lesespor-mode="${esc(mode)}"${placeId ? ` data-lesespor-place-id="${esc(placeId)}"` : ""}>
        ${mode === "place"
          ? `<button class="pc-leksikon-back pc-leksikon-back-icon" type="button" data-leksikon-back="hub" aria-label="Tilbake til Leksikon" title="Tilbake til Leksikon"><span aria-hidden="true">←</span></button>`
          : `<button class="pc-leksikon-back pc-leksikon-back-icon" type="button" data-close-popup aria-label="Tilbake til forrige visning" title="Tilbake til forrige visning"><span aria-hidden="true">←</span></button>`}
        <div class="pc-leksikon-kicker">Lesespor</div>
        <h2 class="hg-popup-name">${esc(title)}</h2>
        <p class="pc-leksikon-one-liner">${esc(subtitle)}</p>
        <section class="pc-leksikon-section pc-leksikon-lesespor-tools" aria-label="Søk og filter for Lesespor">
          <label class="pc-leksikon-field">
            <span>Søk i Lesespor</span>
            <input type="search" data-lesespor-search placeholder="Søk på tittel, forfatter, publikasjon, emne eller relevans" autocomplete="off">
          </label>
          ${categories.length ? `
            <label class="pc-leksikon-field">
              <span>Kategori</span>
              <select data-lesespor-category>
                <option value="">Alle kategorier</option>
                ${categories.map((category) => `<option value="${esc(category.toLowerCase())}">${esc(category)}</option>`).join("")}
              </select>
            </label>
          ` : ""}
        </section>
        <section class="pc-leksikon-section">
          <div class="pc-leksikon-lesespor-count" data-lesespor-count>${rows.length} ${rows.length === 1 ? "tekst" : "tekster"}</div>
          <div class="pc-leksikon-list pc-leksikon-lesespor-list">
            ${rows.length ? rows.map((item) => {
              const title = norm(item?.title) || "Uten tittel";
              const url = sanitizeExternalUrl(item?.url);
              const meta = renderLesesporMeta(item);
              const subjects = normalizeTextList(item?.subjects);
              const categoriesForItem = normalizeTextList(item?.category_hints);
              const places = normalizeTextList(item?.place_ids).map(resolvePlaceLabel).filter(Boolean);
              const searchText = lesesporSearchText(item);
              return `
                <article class="pc-leksikon-entry pc-leksikon-lesespor-item" data-lesespor-item data-lesespor-search-text="${esc(searchText)}" data-lesespor-categories="${esc(categoriesForItem.map((category) => category.toLowerCase()).join("|"))}">
                  <h3 class="pc-leksikon-entry-title">${esc(title)}</h3>
                  ${meta ? `<div class="pc-leksikon-entry-meta">${meta}</div>` : ""}
                  ${item?.relevance ? `<p class="pc-leksikon-lesespor-relevance">${esc(item.relevance)}</p>` : ""}
                  ${subjects.length ? `<div class="pc-leksikon-entry-meta"><strong>Emner:</strong> ${esc(subjects.join(", "))}</div>` : ""}
                  ${categoriesForItem.length ? tagListHtml(categoriesForItem) : ""}
                  ${places.length && mode === "all" ? `<div class="pc-leksikon-entry-meta"><strong>Steder:</strong> ${esc(places.join(", "))}</div>` : ""}
                  ${url ? `<a class="pc-leksikon-lesespor-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Les teksten</a>` : ""}
                </article>
              `;
            }).join("") : `<div class="pc-leksikon-entry"><span class="pc-leksikon-entry-title">${esc(emptyTitle)}</span></div>`}
          </div>
        </section>
      </article>
    `;
  }


  async function getStoriesForPlace(placeId) {
    const id = norm(placeId);
    const storiesApi = window["HGStories"];
    if (!id || !storiesApi) return [];
    try {
      if (typeof storiesApi.init === "function") await storiesApi.init();
      if (typeof storiesApi.getByPlace !== "function") return [];
      const stories = storiesApi.getByPlace(id);
      return Array.isArray(stories) ? stories : [];
    } catch (err) {
      console.warn("[HGLeksikon] Fortellinger kunne ikke lastes", err);
      return [];
    }
  }

  function renderStoriesSection(stories, place) {
    const rows = Array.isArray(stories) ? stories : [];
    return `
      <article class="pc-leksikon-article">
        ${renderBackHeader("hub", "Leksikon")}
        <div class="pc-leksikon-kicker">Fortellinger</div>
        <h2 class="hg-popup-name">Fortellinger for ${esc(place?.name || "dette stedet")}</h2>
        <section class="pc-leksikon-section">
          <div class="pc-leksikon-list">
            ${rows.length ? rows.map((story) => {
              const meta = [story?.type || "Fortelling", story?.year].map(norm).filter(Boolean).join(" · ");
              const body = norm(story?.summary || story?.story);
              return `
                <article class="pc-leksikon-entry">
                  <h3 class="pc-leksikon-entry-title">${esc(story?.title || story?.name || story?.id || "Fortelling")}</h3>
                  ${meta ? `<div class="pc-leksikon-entry-meta">${esc(meta)}</div>` : ""}
                  ${body ? `<p>${esc(body)}</p>` : ""}
                </article>
              `;
            }).join("") : `<div class="pc-leksikon-entry"><span class="pc-leksikon-entry-title">Ingen fortellinger for dette stedet ennå</span></div>`}
          </div>
        </section>
      </article>
    `;
  }

  function getWonderkammerEntriesForPlace(placeId) {
    const id = norm(placeId);
    const byPlace = window["WK_BY_PLACE"];
    const rows = Array.isArray(byPlace?.[id]) ? byPlace[id] : [];
    return rows
      .map((entry) => ({
        raw: entry,
        id: norm(entry?.id),
        title: norm(entry?.title || entry?.label || entry?.name || entry?.id),
        chamber: norm(entry?.chamber || entry?.chamberTitle || entry?.group || entry?.category || entry?.type) || "Wonderkammer"
      }))
      .filter((entry) => entry.id);
  }

  function waitForWonderkammerReady(timeoutMs = 350) {
    if (window.WK_BY_PLACE || wonderkammerReadySeen || wonderkammerInitialWaitDone) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        wonderkammerInitialWaitDone = true;
        window.removeEventListener?.("hg:wonderkammer-ready", finish);
        resolve();
      };
      window.addEventListener?.("hg:wonderkammer-ready", finish, { once: true });
      setTimeout(finish, timeoutMs);
    });
  }

  function renderWonderkammerSection(entries, place) {
    const rows = Array.isArray(entries) ? entries : [];
    const groups = rows.reduce((acc, entry) => {
      (acc[entry.chamber] ||= []).push(entry);
      return acc;
    }, Object.create(null));

    return `
      <article class="pc-leksikon-article">
        ${renderBackHeader("hub", "Leksikon")}
        <div class="pc-leksikon-kicker">Wonderkammer</div>
        <h2 class="hg-popup-name">Wonderkammer for ${esc(place?.name || "dette stedet")}</h2>
        <section class="pc-leksikon-section">
          ${rows.length ? Object.entries(groups).map(([groupTitle, groupEntries]) => `
            <div class="pc-leksikon-list" aria-label="${esc(groupTitle)}">
              <h3>${esc(groupTitle)}</h3>
              ${groupEntries.map((entry) => `
                <button class="pc-leksikon-entry" type="button" data-wonderkammer-entry="${esc(entry.id)}">
                  <span class="pc-leksikon-entry-title">${esc(entry.title || entry.id)}</span>
                  <span class="pc-leksikon-entry-meta">Åpne Wonderkammer-entry</span>
                </button>
              `).join("")}
            </div>
          `).join("") : `<div class="pc-leksikon-entry"><span class="pc-leksikon-entry-title">Ingen Wonderkammer-koblinger for dette stedet ennå</span></div>`}
        </section>
      </article>
    `;
  }

  function renderExternalLinks(place, article) {
    const links = normalizeExternalLinks(place, article);
    if (!links.length) return `<section class="pc-leksikon-section"><p>Ingen kilder eller lenker ennå.</p></section>`;
    const typeLabels = {
      official: "Offisiell nettside",
      wikipedia: "Wikipedia",
      stats: "Statistikk",
      results: "Resultater",
      source: "Kilde",
      archive: "Arkiv",
      other: "Annen lenke"
    };

    return `
      <section class="pc-leksikon-section">
        <div class="pc-leksikon-list">
          ${links.map((link) => `
            <a class="pc-leksikon-entry" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">
              <span class="pc-leksikon-entry-title">${esc(link.label)}</span>
              <span class="pc-leksikon-entry-meta">${esc(typeLabels[link.type] || "Ekstern lenke")}</span>
            </a>
          `).join("")}
        </div>
      </section>
    `;
  }

  function tagListHtml(values, separator = "") {
    if (!Array.isArray(values) || !values.length) return "";
    return `<div class="pc-leksikon-tags">${values.map(v => `<span>${esc(v)}</span>`).join(esc(separator))}</div>`;
  }

  function section(title, body) {
    const html = norm(body);
    if (!html) return "";
    return `
      <section class="pc-leksikon-section">
        <h3>${esc(title)}</h3>
        ${html}
      </section>
    `;
  }

  function renderSprakEntries(article) {
    const entries = Array.isArray(article?.entries) ? article.entries : [];
    if (!entries.length) {
      return `<p>Ingen språkoppføringer ennå.</p>`;
    }

    return entries.map((entry) => `
      <article class="pc-leksikon-item">
        <strong>${esc(entry?.term || entry?.id || "Begrep")}</strong>
        ${entry?.type ? `<p><em>${esc(entry.type)}</em></p>` : ""}
        ${entry?.meaning ? `<p>${esc(entry.meaning)}</p>` : ""}
        ${entry?.context ? `<p>${esc(entry.context)}</p>` : ""}
      </article>
    `).join("");
  }

  function detailRow(label, value) {
    const text = norm(value);
    if (!text) return "";
    return `<p><strong>${esc(label)}:</strong> ${esc(text)}</p>`;
  }

  function normalizeSectionItems(article, place, sprakArticle) {
    const objects = Array.isArray(article?.objects) ? article.objects : (Array.isArray(article?.artifacts) ? article.artifacts : []);
    const sourceLinks = normalizeExternalLinks(place, article);
    const sprakEntries = Array.isArray(sprakArticle?.entries) ? sprakArticle.entries : [];
    return { objects, sourceLinks, sprakEntries };
  }

  function getTextSignals(entry) {
    const fields = [
      entry?.type,
      entry?.kind,
      entry?.category,
      entry?.id,
      entry?.title,
      entry?.name,
      entry?.label,
      entry?.popupDesc,
      entry?.summary?.one_liner,
      ...(Array.isArray(entry?.tags) ? entry.tags : []),
      ...(Array.isArray(entry?.summary?.themes) ? entry.summary.themes : []),
      ...(Array.isArray(entry?.classification?.tags) ? entry.classification.tags : [])
    ];
    return fields.map((v) => norm(v).toLowerCase()).filter(Boolean).join(" ");
  }

  function isLanguageEntry(entry) {
    const allowed = new Set([
      "fagord", "uttrykk", "kallenavn", "historisk_navn", "slang", "sitat", "lokal_vending", "betegnelse", "personord", "objektord", "ord", "historisk betegnelse"
    ]);
    const blocked = ["arrangement", "event", "competition", "sports_event", "record", "result", "stat", "statistikk", "stevne"];
    const type = norm(entry?.type).toLowerCase();
    const signals = getTextSignals(entry);
    if (allowed.has(type)) return true;
    if (blocked.some((k) => signals.includes(k))) return false;
    return type.includes("ord") || type.includes("uttrykk") || type.includes("begrep") || type.includes("term");
  }

  function classifyLeksikonEntry(entry) {
    const signals = getTextSignals(entry);
    const kind = norm(entry?.kind || entry?.type || entry?.category).toLowerCase();

    const isHistoricalNews = ["historical_news", "gamle_nyheter", "gamle nyheter", "avisnotis", "newspaper", "parkstrid", "moralpanikk", "old_news"].some((k) => signals.includes(k) || kind.includes(k));
    if (isHistoricalNews) return "historical_news";

    const isNewsNote = ["news_note", "nyere_notis", "nyere notis", "nearby_crime_history", "incident", "brann", "politi", "drap"].some((k) => signals.includes(k) || kind.includes(k));
    if (isNewsNote) return "news_notes";

    const isEvent = ["arrangement", "event", "competition", "sports_event", "stevne", "rekord", "record", "resultat", "result", "statistikk", "stats", "idrettshistorie"].some((k) => signals.includes(k) || kind.includes(k));
    if (isEvent) return "events";

    const isHistory = ["historie", "historisk", "bruksspor", "flerbruk", "kultur", "minne", "fotballspor", "skøyte", "vinteridrett", "tidligere bruk", "epoke", "løpekultur"].some((k) => signals.includes(k) || kind.includes(k));
    if (isHistory) return "history";

    const isObject = ["object", "objekt", "artifact", "anlegg", "facility", "arena", "installation", "infrastructure", "spor", "dekke"].some((k) => signals.includes(k) || kind.includes(k));
    if (isObject) return "objects";

    return "history";
  }

  function resolveMainLeksikonArticle(articles, place) {
    const rows = Array.isArray(articles) ? articles.filter(Boolean) : [];
    if (!rows.length) return null;
    const placeName = norm(place?.name).toLowerCase();

    const byPlaceName = rows.find((row) => {
      const title = norm(row?.title || row?.name || row?.label).toLowerCase();
      return placeName && title && title === placeName;
    });
    if (byPlaceName) return byPlaceName;

    const mainSignals = ["main", "primary", "hoved", "hovedartikkel"];
    const byMainKind = rows.find((row) => {
      const signals = [
        norm(row?.type),
        norm(row?.kind),
        norm(row?.category),
        norm(row?.id)
      ].map((v) => v.toLowerCase()).join(" ");
      return mainSignals.some((keyword) => signals.includes(keyword));
    });
    if (byMainKind) return byMainKind;

    return rows[0];
  }

  function groupLeksikonEntries(mainArticle, place, sprakArticle, allArticles, placeIdFallback = "") {
    const sections = normalizeSectionItems(mainArticle, place, sprakArticle);
    const placeId = norm(mainArticle?.place_id || place?.id || placeIdFallback);
    const entries = (Array.isArray(allArticles) ? allArticles : []).filter((row) => norm(row?.place_id) === placeId && row !== mainArticle);

    const groups = {
      place: mainArticle ? [mainArticle] : [],
      objects: [...sections.objects],
      events: [],
      historical_news: [],
      news_notes: [],
      history: [],
      sprak: [],
      links: sections.sourceLinks
    };

    for (const entry of entries) {
      const bucket = classifyLeksikonEntry(entry);
      (groups[bucket] || groups.history).push(entry);
    }

    for (const entry of sections.sprakEntries) {
      if (isLanguageEntry(entry)) groups.sprak.push(entry);
      else {
        const bucket = classifyLeksikonEntry(entry);
        groups[bucket] ? groups[bucket].push(entry) : groups.history.push(entry);
      }
    }

    return groups;
  }

  function renderHubCard(title, description, count, detailType, showCount = true, attrs = "") {
    const countHtml = showCount ? `<span class="pc-leksikon-entry-meta">${count} ${count === 1 ? "oppføring" : "oppføringer"}</span>` : "";
    return `
      <button class="pc-leksikon-entry" type="button" data-leksikon-detail="${esc(detailType)}" ${attrs}>
        <span class="pc-leksikon-entry-title">${esc(title)}</span>
        ${countHtml}
        ${description ? `<span class="pc-leksikon-entry-meta">${esc(description)}</span>` : ""}
      </button>
    `;
  }

  async function getLeksikonContentForPlace(placeId, place = null, articlesInput = null, mainArticleInput = null, sprakArticleInput = undefined) {
    const id = norm(placeId || place?.id || mainArticleInput?.place_id);
    const articles = Array.isArray(articlesInput)
      ? articlesInput
      : (window.LEKSIKON_BY_PLACE?.[id] || []);
    const storedPlace = resolvePlaceById(id);
    const resolvedPlace = place && typeof place === "object"
      ? { ...(storedPlace || {}), ...place }
      : storedPlace;
    const mainArticle = mainArticleInput || resolveMainLeksikonArticle(articles, resolvedPlace);
    const sprakArticle = sprakArticleInput !== undefined
      ? sprakArticleInput
      : await loadSprakForPlace(id || mainArticle?.place_id);
    const groups = groupLeksikonEntries(mainArticle, resolvedPlace, sprakArticle, articles, id);
    const stories = await getStoriesForPlace(id);
    const lesesporItems = getLesesporItemsForPlace(await ensureLesesporItems(), id);
    await waitForWonderkammerReady();
    const wonderkammerEntries = getWonderkammerEntriesForPlace(id);
    const total = articles.length
      + stories.length
      + lesesporItems.length
      + wonderkammerEntries.length
      + groups.objects.length
      + groups.sprak.length
      + groups.links.length;

    return {
      placeId: id,
      place: resolvedPlace,
      articles,
      mainArticle,
      sprakArticle,
      groups,
      stories,
      lesesporItems,
      wonderkammerEntries,
      total
    };
  }

  async function renderOverview(mainArticle, place, sprakArticle, allArticles, placeIdFallback = "") {
    const content = await getLeksikonContentForPlace(
      placeIdFallback || place?.id || mainArticle?.place_id,
      place,
      allArticles,
      mainArticle,
      sprakArticle
    );
    const groups = content.groups;
    const title = content.place?.name || articleTitle(content.mainArticle);

    return `
      <article class="pc-leksikon-article">
        <div class="pc-leksikon-kicker">Leksikon</div>
        <h2 class="hg-popup-name">${esc(title)}</h2>
        <section class="pc-leksikon-section">
          <div class="pc-leksikon-list">
            ${content.mainArticle ? renderHubCard("Sted", "Hovedartikkel om stedet.", groups.place.length, "place", false) : ""}
            ${content.stories.length ? renderHubCard("Fortellinger", "Stedsspesifikke historier og korte fortellinger.", content.stories.length, "stories", true) : ""}
            ${content.lesesporItems.length ? renderHubCard("Lesespor", "Kuraterte eksterne tekster knyttet til dette stedet.", content.lesesporItems.length, "lesespor", true) : ""}
            ${content.wonderkammerEntries.length ? renderHubCard("Wonderkammer", "Kammeroppføringer og objekter knyttet til stedet.", content.wonderkammerEntries.length, "wonderkammer", true) : ""}
            ${groups.events.length ? renderHubCard("Arrangementer / idrettshistorie", "Stevner, rekorder, resultater og idrettshistoriske hendelser.", groups.events.length, "section", true, 'data-leksikon-section="events"') : ""}
            ${groups.historical_news.length ? renderHubCard("Gamle nyheter", "Avisnotiser, parkstrider, moralpanikk og gamle hendelser fra arkivet.", groups.historical_news.length, "section", true, 'data-leksikon-section="historical_news"') : ""}
            ${groups.news_notes.length ? renderHubCard("Nyere notiser", "Nyere lokalsaker, hendelser og korte notisspor knyttet til stedet.", groups.news_notes.length, "section", true, 'data-leksikon-section="news_notes"') : ""}
            ${groups.history.length ? renderHubCard("Historie / bruksspor", "Tidligere bruk, kulturhistorie og flerbruksspor.", groups.history.length, "section", true, 'data-leksikon-section="history"') : ""}
            ${groups.objects.length ? renderHubCard("Objekter / anlegg", "Fysiske spor, installasjoner og anleggsobjekter.", groups.objects.length, "section", true, 'data-leksikon-section="objects"') : ""}
            ${groups.sprak.length ? renderHubCard("Språkleksikon", "Ord, fagtermer og uttrykk knyttet til stedet.", groups.sprak.length, "section", true, 'data-leksikon-section="sprak"') : ""}
            ${groups.links.length ? renderHubCard("Kilder / lenker", "Kilder og relevante eksterne lenker.", groups.links.length, "links", true) : ""}
            ${content.total ? "" : `<div class="pc-leksikon-entry"><span class="pc-leksikon-entry-title">Ingen leksikoninnhold for dette stedet ennå</span></div>`}
          </div>
        </section>
      </article>
    `;
  }

  function renderBackHeader(target = "hub", label = "Leksikon") {
    return `<button class="pc-leksikon-back" type="button" data-leksikon-back="${esc(target)}">← ${esc(label)}</button>`;
  }

  function inferSectionItemSource(sectionType, item) {
    if (sectionType === "objects") return "object";
    if (sectionType === "sprak") return "sprak";

    const hasSprakSignals = Boolean(norm(item?.term) || norm(item?.meaning) || item?.linked_to || norm(item?.context));
    if (hasSprakSignals && !norm(item?.place_id)) return "sprak";

    return "article";
  }

  function renderSectionList(mainArticle, sectionType, groups, place = null) {
    const map = {
      events: { title: "Arrangementer / idrettshistorie", items: groups.events },
      historical_news: { title: "Gamle nyheter", items: groups.historical_news },
      news_notes: { title: "Nyere notiser", items: groups.news_notes },
      history: { title: "Historie / bruksspor", items: groups.history },
      objects: { title: "Objekter / anlegg", items: groups.objects },
      sprak: { title: "Språkleksikon", items: groups.sprak }
    };
    const config = map[sectionType];
    if (!config) return `<div class="pc-empty">Ukjent seksjon.</div>`;
    const items = config.items || [];

    return `
      <article class="pc-leksikon-article">
        ${renderBackHeader("hub", "Leksikon")}
        <div class="pc-leksikon-kicker">${esc(config.title)}</div>
        <h2 class="hg-popup-name">${esc(place?.name || articleTitle(mainArticle))}</h2>
        <section class="pc-leksikon-section">
          <div class="pc-leksikon-list">
            ${items.length ? items.map((item, idx) => {
              const source = inferSectionItemSource(sectionType, item);
              return `<button class="pc-leksikon-entry" type="button" data-leksikon-detail="entry" data-leksikon-item-index="${idx}" data-leksikon-item-source="${esc(source)}"><span class="pc-leksikon-entry-title">${esc(item?.title || item?.name || item?.label || item?.term || item?.id || "Oppføring")}</span>${(item?.type || item?.kind || item?.category) ? `<span class="pc-leksikon-entry-meta">${esc(item?.type || item?.kind || item?.category)}</span>` : ""}${item?.summary?.one_liner ? `<span class="pc-leksikon-entry-meta">${esc(item.summary.one_liner)}</span>` : ""}</button>`;
            }).join("") : `<div class="pc-leksikon-entry"><span class="pc-leksikon-entry-title">Ingen oppføringer ennå</span></div>`}
          </div>
        </section>
      </article>
    `;
  }

  async function renderDetailPopup(mainArticle, place, sprakArticle, detailType, itemIndex, sectionType, allArticles, itemSource, placeIdFallback = "") {
    const effectivePlaceId = norm(place?.id || mainArticle?.place_id || placeIdFallback);
    const groups = groupLeksikonEntries(mainArticle, place, sprakArticle, allArticles, effectivePlaceId);
    const idx = Number(itemIndex) || 0;

    if (detailType === "section") {
      return renderSectionList(mainArticle, sectionType, groups, place);
    }


    if (detailType === "stories") {
      return renderStoriesSection(await getStoriesForPlace(effectivePlaceId), place);
    }

    if (detailType === "lesespor") {
      const items = await ensureLesesporItems();
      return renderLesesporSection(items, { mode: "place", placeId: effectivePlaceId, placeName: place?.name });
    }

    if (detailType === "wonderkammer") {
      return renderWonderkammerSection(getWonderkammerEntriesForPlace(effectivePlaceId), place);
    }

    if (detailType === "entry") {
      const collection = sectionType ? (groups[sectionType] || []) : [];
      const entry = collection[idx];
      if (!entry) return `<div class="pc-empty">Fant ikke oppføringen.</div>`;

      if (itemSource === "object") detailType = "object";
      else if (itemSource === "sprak") detailType = "sprak";
      else detailType = "article";

      if (detailType === "article") {
        return renderArticle(entry, "section", "Til seksjon");
      }

      const backLabel = sectionType ? "Til seksjon" : "Leksikon";
      const backTarget = sectionType ? "section" : "hub";


      if (detailType === "object") {
        return `
          <article class="pc-leksikon-article">
            ${renderBackHeader(backTarget, backLabel)}
            <div class="pc-leksikon-kicker">Objekt</div>
            <h2 class="hg-popup-name">${esc(entry?.title || entry?.name || entry?.label || entry?.id || "Objekt")}</h2>
            ${entry?.type ? `<p class="hg-popup-desc">${esc(entry.type)}</p>` : ""}
            ${paragraphBlockHtml(entry?.desc || entry?.description || entry?.meaning)}
            ${detailRow("Hvor", entry?.where)}
            ${detailRow("Kontekst", entry?.context)}
            ${tagListHtml(entry?.tags)}
          </article>
        `;
      }

      if (detailType === "sprak") {
        return `
          <article class="pc-leksikon-article">
            ${renderBackHeader(backTarget, backLabel)}
            <div class="pc-leksikon-kicker">Språkleksikon</div>
            <h2 class="hg-popup-name">${esc(entry?.term || entry?.id || "Begrep")}</h2>
            ${entry?.type ? `<p class="hg-popup-desc">${esc(entry.type)}</p>` : ""}
            ${entry?.meaning ? `<p>${esc(entry.meaning)}</p>` : ""}
            ${detailRow("Kontekst", entry?.context)}
            ${entry?.linked_to ? detailRow("Tilknyttet", `${entry.linked_to.kind || "ukjent"}: ${entry.linked_to.id || "ukjent"}`) : ""}
            ${tagListHtml(entry?.tags)}
          </article>
        `;
      }
    }

    if (detailType === "place") {
      return mainArticle
        ? renderArticle(mainArticle, "hub", "Leksikon")
        : renderOverview(mainArticle, place, sprakArticle, allArticles, effectivePlaceId);
    }

    if (detailType === "links") {
      return `
        <article class="pc-leksikon-article">
          ${renderBackHeader("hub", "Leksikon")}
          <div class="pc-leksikon-kicker">Kilder / lenker</div>
          <h2 class="hg-popup-name">${esc(place?.name || articleTitle(mainArticle))}</h2>
          ${renderExternalLinks(place, mainArticle)}
        </article>
      `;
    }

    return mainArticle
      ? renderArticle(mainArticle, "hub", "Leksikon")
      : renderOverview(mainArticle, place, sprakArticle, allArticles, effectivePlaceId);
  }

  async function loadSprakManifest() {
    if (sprakManifestPromise) return sprakManifestPromise;
    sprakManifestPromise = fetchJSON(SPRAK_MANIFEST_URL).catch(() => ({ place_files: {} }));
    return sprakManifestPromise;
  }

  async function loadSprakForPlace(placeId) {
    const id = norm(placeId);
    if (!id) return null;
    if (Object.prototype.hasOwnProperty.call(sprakByPlace, id)) {
      return sprakByPlace[id];
    }

    const manifest = await loadSprakManifest();
    const file = manifest?.place_files?.[id];
    if (!file) {
      sprakByPlace[id] = null;
      return null;
    }

    const article = await fetchJSON(file).catch(() => null);
    sprakByPlace[id] = article && norm(article.place_id) === id ? article : null;
    return sprakByPlace[id];
  }

  function paragraphBlockHtml(value, className = "") {
    const values = Array.isArray(value) ? value : [value];
    const paragraphs = values
      .map(v => norm(v))
      .filter(Boolean)
      .map(v => `<p${className ? ` class="${esc(className)}"` : ""}>${esc(v)}</p>`)
      .join("");

    return paragraphs;
  }

  async function resolvePlaceForArticle(article) {
    const articlePlaceId = norm(article?.place_id);
    if (!articlePlaceId) return null;

    const currentPlace = resolvePlaceById(articlePlaceId);

    if (typeof window.DataHub?.loadFullPlace !== "function") return currentPlace || null;

    try {
      const fullPlace = await window.DataHub.loadFullPlace(articlePlaceId, { cache: "no-store" });
      if (fullPlace && typeof fullPlace === "object") return fullPlace;
    } catch (err) {
      console.warn("[HGLeksikon] full place lookup feilet", articlePlaceId, err);
    }

    return currentPlace || null;
  }

  async function renderArticle(article, backTarget = "hub", backLabel = "Leksikon") {
    if (!article) return `<div class="pc-empty">Ingen leksikonartikkel funnet</div>`;

    const original = article;
    article = window.HG_I18N?.localizeLeksikon?.(article, norm(article.place_id)) || article;
    const localized = article !== original;
    const label = (nb, pt) => localized ? pt : nb;
    const summary = localized && typeof article.summary === "string" ? { one_liner: article.summary } : (article.summary || {});
    const built = article.built_environment || {};
    const interpretation = article.interpretation || {};
    const events = article.events || {};
    const classification = article.classification || {};
    const place = await resolvePlaceForArticle(article);
    const sprakArticle = await loadSprakForPlace(article.place_id);

    const factsHtml = listHtml(article.facts, fact => `
      <article class="pc-leksikon-item">
        <strong>${esc(fact.label || fact.id || "Fakta")}</strong>
        ${fact.desc ? `<p>${esc(fact.desc)}</p>` : ""}
      </article>
    `);

    const chronologyHtml = listHtml(article.chronology, source => {
      const row = window.HG_I18N?.localizeChronology?.(source, norm(article.place_id)) || source;
      return `<article class="pc-leksikon-item">
        <strong>${esc(row.period || row.year || row.id || label("Tidslag", "Período"))}</strong>
        ${row.desc ? `<p>${esc(row.desc)}</p>` : ""}
      </article>`;
    });

    const changesHtml = listHtml(built.changes, row => localized && typeof row === "string" ? `<p>${esc(row)}</p>` : `
      <article class="pc-leksikon-item">
        <strong>${esc(row.label || row.year || "Endring")}</strong>
        ${row.desc ? `<p>${esc(row.desc)}</p>` : ""}
      </article>
    `);

    const storiesHtml = listHtml(article.stories, story => `
      <article class="pc-leksikon-item">
        <strong>${esc(story.title || story.id || "Historie")}</strong>
        ${story.one_liner ? `<p>${esc(story.one_liner)}</p>` : ""}
      </article>
    `);

    const artifactsHtml = listHtml(article.artifacts, item => `
      <article class="pc-leksikon-item">
        <strong>${esc(item.title || item.id || "Spor")}</strong>
        ${item.desc ? `<p>${esc(item.desc)}</p>` : ""}
        ${item.where ? `<small>${esc(item.where)}</small>` : ""}
      </article>
    `);

    const societyEventsHtml = listHtml(events.politics_society, evt => `
      <article class="pc-leksikon-item">
        <strong>${esc(evt.title || evt.year || "Hendelse")}</strong>
        ${evt.desc ? `<p>${esc(evt.desc)}</p>` : ""}
      </article>
    `);

    const noticeHtml = listHtml(interpretation.what_to_notice, v => `<li>${esc(v)}</li>`);
    const whyHtml = listHtml(interpretation.why_it_matters, v => `<li>${esc(v)}</li>`);
    const counterHtml = listHtml(interpretation.counterpoints, v => `<li>${esc(v)}</li>`);

    const functionHtml = [
      built.original_function ? `<p><strong>${label("Opprinnelig:", "Originalmente:")}</strong> ${esc(built.original_function)}</p>` : "",
      built.current_function ? `<p><strong>${label("I dag:", "Atualmente:")}</strong> ${esc(built.current_function)}</p>` : "",
      changesHtml
    ].filter(Boolean).join("");

    const interpretationHtml = [
      noticeHtml ? `<h4>${label("Legg merke til", "Observe")}</h4><ul>${noticeHtml}</ul>` : "",
      whyHtml ? `<h4>${label("Hvorfor det betyr noe", "Por que isso importa")}</h4><ul>${whyHtml}</ul>` : "",
      counterHtml ? `<h4>${label("Motpunkter", "Contrapontos")}</h4><ul>${counterHtml}</ul>` : ""
    ].filter(Boolean).join("");

    // The article sidecar may translate source titles but never their URLs or
    // provenance. Show only the canonical links, as links, in the localized article.
    const articleSources = localized ? listHtml(article.sources, source => {
      const url = sanitizeExternalUrl(source?.url);
      if (!url || !norm(source?.title)) return "";
      return `<a class="pc-leksikon-entry" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><span class="pc-leksikon-entry-title">${esc(source.title)}</span></a>`;
    }) : "";

    return `
      <article class="pc-leksikon-article">
        ${renderBackHeader(backTarget, localized ? (backLabel === "Leksikon" ? "Léxico" : backLabel === "Til seksjon" ? "Voltar à seção" : backLabel) : backLabel)}
        <div class="pc-leksikon-kicker">${label("Sted", "Lugar")}</div>
        <h2 class="hg-popup-name">${esc(articleTitle(article))}</h2>
        ${summary.one_liner ? `<p class="pc-leksikon-one-liner">${esc(summary.one_liner)}</p>` : ""}
        ${tagListHtml(summary.themes, localized ? " · " : "")}
        ${article.popupDesc ? `<p class="hg-popup-desc">${esc(article.popupDesc)}</p>` : ""}
        ${section(label("Artikkel", "Artigo"), paragraphBlockHtml(article.wikiText, "pc-leksikon-wiki-text"))}
        ${section(label("Fakta", "Fatos"), factsHtml)}
        ${section(label("Tidslinje", "Cronologia"), chronologyHtml)}
        ${section(label("Bygd miljø og funksjon", "Ambiente construído e função"), functionHtml)}
        ${section(label("Hendelser og samfunn", "Acontecimentos e sociedade"), societyEventsHtml)}
        ${section(label("Historier", "Histórias"), storiesHtml)}
        ${section(label("Spor og objekter", "Vestígios e objetos"), artifactsHtml)}
        ${section(label("Tolkning", "Interpretação"), interpretationHtml)}
        ${section(label("Klassifikasjon", "Classificação"), tagListHtml([...(classification.tags || []), ...(classification.knagger || [])], localized ? " · " : ""))}
        ${section("Fontes", articleSources ? `<div class="pc-leksikon-list">${articleSources}</div>` : "")}
      </article>
    `;
  }

  function renderPlaceList(placeId, count = 0) {
    const meta = count > 0
      ? `${count} ${count === 1 ? "oppføring" : "oppføringer"} i leksikonhuben`
      : "Åpne leksikonhub for dette stedet";
    return `
      <div class="pc-leksikon-list">
        <button class="pc-leksikon-entry" type="button" data-leksikon-place="${esc(norm(placeId))}" data-leksikon-index="0">
          <span class="pc-leksikon-entry-title">Leksikon</span>
          <span class="pc-leksikon-entry-meta">${esc(meta)}</span>
        </button>
      </div>
    `;
  }

  /**
   * Index/itemIndex accept the raw string values read from data-* attributes
   * (coerced internally via Number()), as well as numeric literals.
   * @param {string|undefined} placeId
   * @param {string|number} [index]
   * @param {string} [detailType]
   * @param {string|number} [itemIndex]
   * @param {string} [sectionType]
   * @param {string} [itemSource]
   */
  async function openPlace(placeId, index = 0, detailType = "", itemIndex = 0, sectionType = "", itemSource = "") {
    const request = ++currentLeksikonRequest;
    const requestedPlaceId = norm(placeId);
    const articles = window.LEKSIKON_BY_PLACE?.[requestedPlaceId] || [];
    const article = articles[Number(index) || 0];
    const normalizedIndex = Number(index) || 0;
    const nextContext = { placeId: requestedPlaceId, index: normalizedIndex, detailType: detailType || "hub", sectionType: sectionType || "", itemIndex: Number(itemIndex) || 0, itemSource: itemSource || "" };
    currentLeksikonContext = nextContext;

    const popupFn = window.makePopup || (typeof makePopup === "function" ? makePopup : null);
    if (typeof popupFn === "function") {
      const place = await resolvePlaceForArticle(article) || resolvePlaceById(requestedPlaceId);
      if (request !== currentLeksikonRequest) return;
      const effectivePlaceId = norm(place?.id || article?.place_id || requestedPlaceId);
      await waitForWonderkammerReady();
      if (request !== currentLeksikonRequest) return;

      // History Go read-signal: å åpne leksikon for stedet teller som read_leksikon.
      // Civication-broen matcher hg_reads_v1.leksikon på emne/kategori/target.
      try {
        leksikonReadRecordsForPlace(place, effectivePlaceId).forEach(function (r) {
          window.HGReads?.recordLeksikon?.(r);
        });
      } catch {}

      const mainArticle = resolveMainLeksikonArticle(articles, place) || article || null;
      const sprakArticle = await loadSprakForPlace(effectivePlaceId);
      if (request !== currentLeksikonRequest) return;
      nextContext.placeId = effectivePlaceId;
      const html = detailType
        ? await renderDetailPopup(mainArticle, place, sprakArticle, detailType, itemIndex, sectionType, articles, itemSource, effectivePlaceId)
        : await renderOverview(mainArticle, place, sprakArticle, articles, effectivePlaceId);
      if (request !== currentLeksikonRequest) return;
      currentLeksikonContext = nextContext;
      popupFn(html, "leksikon-entry-popup");
      return;
    }

    window.showToast?.("Popup-systemet er ikke lastet");
  }

  async function openAllLesespor() {
    const request = ++currentLeksikonRequest;
    currentLeksikonContext = null;
    const items = await ensureLesesporItems();
    if (request !== currentLeksikonRequest) return;

    const popupFn = window.makePopup || (typeof makePopup === "function" ? makePopup : null);
    if (typeof popupFn === "function") {
      popupFn(renderLesesporSection(items, { mode: "all" }), "lesespor-entry-popup");
      return;
    }

    window.showToast?.("Popup-systemet er ikke lastet");
  }

  function bindLesesporHeaderButton() {
    const button = document.getElementById("btnLesespor");
    if (!button || button.dataset.lesesporBound === "1") return;
    button.dataset.lesesporBound = "1";
    button.addEventListener("click", () => {
      window.HGLesespor?.openAll?.();
    });
  }

  function patchPlaceCard() {
    const originalOpenPlaceCard = window.openPlaceCard;
    if (typeof originalOpenPlaceCard !== "function" || originalOpenPlaceCard.__leksikonPatched) return;

    window.openPlaceCard = async function (...args) {
      const result = await originalOpenPlaceCard.apply(this, args);
      const place = args[0];
      try {
        await init();
        const listEl = document.getElementById("pcLeksikonList");
        const iconEl = document.getElementById("pcLeksikonIcon");
        const placeId = norm(place?.id);
        const articles = window.LEKSIKON_BY_PLACE?.[placeId] || [];
        const content = await getLeksikonContentForPlace(placeId, place, articles);
        if (listEl) {
          listEl.innerHTML = renderPlaceList(placeId, content.total);
        }
        if (iconEl) {
          iconEl.dataset.leksikonPlace = placeId;
          iconEl.dataset.leksikonIndex = "0";
          iconEl.innerHTML = `
            <div class="pc-round-label">
              <span class="pc-round-emoji">📚</span>
              <span class="pc-round-count">${content.total}</span>
            </div>
          `;
        }
      } catch (err) {
        console.warn("[HGLeksikon PlaceCard]", err);
      }
      return result;
    };

    window.openPlaceCard.__leksikonPatched = true;
  }

  async function init() {
    if (initPromise) return initPromise;

    initPromise = (async () => {
      const byPlace = Object.create(null);
      const all = [];
      const addData = data => {
        const records = Array.isArray(data)
          ? data
          : Array.isArray(data?.places)
            ? data.places
            : data?.place_id
              ? [data]
              : [];
        for (const row of records) {
          const id = norm(row?.place_id || row?.place);
          if (!id) continue;
          (byPlace[id] ||= []).push(row);
          all.push(row);
        }
      };

      const aggregate = await fetchJSON("data/runtime/leksikon-all.json").catch(() => null);
      if (aggregate?.schema === "history-go-runtime-shards-v1") {
        const shards = await Promise.all((aggregate.files || []).map(file => fetchJSON(file).catch(err => {
          console.warn("[HGLeksikon] hoppet over shard", file, err?.message || err);
          return [];
        })));
        shards.forEach(addData);
      } else if (Array.isArray(aggregate) && aggregate.length) {
        addData(aggregate);
      } else {
        const manifest = await fetchJSON(MANIFEST_URL).catch(() => ({ files: [] }));
        const files = Array.isArray(manifest.files) ? manifest.files : [];
        for (const file of files) {
          const data = await fetchJSON(file).catch(err => {
            console.warn("[HGLeksikon] hoppet over", file, err?.message || err);
            return null;
          });
          addData(data);
        }
      }

      window.LEKSIKON_BY_PLACE = byPlace;
      window.LEKSIKON_ARTICLES = all;
      return { byPlace, all };
    })();

    return initPromise;
  }

  document.addEventListener("click", (event) => {
    const openHubBtn = /** @type {HTMLElement|null} */ (/** @type {Element} */ (event.target).closest("[data-leksikon-open-hub]"));
    if (openHubBtn) {
      event.preventDefault();
      event.stopPropagation();
      void openPlace(openHubBtn.dataset.leksikonPlace, 0);
      return;
    }

    const btn = /** @type {HTMLElement|null} */ (/** @type {Element} */ (event.target).closest("[data-leksikon-place]"));
    if (!btn) return;
    event.preventDefault();
    event.stopPropagation();
    void openPlace(btn.dataset.leksikonPlace, btn.dataset.leksikonIndex);
  });

  document.addEventListener("click", (event) => {
    const detailBtn = /** @type {HTMLElement|null} */ (/** @type {Element} */ (event.target).closest("[data-leksikon-detail]"));
    if (!detailBtn?.closest(".hg-popup.leksikon-entry-popup")) return;
    if (!currentLeksikonContext?.placeId) return;
    event.preventDefault();
    event.stopPropagation();
    const detailType = detailBtn.dataset.leksikonDetail;
    const sectionType = detailBtn.dataset.leksikonSection || currentLeksikonContext.sectionType || "";
    const nextSection = detailType === "section" ? (detailBtn.dataset.leksikonSection || "") : sectionType;
    void openPlace(
      currentLeksikonContext.placeId,
      currentLeksikonContext.index,
      detailType,
      detailBtn.dataset.leksikonItemIndex,
      nextSection,
      detailBtn.dataset.leksikonItemSource
    );
  });

  document.addEventListener("click", (event) => {
    const backBtn = /** @type {HTMLElement|null} */ (/** @type {Element} */ (event.target).closest("[data-leksikon-back]"));
    if (!backBtn?.closest(".hg-popup.leksikon-entry-popup")) return;
    if (!currentLeksikonContext?.placeId) return;
    event.preventDefault();
    event.stopPropagation();
    const target = backBtn.dataset.leksikonBack || "hub";
    if (target === "section" && currentLeksikonContext.sectionType) {
      void openPlace(currentLeksikonContext.placeId, currentLeksikonContext.index, "section", 0, currentLeksikonContext.sectionType);
      return;
    }
    void openPlace(currentLeksikonContext.placeId, currentLeksikonContext.index);
  });


  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const entryBtn = target?.closest("[data-wonderkammer-entry]");
    if (!entryBtn) return;
    event.preventDefault();
    event.stopPropagation();
    const id = norm(entryBtn.getAttribute("data-wonderkammer-entry"));
    if (!id) return;

    const wonderkammerApi = window["Wonderkammer"];
    const openWonderkammerEntry = window["openWonderkammerEntry"];
    if (typeof wonderkammerApi?.openEntry === "function") {
      wonderkammerApi.openEntry(id);
    } else if (typeof openWonderkammerEntry === "function") {
      openWonderkammerEntry(id);
    } else {
      window.showToast?.(`Wonderkammer-handler ikke lastet for ${id}`);
    }
  });

  async function refreshPlace(placeId) {
    const id = norm(placeId || currentLeksikonContext?.placeId);
    if (!id) return;
    if (currentLeksikonContext?.placeId === id) {
      await openPlace(
        id,
        currentLeksikonContext.index,
        currentLeksikonContext.detailType === "hub" ? "" : currentLeksikonContext.detailType,
        currentLeksikonContext.itemIndex,
        currentLeksikonContext.sectionType,
        currentLeksikonContext.itemSource
      );
    }
    try {
      const listEl = document.getElementById("pcLeksikonList");
      const iconEl = document.getElementById("pcLeksikonIcon");
      const place = resolvePlaceById(id);
      const articles = window.LEKSIKON_BY_PLACE?.[id] || [];
      const content = await getLeksikonContentForPlace(id, place, articles);
      if (listEl) listEl.innerHTML = renderPlaceList(id, content.total);
      if (iconEl) {
        iconEl.dataset.leksikonPlace = id;
        iconEl.dataset.leksikonIndex = "0";
        iconEl.innerHTML = `
          <div class="pc-round-label">
            <span class="pc-round-emoji">📚</span>
            <span class="pc-round-count">${content.total}</span>
          </div>
        `;
      }
    } catch (err) {
      console.warn("[HGLeksikon refreshPlace]", err);
    }
  }

  window.addEventListener?.("hg:wonderkammer-ready", () => {
    wonderkammerReadySeen = true;
    void refreshPlace(currentLeksikonContext?.placeId || document.getElementById("placeCard")?.dataset?.currentPlaceId);
  });


  function filterLesesporList(container) {
    const root = container || document;
    const searchInput = root.querySelector("[data-lesespor-search]");
    const categorySelect = root.querySelector("[data-lesespor-category]");
    const items = [...root.querySelectorAll("[data-lesespor-item]")];
    const countEl = root.querySelector("[data-lesespor-count]");
    const query = norm(searchInput?.value).toLowerCase();
    const category = norm(categorySelect?.value).toLowerCase();
    let visible = 0;

    for (const item of items) {
      const searchText = String(item.dataset.lesesporSearchText || "");
      const categories = String(item.dataset.lesesporCategories || "");
      const matchesSearch = !query || searchText.includes(query);
      const matchesCategory = !category || categories.split("|").includes(category);
      const show = matchesSearch && matchesCategory;
      item.hidden = !show;
      if (show) visible += 1;
    }

    if (countEl) countEl.textContent = `${visible} ${visible === 1 ? "tekst" : "tekster"}`;
  }

  document.addEventListener("input", (event) => {
    if (!(/** @type {Element} */ (event.target).closest("[data-lesespor-search]"))) return;
    filterLesesporList(/** @type {Element} */ (event.target).closest(".pc-leksikon-lesespor") || document);
  });

  document.addEventListener("change", (event) => {
    if (!(/** @type {Element} */ (event.target).closest("[data-lesespor-category]"))) return;
    filterLesesporList(/** @type {Element} */ (event.target).closest(".pc-leksikon-lesespor") || document);
  });

  // History Go read-signal: utled hvilke read_leksikon-treff en leksikonvisning for et sted
  // dekker. Steder bærer category + emne_ids, så vi kan oppfylle kategori-, emne- og
  // stedsmålrettede read_leksikon-oppgaver. Ren funksjon for testbarhet.
  function leksikonReadRecordsForPlace(place, placeId) {
    const catId = norm(place?.category);
    const out = [];
    const baseId = norm(placeId) || catId;
    if (baseId) out.push({ leksikonId: baseId, categoryId: catId });
    (Array.isArray(place?.emne_ids) ? place.emne_ids : []).forEach(function (e) {
      const em = norm(e);
      if (em) out.push({ leksikonId: em, emneId: em, categoryId: catId });
    });
    return out;
  }

  window.HGLeksikon = {
    init,
    openPlace,
    renderPlaceList,
    renderArticle,
    patchPlaceCard,
    refreshPlace,
    leksikonReadRecordsForPlace
  };

  window.HGLesespor = {
    openAll: openAllLesespor
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      patchPlaceCard();
      bindLesesporHeaderButton();
    }, { once: true });
  } else {
    patchPlaceCard();
    bindLesesporHeaderButton();
  }
})();
