(function () {
  const HG_FALLBACK_LANG = "nb";
  const HG_STORAGE_KEY = "hg_lang";

  const HG_SUPPORTED_LANGS = [
    "ar", "bn", "de", "en", "es", "fr", "hi", "id", "it", "ja", "ko", "nb", "pt", "ru", "sw", "tr", "ur", "zh-Hans"
  ];

  const HG_LANGUAGE_LABELS = {
    ar: "العربية",
    bn: "বাংলা",
    de: "Deutsch",
    en: "English",
    es: "Español",
    fr: "Français",
    hi: "हिन्दी",
    id: "Bahasa Indonesia",
    it: "Italiano",
    ja: "日本語",
    ko: "한국어",
    nb: "Norsk",
    pt: "Português",
    ru: "Русский",
    sw: "Kiswahili",
    tr: "Türkçe",
    ur: "اردو",
    "zh-Hans": "中文"
  };

  const HG_STATIC_ATTRS = ["aria-label", "title", "placeholder", "alt"];

  let currentLang = HG_FALLBACK_LANG;
  let currentDict = {};
  let fallbackDict = {};
  let currentPlaceDict = {};
  let currentQuizDict = null;
  let currentReadingDict = null;
  let currentLanguageDict = null;
  let currentStoryDict = null;
  let currentChronologyDict = null;
  let currentLeksikonDict = null;
  let currentPersonDict = null;
  let currentNatureDict = null;
  let currentPlaceDetailsDict = null;
  let currentPlaceMediaDict = null;
  let placeMediaModule = null;
  const placeMediaModuleUrl = "./i18n/place-media-labels.mjs?v=20270101-criciuma-diagrams-pt1";
  // Keep the helper available for restoring an already localized display
  // copy on NB/other locale switches, but never fetch its PT pack for them.
  let placeDetailsHelper = null;
  const placeDetailsModuleUrl = "./i18n/place-details.mjs?v=20261225-criciuma-details-pt2";
  let i18nObserver = null;
  let i18nApplying = false;
  let i18nApplyQueued = false;

  function isRtl(lang) {
    return lang === "ar" || lang === "ur";
  }

  function normalizeLang(raw) {
    const value = String(raw || "").trim();
    if (!value) return HG_FALLBACK_LANG;
    const lower = value.toLowerCase();

    if (lower === "no" || lower === "nb" || lower === "nn") return "nb";
    if (lower === "zh" || lower.startsWith("zh-")) return "zh-Hans";

    const direct = HG_SUPPORTED_LANGS.find((l) => l.toLowerCase() === lower);
    if (direct) return direct;

    const prefixes = ["en", "fr", "pt", "es", "de", "ar", "sw", "hi", "ur", "ru", "bn", "id", "ja", "ko", "tr", "it"];
    const prefix = prefixes.find((p) => lower === p || lower.startsWith(p + "-"));
    return prefix || HG_FALLBACK_LANG;
  }

  function normalizeUiText(value) {
    return String(value || "").trim();
  }

  function setAttributeIfChanged(el, name, value) {
    const next = String(value);
    if (el.getAttribute(name) !== next) el.setAttribute(name, next);
  }

  function removeAttributeIfPresent(el, name) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
  }

  async function loadJson(lang) {
    const url = `data/i18n/ui/${encodeURIComponent(lang)}.json`;
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error(`Failed loading ${lang}: ${res.status}`);
    return res.json();
  }

  async function loadContentJson(type, lang) {
    const url = `data/i18n/content/${encodeURIComponent(type)}/${encodeURIComponent(lang)}.json`;
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error(`Failed loading ${type}/${lang}: ${res.status}`);
    return res.json();
  }

  async function loadPlaceTranslations(lang) {
    const normalized = normalizeLang(lang);
    if (normalized === HG_FALLBACK_LANG) return {};

    try {
      const data = await loadContentJson("places", normalized);
      return data && typeof data === "object" ? data : {};
    } catch (err) {
      console.warn(`[HG_I18N] Missing place content file for '${normalized}', using original place data.`, err);
      return {};
    }
  }


  // Optional, source-bound place presentation fields. The shared helper
  // checks complete roots and only changes explicitly allowed display paths.
  async function loadPlaceDetailsTranslations(lang) {
    if (lang !== "pt") return null;
    try {
      const [helper, data] = await Promise.all([
        import(placeDetailsModuleUrl),
        loadContentJson("place-details", lang)
      ]);
      if (typeof helper.localizePlaceDetails !== "function" ||
          data?.version !== 1 || data.language !== lang || data.locale !== "pt-BR" ||
          !data.entries || typeof data.entries !== "object") return null;
      placeDetailsHelper = helper.localizePlaceDetails;
      return data;
    } catch { return null; }
  }

  // Media labels are separate, optional renderer strings. Never replace image
  // metadata, source links or licenses in the localized Place data model.
  async function loadPlaceMediaTranslations(lang) {
    if (lang !== "pt") return null;
    try {
      const [helper, data] = await Promise.all([
        import(placeMediaModuleUrl),
        loadContentJson("place-media", lang)
      ]);
      if (typeof helper.mediaAsset !== "function" || typeof helper.mediaLabel !== "function" || typeof helper.hasMediaLabels !== "function" ||
          data?.version !== 1 || data.language !== lang || data.scope !== "criciuma_place_media_labels" ||
          !data.entries || typeof data.entries !== "object") return null;
      placeMediaModule = helper;
      return data;
    } catch { return null; }
  }

  function localizeMediaLabel(place, asset, field) {
    if (asset !== "image" && asset !== "frontImage") return undefined;
    return placeMediaModule?.mediaLabel(place, asset, field, currentLang, currentPlaceMediaDict)
      ?? place?.[asset + "Meta"]?.[field];
  }

  function localizeMediaAsset(place, asset) {
    return placeMediaModule?.mediaAsset?.(place, asset, currentLang, currentPlaceMediaDict) ?? place?.[asset];
  }

  function hasMediaLabels(place) {
    return placeMediaModule?.hasMediaLabels(place, currentLang, currentPlaceMediaDict) === true;
  }

  // Quiz translations are display-only and bound to the reviewed Norwegian source.
  async function loadQuizTranslations(lang) {
    if (lang === HG_FALLBACK_LANG) return null;
    try {
      const data = await loadContentJson("quizzes", lang);
      return data?.version === 1 && data.language === lang && data.targets ? data : null;
    } catch {
      return null;
    }
  }

  // The Portuguese reading trail is an optional display-only sidecar.
  // Source identity, type, text and source URL must match the canonical row.
  async function loadReadingTranslations(lang) {
    if (lang !== "pt") return null;
    try {
      const data = await loadContentJson("readings", lang);
      return data?.version === 1 && data.language === lang && data.entries && typeof data.entries === "object" ? data : null;
    } catch {
      return null;
    }
  }

  function localizeReading(item) {
    if (!item || currentReadingDict?.language !== currentLang) return item;
    const id = item.id;
    if (typeof id !== "string" || !Object.prototype.hasOwnProperty.call(currentReadingDict.entries, id)) return item;
    const entry = currentReadingDict.entries[id];
    const source = [id, item.title, item.type, item.relevance, item.url];
    if (!Array.isArray(entry?.source) || entry.source.length !== source.length ||
        source.some((value, i) => typeof value !== "string" || value !== entry.source[i]) ||
        !["title", "type", "relevance"].every(key => typeof entry[key] === "string" && entry[key].trim())) return item;
    return { ...item, title: entry.title, type: entry.type, relevance: entry.relevance };
  }

  // Place-language translations are presentation views, bound to the reviewed source.
  async function loadLanguageTranslations(lang) {
    if (lang !== "pt") return null;
    try {
      const data = await loadContentJson("language", lang);
      return data?.version === 1 && data.language === lang && data.entries && data.places ? data : null;
    } catch { return null; }
  }

  function localizeLanguageTitle(article, sourceFile) {
    if (!article || currentLanguageDict?.language !== currentLang) return article?.title;
    const placeId = article.place_id;
    if (typeof placeId !== "string" || !Object.prototype.hasOwnProperty.call(currentLanguageDict.places, placeId)) return article.title;
    const row = currentLanguageDict.places[placeId];
    return row?.sourceTitle === article.title && row?.sourceFile === sourceFile && typeof row.title === "string" && row.title.trim() ? row.title : article.title;
  }

  function localizeLanguageEntry(entry) {
    if (!entry || currentLanguageDict?.language !== currentLang || typeof entry.id !== "string" || !Object.prototype.hasOwnProperty.call(currentLanguageDict.entries, entry.id)) return entry;
    const row = currentLanguageDict.entries[entry.id], source = row?.source, translated = row?.translation;
    if (!source || !translated || !["id", "term", "type", "meaning", "context"].every(key => source[key] === entry[key])) return entry;
    const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (!equal(source.tags ?? null, entry.tags ?? null) || !Array.isArray(source.sources) || !Array.isArray(entry.sources) || source.sources.length !== entry.sources.length || !source.sources.every((s,i) => s.url === entry.sources[i]?.url && s.label === entry.sources[i]?.label)) return entry;
    if (!["meaning", "context"].every(key => typeof translated[key] === "string" && translated[key].trim()) || !Array.isArray(translated.tags) || translated.tags.length !== (entry.tags?.length || 0) || translated.tags.some(t => typeof t !== "string" || !t.trim()) || !Array.isArray(translated.sources) || translated.sources.length !== entry.sources.length || !translated.sources.every((s,i) => s.url === entry.sources[i].url && typeof s.label === "string" && s.label.trim())) return entry;
    const view = { ...entry, meaning: translated.meaning, context: translated.context, sources: entry.sources.map((s,i) => ({ ...s, label: translated.sources[i].label })) };
    if (Array.isArray(entry.tags)) view.tags = translated.tags.slice();
    return view;
  }

  async function loadStoryTranslations(lang) {
    if (lang !== "pt") return null;
    try {
      const data = await loadContentJson("stories", lang);
      return data?.version === 1 && data.language === lang && data.entries && typeof data.entries === "object" ? data : null;
    } catch { return null; }
  }

  function stableStoryValue(value) {
    if (Array.isArray(value)) return value.map(stableStoryValue);
    if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableStoryValue(value[key])]));
    return value ?? null;
  }

  function sameStoryValue(a, b) {
    return JSON.stringify(stableStoryValue(a)) === JSON.stringify(stableStoryValue(b));
  }

  // Optional article-only translation: the full runtime source row must match.
  // The approved text paths are the only mutable fields in the display copy.
  async function loadLeksikonTranslations(lang) {
    if (lang !== "pt") return null;
    try {
      const data = await loadContentJson("leksikon", lang);
      return data?.version === 1 && data.language === lang && data.locale === "pt-BR" &&
        data.entries && typeof data.entries === "object" ? data : null;
    } catch { return null; }
  }

  const leksikonTextPaths = new Set([
    "title", "popupDesc", "wikiText", "wikiText.#", "summary", "summary.one_liner",
    "summary.themes.#", "summary.tone.#", "facts.#.label", "facts.#.desc",
    "facts.#.sources.#", "sources.#.title", "built_environment.materials.#",
    "built_environment.style.#", "built_environment.original_function",
    "built_environment.current_function", "built_environment.changes.#",
    "stories.#.title", "stories.#.one_liner", "stories.#.sources.#",
    "interpretation.what_to_notice.#", "interpretation.why_it_matters.#",
    "interpretation.counterpoints.#"
  ]);

  function localizeLeksikon(article, placeId) {
    if (!article || currentLeksikonDict?.language !== currentLang || typeof placeId !== "string" ||
        !placeId.startsWith("criciuma_") || article.place_id !== placeId ||
        !Object.prototype.hasOwnProperty.call(currentLeksikonDict.entries, placeId)) return article;
    const entry = currentLeksikonDict.entries[placeId];
    if (!entry?.source || !sameStoryValue(article, entry.source) ||
        !Array.isArray(entry.edits) || !entry.edits.length || entry.editCount !== entry.edits.length) return article;
    const seen = new Set();
    const numbers = text => (text.match(/[0-9]+(?:[.,][0-9]+)?/g) || []).sort();
    const view = clonePlaceI18nValue(article);
    for (const edit of entry.edits) {
      const path = edit?.path;
      if (!Array.isArray(path) || !path.length ||
          !path.every(k => typeof k === "string" ? /^[A-Za-z_]+$/.test(k) : Number.isSafeInteger(k) && k >= 0) ||
          !leksikonTextPaths.has(path.map(k => typeof k === "number" ? "#" : k).join(".")) ||
          typeof edit.text !== "string" || !edit.text.trim()) return article;
      const key = JSON.stringify(path);
      if (seen.has(key)) return article;
      seen.add(key);
      let source = article, output = view;
      for (const segment of path.slice(0, -1)) {
        if (!source || typeof source !== "object" || !Object.prototype.hasOwnProperty.call(source, segment)) return article;
        source = source[segment];
        output = output[segment];
      }
      const last = path[path.length - 1];
      if (!source || typeof source !== "object" || !Object.prototype.hasOwnProperty.call(source, last) ||
          typeof source[last] !== "string" || !sameStoryValue(numbers(source[last]), numbers(edit.text))) return article;
      output[last] = edit.text;
    }
    return view;
  }

  // Display-only chronology: each translation belongs to the exact place and
  // complete canonical row. IDs, dates, confidence and source URLs remain canonical.
  async function loadChronologyTranslations(lang) {
    if (lang !== "pt") return null;
    try {
      const data = await loadContentJson("chronology", lang);
      return data?.version === 1 && data.language === lang && data.entries && typeof data.entries === "object" ? data : null;
    } catch { return null; }
  }

  function localizeChronology(row, placeId) {
    if (!row || currentChronologyDict?.language !== currentLang ||
        typeof row.id !== "string" || typeof placeId !== "string" ||
        !Object.prototype.hasOwnProperty.call(currentChronologyDict.entries, row.id)) return row;
    const entry = currentChronologyDict.entries[row.id], tr = entry?.translation;
    if (entry?.placeId !== placeId || !entry.source || !tr ||
        !sameStoryValue(row, entry.source) ||
        !sameStoryValue(Object.keys(row).sort(), Object.keys(tr).sort())) return row;
    const strings = ["title", "desc", "summary", "period"];
    const isText = value => typeof value === "string" && !!value.trim();
    const textFields = new Set([...strings, "limitations", "sources"]);
    if (Object.keys(row).some(key => !textFields.has(key) && !sameStoryValue(row[key], tr[key])) ||
        strings.some(key => Object.prototype.hasOwnProperty.call(row, key) && !isText(tr[key]))) return row;
    if (Object.prototype.hasOwnProperty.call(row, "period") &&
        !sameStoryValue(String(row.period).match(/\d+/g) || [], String(tr.period).match(/\d+/g) || [])) return row;
    if (Object.prototype.hasOwnProperty.call(row, "limitations") &&
        (!Array.isArray(row.limitations) || !Array.isArray(tr.limitations) ||
         tr.limitations.length !== row.limitations.length || !tr.limitations.every(isText))) return row;
    if (!Array.isArray(row.sources) || !Array.isArray(tr.sources) || tr.sources.length !== row.sources.length ||
        !tr.sources.every((item, i) => typeof row.sources[i] === "string" ? item === row.sources[i] :
          item && isText(item.title) && sameStoryValue({...item, title: row.sources[i]?.title}, row.sources[i]))) return row;
    const view = {...row, sources: row.sources.map((item, i) => typeof item === "string" ? item : ({...item, title: tr.sources[i].title}))};
    for (const key of strings) if (Object.prototype.hasOwnProperty.call(row, key)) view[key] = tr[key];
    if (Object.prototype.hasOwnProperty.call(row, "limitations")) view.limitations = tr.limitations.slice();
    return view;
  }

  // Nature translations are display-only and bound to the complete reviewed
  // species row, including its historical evidence, image license and source URLs.
  // Only bridge-generated aliases are accepted, and only when they match the source.
  async function loadNatureTranslations(lang) {
    if (lang !== "pt") return null;
    try {
      const data = await loadContentJson("nature", lang);
      return data?.version === 1 && data.language === lang && data.entries && typeof data.entries === "object" ? data : null;
    } catch { return null; }
  }

  function localizeNature(row) {
    if (!row || currentNatureDict?.language !== currentLang || typeof row.id !== "string" ||
        !Object.prototype.hasOwnProperty.call(currentNatureDict.entries, row.id)) return row;
    const entry = currentNatureDict.entries[row.id], source = entry?.source, tr = entry?.translation;
    if (!source || !tr || !["flora", "fauna"].includes(entry.kind)) return row;
    const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
    const textKey = own(source, "desc") ? "desc" : "description";
    if (!own(source, textKey) || !own(source, "imageAlt") || !own(source, "imageMeta") ||
        !own(source, "source_urls") || !own(source, "taxonomy") ||
        !sameStoryValue(Object.keys(tr).sort(), [textKey, "imageAlt"].sort()) ||
        Object.keys(source).some(k => !own(row, k) || !sameStoryValue(row[k], source[k]))) return row;
    const aliases = { _kind: entry.kind, name: source.title, desc: source[textKey] };
    if (Object.keys(row).some(k => !own(source, k) && (!own(aliases, k) || !sameStoryValue(row[k], aliases[k])))) return row;
    for (const k of [textKey, "imageAlt"]) {
      if (typeof tr[k] !== "string" || !tr[k].trim() ||
          !sameStoryValue(String(source[k]).match(/\d+/g) || [], tr[k].match(/\d+/g) || [])) return row;
    }
    return {...row, ...tr, ...(own(row, "desc") ? { desc: tr[textKey] } : {})};
  }

  // Display-only person profiles. Keep canonical identity, source URLs, portrait
  // provenance and all non-translated fields on the original person record.
  async function loadPersonTranslations(lang) {
    if (lang !== "pt") return null;
    try {
      const data = await loadContentJson("people", lang);
      return data?.version === 1 && data.language === lang && data.entries && typeof data.entries === "object" ? data : null;
    } catch { return null; }
  }

  function localizePerson(person) {
    if (!person || currentPersonDict?.language !== currentLang || typeof person.id !== "string" ||
        !Object.prototype.hasOwnProperty.call(currentPersonDict.entries, person.id)) return person;
    const entry = currentPersonDict.entries[person.id], source = entry?.source, tr = entry?.translation;
    if (!source || !tr) return person;
    const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
    const textFields = ["desc", "popupDesc", "kindLabel", "education", "works"];
    const fixedFields = ["id", "name", "category", "cityId", "placeId", "places", "source_urls", "tags", "year"];
    const allFields = [...fixedFields, ...textFields];
    if (!fixedFields.filter(k => k !== "year").every(k => own(source, k)) ||
        !allFields.every(k => own(person, k) === own(source, k) && sameStoryValue(person[k], source[k])) ||
        Object.keys(source).some(k => !allFields.includes(k)) ||
        !sameStoryValue(Object.keys(tr).sort(), textFields.filter(k => own(source, k)).sort())) return person;
    const isText = value => typeof value === "string" && !!value.trim();
    const view = {...person};
    for (const key of ["desc", "popupDesc", "kindLabel"]) {
      if (!own(source, key)) continue;
      if (!isText(tr[key])) return person;
      view[key] = tr[key];
    }
    if (own(source, "education")) {
      if (!Array.isArray(person.education) || !Array.isArray(tr.education) ||
          tr.education.length !== person.education.length || !tr.education.every(isText)) return person;
      view.education = tr.education.slice();
    }
    if (own(source, "works")) {
      const workText = ["title", "role", "summary"];
      if (!Array.isArray(person.works) || !Array.isArray(tr.works) || tr.works.length !== person.works.length ||
          !tr.works.every((work, i) => work && sameStoryValue(Object.keys(work).sort(), Object.keys(person.works[i]).sort()) &&
            Object.keys(work).every(k => workText.includes(k) ? isText(work[k]) : sameStoryValue(work[k], person.works[i][k])))) return person;
      view.works = person.works.map((work, i) => {
        const result = {...work};
        for (const k of workText) if (own(work, k)) result[k] = tr.works[i][k];
        return result;
      });
    }
    return view;
  }

  // Relation localization is a view, never a change to canonical edges.
  function personRelationDisplay(row) {
    if (!row || currentPersonDict?.language !== currentLang || typeof row.id !== "string" ||
        !Object.prototype.hasOwnProperty.call(currentPersonDict.relations || {}, row.id)) return null;
    const entry = currentPersonDict.relations[row.id], t = entry?.translation;
    if (!entry?.source || !sameStoryValue(row, entry.source) || !t ||
        !sameStoryValue(Object.keys(t).sort(), ["typeLabel", "why"]) ||
        ![t.why, t.typeLabel].every(v => typeof v === "string" && v.trim())) return null;
    return {why: t.why, typeLabel: t.typeLabel};
  }

  function localizeStory(story) {
    if (!story || currentStoryDict?.language !== currentLang) return story;
    const id = story.id;
    if (typeof id !== "string" || !Object.prototype.hasOwnProperty.call(currentStoryDict.entries, id)) return story;
    const entry = currentStoryDict.entries[id], source = entry?.source, tr = entry?.translation;
    const fields = ["id", "title", "summary", "story", "arc", "episode", "sources", "tags"];
    if (!source || !tr || !fields.every(key => Object.prototype.hasOwnProperty.call(source, key) && sameStoryValue(story[key], source[key]))) return story;
    const isText = value => typeof value === "string" && !!value.trim();
    if (!["title", "summary", "story"].every(k => isText(tr[k])) ||
        !tr.arc || !["start", "middle", "end"].every(k => isText(tr.arc[k])) ||
        (source.episode == null ? tr.episode !== null : !tr.episode || !["action", "consequence", "date"].every(k => isText(tr.episode[k])) || !Array.isArray(tr.episode.actors) || tr.episode.actors.length !== source.episode.actors.length || !tr.episode.actors.every(isText)) ||
        !Array.isArray(story.tags) || !Array.isArray(tr.tags) || tr.tags.length !== story.tags.length || !tr.tags.every(isText) ||
        !Array.isArray(story.sources) || !Array.isArray(tr.sources) || tr.sources.length !== story.sources.length ||
        !tr.sources.every((s, i) => s?.url === story.sources[i]?.url && isText(s.title))) return story;
    return { ...story, title: tr.title, summary: tr.summary, story: tr.story,
      arc: { ...story.arc, start: tr.arc.start, middle: tr.arc.middle, end: tr.arc.end },
      episode: tr.episode == null ? story.episode : { ...story.episode, action: tr.episode.action, consequence: tr.episode.consequence, date: tr.episode.date, actors: [...tr.episode.actors] },
      tags: [...tr.tags], sources: story.sources.map((s, i) => ({ ...s, title: tr.sources[i].title })) };
  }

  function fingerprint(q){return JSON.stringify([q.id,q.quiz_id,q.question,q.options,q.answer,q.answerIndex,q.knowledge??null,q.explanation??null,q.claim_id,q.canonical_claim,q.primary_knowledge_unit_id,q.knowledge_unit_ids]);}

  // Generated cards may carry different, independently reviewed knowledge-unit links.
  // A card-specific checksum is only accepted for that card and source question,
  // with every other field still identical to the canonical quiz entry.
  function matchesReviewedQuizCardSource(entry,q,reviewedCardSource){
   if(typeof reviewedCardSource!=="string"||reviewedCardSource!==fingerprint(q))return false;
   try {
    const canonical=JSON.parse(entry.source), reviewed=JSON.parse(reviewedCardSource);
    return Array.isArray(canonical)&&canonical.length===12&&Array.isArray(reviewed)&&reviewed.length===12&&JSON.stringify(canonical.slice(0,10))===JSON.stringify(reviewed.slice(0,10));
   } catch {return false;}
  }

  function findQuizEntry(q,pack,reviewedCardSource){
   const entry=pack?.entries?.[q.quiz_id];
   if(!entry||(entry.source!==fingerprint(q)&&!matchesReviewedQuizCardSource(entry,q,reviewedCardSource))||typeof entry.question!=="string"||!entry.question.trim()||typeof entry.knowledge!=="string"||!Array.isArray(q.options)||!Array.isArray(entry.options)||entry.options.length!==q.options.length||entry.options.some(x=>typeof x!=="string"||!x.trim())||new Set(entry.options).size!==entry.options.length||new Set(q.options).size!==q.options.length)return null;
   return entry;
  }

  function quizQuestionView(q,pack,presentation,reviewedCardSource){
   const original={question:q.question??q.text??"",options:presentation.options,answerIndex:presentation.answerIndex,knowledge:q.knowledge??q.explanation??""};
   const entry=findQuizEntry(q,pack,reviewedCardSource);
   if(!entry)return original;
   const order=presentation.options.map(opt=>q.options.indexOf(opt));
   if(order.length!==q.options.length||order.some(i=>i<0)||new Set(order).size!==order.length||order[presentation.answerIndex]!==q.answerIndex)return original;
   return {question:entry.question,options:order.map(i=>entry.options[i]),answerIndex:presentation.answerIndex,knowledge:entry.knowledge};
  }

  function quizCardView(card,pack){
   const title=pack?.cards?.[card?.card_id];
   if(!card||!pack||card.targetId!==pack.targetId||!title||title.sourceTitle!==card.title||title.sourceSubtitle!==card.subtitle||!Array.isArray(card.questions)||!card.questions.length)return card;
   const questions=[];
   for(const q of card.questions){
    // Older generated cards retain the canonical identities in sourceQuestionId/
    // sourceQuizId rather than duplicating id/quiz_id. Reconstruct only for
    // validation; all source text, answers, and knowledge links must still
    // match the exact existing quiz entry fingerprint.
    const source=q.id==null&&q.quiz_id==null&&typeof q.sourceQuestionId==="string"&&q.sourceQuestionId&&typeof q.sourceQuizId==="string"&&q.sourceQuizId
      ? {...q,id:q.sourceQuestionId,quiz_id:q.sourceQuizId}:q;
    const reviewed = title.cardSources && Object.prototype.hasOwnProperty.call(title.cardSources,q.sourceQuizId) ? title.cardSources[q.sourceQuizId] : undefined;
    if(q.sourceQuestionId!==source.id||q.sourceQuizId!==source.quiz_id||!findQuizEntry(source,pack,reviewed))return card;
    const view=quizQuestionView(source,pack,{options:q.options,answerIndex:q.answerIndex},reviewed);
    questions.push({...q,question:view.question,options:view.options,answer:view.options[view.answerIndex],knowledge:view.knowledge});
   }
   return {...card,title:title.title,subtitle:title.subtitle,questions,answerKey:questions.map(q=>({number:q.number,answer:q.answer}))};
  }

  function quizPack(targetId) {
    if (currentQuizDict?.language !== currentLang) return null;
    const id = String(targetId || "");
    return Object.prototype.hasOwnProperty.call(currentQuizDict.targets, id)
      ? currentQuizDict.targets[id] : null;
  }

  function localizeQuizQuestion(question, presentation, targetId) {
    return quizQuestionView(question, quizPack(targetId || question.targetId), presentation);
  }

  function localizeQuizCard(card) {
    return quizCardView(card, quizPack(card?.targetId));
  }

  function localizeQuizSetTitle(targetId, block, fallback) {
    const pack = quizPack(targetId);
    const entry = pack?.sets?.[block?.set_id];
    if (!entry || entry.source !== fallback || !Array.isArray(block?.questions) ||
        !block.questions.length || !block.questions.every(q => findQuizEntry(q, pack))) return fallback;
    return entry.title;
  }

  async function load(lang) {
    const normalized = normalizeLang(lang);

    try {
      fallbackDict = await loadJson(HG_FALLBACK_LANG);
    } catch (err) {
      fallbackDict = {};
      console.warn("[HG_I18N] Could not load fallback language file (nb).", err);
    }

    currentPlaceDict = await loadPlaceTranslations(normalized);
    currentQuizDict = await loadQuizTranslations(normalized);
    currentReadingDict = await loadReadingTranslations(normalized);
    currentLanguageDict = await loadLanguageTranslations(normalized);
    currentStoryDict = await loadStoryTranslations(normalized);
    currentChronologyDict = await loadChronologyTranslations(normalized);
    currentLeksikonDict = await loadLeksikonTranslations(normalized);
    currentPersonDict = await loadPersonTranslations(normalized);
    currentNatureDict = await loadNatureTranslations(normalized);
    currentPlaceDetailsDict = await loadPlaceDetailsTranslations(normalized);
    currentPlaceMediaDict = await loadPlaceMediaTranslations(normalized);

    if (normalized === HG_FALLBACK_LANG) {
      currentDict = fallbackDict;
      return { lang: normalized, dict: currentDict };
    }

    try {
      currentDict = await loadJson(normalized);
      return { lang: normalized, dict: currentDict };
    } catch (err) {
      console.warn(`[HG_I18N] Missing language file for '${normalized}', falling back to nb.`, err);
      currentDict = fallbackDict;
      return { lang: HG_FALLBACK_LANG, dict: currentDict };
    }
  }

  function t(key, fallback) {
    if (!key) return "";
    if (Object.prototype.hasOwnProperty.call(currentDict, key)) return currentDict[key];
    if (Object.prototype.hasOwnProperty.call(fallbackDict, key)) return fallbackDict[key];
    return fallback ?? key;
  }

  function buildFallbackTextLookup() {
    const lookup = new Map();

    Object.entries(fallbackDict || {}).forEach(([key, value]) => {
      if (typeof value !== "string") return;
      const text = normalizeUiText(value);
      if (!text || lookup.has(text)) return;
      lookup.set(text, key);
    });

    return lookup;
  }

  function isOwnedStaticValue(key, rawValue, storedValue) {
    if (!key) return false;
    const raw = normalizeUiText(rawValue);
    const stored = normalizeUiText(storedValue);
    const fallback = normalizeUiText(fallbackDict?.[key]);
    const current = normalizeUiText(currentDict?.[key]);

    return raw === stored || raw === fallback || raw === current;
  }

  function applyStaticTextFallbacks(target) {
    const lookup = buildFallbackTextLookup();
    if (!lookup.size || !target || !target.querySelectorAll) return;

    const nodes = target.querySelectorAll("body *:not(script):not(style)");

    nodes.forEach((el) => {
      if (!el || !el.getAttribute) return;

      HG_STATIC_ATTRS.forEach((attr) => {
        const storedAttrName = `data-hg-i18n-${attr}`;
        const storedValueName = `${storedAttrName}-value`;
        const storedKey = el.getAttribute(storedAttrName);
        const storedValue = el.getAttribute(storedValueName);
        const rawValue = el.getAttribute(attr);
        const attrText = normalizeUiText(rawValue);
        const ownedKey = storedKey && isOwnedStaticValue(storedKey, attrText, storedValue) ? storedKey : "";
        const key = ownedKey || lookup.get(attrText);

        if (!key) {
          if (storedKey && attrText && storedValue && attrText !== storedValue) {
            removeAttributeIfPresent(el, storedAttrName);
            removeAttributeIfPresent(el, storedValueName);
          }
          return;
        }

        const translated = t(key, attrText);
        if (!translated) return;

        setAttributeIfChanged(el, storedAttrName, key);
        setAttributeIfChanged(el, storedValueName, translated);
        setAttributeIfChanged(el, attr, translated);
      });

      if (el.children && el.children.length > 0) return;
      if (el.hasAttribute("data-i18n")) return;

      const storedKey = el.getAttribute("data-hg-i18n-text");
      const storedValue = el.getAttribute("data-hg-i18n-text-value");
      const rawText = normalizeUiText(el.textContent);
      const ownedKey = storedKey && isOwnedStaticValue(storedKey, rawText, storedValue) ? storedKey : "";
      const key = ownedKey || lookup.get(rawText);

      if (!key) {
        if (storedKey && rawText && storedValue && rawText !== storedValue) {
          removeAttributeIfPresent(el, "data-hg-i18n-text");
          removeAttributeIfPresent(el, "data-hg-i18n-text-value");
        }
        return;
      }

      const translated = t(key, rawText);
      if (!translated) return;

      setAttributeIfChanged(el, "data-hg-i18n-text", key);
      setAttributeIfChanged(el, "data-hg-i18n-text-value", translated);
      if (el.textContent !== translated) el.textContent = translated;
    });
  }

  function queueApply(root) {
    if (i18nApplying || i18nApplyQueued) return;
    i18nApplyQueued = true;

    const run = () => {
      i18nApplyQueued = false;
      apply(root || document);
    };

    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(run);
    } else {
      window.setTimeout(run, 0);
    }
  }

  function startDynamicTranslationObserver() {
    if (i18nObserver || typeof window.MutationObserver !== "function") return;

    const root = document.body || document.documentElement;
    if (!root) return;

    i18nObserver = new MutationObserver((mutations) => {
      if (i18nApplying) return;

      const shouldApply = mutations.some((mutation) => {
        if (mutation.type === "childList") {
          return Array.from(mutation.addedNodes || []).some((node) => node && node.nodeType === 1);
        }

        if (mutation.type === "characterData") {
          return normalizeUiText(mutation.target?.textContent);
        }

        if (mutation.type === "attributes") {
          const attr = mutation.attributeName || "";
          return attr === "data-i18n" || HG_STATIC_ATTRS.includes(attr);
        }

        return false;
      });

      if (shouldApply) queueApply(document);
    });

    i18nObserver.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["data-i18n", ...HG_STATIC_ATTRS]
    });
  }

  const HG_PLACE_TRANSLATABLE_FIELDS = new Set([
    "title",
    "name",
    "label",
    "description",
    "desc",
    "popupDesc",
    "popupdesc",
    "summary",
    "shortDescription",
    "shortDesc",
    "subtitle",
    "intro",
    "body",
    "facts",
    "why",
    "tasks_profile",
    "for_na",
    "leksikon",
    "stories",
    "works",
    "badges"
  ]);

  const HG_PLACE_TRANSLATION_META_FIELDS = new Set(["_sourceHash", "_status"]);

  function clonePlaceI18nValue(value) {
    if (Array.isArray(value)) return value.map(clonePlaceI18nValue);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([key, nestedValue]) => [key, clonePlaceI18nValue(nestedValue)])
      );
    }
    return value;
  }

  function getPlaceTranslationKeys(tr) {
    if (!tr || typeof tr !== "object") return [];
    return Object.keys(tr).filter((key) =>
      HG_PLACE_TRANSLATABLE_FIELDS.has(key) && !HG_PLACE_TRANSLATION_META_FIELDS.has(key)
    );
  }

  function getOriginalPlaceText(place, tr) {
    const existing = place && place.__hgI18nOriginal;
    if (existing && typeof existing === "object") return existing;

    const original = {};
    getPlaceTranslationKeys(tr).forEach((key) => {
      original[key] = clonePlaceI18nValue(place?.[key]);
    });
    return original;
  }

  function applyOriginalPlaceText(out, original) {
    if (!out || !original || typeof original !== "object") return out;

    Object.entries(original).forEach(([key, value]) => {
      if (!HG_PLACE_TRANSLATABLE_FIELDS.has(key)) return;
      if (value === undefined) delete out[key];
      else out[key] = clonePlaceI18nValue(value);
    });

    return out;
  }

  function attachOriginalPlaceText(out, original) {
    if (!out || !original || typeof original !== "object") return out;

    try {
      Object.defineProperty(out, "__hgI18nOriginal", {
        value: original,
        enumerable: false,
        configurable: true,
        writable: true
      });
    } catch {
      out.__hgI18nOriginal = original;
    }

    return out;
  }

  function localizePlace(place) {
    if (!place || typeof place !== "object") return place;
    const id = String(place.id || "").trim();
    if (!id) return place;

    const tr = currentPlaceDict && currentPlaceDict[id];
    const original = getOriginalPlaceText(place, tr);
    // Detail localization may carry its own non-enumerable provenance.
    // Do not spread that fresh view again and lose the canonical roots.
    const detailView = placeDetailsHelper
      ? placeDetailsHelper(place, currentLang, currentPlaceDetailsDict)
      : place;
    const out = attachOriginalPlaceText(detailView === place ? { ...place } : detailView, original);

    if (!tr || typeof tr !== "object") {
      return applyOriginalPlaceText(out, original);
    }

    applyOriginalPlaceText(out, original);
    getPlaceTranslationKeys(tr).forEach((key) => {
      const value = tr[key];
      if (typeof value === "string" && !value.trim()) return;
      if (value == null) return;
      out[key] = clonePlaceI18nValue(value);
    });

    return out;
  }

  function localizePlaces(list) {
    return Array.isArray(list) ? list.map(localizePlace) : list;
  }

  function apply(root) {
    const target = root && root.querySelectorAll ? root : document;
    i18nApplying = true;

    try {
      const nodes = target.querySelectorAll("[data-i18n]");

      nodes.forEach((el) => {
        const key = el.getAttribute("data-i18n");
        if (!key) return;

        const fallbackText = (el.textContent || "").trim();
        const translated = t(key, fallbackText);

        if (el.children && el.children.length > 0) return;

        if (translated && el.textContent !== translated) {
          el.textContent = translated;
        }
      });

      applyStaticTextFallbacks(target);
    } finally {
      i18nApplying = false;
    }
  }

  function rerenderLocalizedSurfaces() {
    try {
      if (typeof window.HGMap?.refreshMarkers === "function") window.HGMap.refreshMarkers();
    } catch (err) {
      console.warn("[HG_I18N] Could not rerender map place markers after language change.", err);
    }

    try {
      if (typeof window.renderNearbyPlaces === "function") window.renderNearbyPlaces();
    } catch (err) {
      console.warn("[HG_I18N] Could not rerender nearby places after language change.", err);
    }

    try {
      if (typeof window.renderCollection === "function") window.renderCollection();
    } catch (err) {
      console.warn("[HG_I18N] Could not rerender collection after language change.", err);
    }

    try {
      const card = document.getElementById("placeCard");
      const placeId = String(card?.dataset?.currentPlaceId || "").trim();
      const isOpen = card && placeId && card.getAttribute("aria-hidden") !== "true";
      if (!isOpen || typeof window.openPlaceCard !== "function") return;

      const place = (Array.isArray(window.PLACES) ? window.PLACES : []).find(
        p => String(p?.id || "").trim() === placeId
      );
      if (place) window.openPlaceCard(place);
    } catch (err) {
      console.warn("[HG_I18N] Could not rerender open place card after language change.", err);
    }
  }

  function patchContentRenderers() {
    let didPatch = false;

    if (window.DataHub && typeof window.DataHub.loadFullPlace === "function" && /** @type {any} */ (window.DataHub.loadFullPlace).__hgI18nWrapped !== true) {
      const originalLoadFullPlace = window.DataHub.loadFullPlace;
      const wrappedLoadFullPlace = async function (...args) {
        const fullPlace = await originalLoadFullPlace.apply(this, args);
        return localizePlace(fullPlace);
      };
      wrappedLoadFullPlace.__hgI18nWrapped = true;
      window.DataHub.loadFullPlace = wrappedLoadFullPlace;
      didPatch = true;
    }

    if (typeof window.openPlaceCard === "function" && window.openPlaceCard.__hgI18nWrapped !== true) {
      const originalOpenPlaceCard = window.openPlaceCard;
      const wrappedOpenPlaceCard = function (place, ...rest) {
        return originalOpenPlaceCard.call(this, localizePlace(place), ...rest);
      };
      wrappedOpenPlaceCard.__hgI18nWrapped = true;
      window.openPlaceCard = wrappedOpenPlaceCard;
      didPatch = true;
    }

    if (typeof window.renderNearbyPlaces === "function" && /** @type {any} */ (window.renderNearbyPlaces).__hgI18nWrapped !== true) {
      const originalRenderNearbyPlaces = window.renderNearbyPlaces;
      const wrappedRenderNearbyPlaces = function (...args) {
        const originalPlaces = window.PLACES;
        if (Array.isArray(originalPlaces)) window.PLACES = localizePlaces(originalPlaces);
        try {
          return originalRenderNearbyPlaces.apply(this, args);
        } finally {
          window.PLACES = originalPlaces;
        }
      };
      wrappedRenderNearbyPlaces.__hgI18nWrapped = true;
      window.renderNearbyPlaces = wrappedRenderNearbyPlaces;
      didPatch = true;
    }

    if (typeof window.renderCollection === "function" && /** @type {any} */ (window.renderCollection).__hgI18nWrapped !== true) {
      const originalRenderCollection = window.renderCollection;
      const wrappedRenderCollection = function (...args) {
        const originalPlaces = window.PLACES;
        if (Array.isArray(originalPlaces)) window.PLACES = localizePlaces(originalPlaces);
        try {
          return originalRenderCollection.apply(this, args);
        } finally {
          window.PLACES = originalPlaces;
        }
      };
      wrappedRenderCollection.__hgI18nWrapped = true;
      window.renderCollection = wrappedRenderCollection;
      didPatch = true;
    }

    if (didPatch) window.__HG_I18N_CONTENT_PATCHED = "1";
  }

  function startContentPatchLoop() {
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      patchContentRenderers();
      if (tries > 80) {
        window.clearInterval(timer);
      }
    }, 100);
  }

  async function setLang(lang) {
    const normalized = normalizeLang(lang);
    const loaded = await load(normalized);
    currentLang = loaded.lang;

    try {
      localStorage.setItem(HG_STORAGE_KEY, normalized);
    } catch (err) {
      console.warn("[HG_I18N] Could not persist language choice.", err);
    }

    document.documentElement.lang = currentLang;
    document.documentElement.dir = isRtl(normalized) ? "rtl" : "ltr";

    apply(document);
    patchContentRenderers();
    rerenderLocalizedSurfaces();
    window.dispatchEvent(new Event("hg:langchange"));
    window.dispatchEvent(new Event("updateProfile"));

    return currentLang;
  }

  function getLang() {
    return currentLang;
  }

  function initLanguageSelect() {
    const select = /** @type {HTMLSelectElement} */ (document.getElementById("languageSelect"));
    if (!select || select.dataset.hgI18nBound === "1") return;

    select.dataset.hgI18nBound = "1";
    select.value = normalizeLang(currentLang);
    select.addEventListener("change", async (e) => {
      const nextLang = e.target && /** @type {HTMLSelectElement} */ (e.target).value;
      await setLang(nextLang);
      select.value = normalizeLang(currentLang);
    });
  }

  async function init() {
    let stored = "";
    try {
      stored = localStorage.getItem(HG_STORAGE_KEY) || "";
    } catch {}

    const navLang = (navigator.languages && navigator.languages[0]) || navigator.language || "";
    const preferred = normalizeLang(stored || navLang || HG_FALLBACK_LANG);

    await setLang(preferred);
    initLanguageSelect();
    startDynamicTranslationObserver();
    startContentPatchLoop();
    document.addEventListener("DOMContentLoaded", () => {
      initLanguageSelect();
      patchContentRenderers();
      startDynamicTranslationObserver();
      apply(document);
    });
  }

  window.HG_I18N = {
    getLang,
    setLang,
    t,
    apply,
    load,
    localizePlace,
    localizePlaces,
    localizeMediaLabel,
    localizeMediaAsset,
    hasMediaLabels,
    localizeQuizQuestion,
    localizeQuizCard,
    localizeQuizSetTitle,
    localizeReading,
    localizeLanguageEntry,
    localizeLanguageTitle,
    localizeStory,
    localizeChronology,
    localizeLeksikon,
    localizePerson,
    personRelationDisplay,
    localizeNature,
    supportedLangs: HG_SUPPORTED_LANGS,
    languageLabels: HG_LANGUAGE_LABELS
  };

  init().catch((err) => {
    console.warn("[HG_I18N] Init failed, fallback to safe defaults.", err);
    document.documentElement.lang = HG_FALLBACK_LANG;
    document.documentElement.dir = "ltr";
  });
})();
