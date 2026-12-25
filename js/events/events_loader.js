// Early support loader: HGNavigator + NextUpRuntime must exist before place cards emit NextUp.
(function () {
  "use strict";

  // Legacy parser-time support only. When this loader is fetched dynamically by
  // js/app.js after DOMContentLoaded, document.write() would replace the live page.
  // The app entry loads HGNavigator/NextUp through its normal runtime path instead.
  if (document.readyState !== "loading") return;

  if (!document.querySelector('script[src="js/hgNavigator.js"]')) {
    document.write('<script src="js/hgNavigator.js"><\/script>');
  }

  if (!document.querySelector('script[src="js/nextUpRuntime.js"]')) {
    document.write('<script src="js/nextUpRuntime.js"><\/script>');
  }
})();

(function () {
  const EVENTS_MANIFEST_PATH = "data/events/events_manifest.json";

  function ensureArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function asString(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function normalizeId(value) {
    return asString(value);
  }

  function addToIndex(index, key, item) {
    const safeKey = asString(key);
    if (!safeKey) return;
    if (!index[safeKey]) index[safeKey] = [];
    index[safeKey].push(item);
  }

  function parseDateValue(value) {
    const raw = asString(value);
    if (!raw) return null;
    const ms = Date.parse(raw);
    return Number.isNaN(ms) ? null : ms;
  }

  function isValidStatus(status) {
    return ["upcoming", "ongoing", "past", "cancelled"].includes(asString(status));
  }

  function normalizeStatus(status) {
    return isValidStatus(status) ? asString(status) : "upcoming";
  }

  function isValidEvent(evt) {
    if (!evt || typeof evt !== "object") return false;
    if (!normalizeId(evt.id)) return false;
    if (!normalizeId(evt.place_id)) return false;
    if (!asString(evt.title)) return false;
    if (!asString(evt.start)) return false;
    return true;
  }

  function normalizeEvent(evt, fileMeta = {}) {
    return {
      id: normalizeId(evt.id),
      place_id: normalizeId(evt.place_id),
      title: asString(evt.title),
      start: asString(evt.start),
      end: asString(evt.end),
      status: normalizeStatus(evt.status),
      source: asString(evt.source),
      source_url: asString(evt.source_url),
      organizer: asString(evt.organizer),
      verified_at: asString(evt.verified_at),
      valid_through: asString(evt.valid_through),
      additional_source_urls: ensureArray(evt.additional_source_urls).map(asString).filter(Boolean),
      category: asString(evt.category),
      description: asString(evt.description),
      tags: ensureArray(evt.tags).map(asString).filter(Boolean),
      __file_category: asString(fileMeta.category),
      __file_entity_id: asString(fileMeta.entity_id),
      __file_path: asString(fileMeta.path)
    };
  }

  function sortEvents(list) {
    list.sort((a, b) => {
      const aStart = parseDateValue(a.start);
      const bStart = parseDateValue(b.start);

      if (aStart == null && bStart == null) {
        return a.title.localeCompare(b.title, "no");
      }
      if (aStart == null) return 1;
      if (bStart == null) return -1;
      if (aStart !== bStart) return aStart - bStart;

      return a.title.localeCompare(b.title, "no");
    });
  }

  // Shared date policy: use Oslo calendar dates for all-day events and
  // explicit instants for timed events. Editorial cancellation always wins.
  const osloDayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit" });
  const osloDay = ms => osloDayFormat.format(new Date(ms));
  const dayFormats = new Map();
  function calendarDay(ms, timeZone = "Europe/Oslo") {
    if (timeZone === "Europe/Oslo") return osloDay(ms);
    try {
      if (!dayFormats.has(timeZone)) dayFormats.set(timeZone, new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }));
      return dayFormats.get(timeZone).format(new Date(ms));
    } catch { return osloDay(ms); }
  }
  const dateOnly = value => /^\d{4}-\d{2}-\d{2}$/.test(value);
  function validDate(value) {
    if (typeof value !== "string" || !value) return false;
    const prefix = value.slice(0,10);
    const check = new Date(prefix + "T12:00:00Z");
    if (!dateOnly(prefix) || !Number.isFinite(+check) || check.toISOString().slice(0,10) !== prefix) return false;
    return dateOnly(value) || (/(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value)));
  }
  function eventWindow(evt, timeZone = "Europe/Oslo") {
    if (!evt || !validDate(evt.start)) return null;
    const end = evt.end || evt.start;
    if (!validDate(end)) return null;
    const startDay = dateOnly(evt.start) ? evt.start : calendarDay(Date.parse(evt.start), timeZone);
    const endDay = dateOnly(end) ? end : calendarDay(Date.parse(end), timeZone);
    if (endDay < startDay || (!dateOnly(evt.start) && !dateOnly(end) && Date.parse(end) < Date.parse(evt.start))) return null;
    return { start: evt.start, end };
  }
  function eventIsUpcoming(evt, nowMs = Date.now(), timeZone = "Europe/Oslo") {
    if (!evt || ["cancelled", "past"].includes(evt.status)) return false;
    const range = eventWindow(evt, timeZone);
    if (!range) return false;
    return dateOnly(range.end) ? range.end >= calendarDay(nowMs, timeZone) : Date.parse(range.end) >= nowMs;
  }

  function eventIsPast(evt, nowMs = Date.now()) {
    if (!evt || evt.status === "cancelled") return false;
    if (evt.status === "past") return true;
    const range = eventWindow(evt);
    if (!range) return false;
    return dateOnly(range.end) ? range.end < osloDay(nowMs) : Date.parse(range.end) < nowMs;
  }

  function eventIsOngoing(evt, nowMs = Date.now()) {
    if (!eventIsUpcoming(evt, nowMs)) return false;
    return dateOnly(evt.start) ? evt.start <= osloDay(nowMs) : Date.parse(evt.start) <= nowMs;
  }

  async function fetchJson(path) {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Kunne ikke laste ${path}: ${res.status}`);
    }
    return res.json();
  }

  window.HGEvents = {
    ready: false,
    manifest: null,
    all: [],
    byId: {},
    byPlace: {},
    byStatus: {},
    byTag: {},

    async init() {
      if (this.ready) return this;

      const loaded = [];
      const aggregate = await fetchJson("data/runtime/events-all.json").catch(() => null);
      if (Array.isArray(aggregate)) {
        this.manifest = { files: [{ path: "data/runtime/events-all.json" }] };
        for (const evt of aggregate) if (isValidEvent(evt)) loaded.push(normalizeEvent(evt));
      } else {
        const manifest = await fetchJson(EVENTS_MANIFEST_PATH);
        const files = ensureArray(manifest?.files);
        this.manifest = manifest;
        for (const file of files) {
          const path = asString(file?.path);
          if (!path) continue;
          try {
            const data = await fetchJson(path);
            for (const evt of ensureArray(data)) {
              if (isValidEvent(evt)) loaded.push(normalizeEvent(evt, file));
            }
          } catch (err) {
            console.warn("[HGEvents] load failed:", path, err);
          }
        }
      }

      this.all = loaded;
      this.byId = {};
      this.byPlace = {};
      this.byStatus = {};
      this.byTag = {};

      for (const evt of this.all) {
        this.byId[evt.id] = evt;
        addToIndex(this.byPlace, evt.place_id, evt);
        addToIndex(this.byStatus, evt.status, evt);

        for (const tag of evt.tags) {
          addToIndex(this.byTag, tag, evt);
        }
      }

      sortEvents(this.all);
      Object.values(this.byPlace).forEach(sortEvents);
      Object.values(this.byStatus).forEach(sortEvents);
      Object.values(this.byTag).forEach(sortEvents);

      this.ready = true;
      return this;
    },

    async refresh() {
      this.ready = false;
      this.manifest = null;
      this.all = [];
      this.byId = {};
      this.byPlace = {};
      this.byStatus = {};
      this.byTag = {};
      return this.init();
    },

    getAll() {
      return this.all || [];
    },

    getById(id) {
      return this.byId[normalizeId(id)] || null;
    },

    getByPlace(placeId) {
      return this.byPlace[normalizeId(placeId)] || [];
    },

    getByStatus(status) {
      return this.byStatus[asString(status)] || [];
    },

    getByTag(tag) {
      return this.byTag[asString(tag)] || [];
    },

    isCurrent(event, nowMs = Date.now(), timeZone = "Europe/Oslo") {
      return eventIsUpcoming(event, nowMs, timeZone);
    },

    getCurrent(nowMs = Date.now()) {
      return this.getAll().filter(event => eventIsUpcoming(event, nowMs));
    },

    getUpcomingByPlace(placeId) {
      const nowMs = Date.now();
      return this.getByPlace(placeId).filter(evt => eventIsUpcoming(evt, nowMs));
    },

    getPastByPlace(placeId) {
      const nowMs = Date.now();
      return this.getByPlace(placeId).filter(evt => eventIsPast(evt, nowMs));
    },

    getOngoingByPlace(placeId) {
      const nowMs = Date.now();
      return this.getByPlace(placeId).filter(evt => eventIsOngoing(evt, nowMs));
    }
  };
})();
