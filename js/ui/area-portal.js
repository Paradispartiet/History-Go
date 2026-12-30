// Her og nå: one read-only area view of the canonical HGEvents runtime.
(function (global) {
  "use strict";
  const area = { id: "oslo", name: "Oslo", timeZone: "Europe/Oslo", eventPlaceIds: ["barcode", "olaf_ryes_plass"] };
  const areas = {
    oslo: area,
    lisboa: { id: "lisboa", name: "Lisboa", timeZone: "Europe/Lisbon", eventPlaceIds: [] },
    criciuma: { id: "criciuma", name: "Criciúma", timeZone: "America/Sao_Paulo", eventPlaceIds: [] }
  };
  const normalizeCity = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase().replace(/^lisbon$/, "lisboa");
  const knownArea = value => Object.prototype.hasOwnProperty.call(areas, normalizeCity(value)) ? areas[normalizeCity(value)] : null;
  const publicPlaces = () => (Array.isArray(global.PLACES) ? global.PLACES : []).filter(p => p?.id && !p.hidden && !p.stub);
  const newspaper = "https://paradispartiet.github.io/Paradisavisa/";
  const localNews = {
    "artikler/2026-12-08-loekkeveien-fredsaveny-20261205.html": "Byutvikling",
    "artikler/2026-11-05-fjernvarmelekkasje-gronland-oslo.html": "Lokalsamfunn",
    "artikler/2026-11-10-nationaltheatret-gamle-munch-toyen.html": "Kultur",
    "artikler/2025-10-23-arets-hage.html": "Natur og byliv"
  };
  function isOsloPlace(p) {
    return typeof p?.sourceFile === "string" && /^places\/[^/]+\/oslo\//i.test(p.sourceFile);
  }
  function areaForPlace(p) {
    if (!p) return null;
    const explicit = knownArea(p.cityId);
    if (explicit) return explicit;
    const path = String(p.sourceFile || "").replace(/^data\//, "");
    if (isOsloPlace(p) || area.eventPlaceIds.includes(p.id)) return area;
    if (/^places\/[^/]+\/europe\/portugal\/lisbon\//i.test(path)) return areas.lisboa;
    if (/^places\/[^/]+\/america\/brazil\/criciuma\//i.test(path)) return areas.criciuma;
    return null;
  }
  function cityIds(city = area) {
    if (!city) return [];
    return [...new Set([...city.eventPlaceIds, ...publicPlaces().filter(p => areaForPlace(p)?.id === city.id).map(p => p.id)])];
  }
  function activePlaceId() {
    const card = document.getElementById("placeCard");
    if (!card || card.getAttribute("aria-hidden") === "true" || card.hidden) return "";
    return String(card.dataset.currentPlaceId || "").trim();
  }
  function areaFromPoint(point) {
    if (!point || typeof global.distMeters !== "function") return null;
    let nearest = null, minimum = 12000;
    for (const p of publicPlaces()) {
      const candidate = areaForPlace(p), c = coords(p);
      if (!candidate || !c) continue;
      const distance = global.distMeters(point, c);
      if (Number.isFinite(distance) && distance <= minimum) { minimum = distance; nearest = candidate; }
    }
    return nearest;
  }
  function mapArea() {
    const override = global.HGPos?.getLocationOverride?.();
    if (override) return knownArea(override.cityId) || areaForPlace(place(override.placeId)) || areaFromPoint(coords(override)) || area;
    const center = global.HGMap?.getMap?.()?.getCenter?.();
    return areaFromPoint(coords(center)) || area;
  }
  function indexCategories(index) {
    if (index?.schema_version !== 1 || index.area_id !== "oslo" || !Array.isArray(index.articles)) return null;
    const entries = Object.create(null);
    for (const item of index.articles) {
      if (!/^artikler\/[a-z0-9-]+\.html$/.test(item?.url || "") || typeof item.category !== "string" || !item.category.trim()) continue;
      entries[item.url] = item.category;
    }
    return entries;
  }
  function selectNews(items, today, categories = localNews) {
    const seen = new Set();
    return items.filter(item => {
      if (!item || !/^artikler\/[a-z0-9-]+\.html$/.test(item.url || "") || !Object.prototype.hasOwnProperty.call(categories, item.url) || !validDate(item.date) || !dateOnly(item.date) || item.date > today || !item.title || seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    }).sort((a,b) => b.date.localeCompare(a.date));
  }
  function tr(key, fallback, vars = {}) {
    let value = fallback;
    try { value = global.HG_I18N?.t?.(key, fallback) || fallback; } catch {}
    return String(value).replace(/\{(\w+)\}/g, (whole, name) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole);
  }
  const staticLabels = [];
  function localizedElement(tag, key, fallback, className) {
    const node = element(tag, tr(key, fallback), className);
    staticLabels.push({node, key, fallback});
    return node;
  }
  function refreshTriggerLabel() {
    const text = tr("ui.area.hereNow", "Her og nå");
    for (const control of [trigger, document.getElementById("btnHereNow")]) {
      if (!control) continue;
      const label = control.querySelector?.('[data-i18n="ui.area.hereNow"]');
      if (label) label.textContent = text;
      control.setAttribute("aria-label", text);
      control.setAttribute("title", text);
    }
  }
  function refreshStaticLabels() {
    refreshTriggerLabel();
    for (const {node,key,fallback} of staticLabels) {
      const label = tr(key, fallback);
      if (node.firstChild?.nodeType === 3) node.firstChild.textContent = label;
      else node.insertBefore(document.createTextNode(label), node.firstChild);
    }
    nav?.setAttribute("aria-label", tr("ui.area.hereNow", "Her og nå"));
  }
  function displayLocale() {
    return {pt:"pt-BR",en:"en-GB",es:"es-ES",nb:"nb-NO"}[global.HG_I18N?.getLang?.()] || "nb-NO";
  }
  const formatters = new Map();
  function formatFor(zone, options) {
    const locale = options.year ? "sv-SE" : displayLocale();
    const key = locale + zone + JSON.stringify(options);
    if (!formatters.has(key)) formatters.set(key,new Intl.DateTimeFormat(locale, {timeZone:zone,...options}));
    return formatters.get(key);
  }
  const day = (value, zone = area.timeZone) => formatFor(zone,{year:"numeric",month:"2-digit",day:"2-digit"}).format(value);
  function dateFor(value, zone) {
    return formatFor(zone, dateOnly(value) ? {dateStyle:"medium"} : {dateStyle:"medium",timeStyle:"short"}).format(new Date(dateOnly(value) ? value+"T12:00:00Z" : value));
  }
  const dateOnly = value => /^\d{4}-\d{2}-\d{2}$/.test(value);
  function validDate(value) {
    if (typeof value !== "string" || !value) return false;
    if (dateOnly(value)) {
      const date = new Date(value + "T12:00:00Z");
      return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
    }
    return /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
  }
  function isCurrent(event, now = new Date(), zone = area.timeZone) {
    return global.HGEvents.isCurrent(event, +now, zone);
  }
  function selectEvents(events, now = new Date(), allowed = cityIds(), zone = area.timeZone) {
    const seen = new Set();
    return events.filter(event => {
      if (!allowed.includes(event?.place_id) || !isCurrent(event, now, zone) || !event.id || seen.has(event.id)) return false;
      seen.add(event.id);
      return true;
    }).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  }
  const eventCategories = [
    ["all","Alle"],["music","Musikk"],["stage","Scene"],["art","Kunst"],["film","Kino"],["sport","Sport"],["market","Marked"],["family","Familie"],["other","Annet"]
  ];
  function countForPlace(placeId) {
    const selected = place(placeId), zone = areaForPlace(selected || {id:placeId})?.timeZone || area.timeZone;
    const runtime = global.HGEvents;
    if (typeof runtime?.getAll !== "function") return null;
    return selectEvents(runtime.getAll(), new Date(), [placeId], zone).length;
  }
  function eventCategory(event) {
    const key = String(event?.category || "").toLowerCase();
    if (/konsert|musikk|music|concert/.test(key)) return "music";
    if (/teater|scene|dans|theatre|opera|standup|ballett|ballet/.test(key)) return "stage";
    if (/kunst|utstilling|art|exhibition/.test(key)) return "art";
    if (/kino|film|cinema/.test(key)) return "film";
    if (/sport|idrett|fotball/.test(key)) return "sport";
    if (/marked|market/.test(key)) return "market";
    if (/familie|barn|family/.test(key)) return "family";
    return "other";
  }
  function filterCategory(events, category) {
    return category === "all" ? events : events.filter(event => eventCategory(event) === category);
  }
  function place(id) {
    return global.HGPlaceOpen?.getPlace?.(id) || (Array.isArray(global.PLACES) ? global.PLACES.find(p => p.id === id) : null);
  }
  function coords(p) {
    if (p?.lat == null || (p?.lon ?? p?.lng) == null) return null;
    const lat = Number(p.lat), lon = Number(p.lon ?? p.lng);
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  }
  function nearbyIds(position, city) {
    if (!position || typeof global.distMeters !== "function") return [];
    return (city ? cityIds(city) : publicPlaces().map(p=>p.id)).filter(id => {
      const point = coords(place(id));
      return point && global.distMeters(position, point) <= 2000;
    });
  }
  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }
  function safeLink(value) {
    try { const url = new URL(value); return url.protocol === "https:" ? url.href : null; } catch { return null; }
  }
  function link(label, href) {
    const a = element("a", label);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  // A venue photo is not a photo of a particular show. Only reuse a canonical,
  // local place image with explicit reusable rights and display its attribution.
  function venueImage(item, venue) {
    for (const [path, meta] of [[venue?.image, venue?.imageMeta], [venue?.frontImage, venue?.frontImageMeta]]) {
      if (typeof path !== "string" || !/^bilder\/places\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:webp|avif|png|jpe?g)$/i.test(path) || path.includes("..")) continue;
      const license = String(meta?.license || "").trim();
      if (!/^(?:CC BY(?:-SA)?(?: \d(?:\.\d)?)?|CC0(?: \d(?:\.\d)?)?|Public domain|project_asset)$/i.test(license)) continue;
      const credit = String(meta?.credit || meta?.creator || "").trim();
      if (!credit) continue;
      const figure = element("figure", "", "hg-area-venue-image");
      const image = element("img");
      image.setAttribute("loading", "lazy"); image.setAttribute("decoding", "async");
      image.alt = venue.name || "";
      image.addEventListener("error", () => { figure.remove(); item.classList.remove("hg-area-has-image"); }, {once:true});
      const caption = element("figcaption", tr("ui.area.placeImage", "Stedsbilde"));
      const attribution = element("span", credit + " · " + license,"hg-area-image-credit");
      const source = safeLink(meta.sourcePage || meta.sourceUrl);
      const licenseUrl = safeLink(meta.licenseUrl);
      if (source) {
        const creditLink = link(credit,source); creditLink.className="hg-area-image-credit-link";
        attribution.replaceChildren(creditLink, document.createTextNode(" · "));
        if (licenseUrl) { const licenseLink=link(license,licenseUrl); licenseLink.className="hg-area-image-credit-link"; attribution.append(licenseLink); }
        else attribution.append(document.createTextNode(license));
      }
      caption.append(attribution);
      figure.append(image, caption); item.append(figure); item.classList.add("hg-area-has-image");
      image.src = path;
      return;
    }
  }
  function appendDescription(container, description) {
    if (!description) return;
    const paragraph = element("p", description, "hg-area-description");
    container.append(paragraph);
    if (description.length <= 140) return;
    paragraph.classList.add("hg-area-description-collapsed");
    const toggle = element("button", tr("ui.area.readMore", "Les mer"), "hg-area-description-toggle");
    toggle.type = "button"; toggle.setAttribute("aria-expanded","false");
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(expanded));
      paragraph.classList.toggle("hg-area-description-collapsed", !expanded);
      toggle.textContent = expanded ? tr("ui.area.showLess", "Vis mindre") : tr("ui.area.readMore", "Les mer");
    });
    container.append(toggle);
  }
  function sourceLink(label, href) {
    const a = link(label, href); a.className = "hg-area-event-source"; return a;
  }
  let dialog, trigger, locationLabel, eventsList, cityButton, placeButton, nearButton, locateButton, dateFilter, newsList, newsHeading, newsIntro, discoverHeading, heading, categoryFilter, nav;
  let position = null, scope = "city", selectedPlace = "", activeArea = area, generation = 0, openEpoch = 0, previousFocus;
  function setScope(next) {
    if (next === "place" && !selectedPlace || next === "city" && !activeArea) return;
    scope = next;
    cityButton.setAttribute("aria-pressed", String(next === "city"));
    placeButton.setAttribute("aria-pressed", String(next === "place"));
    nearButton.setAttribute("aria-pressed", String(next === "near"));
    locationLabel.textContent = next === "place" ? tr("ui.area.placeEvents", "Arrangementer ved {place}.", {place:place(selectedPlace)?.name || selectedPlace})
      : next === "near" ? tr("ui.area.nearbyEvents", "Arrangementer innen 2 km fra valgt posisjon.") : tr("ui.area.cityEvents", "Arrangementer i hele {city}.", {city:activeArea.name});
    render();
  }
  async function render() {
    const token = ++generation;
    eventsList.replaceChildren(element("p", tr("ui.area.loadingEvents", "Henter arrangementer …")));
    try {
      const runtime = global.HGEvents;
      if (!runtime) throw new Error("Events runtime unavailable");
      if (!runtime.ready) await runtime.init();
      if (token !== generation || !dialog.open) return;
      const allowed = scope === "place" ? [selectedPlace] : scope === "near" ? nearbyIds(position,activeArea) : cityIds(activeArea);
      const zone = activeArea?.timeZone || area.timeZone;
      const now = new Date();
      let events = filterCategory(selectEvents(runtime.getAll(), now, allowed, zone), categoryFilter.value);
      const today = day(now,zone);
      if (dateFilter.value !== "all") {
        const end = new Date(now);
        end.setUTCDate(end.getUTCDate() + (dateFilter.value === "today" ? 0 : 6));
        const until = day(end,zone);
        events = events.filter(e => {
          const first = dateOnly(e.start) ? e.start : day(new Date(e.start),zone);
          return first <= until;
        });
      }
      eventsList.replaceChildren();
      if (!events.length) {
        eventsList.append(element("p", scope === "near" && !position ? tr("ui.area.noLocation", "Finn posisjonen din for å se arrangementer innen 2 km.") : tr("ui.area.noEvents", "Ingen aktuelle arrangementer er registrert i dette utvalget. Kalenderen er under oppbygging.")));
        return;
      }
      for (const event of events) {
        const item = element("article", "", "hg-area-event");
        const formatDate = value => dateFor(value,zone);
        const period = formatDate(event.start) + (event.end && event.end !== event.start && validDate(event.end) ? " – " + formatDate(event.end) : "");
        const venue = place(event.place_id);
        venueImage(item, venue);
        const body = element("div", "", "hg-area-card-body");
        const category = eventCategory(event);
        const label = eventCategories.find(([key]) => key === category)?.[1] || "Annet";
        body.append(element("p", tr("ui.area.category."+category,label), "hg-area-card-category"),
          element("h3", event.title),
          element("p", (venue?.name || event.place_id) + " · " + period, "hg-area-card-meta"));
        if (dateOnly(event.start) && !event.end) body.append(element("p", tr("ui.area.timeUnconfirmed", "Klokkeslett ikke bekreftet – se arrangørens program."), "hg-area-card-note"));
        appendDescription(body,event.description);
        const links = element("div", "", "hg-area-card-links");
        const source = safeLink(event.source_url);
        if (source) links.append(sourceLink(event.source || tr("ui.area.organizer", "Arrangørens informasjon"), source));
        const seen = new Set([source]);
        for (const extra of Array.isArray(event.additional_source_urls) ? event.additional_source_urls : []) {
          const href = safeLink(extra);
          if (href && !seen.has(href)) { seen.add(href); links.append(sourceLink(tr("ui.area.moreAtSource", "Les mer hos kilden"),href)); }
        }
        if (links.childElementCount) body.append(links);
        item.append(body);
        eventsList.append(item);
      }
    } catch {
      if (token === generation && dialog.open) eventsList.replaceChildren(element("p", tr("ui.area.eventsUnavailable", "Arrangementene kunne ikke lastes. Lukk og åpne Her og nå for å prøve igjen.")));
    }
  }
  async function loadNews() {
    const epoch = openEpoch;
    newsList.replaceChildren(element("p", tr("ui.area.loadingNews", "Henter lokale artikler …")));
    if (activeArea?.id !== "oslo") {
      newsList.replaceChildren(element("p", tr("ui.area.noNewsIndex", "Ingen redaksjonell lokal nyhetsindeks er registrert for dette området ennå.")));
      return;
    }
    const feeds = await Promise.allSettled(["Nyhetshjul.json", "Nyhetshjul2.json", "Kulturhjul.json", "Sportshjul.json", "oslo.json"].map(async file => {
      const response = await fetch(new URL(file, newspaper), { cache: "no-store" });
      if (!response.ok) throw new Error("News unavailable");
      const data = await response.json();
      if (file === "oslo.json") { if (indexCategories(data) === null) throw new Error("Invalid Oslo index"); } else if (!Array.isArray(data)) throw new Error("Invalid news feed");
      return data;
    }));
    if (!dialog.open || epoch !== openEpoch) return;
    const index = feeds.pop();
    const categories = index.status === "fulfilled" ? indexCategories(index.value) : localNews;
    const items = selectNews(feeds.flatMap(f => f.status === "fulfilled" ? f.value : []), day(new Date()), categories);
    newsList.replaceChildren();
    if (index.status === "rejected") newsList.append(element("p", tr("ui.area.newsPilot", "Viser redaksjonelt pilotutvalg mens Oslo-indeksen er utilgjengelig.")));
    if (feeds.some(f => f.status === "rejected")) newsList.append(element("p", tr("ui.area.newsUnavailable", "En eller flere avisstrømmer er utilgjengelige.")));
    if (!items.length) newsList.append(element("p", tr("ui.area.noNews", "Ingen lokale artikler kunne vises i dette utvalget.")));
    for (const item of items) {
      const article = element("article", "", "hg-area-event");
      const body = element("div", "", "hg-area-card-body");
      const title = link(item.title,new URL(item.url,newspaper).href);
      title.className = "hg-area-news-title";
      const headline = element("h3"); headline.append(title);
      body.append(element("p", categories[item.url] + " · " + item.date, "hg-area-card-meta"), headline);
      appendDescription(body,item.excerpt);
      article.append(body);
      newsList.append(article);
    }
  }
  function locate() {
    const manual = global.HGPos?.getLocationOverride?.();
    const manualPoint = coords(manual);
    if (manualPoint) { position = manualPoint; setScope("near"); return; }
    if (!navigator.geolocation) { locationLabel.textContent = tr("ui.area.positionUnavailable", "Posisjon er ikke tilgjengelig. Du kan fortsatt se registrerte arrangementer."); return; }
    const epoch = openEpoch;
    locateButton.disabled = true;
    navigator.geolocation.getCurrentPosition(result => {
      if (!dialog.open || epoch !== openEpoch) return;
      locateButton.disabled = false;
      position = { lat: result.coords.latitude, lon: result.coords.longitude };
      locationLabel.textContent = tr("ui.area.positionNearby", "Nærområdet: arrangementer innen 2 km fra posisjonen din.");
      setScope("near");
    }, () => {
      if (!dialog.open || epoch !== openEpoch) return;
      locateButton.disabled = false;
      locationLabel.textContent = tr("ui.area.positionFailed", "Kunne ikke hente posisjonen. Du kan fortsatt se registrerte arrangementer.");
    }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 });
  }
  function init() {
    if (dialog) return;
    trigger = document.getElementById("hgAreaPortalButton");
    if (!trigger) return;
    dialog = element("dialog", "", "hg-area-dialog");
    dialog.id = "hgAreaPortal";
    dialog.setAttribute("aria-labelledby", "hgAreaHeading");
    const header = element("header", "", "hg-area-header");
    heading = element("h1", area.name);
    heading.id = "hgAreaHeading";
    const close = localizedElement("button", "ui.area.close", "Lukk");
    close.type = "button";
    close.addEventListener("click", () => dialog.close());
    header.append(heading, close);
    locationLabel = element("p", "Oslo er første områdeportal. Finn nærområdet hvis du ønsker det.");
    const toolbar = element("div", "", "hg-area-toolbar");
    placeButton = localizedElement("button", "ui.area.thisPlace", "Dette stedet");
    cityButton = localizedElement("button", "ui.area.wholeCity", "Hele byen");
    nearButton = localizedElement("button", "ui.area.nearby", "Nærområdet");
    locateButton = localizedElement("button", "ui.area.locate", "Finn posisjon");
    for (const button of [placeButton, cityButton, nearButton, locateButton]) button.type = "button";
    placeButton.addEventListener("click", () => setScope("place"));
    cityButton.addEventListener("click", () => setScope("city"));
    nearButton.addEventListener("click", () => position ? setScope("near") : locate());
    locateButton.addEventListener("click", locate);
    toolbar.append(placeButton, cityButton, nearButton, locateButton);
    const main = element("main");
    const events = element("section");
    events.append(localizedElement("h2", "ui.area.whatsOn", "Hva skjer"));
    const label = localizedElement("label", "ui.area.when", "Når: ");
    dateFilter = element("select");
    for (const [value, title, key] of [["all", "Kommende", "upcoming"], ["today", "I dag", "today"], ["week", "Neste 7 dager", "week"]]) {
      const option = localizedElement("option", "ui.area."+key, title); option.value = value; dateFilter.append(option);
    }
    label.append(dateFilter); dateFilter.addEventListener("change", render);
    eventsList = element("div"); eventsList.setAttribute("aria-live", "polite");
    const categoryLabel = localizedElement("label", "ui.area.category", "Kategori: ");
    categoryFilter = element("select");
    for (const [value, title] of eventCategories) {
      const option = localizedElement("option", "ui.area.category."+value, title); option.value = value; categoryFilter.append(option);
    }
    categoryLabel.append(categoryFilter); categoryFilter.addEventListener("change", render);
    events.append(label, categoryLabel, eventsList);
    const news = element("section");
    newsList = element("div"); newsList.setAttribute("aria-live", "polite");
    newsHeading = element("h2", "Paradisavisa Oslo"); newsIntro = element("p", "Redaksjonelt avgrenset utvalg av publiserte Oslo-saker · hele byen");
    const newsLink = link(tr("ui.area.openNewspaper","Åpne Paradisavisa"), newspaper);
    staticLabels.push({node:newsLink,key:"ui.area.openNewspaper",fallback:"Åpne Paradisavisa"});
    newsLink.className = "hg-area-event-source";
    news.append(newsHeading, newsIntro, newsList, newsLink);
    const discover = element("section");
    discoverHeading = element("h2", "Oppdag Oslo");
    discover.append(discoverHeading, localizedElement("p", "ui.area.discoverDescription", "Historiske steder, personer, natur, ruter og merker i History Go."));
    const explore = localizedElement("button", "ui.area.openExplore", "Åpne Utforsk");
    explore.type = "button";
    explore.addEventListener("click", () => { dialog.close(); document.getElementById("nearbyExploreToggle")?.click(); });
    discover.append(explore);
    nav = element("nav", "", "hg-area-nav");
    nav.setAttribute("aria-label", "Her og nå");
    for (const [label, section, key] of [["Hva skjer", events, "whatsOn"], ["Nyheter", news, "news"], ["Oppdag", discover, "discover"]]) {
      const button = localizedElement("button", "ui.area."+key, label); button.type = "button";
      button.addEventListener("click", () => section.scrollIntoView({block:"start"}));
      nav.append(button);
    }
    main.append(nav, events, news, discover);
    dialog.append(header, locationLabel, toolbar, main);
    document.body.append(dialog);
    dialog.addEventListener("close", () => { generation++; openEpoch++; position = null; trigger.setAttribute("aria-expanded", "false"); previousFocus?.focus(); });
    trigger.addEventListener("click", openCurrent);
    refreshTriggerLabel();
    global.HGPlaceOnSiteSurface?.decorate?.(true);
  }
  function refreshAreaLabels() {
    newsHeading.textContent = activeArea?.id === "oslo" ? "Paradisavisa Oslo" : tr("ui.area.localNews", "Lokale nyheter");
    newsIntro.textContent = activeArea?.id === "oslo" ? tr("ui.area.osloNewsIntro", "Redaksjonelt avgrenset utvalg av publiserte Oslo-saker · hele byen") : tr("ui.area.localNewsIntro", "Lokale artikler vises når en redaksjonell områdeindeks finnes.");
    discoverHeading.textContent = activeArea ? tr("ui.area.discoverCity", "Oppdag {city}", {city:activeArea.name}) : tr("ui.area.discoverArea", "Oppdag området");
    heading.textContent = activeArea?.name || place(selectedPlace)?.name || tr("ui.area.hereNow","Her og nå");
  }
  global.addEventListener?.("hg:langchange", () => {
    refreshTriggerLabel();
    if (!dialog?.open) return;
    refreshStaticLabels();
    refreshAreaLabels();
    setScope(scope);
    loadNews();
  });
  function open(options = {}) {
    init();
    if (!dialog) return false;
    ++openEpoch;
    locateButton.disabled = false;
    selectedPlace = String(options.placeId || "").trim();
    const selected = selectedPlace ? place(selectedPlace) : null;
    if (!selected && !area.eventPlaceIds.includes(selectedPlace)) selectedPlace = "";
    activeArea = selectedPlace ? areaForPlace(selected || {id:selectedPlace}) : mapArea();
    scope = selectedPlace ? "place" : "city";
    position = null;
    heading.textContent = activeArea?.name || (selected?.name || "Her og nå");
    cityButton.disabled = !activeArea;
    placeButton.hidden = !selectedPlace;
    placeButton.setAttribute("aria-pressed", String(scope === "place"));
    cityButton.setAttribute("aria-pressed", String(scope === "city"));
    nearButton.setAttribute("aria-pressed", "false");
    refreshStaticLabels();
    refreshAreaLabels();
    dateFilter.value = "all";
    categoryFilter.value = "all";
    if (!dialog.open) { previousFocus = document.activeElement; dialog.showModal(); }
    trigger.setAttribute("aria-expanded", "true");
    setScope(scope);
    loadNews();
    return true;
  }
  function openCurrent() { return open({placeId:activePlaceId()}); }
  global.HGAreaPortal = { open, openCurrent, selectEvents, isCurrent, supportsPlace: id => Boolean(areaForPlace(place(id) || {id})), areaForPlace, countForPlace, isOsloPlace, selectNews, indexCategories, eventCategory, filterCategory };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})(window);
