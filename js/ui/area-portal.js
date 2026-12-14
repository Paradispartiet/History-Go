// Her og nå: one read-only area view of the canonical HGEvents runtime.
(function (global) {
  "use strict";
  const area = { id: "oslo", name: "Oslo", eventPlaceIds: ["barcode", "olaf_ryes_plass"] };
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
  function cityIds() {
    return [...new Set([...area.eventPlaceIds, ...(Array.isArray(global.PLACES) ? global.PLACES.filter(isOsloPlace).map(p => p.id) : [])])];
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
  const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit" });
  const dateFormat = new Intl.DateTimeFormat("nb-NO", { timeZone: "Europe/Oslo", dateStyle: "medium" });
  const timeFormat = new Intl.DateTimeFormat("nb-NO", { timeZone: "Europe/Oslo", dateStyle: "medium", timeStyle: "short" });
  const day = value => dayFormat.format(value);
  const dateOnly = value => /^\d{4}-\d{2}-\d{2}$/.test(value);
  function validDate(value) {
    if (typeof value !== "string" || !value) return false;
    if (dateOnly(value)) {
      const date = new Date(value + "T12:00:00Z");
      return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
    }
    return /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
  }
  function isCurrent(event, now = new Date()) {
    return global.HGEvents.isCurrent(event, +now);
  }
  function selectEvents(events, now = new Date(), allowed = cityIds()) {
    const seen = new Set();
    return events.filter(event => {
      if (!allowed.includes(event?.place_id) || !isCurrent(event, now) || !event.id || seen.has(event.id)) return false;
      seen.add(event.id);
      return true;
    }).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  }
  const eventCategories = [
    ["all","Alle"],["music","Musikk"],["stage","Scene"],["art","Kunst"],["film","Kino"],["sport","Sport"],["market","Marked"],["family","Familie"],["other","Annet"]
  ];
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
  function nearbyIds(position) {
    if (!position || typeof global.distMeters !== "function") return [];
    return cityIds().filter(id => {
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
  let dialog, trigger, locationLabel, eventsList, cityButton, nearButton, locateButton, dateFilter, newsList, categoryFilter;
  let position = null, scope = "city", selectedPlace = "", generation = 0, openEpoch = 0, previousFocus;
  function setScope(next) {
    scope = next; selectedPlace = "";
    cityButton.setAttribute("aria-pressed", String(next === "city"));
    nearButton.setAttribute("aria-pressed", String(next === "near"));
    render();
  }
  async function render() {
    const token = ++generation;
    eventsList.replaceChildren(element("p", "Henter arrangementer …"));
    try {
      const runtime = global.HGEvents;
      if (!runtime) throw new Error("Events runtime unavailable");
      if (!runtime.ready) await runtime.init();
      if (token !== generation || !dialog.open) return;
      const allowed = selectedPlace ? cityIds().filter(id => id === selectedPlace) : scope === "near" ? nearbyIds(position) : cityIds();
      const now = new Date();
      let events = filterCategory(selectEvents(runtime.getAll(), now, allowed), categoryFilter.value);
      const today = day(now);
      if (dateFilter.value !== "all") {
        const end = new Date(now);
        end.setUTCDate(end.getUTCDate() + (dateFilter.value === "today" ? 0 : 6));
        const until = day(end);
        events = events.filter(e => {
          const first = dateOnly(e.start) ? e.start : day(new Date(e.start));
          return first <= until;
        });
      }
      eventsList.replaceChildren();
      if (!events.length) {
        eventsList.append(element("p", scope === "near" && !position ? "Finn posisjonen din for å se arrangementer innen 2 km." : "Ingen aktuelle arrangementer er registrert i dette utvalget. Kalenderen er under oppbygging."));
        return;
      }
      for (const event of events) {
        const item = element("article", "", "hg-area-event");
        const formatDate = value => dateOnly(value) ? dateFormat.format(new Date(value + "T12:00:00Z")) : timeFormat.format(new Date(value));
        const period = formatDate(event.start) + (event.end && event.end !== event.start && validDate(event.end) ? " – " + formatDate(event.end) : "");
        item.append(element("h3", event.title), element("p", (place(event.place_id)?.name || event.place_id) + " · " + period));
        if (dateOnly(event.start) && !event.end) item.append(element("p", "Klokkeslett ikke bekreftet – se arrangørens program."));
        if (event.description) item.append(element("p", event.description));
        const source = safeLink(event.source_url);
        if (source) item.append(link(event.source || "Arrangørens informasjon", source));
        eventsList.append(item);
      }
    } catch {
      if (token === generation && dialog.open) eventsList.replaceChildren(element("p", "Arrangementene kunne ikke lastes. Lukk og åpne Her og nå for å prøve igjen."));
    }
  }
  async function loadNews() {
    const epoch = openEpoch;
    newsList.replaceChildren(element("p", "Henter lokale artikler …"));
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
    if (index.status === "rejected") newsList.append(element("p", "Viser redaksjonelt pilotutvalg mens Oslo-indeksen er utilgjengelig."));
    if (feeds.some(f => f.status === "rejected")) newsList.append(element("p", "En eller flere avisstrømmer er utilgjengelige."));
    if (!items.length) newsList.append(element("p", "Ingen lokale artikler kunne vises i dette utvalget."));
    for (const item of items) {
      const article = element("article", "", "hg-area-event");
      article.append(element("p", categories[item.url] + " · " + item.date), link(item.title, new URL(item.url, newspaper).href));
      if (item.excerpt) article.append(element("p", item.excerpt));
      newsList.append(article);
    }
  }
  function locate() {
    if (!navigator.geolocation) { locationLabel.textContent = "Posisjon er ikke tilgjengelig. Du kan fortsatt se hele Oslo."; return; }
    const epoch = openEpoch;
    locateButton.disabled = true;
    navigator.geolocation.getCurrentPosition(result => {
      if (!dialog.open || epoch !== openEpoch) return;
      locateButton.disabled = false;
      position = { lat: result.coords.latitude, lon: result.coords.longitude };
      locationLabel.textContent = "Nærområdet: arrangementer innen 2 km fra posisjonen din (Oslo-pilot).";
      setScope("near");
    }, () => {
      if (!dialog.open || epoch !== openEpoch) return;
      locateButton.disabled = false;
      locationLabel.textContent = "Kunne ikke hente posisjonen. Du kan fortsatt se hele Oslo.";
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
    const title = element("h1", area.name);
    title.id = "hgAreaHeading";
    const close = element("button", "Lukk");
    close.type = "button";
    close.addEventListener("click", () => dialog.close());
    header.append(title, close);
    locationLabel = element("p", "Oslo er første områdeportal. Finn nærområdet hvis du ønsker det.");
    const toolbar = element("div", "", "hg-area-toolbar");
    cityButton = element("button", "Hele Oslo");
    nearButton = element("button", "Nærområdet");
    locateButton = element("button", "Finn posisjon");
    for (const button of [cityButton, nearButton, locateButton]) button.type = "button";
    cityButton.addEventListener("click", () => setScope("city"));
    nearButton.addEventListener("click", () => position ? setScope("near") : locate());
    locateButton.addEventListener("click", locate);
    toolbar.append(cityButton, nearButton, locateButton);
    const main = element("main");
    const events = element("section");
    events.append(element("h2", "Hva skjer"));
    const label = element("label", "Når: ");
    dateFilter = element("select");
    for (const [value, title] of [["all", "Kommende"], ["today", "I dag"], ["week", "Neste 7 dager"]]) {
      const option = element("option", title); option.value = value; dateFilter.append(option);
    }
    label.append(dateFilter); dateFilter.addEventListener("change", render);
    eventsList = element("div"); eventsList.setAttribute("aria-live", "polite");
    const categoryLabel = element("label", "Kategori: ");
    categoryFilter = element("select");
    for (const [value, title] of eventCategories) {
      const option = element("option", title); option.value = value; categoryFilter.append(option);
    }
    categoryLabel.append(categoryFilter); categoryFilter.addEventListener("change", render);
    events.append(label, categoryLabel, eventsList);
    const news = element("section");
    newsList = element("div"); newsList.setAttribute("aria-live", "polite");
    news.append(element("h2", "Paradisavisa Oslo"), element("p", "Redaksjonelt avgrenset utvalg av publiserte Oslo-saker · hele byen"), newsList, link("Åpne Paradisavisa", newspaper));
    const discover = element("section");
    discover.append(element("h2", "Oppdag Oslo"), element("p", "Historiske steder, personer, natur, ruter og merker i History Go."));
    const explore = element("button", "Åpne Utforsk");
    explore.type = "button";
    explore.addEventListener("click", () => { dialog.close(); document.getElementById("nearbyExploreToggle")?.click(); });
    discover.append(explore);
    const nav = element("nav", "", "hg-area-nav");
    nav.setAttribute("aria-label", "Oslo-forsiden");
    for (const [label, section] of [["Hva skjer", events], ["Nyheter", news], ["Oppdag", discover]]) {
      const button = element("button", label); button.type = "button";
      button.addEventListener("click", () => section.scrollIntoView({block:"start"}));
      nav.append(button);
    }
    main.append(nav, events, news, discover);
    dialog.append(header, locationLabel, toolbar, main);
    document.body.append(dialog);
    dialog.addEventListener("close", () => { generation++; openEpoch++; position = null; trigger.setAttribute("aria-expanded", "false"); previousFocus?.focus(); });
    trigger.addEventListener("click", () => open());
  }
  function open(options = {}) {
    init();
    if (!dialog) return false;
    const epoch = ++openEpoch;
    locateButton.disabled = false;
    selectedPlace = cityIds().includes(options.placeId) ? options.placeId : "";
    scope = "city";
    position = null;
    locationLabel.textContent = selectedPlace ? "Arrangementer ved valgt sted. Velg Hele Oslo for byens kalender." : "Oslo er første områdeportal. Finn nærområdet hvis du ønsker det.";
    cityButton.setAttribute("aria-pressed", String(!selectedPlace));
    nearButton.setAttribute("aria-pressed", "false");
    dateFilter.value = "all";
    categoryFilter.value = "all";
    if (!dialog.open) { previousFocus = document.activeElement; dialog.showModal(); }
    trigger.setAttribute("aria-expanded", "true");
    render();
    loadNews();
    // Only reuse an existing browser permission automatically; never prompt on open.
    if (!selectedPlace && navigator.permissions?.query) {
      navigator.permissions.query({ name: "geolocation" }).then(permission => {
        if (permission.state === "granted" && epoch === openEpoch && dialog.open) locate();
      }).catch(() => {});
    }
    return true;
  }
  global.HGAreaPortal = { open, selectEvents, isCurrent, supportsPlace: id => cityIds().includes(id), isOsloPlace, selectNews, indexCategories, eventCategory, filterCategory };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})(window);
