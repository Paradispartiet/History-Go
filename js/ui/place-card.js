/** @param {HTMLElement|null} host @param {unknown} gallery @param {string} [placeId] */
function renderPlaceCardGallery(host, gallery, placeId = "") {
  const doc = host?.ownerDocument || document;
  const oldDialog = doc.getElementById("pcMediaGalleryDialog");
  const oldButton = doc.getElementById("pcMediaGalleryButton");
  const sameOpenPlace = Boolean(placeId && oldDialog?.dataset.placeId === placeId && oldDialog instanceof HTMLDialogElement && oldDialog.open);
  // An incomplete progressive repaint is not an explicit close or a new place.
  // An authoritative empty array still removes the gallery below.
  if (!host || !Array.isArray(gallery)) {
    if (sameOpenPlace) return;
    oldDialog?.remove(); oldButton?.remove(); return;
  }
  const seen = new Set();
  const rows = gallery.filter(row => {
    if (!row || row.editorialApproved !== true || !row.sourceId || seen.has(row.sourceId)) return false;
    if (typeof row.image !== "string" || !/^bilder\/places\/galleries\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_/-]+\.webp$/.test(row.image)) return false;
    if (!row.imageMeta?.credit || !row.imageMeta?.license || !row.imageMeta?.sourcePage || !row.imageMeta?.licenseUrl) return false;
    for (const value of [row.imageMeta.sourcePage,row.imageMeta.licenseUrl]) {
      try { if (new URL(value).protocol !== "https:") return false; } catch { return false; }
    }
    seen.add(row.sourceId);
    return true;
  });
  if (!rows.length) { oldDialog?.remove(); oldButton?.remove(); return; }
  // Progressive place hydration can redraw the same card while its gallery is open.
  // Keep the existing dialog and selection for identical place/media data only.
  // Runtime projection sorts JSON object keys; field ordering is not a media change.
  const galleryKey = JSON.stringify([placeId, rows], (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value
  );
  if (oldDialog && oldDialog.dataset.galleryKey !== galleryKey) oldDialog.remove();
  if (oldButton instanceof HTMLButtonElement && oldButton.dataset.galleryKey === galleryKey) {
    if (oldButton.parentElement !== host) host.append(oldButton);
    return;
  }
  oldButton?.remove();
  const makeButton = (/** @type {string} */ text) => {
    const b = doc.createElement("button");
    b.type = "button"; b.textContent = text;
    return b;
  };
  const trigger = makeButton("Bilder (" + rows.length + ")");
  trigger.id = "pcMediaGalleryButton";
  trigger.dataset.galleryKey = galleryKey;
  trigger.className = "pc-media-gallery-button";
  trigger.setAttribute("aria-haspopup","dialog");
  host.append(trigger);
  trigger.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    if (doc.getElementById("pcMediaGalleryDialog")) return;
    const dialog = doc.createElement("dialog");
    dialog.id = "pcMediaGalleryDialog";
    dialog.dataset.galleryKey = galleryKey;
    dialog.dataset.placeId = placeId;
    // Gallery interaction is not a tap on the map or an outside PlaceCard click.
    for (const type of ["click", "pointerdown", "pointerup", "touchstart", "touchend"]) {
      dialog.addEventListener(type, event => event.stopPropagation());
    }
    dialog.setAttribute("aria-label","Bildegalleri");
    Object.assign(dialog.style,{width:"min(92vw, 900px)",maxHeight:"85dvh",overflow:"auto",borderRadius:"12px",padding:"16px",boxSizing:"border-box",color:"CanvasText",background:"Canvas"});
    const close = makeButton("Lukk");
    const heading = doc.createElement("h2");
    heading.textContent = "Bildegalleri";
    const filter = doc.createElement("select");
    filter.setAttribute("aria-label","Velg bildeserie");
    const groups = new Map([["","Alle bilder"]]);
    const labels = {"main":"Musikk og arkitektur","standup2016":"Standup 2016","standup2017":"Standup 2017"};
    for (const row of rows) {
      const key = String(row.section || "other");
      groups.set(key, labels[/** @type {keyof typeof labels} */ (key)] || key);
    }
    for (const [key,label] of groups) {
      const opt = doc.createElement("option"); opt.value = key; opt.textContent = label; filter.append(opt);
    }
    const grid = doc.createElement("div");
    Object.assign(grid.style,{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(100px,1fr))",gap:"8px",marginTop:"12px"});
    const figure = doc.createElement("figure");
    figure.style.margin = "12px 0";
    const image = doc.createElement("img");
    Object.assign(image.style,{width:"100%",maxHeight:"50dvh",objectFit:"contain"});
    const unavailable = doc.createElement("p");
    unavailable.hidden = true;
    unavailable.textContent = "Bildet kunne ikke lastes. Velg et annet bilde.";
    image.addEventListener("error",()=>{image.hidden=true;unavailable.hidden=false;});
    image.addEventListener("load",()=>{image.hidden=false;unavailable.hidden=true;});
    const caption = doc.createElement("figcaption");
    caption.setAttribute("aria-live","polite");
    figure.append(image,unavailable,caption);
    const prev = makeButton("Forrige");
    const next = makeButton("Neste");
    const prevPage = makeButton("Forrige side");
    const nextPage = makeButton("Neste side");
    const count = doc.createElement("span");
    count.setAttribute("aria-live","polite");
    const nav = doc.createElement("div");
    Object.assign(nav.style,{display:"flex",gap:"8px",flexWrap:"wrap",alignItems:"center"});
    nav.append(prev,next,count,prevPage,nextPage);
    dialog.append(close,heading,filter,figure,nav,grid);
    let active = rows, index = 0;
    const pageSize = 12;
    function render() {
      const row = active[index];
      if (!row) return;
      unavailable.hidden = true;
      image.hidden = false;
      image.src = row.image;
      image.alt = String(row.title || "Fotografi");
      caption.replaceChildren();
      const text = doc.createElement("p");
      text.textContent = [row.title,row.imageMeta.credit,row.imageMeta.license,row.imageMeta.transformation].filter(Boolean).join(" · ");
      caption.append(text);
      for (const [label,href] of [["Kilde",row.imageMeta.sourcePage],["Lisens",row.imageMeta.licenseUrl]]) {
        const link = doc.createElement("a"); link.textContent = label; link.href = href;
        link.target = "_blank"; link.rel = "noopener noreferrer"; link.style.marginRight = "12px"; caption.append(link);
      }
      count.textContent = (index+1) + " / " + active.length;
      prev.disabled = index === 0; next.disabled = index === active.length-1;
      const start = Math.floor(index/pageSize)*pageSize;
      prevPage.disabled = start === 0; nextPage.disabled = start+pageSize >= active.length;
      grid.replaceChildren();
      active.slice(start,start+pageSize).forEach((item,offset) => {
        const button = makeButton("");
        button.setAttribute("aria-label",String(item.title || ("Bilde " + (start+offset+1))));
        button.setAttribute("aria-pressed",String(index === start+offset));
        const thumb = doc.createElement("img");
        thumb.src=item.image; thumb.alt=""; thumb.loading="lazy";
        Object.assign(thumb.style,{width:"100%",height:"85px",objectFit:"contain"});
        button.append(thumb);
        button.addEventListener("click",()=>{index=start+offset;render();/** @type {HTMLButtonElement|null} */ (grid.querySelector("button[aria-pressed='true']"))?.focus();});
        grid.append(button);
      });
    }
    filter.addEventListener("change",()=>{active=rows.filter(row=>!filter.value||String(row.section||"other")===filter.value);index=0;render();});
    prev.onclick=()=>{if(index>0){index--;render();}};
    next.onclick=()=>{if(index<active.length-1){index++;render();}};
    prevPage.onclick=()=>{index=Math.max(0,Math.floor(index/pageSize)*pageSize-pageSize);render();};
    nextPage.onclick=()=>{index=Math.min(active.length-1,Math.floor(index/pageSize)*pageSize+pageSize);render();};
    dialog.addEventListener("keydown",event=>{
      if(event.target===filter)return;
      if(event.key==="ArrowLeft"){event.preventDefault();prev.click();}
      if(event.key==="ArrowRight"){event.preventDefault();next.click();}
    });
    close.onclick=()=>dialog.close();
    dialog.addEventListener("close",()=>{dialog.remove();const current=doc.getElementById("pcMediaGalleryButton");if(current instanceof HTMLElement && current.dataset.galleryKey===galleryKey)current.focus();},{once:true});
    doc.body.append(dialog);
    render();
    dialog.showModal();
    close.focus();
  });
}

/** @param {HTMLElement|null} host @param {unknown} metadata */
function renderPlaceCardPhotoCaption(host, metadata) {
  if (!host) return;
  const photo = metadata && typeof metadata === "object" ? /** @type {Record<string, unknown>} */ (metadata) : {};
  const text = photo.historicalOnly === true ? String(photo.historicalCaption || "").trim() : "";
  let caption = host.querySelector(".pc-photo-caption");
  if (!text) { caption?.remove(); return; }
  if (!caption) {
    caption = host.ownerDocument.createElement("p");
    caption.className = "pc-photo-caption";
    host.appendChild(caption);
  }
  caption.textContent = text;
}

// ============================================================
// 5. PLACE CARD (det store kortpanelet) — REN SAMLET VERSJON
// ============================================================
/**
 * @typedef {Record<string, unknown>} PlaceCardRecord
 *
 * @typedef {import("../../schemas/place").Place & PlaceCardRecord & {
 *   id?: string,
 *   name?: string,
 *   title?: string,
 *   category?: string,
 *   categoryId?: string,
 *   subcategory?: string,
 *   subcategory_label?: string,
 *   desc?: string,
 *   popupDesc?: string,
 *   image?: string,
 *   frontImage?: string,
 *   cardImage?: string,
 *   imageComposition?: { portraitPosition?: string, heroPosition?: string, portraitFit?: string },
 *   quizCardImage?: string,
 *   quizCard?: string,
 *   quiz_card_image?: string,
 *   people?: unknown[],
 *   badges?: unknown[],
 *   relations?: unknown[],
 *   nature?: unknown[],
 *   for_na?: PlaceCardRecord,
 *   tags?: string[],
 *   wonderkammer?: unknown[],
 *   rounds?: string[],
 *   rundinger?: string[],
 *   rounds_exclude?: string[],
 *   emne_ids?: string[],
 *   quiz_profile?: PlaceCardRecord,
 *   social_profile?: PlaceCardRecord,
 *   sport_profile?: PlaceCardRecord,
 *   lat?: number,
 *   lon?: number,
 *   lng?: number
 * }} PlaceCardPlace
 *
 * @typedef {PlaceCardRecord & {
 *   id?: string,
 *   name?: string,
 *   title?: string,
 *   image?: string,
 *   portrait?: string,
 *   role?: string,
 *   desc?: string,
 *   places?: string[],
 *   placeId?: string,
 *   place_ids?: string[],
 *   categories?: string[],
 *   tags?: string[],
 *   emne_ids?: string[],
 *   badges?: unknown[],
 *   relations?: unknown[],
 *   meta?: PlaceCardRecord
 * }} PlaceCardPerson
 *
 * @typedef {PlaceCardRecord & {
 *   id?: string,
 *   title?: string,
 *   name?: string,
 *   icon?: string,
 *   image?: string,
 *   category?: string,
 *   desc?: string,
 *   sub?: unknown[],
 *   points?: number
 * }} PlaceCardBadge
 *
 * @typedef {PlaceCardRecord & {
 *   id?: string,
 *   type?: string,
 *   title?: string,
 *   label?: string,
 *   target_id?: string,
 *   source_id?: string,
 *   desc?: string
 * }} PlaceCardRelation
 */


/**
 * Lighten the canonical badge's primary color for dark editorial surfaces.
 * Reject arbitrary CSS and use the stylesheet's neutral gold for unknown badges.
 * @param {unknown} raw
 * @returns {string}
 */
function placeCardEditorialBadgeAccent(raw) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(raw ?? "").trim());
  if (!match) return "";
  const rgb = match[1].match(/.{2}/g) || [];
  return "#" + rgb.map(part => Math.round(153 + .4 * parseInt(part, 16)).toString(16).padStart(2, "0")).join("");
}

function escapePlaceCardHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function tUI(key, fallback = "") {
  try {
    return window.HG_I18N?.t?.(key, fallback) || fallback;
  } catch {
    return fallback;
  }
}

function tfUI(key, fallback = "", vars = {}) {
  const template = tUI(key, fallback);
  return String(template).replace(/\{(\w+)\}/g, (_, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : `{${name}}`
  );
}

const PLACE_CARD_NATURE_FALLBACK_PROFILE = Object.freeze({
  title: "Natur",
  summary: "Natursporet for dette stedet er ikke fylt ut ennå.",
  themes: []
});

function normalizePlaceCardStringList(value) {
  return (Array.isArray(value) ? value : [])
    .map(item => String(item ?? "").trim())
    .filter(Boolean);
}



function normalizePlaceCardForNa(place) {
  const data = (place?.for_na && typeof place.for_na === "object") ? place.for_na : null;
  if (!data) return null;

  const before = String(data.before || "").trim();
  const now = String(data.now || "").trim();
  const change = String(data.change || "").trim();
  const lookFor = normalizePlaceCardStringList(data.lookFor || data.look_for || data.observe || data.observer);
  const sources = normalizePlaceCardStringList(data.sources || data.kilder || data.source);

  if (!before && !now && !change && !lookFor.length) return null;

  return {
    title: String(data.title || "Før / nå").trim(),
    before,
    now,
    change,
    lookFor,
    sources
  };
}


function normalizePlaceCardTasksProfile(place) {
  const data = (place?.tasks_profile && typeof place.tasks_profile === "object") ? place.tasks_profile : null;
  if (!data) return null;

  const tasks = (Array.isArray(data.tasks) ? data.tasks : [])
    .map((task) => {
      if (!task || typeof task !== "object") return null;
      const title = String(task.title || "").trim();
      const instruction = String(task.instruction || task.desc || "").trim();
      const why = String(task.why || "").trim();
      if (!title && !instruction && !why) return null;
      return {
        id: String(task.id || title || instruction).trim(),
        title,
        instruction,
        why
      };
    })
    .filter(Boolean);

  const title = String(data.title || "Oppgaver").trim();
  const summary = String(data.summary || "").trim();
  if (!summary && !tasks.length) return null;

  return { title, summary, tasks };
}

function normalizePlaceCardTrainingProfile(place) {
  const data = (place?.training_profile && typeof place.training_profile === "object") ? place.training_profile : null;
  if (!data) return null;

  const exercises = (Array.isArray(data.exercises) ? data.exercises : [])
    .map((exercise) => {
      if (!exercise || typeof exercise !== "object") return null;
      const title = String(exercise.title || "").trim();
      const instruction = String(exercise.instruction || exercise.desc || "").trim();
      const why = String(exercise.why || "").trim();
      const durationMinutes = Number(exercise.duration_minutes);
      const intensity = String(exercise.intensity || "").trim();
      if (!title && !instruction && !why) return null;
      return {
        id: String(exercise.id || title || instruction).trim(),
        title,
        instruction,
        why,
        durationMinutes: Number.isFinite(durationMinutes) && durationMinutes > 0 ? durationMinutes : null,
        intensity
      };
    })
    .filter(Boolean);

  const title = String(data.title || "Trening").trim();
  const summary = String(data.summary || "").trim();
  const safety = String(data.safety || "").trim();
  if (!summary && !safety && !exercises.length) return null;

  return { title, summary, safety, exercises };
}

function normalizePlaceCardWorks(place) {
  return (Array.isArray(place?.works) ? place.works : [])
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const title = String(item.title || item.name || "").trim();
      const type = String(item.type || item.kind || "").trim();
      const kind = String(item.kind || item.type || "").trim();
      const desc = String(item.desc || item.description || "").trim();
      const why = String(item.why_here || item.placeSpecificReason || item.why || "").trim();
      const sourceNote = String(item.source_note || item.sourceNote || "").trim();
      if (!title && !desc && !why) return null;
      return {
        id: String(item.id || title || desc).trim(),
        title,
        type,
        kind,
        desc,
        why,
        sourceNote
      };
    })
    .filter(Boolean);
}

function renderPlaceCardWorks(place) {
  const works = normalizePlaceCardWorks(place);
  return works.map((work) => `
    <article class="pc-relation-card"${work.id ? ` data-work-id="${escapePlaceCardHTML(work.id)}"` : ""}>
      ${work.type ? `<div class="pc-relation-chip">${escapePlaceCardHTML(work.type)}</div>` : ""}
      ${work.title ? `<div class="pc-relation-title">${escapePlaceCardHTML(work.title)}</div>` : ""}
      ${work.desc ? `<p class="pc-relation-desc">${escapePlaceCardHTML(work.desc)}</p>` : ""}
      ${work.why ? `<p class="pc-relation-desc"><strong>Hvorfor her:</strong> ${escapePlaceCardHTML(work.why)}</p>` : ""}
      ${work.sourceNote ? `<p class="pc-relation-desc"><strong>Kildegrunnlag:</strong> ${escapePlaceCardHTML(work.sourceNote)}</p>` : ""}
    </article>
  `).join("");
}

function renderPlaceCardTasksProfile(place) {
  const data = normalizePlaceCardTasksProfile(place);
  if (!data) return `<div class="pc-empty">Ingen oppgaver ennå</div>`;

  const tasksHtml = data.tasks.length
    ? `
      <ol class="pc-tasks-list">
        ${data.tasks.map((task) => `
          <li class="pc-task-item"${task.id ? ` data-task-id="${escapePlaceCardHTML(task.id)}"` : ""}>
            ${task.title ? `<h3 class="pc-task-title">${escapePlaceCardHTML(task.title)}</h3>` : ""}
            ${task.instruction ? `<p class="pc-task-instruction">${escapePlaceCardHTML(task.instruction)}</p>` : ""}
            ${task.why ? `<p class="pc-task-why"><strong>Hvorfor:</strong> ${escapePlaceCardHTML(task.why)}</p>` : ""}
          </li>
        `).join("")}
      </ol>
    `
    : "";

  return `
    <article class="pc-tasks-card">
      <h2 class="pc-tasks-title">${escapePlaceCardHTML(data.title)}</h2>
      ${data.summary ? `<p class="pc-tasks-summary">${escapePlaceCardHTML(data.summary)}</p>` : ""}
      ${tasksHtml}
    </article>
  `;
}

function renderPlaceCardTrainingProfile(place) {
  const data = normalizePlaceCardTrainingProfile(place);
  if (!data) return `<div class="pc-empty">Ingen treningsopplegg ennå</div>`;

  const exercisesHtml = data.exercises.length
    ? `
      <ol class="pc-tasks-list">
        ${data.exercises.map((exercise) => {
          const meta = [
            exercise.durationMinutes ? `${exercise.durationMinutes} min` : "",
            exercise.intensity
          ].filter(Boolean).join(" · ");
          return `
            <li class="pc-task-item"${exercise.id ? ` data-training-id="${escapePlaceCardHTML(exercise.id)}"` : ""}>
              ${exercise.title ? `<h3 class="pc-task-title">${escapePlaceCardHTML(exercise.title)}</h3>` : ""}
              ${meta ? `<div class="pc-relation-chip">${escapePlaceCardHTML(meta)}</div>` : ""}
              ${exercise.instruction ? `<p class="pc-task-instruction">${escapePlaceCardHTML(exercise.instruction)}</p>` : ""}
              ${exercise.why ? `<p class="pc-task-why"><strong>Hvorfor:</strong> ${escapePlaceCardHTML(exercise.why)}</p>` : ""}
            </li>
          `;
        }).join("")}
      </ol>
    `
    : "";

  return `
    <article class="pc-tasks-card pc-training-card">
      <h2 class="pc-tasks-title">${escapePlaceCardHTML(data.title)}</h2>
      ${data.summary ? `<p class="pc-tasks-summary">${escapePlaceCardHTML(data.summary)}</p>` : ""}
      ${data.safety ? `<p class="pc-task-why"><strong>Tryggleik:</strong> ${escapePlaceCardHTML(data.safety)}</p>` : ""}
      ${exercisesHtml}
    </article>
  `;
}

function renderPlaceCardForNa(place) {
  const data = normalizePlaceCardForNa(place);
  if (!data) return `<div class="pc-empty">Ingen før/nå-innhold ennå</div>`;

  const section = (label, value) => value
    ? `
      <section class="pc-forna-section">
        <h3 class="pc-forna-section-title">${escapePlaceCardHTML(label)}</h3>
        <p>${escapePlaceCardHTML(value)}</p>
      </section>
    `
    : "";

  const lookForHtml = data.lookFor.length
    ? `
      <section class="pc-forna-section">
        <h3 class="pc-forna-section-title">Observér i dag</h3>
        <ul class="pc-forna-list">
          ${data.lookFor.map(item => `<li>${escapePlaceCardHTML(item)}</li>`).join("")}
        </ul>
      </section>
    `
    : "";

  const sourcesHtml = data.sources.length
    ? `<div class="pc-forna-sources">Kilder: ${data.sources.map(escapePlaceCardHTML).join(" · ")}</div>`
    : "";

  return `
    <article class="pc-forna-card">
      <h2 class="pc-forna-title">${escapePlaceCardHTML(data.title)}</h2>
      ${section("Før", data.before)}
      ${section("Nå", data.now)}
      ${section("Endring", data.change)}
      ${lookForHtml}
      ${sourcesHtml}
    </article>
  `;
}


const PLACE_CARD_PROGRESSIVE_LOADS = { full: new Set(), lesespor: new Set(), quiz: new Set(), music: new Set(), nature: new Set(), nav: new Set() };
function placeCardPerfEnabled() { return window.HG_DEBUG_PLACECARD_PERF === true; }
function placeCardPerfMark(placeId, label, start) {
  if (!placeCardPerfEnabled()) return;
  const elapsed = Number.isFinite(start) ? Math.round(performance.now() - start) : 0;
  console.debug(`[placeCard:perf] ${label}`, { placeId, ms: elapsed });
}
function isCurrentPlaceCard(placeId) {
  return String(document.getElementById("placeCard")?.dataset?.currentPlaceId || "").trim() === String(placeId || "").trim();
}
function mergePlaceIntoPlaces(placeId, patch) {
  if (!patch || typeof patch !== "object") return null;
  const placesArr = Array.isArray(window.PLACES) ? window.PLACES : [];
  const idx = placesArr.findIndex((p) => String(p?.id || "").trim() === String(placeId || "").trim());
  const payload = idx >= 0 ? (window.HGPlaceOpen?.mergeIndexedGeography?.(patch) || patch) : patch;
  const merged = idx >= 0 ? ({ ...placesArr[idx], ...payload }) : payload;
  if (idx >= 0) placesArr[idx] = merged;
  return merged;
}
function reopenCurrentPlaceCard(placeId, patch) {
  if (!isCurrentPlaceCard(placeId)) return;
  const hydratedPlace = window.HGPlaceOpen?.getPlace?.(placeId);
  const merged = mergePlaceIntoPlaces(placeId, hydratedPlace && typeof hydratedPlace === "object"
    ? { ...patch, ...hydratedPlace }
    : patch);
  if (merged && typeof window.openPlaceCard === "function") void window.openPlaceCard(merged);
}

function isPlaceCardPlaceComplete(place) {
  if (!place || typeof place !== "object") return false;
  const id = String(place.id || "").trim();
  if (!id || place.hidden === true || place.stub === true) return false;

  const title = String(place.name || place.title || "").trim();
  const description = String(place.desc || place.popupDesc || place.shortDesc || "").trim();
  const hasMedia = Boolean(String(place.frontImage || place.cardImage || place.image || place.quizCardImage || "").trim());
  const hasStructuredContent = [
    place.people,
    place.badges,
    place.relations,
    place.nature,
    place.emne_ids,
    place.rounds,
    place.rundinger
  ].some(value => Array.isArray(value) && value.length > 0);

  return Boolean(title && (description || hasMedia || hasStructuredContent));
}

function isPlacesDataReady() {
  if (window.HG_PLACES_READY === false) return false;
  return window.HG_PLACES_READY === true || (Array.isArray(window.PLACES) && window.PLACES.length > 0);
}

function hidePlaceCardUntilReady() {
  document.getElementById("pcMediaGalleryDialog")?.remove();
  document.getElementById("pcMediaGalleryButton")?.remove();
  const card = document.getElementById("placeCard");
  if (!card) return;
  card.setAttribute("aria-hidden", "true");
  card.classList.remove("is-open", "is-collapsed");
  card.classList.add("is-hidden");
  card.dataset.currentPlaceId = "";
  if (window.bottomSheetController?.hide) {
    window.bottomSheetController.hide();
  } else if (window.bottomSheetController?.setState) {
    window.bottomSheetController.setState("hidden");
  }
}

function forcePlaceCardOpenState(card, placeId, preserveCollapsed = false) {
  if (!card) return;

  card.dataset.currentPlaceId = String(placeId || "").trim();
  // Hydration and language changes can repaint the same place after a user
  // minimizes it. Do not let that late repaint override an explicit collapse.
  if (preserveCollapsed) {
    card.classList.remove("is-open");
    card.classList.add("is-collapsed");
    card.setAttribute("aria-hidden", "true");
    window.bottomSheetController?.hide?.();
    setPlaceCardMiniVisible(true);
    return;
  }

  delete card.dataset.userCollapsedPlaceId;
  document.body.classList.remove("pc-collapsed");
  setPlaceCardMiniVisible(false);
  card.classList.remove("is-hidden", "is-collapsed");
  card.classList.add("is-open");
  card.setAttribute("aria-hidden", "false");

  if (window.bottomSheetController?.open) {
    window.bottomSheetController.open();
  } else if (window.bottomSheetController?.setState) {
    window.bottomSheetController.setState("open");
  }
}

function renderHGSpotmeetingPlaceCardSection(place) {
  // People-rundingen får kun én liten sekundær CTA. Selve valgene
  // (kunnskapsmatcher/quiz/observasjon/rute) eies av HG_SpotmeetingUI-sheetet.
  const id = escapePlaceCardHTML(place?.id || place?.name || 'sted');
  return `
    <div class="pc-people-spotmeeting-cta-wrap" data-hg-spotmeeting-canonicalized="1">
      <button class="pc-people-spotmeeting-cta"
              type="button"
              data-hg-spotmeeting-open="people"
              data-hg-spotmeeting-place="${id}">
        Foreslå kunnskapsmøte
      </button>
      <p class="pc-people-spotmeeting-note">
        Basert på personer og relasjoner her.
      </p>
    </div>
  `;
}

function formatMusicRelation(value) {
  const labels = {
    formed_in: "Dannet på stedet",
    born_in: "Født på stedet",
    based_in: "Basert på stedet",
    recorded_in: "Spilt inn på stedet",
    performed_at: "Opptrådte på stedet",
    through_artist: "Koblet gjennom artist",
    related_to: "Knyttet til dette stedet"
  };
  const key = String(value || "").trim();
  return labels[key] || key.replace(/[_-]+/g, " ").replace(/^\w/, letter => letter.toUpperCase());
}

function formatMusicStatus(value) {
  const status = String(value || "").trim().toLowerCase();
  if (["verified", "approved", "confirmed"].includes(status)) return "Denne koblingen er verifisert.";
  if (["automatic", "auto_matched", "matched"].includes(status)) return "Denne koblingen er automatisk matchet.";
  if (["candidate", "review"].includes(status)) return "Denne koblingen venter på gjennomgang.";
  return status && status !== "unknown" ? `Status: ${status.replace(/[_-]+/g, " ")}.` : "";
}

function renderMusicRelationMeta(item) {
  const confidence = Number.isFinite(item.confidence)
    ? `<span class="pc-music-confidence">${Math.round(item.confidence * 100)} % sikkerhet</span>`
    : "";
  const status = formatMusicStatus(item.status);
  return `
    <div class="pc-music-relation">${escapePlaceCardHTML(formatMusicRelation(item.relationType))}</div>
    ${item.sourceNote ? `<p>${escapePlaceCardHTML(item.sourceNote)}</p>` : ""}
    ${status ? `<p>${escapePlaceCardHTML(status)}</p>` : ""}
    ${confidence}
  `;
}

/**
 * @param {any} obj
 * @param {string} label
 */
function renderMusicUnlockAction(obj, label) {
  if (!obj?.id) return `<p class="pc-music-unlock-text">Foreslått kobling – ikke låsbar ennå.</p>`;
  const unlocked = Boolean(window.HGAhaMusic?.isMusicObjectUnlocked?.(obj.id));
  return `
    <p class="pc-music-unlock-text">${escapePlaceCardHTML(obj.unlockText || "Du har låst opp en musikkoppdagelse.")}</p>
    <button class="pc-music-unlock" type="button" data-music-unlock-id="${escapePlaceCardHTML(obj.id)}" ${unlocked ? "disabled" : ""}>
      ${unlocked ? "Låst opp" : escapePlaceCardHTML(label)}
    </button>
  `;
}

/**
 * @param {any} music
 * @param {string} placeId
 */
function renderPlaceMusic(music, placeId = "") {
  const unlocks = window.HGAhaMusic?.getUnlockableObjectsForPlace?.(placeId) || { artists: [], tracks: [] };
  const artistUnlocksByKey = new Map((unlocks.artists || []).map(obj => [String(obj.artistId || obj.artistName || obj.id), obj]));
  const trackUnlocksByKey = new Map((unlocks.tracks || []).map(obj => [String(obj.trackId || obj.trackTitle || obj.id), obj]));
  const isRejected = (item) => String(item?.status || "").trim().toLowerCase() === "rejected";
  const artists = (music?.artists || []).filter(artist => !isRejected(artist));
  const tracks = (music?.tracks || []).filter(track => !isRejected(track));
  const artistHtml = artists.length ? `
    <section class="pc-music-section">
      <h3>Artister knyttet til stedet</h3>
      ${artists.map(artist => `
        <article class="pc-music-entry">
          <strong>${escapePlaceCardHTML(artist.artistName)}</strong>
          ${renderMusicRelationMeta(artist)}
          ${artist.ahaMusicUrl ? `<a href="${escapePlaceCardHTML(artist.ahaMusicUrl)}" target="_blank" rel="noopener">Åpne i AHA Music</a>` : ""}
          ${renderMusicUnlockAction(artistUnlocksByKey.get(String(artist.artistId || artist.artistName || "")), "Lås opp artist")}
        </article>
      `).join("")}
    </section>
  ` : "";
  const trackHtml = tracks.length ? `
    <section class="pc-music-section">
      <h3>Sanger fra AHA Music</h3>
      ${tracks.map(track => `
        <article class="pc-music-entry">
          <strong>${escapePlaceCardHTML(track.trackTitle)}</strong>
          ${track.artistName ? `<div class="pc-music-artist">${escapePlaceCardHTML(track.artistName)}</div>` : ""}
          ${renderMusicRelationMeta(track)}
          ${track.ahaMusicUrl ? `<a href="${escapePlaceCardHTML(track.ahaMusicUrl)}" target="_blank" rel="noopener">Åpne i AHA Music</a>` : ""}
          ${renderMusicUnlockAction(trackUnlocksByKey.get(String(track.trackId || track.trackTitle || "")), "Lås opp sang")}
        </article>
      `).join("")}
    </section>
  ` : "";
  return (artistHtml || trackHtml) ? `<div class="pc-music-profile">${artistHtml}${trackHtml}</div>` : "";
}

function resolvePlaceCardNameById(placeId) {
  const id = String(placeId || "").trim();
  if (!id) return "";
  const places = Array.isArray(window.PLACES) ? window.PLACES : [];
  const match = places.find(p => String(p?.id || "").trim() === id);
  return String(match?.name || match?.title || id).trim();
}

function normalizePlaceCardNatureProfile(place) {
  const raw = place?.nature_profile && typeof place.nature_profile === "object"
    ? place.nature_profile
    : null;

  if (!raw) {
    return {
      type: "fallback",
      title: PLACE_CARD_NATURE_FALLBACK_PROFILE.title,
      summary: PLACE_CARD_NATURE_FALLBACK_PROFILE.summary,
      themes: [],
      nearby_place_ids: [],
      isFallback: true
    };
  }

  return {
    type: String(raw.type || "").trim(),
    title: String(raw.title || PLACE_CARD_NATURE_FALLBACK_PROFILE.title).trim(),
    summary: String(raw.summary || PLACE_CARD_NATURE_FALLBACK_PROFILE.summary).trim(),
    themes: normalizePlaceCardStringList(raw.themes),
    nearby_place_ids: normalizePlaceCardStringList(raw.nearby_place_ids),
    isFallback: false
  };
}

function renderPlaceCardNatureProfile(place) {
  const profile = normalizePlaceCardNatureProfile(place);
  const themesHtml = profile.themes.length
    ? `
      <div class="pc-nature-profile-themes" aria-label="Naturtemaer">
        ${profile.themes.map(theme => `<span class="pc-badges-chip pc-nature-theme">${escapePlaceCardHTML(theme)}</span>`).join("")}
      </div>
    `
    : "";

  const nearbyHtml = profile.nearby_place_ids.length
    ? `
      <div class="pc-nature-profile-nearby">
        <div class="pc-nature-section-title">Nærnatur</div>
        <div class="pc-badges-chip-list">
          ${profile.nearby_place_ids.map(id => {
            const label = resolvePlaceCardNameById(id) || id;
            return `<span class="pc-badges-chip pc-nature-nearby" data-place-id="${escapePlaceCardHTML(id)}">${escapePlaceCardHTML(label)}</span>`;
          }).join("")}
        </div>
      </div>
    `
    : "";

  return `
    <div class="pc-nature-profile${profile.isFallback ? " pc-nature-profile-fallback" : ""}">
      <h3 class="pc-nature-profile-title">${escapePlaceCardHTML(profile.title)}</h3>
      <p class="pc-nature-profile-summary">${escapePlaceCardHTML(profile.summary)}</p>
      ${themesHtml}
      ${nearbyHtml}
    </div>
  `;
}

window.HGPlaceNatureProfile = {
  fallback: PLACE_CARD_NATURE_FALLBACK_PROFILE,
  normalize: normalizePlaceCardNatureProfile,
  render: renderPlaceCardNatureProfile
};


const PLACE_CARD_QUIZ_CARD_BY_ID = Object.freeze({
  aker_brygge: "bilder/QuizCards/Akerbrygge.PNG",
  barcode: "bilder/QuizCards/Barcode.PNG",
  bispelokket: "bilder/QuizCards/Bispelokket.PNG",
  bjorvika: "bilder/QuizCards/Bjørvika.PNG",
  bogstadveien: "bilder/QuizCards/Bogstadveien.PNG",
  rodelokka: "bilder/QuizCards/Rodelokka.PNG",
  vaalerenga: "bilder/QuizCards/Vaalerenga.PNG",
  spikersuppa: "bilder/QuizCards/Spikersuppa.webp",
  slottsparken: "bilder/QuizCards/Slottsparken.webp",
  vaterlandsparken: "bilder/QuizCards/Vaterlandsparken.webp",
  hausmannsbrua: "bilder/QuizCards/Hausmannsbrua.webp",
  radhusplassen: "bilder/QuizCards/Rådhusplassen.webp",
  vinderen: "bilder/QuizCards/Vinderen.PNG",
  damstredet_telthusbakken: "bilder/QuizCards/DamstredetTelthusbakken.PNG",
  gronland_basarene: "bilder/QuizCards/Grønland basarene.PNG"
});

function normalizePlaceCardQuizKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/æ/g, "ae")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function resolveQuizCardImage(place) {
  const explicit = [place?.quizCardImage, place?.quizCard, place?.quiz_card_image]
    .map(value => String(value || "").trim())
    .find(Boolean);
  if (explicit) return explicit;

  const keys = new Set([
    normalizePlaceCardQuizKey(place?.id),
    normalizePlaceCardQuizKey(place?.name),
    normalizePlaceCardQuizKey(place?.title)
  ].filter(Boolean));

  if (keys.has("damstredet_og_telthusbakken")) keys.add("damstredet_telthusbakken");
  if (keys.has("damstredet_telthusbakken")) keys.add("damstredet_og_telthusbakken");

  for (const key of keys) {
    if (PLACE_CARD_QUIZ_CARD_BY_ID[key]) return PLACE_CARD_QUIZ_CARD_BY_ID[key];
  }

  return "";
}

function setPlaceCardImgSrcStable(img, src, alt) {
  if (!img) return;

  const next = String(src || "").trim();
  const frontFace = img.closest?.(".pc-card-face-front");

  if (frontFace && img.dataset.pcFrontFallbackBound !== "1") {
    img.dataset.pcFrontFallbackBound = "1";
    img.addEventListener("load", () => { frontFace.dataset.mediaState = "ready"; });
    img.addEventListener("error", () => {
      img.removeAttribute("src");
      frontFace.dataset.mediaState = "fallback";
    });
  }

  if (alt != null && img.alt !== String(alt)) {
    img.alt = String(alt);
  }

  if (!next) {
    if (img.getAttribute("src")) img.removeAttribute("src");
    if (frontFace) frontFace.dataset.mediaState = "fallback";
    return;
  }

  const current = img.getAttribute("src") || "";
  if (current === next) return;

  if (frontFace) frontFace.dataset.mediaState = "loading";
  img.src = next;
}

function bindPlaceCardQuizFlip(card, quizImgEl) {
  if (!card || card.dataset.pcQuizFlipBound === "1") return;
  card.dataset.pcQuizFlipBound = "1";

  const hasRenderedQuizBack = () => {
    const content = document.getElementById("pcQuizCardContent");
    return Boolean(content && !content.hidden && content.querySelector(".pc-rendered-quiz-card"));
  };

  const toggle = (event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    // A failed or stale image load can remove the availability class after
    // the rendered QuizCard is ready. Use the actual rendered back as fallback.
    if (!card.classList.contains("has-quiz-card")) {
      if (!hasRenderedQuizBack()) return;
      card.classList.add("has-quiz-card");
    }
    card.classList.toggle("is-flipped");
    card.setAttribute(
      "aria-label",
      card.classList.contains("is-flipped") ? tUI("ui.place.showFrontImage", "Vis frontbilde") : tUI("ui.attr.showQuizCard", "Vis quizkort")
    );
  };

  card.addEventListener("click", toggle);
  card.addEventListener("keydown", (event) => {
    // A nested button has its own keyboard action; never flip on its Enter/Space.
    if (event.target === card && (event.key === "Enter" || event.key === " ")) toggle(event);
  });

  // Expand the *existing* QuizCard back within PlaceCard, not the entire viewport.
  const sheet = card.closest("#placeCard");
  const expandButton = document.getElementById("pcQuizExpandBtn");
  const expandedView = document.getElementById("pcQuizExpanded");
  const expandedContent = document.getElementById("pcQuizExpandedContent");
  const expandedClose = document.getElementById("pcQuizExpandedClose");
  const expandedTitle = document.getElementById("pcQuizExpandedTitle");
  const renderedBack = document.getElementById("pcQuizCardContent");

  if (sheet && expandButton && expandedView && expandedContent && expandedClose) {
    const closeExpanded = (restoreFocus = true) => {
      if (expandedView.hidden) return;
      expandedView.hidden = true;
      sheet.classList.remove("pc-quiz-expanded-open");
      expandedContent.replaceChildren();
      expandedContent.removeAttribute("data-mode");
      if (restoreFocus) expandButton.focus();
    };

    expandButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!card.classList.contains("has-quiz-card") || !card.classList.contains("is-flipped")) return;

      // Data-rendered QuizCards take precedence over a legacy image back.
      const hasRenderedBack = renderedBack && !renderedBack.hidden && Boolean(renderedBack.textContent.trim());
      expandedContent.replaceChildren();
      if (hasRenderedBack) {
        const fullText = /** @type {HTMLElement} */ (renderedBack.cloneNode(true));
        fullText.removeAttribute("id");
        expandedContent.appendChild(fullText);
        expandedContent.dataset.mode = "rendered";
      } else if (quizImgEl?.getAttribute("src")) {
        const fullImage = document.createElement("img");
        fullImage.className = "pc-quiz-expanded-image";
        fullImage.src = quizImgEl.currentSrc || quizImgEl.src;
        fullImage.alt = quizImgEl.alt || "Quizkort";
        expandedContent.appendChild(fullImage);
        expandedContent.dataset.mode = "image";
      } else {
        return;
      }

      if (expandedTitle) {
        const placeTitle = sheet.querySelector("#pcTitle")?.textContent?.trim();
        expandedTitle.textContent = placeTitle ? `Quizkort · ${placeTitle}` : "Quizkort";
      }
      expandedView.hidden = false;
      sheet.classList.add("pc-quiz-expanded-open");
      expandedContent.scrollTop = 0;
      expandedClose.focus();
    });

    expandedClose.addEventListener("click", (event) => {
      event.preventDefault();
      closeExpanded();
    });
    card.addEventListener("hg:quiz-expanded-close", () => closeExpanded(false));
    document.addEventListener("keydown", (event) => {
      if (expandedView.hidden) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeExpanded();
      } else if (event.key === "Tab") {
        // The enlarged reading surface is a modal with one action: close.
        event.preventDefault();
        expandedClose.focus();
      }
    });
  }

  if (quizImgEl && quizImgEl.dataset.pcQuizErrorBound !== "1") {
    quizImgEl.dataset.pcQuizErrorBound = "1";
    quizImgEl.addEventListener("error", () => {
      if (String(card.dataset.currentPlaceId || "") !== String(quizImgEl.dataset.placeId || "")) return;
      // The image is only a fallback. Its failure must not disable a valid
      // data-rendered QuizCard (or remove an already opened rendered back).
      if (hasRenderedQuizBack()) return;
      card.classList.remove("has-quiz-card", "is-flipped");
      card.setAttribute("aria-label", tUI("ui.place.quizCardMissing", "Quizkort mangler"));
      quizImgEl.removeAttribute("src");
    });
  }
}

function setPlaceCardQuizImage(card, quizImgEl, place) {
  if (!card) return;
  card.dataset.currentPlaceId = String(place?.id || "").trim();

  const quizCardImage = resolveQuizCardImage(place);

  if (quizImgEl) {
    quizImgEl.dataset.placeId = String(place?.id || "").trim();
  }

  if (!quizCardImage || !quizImgEl) {
    // Place-open progressively hydrates and can reopen the same PlaceCard
    // while the user is viewing its data-rendered QuizCard. The absence of a
    // legacy *image* is not evidence that a rendered quiz back is unavailable.
    const renderedBack = document.getElementById("pcQuizCardContent");
    const placeId = String(place?.id || "").trim();
    const hasCurrentRenderedBack = Boolean(
      placeId && renderedBack?.dataset.placeId === placeId &&
      !renderedBack.hidden && renderedBack.querySelector(".pc-rendered-quiz-card")
    );
    if (hasCurrentRenderedBack) {
      card.classList.add("has-quiz-card");
      card.setAttribute("aria-label", card.classList.contains("is-flipped")
        ? tUI("ui.place.showFrontImage", "Vis frontbilde")
        : tUI("ui.attr.showQuizCard", "Vis quizkort"));
      return;
    }
    card.classList.remove("has-quiz-card", "is-flipped");
    card.setAttribute("aria-label", tUI("ui.place.quizCardMissing", "Quizkort mangler"));
    if (quizImgEl) {
      quizImgEl.alt = "";
      if (quizImgEl.getAttribute("src")) quizImgEl.removeAttribute("src");
    }
    return;
  }

  const alt = tfUI("ui.place.quizCardFor", "Quizkort for {place}", { place: place?.name || place?.title || "stedet" });
  setPlaceCardImgSrcStable(quizImgEl, quizCardImage, alt);
  card.classList.add("has-quiz-card");
  card.setAttribute("aria-label", tUI("ui.attr.showQuizCard", "Vis quizkort"));
}

// ------------------------------------------------------------
// Data-renderet quizkort på baksiden av frontImage-flippen
// ------------------------------------------------------------
const PLACE_CARD_QUIZ_CARD_MANIFEST_PATHS = Object.freeze([
  "data/quizcards/by/manifest.json",
  "data/quizcards/historie/manifest.json",
  "data/quizcards/kunst/manifest.json",
  "data/quizcards/litteratur/manifest.json",
  "data/quizcards/scenekunst/manifest.json",
  "data/quizcards/media/manifest.json",
  "data/quizcards/natur/manifest.json",
  "data/quizcards/musikk/manifest.json",
  "data/quizcards/subkultur/manifest.json",
  "data/quizcards/naeringsliv/manifest.json",
  "data/quizcards/politikk/manifest.json",
  "data/quizcards/sport/manifest.json"
]);
const PLACE_CARD_QUIZ_CARD_FALLBACK_COLLECTIONS = Object.freeze([
  "by/topp10_by_kort_batch1.json",
  "historie/topp10_historie_sted_kort_batch1.json",
  "litteratur/topp10_lit_kort.json",
  "scenekunst/dramatikkens_hus_quizkort_v1.json"
]);

let placeCardQuizCollectionsPromise = null;

async function loadPlaceCardQuizCollectionPaths() {
  try {
    const manifests = await Promise.all(PLACE_CARD_QUIZ_CARD_MANIFEST_PATHS.map(async path => {
      const response = await fetch(path, { cache: "default" });
      if (!response.ok) throw new Error(`Kunne ikke laste quizkort-manifest (${response.status})`);
      return { path, manifest: await response.json() };
    }));

    const files = manifests.flatMap(({ path, manifest }) => {
      const category = path.split("/").at(-2);
      return Array.isArray(manifest?.collections)
        ? manifest.collections
            .map(file => String(file || "").trim())
            .map(file => file.replace(/^\/+/, ""))
            .map(file => file.replace(/^data\/quizcards\//, ""))
            .map(file => file.includes("/") ? file : `${category}/${file}`)
            .filter(Boolean)
        : [];
    });

    if (!files.length) throw new Error("Quizkort-manifest mangler collections");

    return [...new Set(files)];
  } catch {
    return [...PLACE_CARD_QUIZ_CARD_FALLBACK_COLLECTIONS];
  }
}

function loadPlaceCardQuizCollections() {
  if (placeCardQuizCollectionsPromise) return placeCardQuizCollectionsPromise;

  const loader = window.DataHub?.loadQuizCardsCollection;
  if (typeof loader !== "function") {
    // Do not cache an empty collection forever if PlaceCard opens before DataHub is ready.
    return Promise.resolve([]);
  }

  placeCardQuizCollectionsPromise = loadPlaceCardQuizCollectionPaths()
    .then(paths => Promise.all(
      paths.map(path =>
        Promise.resolve(loader(path, { cache: "default" })).catch(() => null)
      )
    ))
    .then(collections => collections.filter(Boolean));

  return placeCardQuizCollectionsPromise;
}

/**
 * @param {PlaceCardPlace | PlaceCardRecord | null | undefined} place
 * @returns {string[]}
 */
function getPlaceCardQuizTargetIds(place) {
  const ids = [];
  const push = (value) => {
    const id = String(value ?? "").trim();
    if (id) ids.push(id);
  };

  push(place?.id);
  push(place?.personId);
  push(place?.targetId);
  const quizProfile = /** @type {any} */ (place?.quiz_profile);
  push(quizProfile?.targetId);
  push(quizProfile?.personId);

  if (Array.isArray(place?.people)) {
    for (const person of place.people) {
      if (person && typeof person === "object") {
        push(person.id);
        push(person.personId);
        push(person.targetId);
      } else {
        push(person);
      }
    }
  }

  return [...new Set(ids)];
}

/**
 * @param {PlaceCardPlace | PlaceCardRecord | null | undefined} place
 * @returns {Promise<PlaceCardRecord | null>}
 */
async function resolvePlaceCardQuizData(place) {
  if (!place) return null;

  const targetIds = new Set(getPlaceCardQuizTargetIds(place));
  if (!targetIds.size) return null;

  let collections;
  try {
    collections = await loadPlaceCardQuizCollections();
  } catch {
    return null;
  }

  for (const collection of collections) {
    const cards = Array.isArray(collection?.cards) ? collection.cards : [];
    for (const card of cards) {
      const cardTarget = String(card?.targetId ?? "").trim();
      if (cardTarget && targetIds.has(cardTarget)) return card;
    }
  }

  return null;
}

/**
 * @param {PlaceCardRecord | null | undefined} cardData
 * @returns {string}
 */
function renderPlaceCardQuizData(cardData) {
  // This is a display copy only; never change the cached collection.
  cardData = window.HG_I18N?.localizeQuizCard?.(cardData) || cardData;
  const title = escapePlaceCardHTML(cardData?.title || tUI("ui.place.quizCard", "Quizkort"));
  const subtitle = escapePlaceCardHTML(cardData?.subtitle || "");
  const categoryId = String(cardData?.categoryId || "").trim().toLowerCase();
  const kicker = categoryId === "by"
    ? tUI("ui.place.cityQuiz", "Byquiz")
    : categoryId === "historie"
      ? tUI("ui.place.historyQuiz", "Historiequiz")
      : categoryId === "litteratur"
        ? tUI("ui.place.litteratureQuiz", "Litteraturquiz")
        : categoryId === "scenekunst"
          ? tUI("ui.place.performingArtsQuiz", "Scenekunstquiz")
          : tUI("ui.place.quizCard", "Quizkort");

  const questions = Array.isArray(cardData?.questions) ? cardData.questions : [];
  const optionLetters = ["A", "B", "C", "D", "E", "F"];

  const questionsHtml = questions.map((q) => {
    const questionText = escapePlaceCardHTML(q?.question || "");
    const options = Array.isArray(q?.options) ? q.options : [];
    const optionsHtml = options.length
      ? `<div class="pc-rendered-quiz-options">${options
          .map((opt, idx) => `<span class="pc-rendered-quiz-option"><span class="pc-rendered-quiz-option-label">${escapePlaceCardHTML(optionLetters[idx] || String(idx + 1))}</span><span>${escapePlaceCardHTML(opt)}</span></span>`)
          .join("")}</div>`
      : "";
    return `<li>${questionText}${optionsHtml}</li>`;
  }).join("");

  const answerSource = Array.isArray(cardData?.answerKey) && cardData.answerKey.length
    ? cardData.answerKey
    : questions.map((q, idx) => ({ number: q?.number ?? idx + 1, answer: q?.answer }));

  const answerHtml = answerSource
    .map((entry) => `${escapePlaceCardHTML(entry?.number)}. ${escapePlaceCardHTML(entry?.answer)}`)
    .join(" · ");

  return `
    <div class="pc-rendered-quiz-card">
      <div class="pc-rendered-quiz-head">
        <div class="pc-rendered-quiz-kicker">${escapePlaceCardHTML(kicker)}</div>
        <h3>${title}</h3>
        <p>${subtitle || `${questions.length} spørsmål · fasit nederst`}</p>
      </div>
      <ol class="pc-rendered-quiz-list">
        ${questionsHtml}
      </ol>
      <div class="pc-rendered-quiz-answer-key">
        <strong>${escapePlaceCardHTML(tUI("ui.place.answerKey", "Fasit:"))}</strong> ${answerHtml}
      </div>
    </div>
  `;
}

/**
 * @param {HTMLElement | null} card
 * @param {HTMLImageElement | null} quizImgEl
 * @param {HTMLElement | null} quizContentEl
 * @param {PlaceCardPlace | PlaceCardRecord | null | undefined} place
 * @returns {Promise<void>}
 */
async function setPlaceCardQuizBack(card, quizImgEl, quizContentEl, place) {
  if (!card) return;

  let cardData = null;
  try {
    cardData = await resolvePlaceCardQuizData(place);
  } catch {
    cardData = null;
  }

  // Sjekk at vi fortsatt viser samme sted (unngå race ved raske kortbytter)
  const currentPlaceId = String(card.dataset.currentPlaceId || "").trim();
  const requestedPlaceId = String(place?.id || "").trim();
  if (requestedPlaceId && currentPlaceId && requestedPlaceId !== currentPlaceId) return;

  if (cardData) {
    if (quizContentEl) {
      const signature = JSON.stringify([window.HG_I18N?.getLang?.() || "nb", cardData]);
      if (quizContentEl.dataset.quizCardSignature !== signature || !quizContentEl.querySelector(".pc-rendered-quiz-card")) {
        quizContentEl.innerHTML = renderPlaceCardQuizData(cardData);
        quizContentEl.dataset.quizCardSignature = signature;
      }
      quizContentEl.dataset.placeId = requestedPlaceId;
      quizContentEl.hidden = false;
    }
    if (quizImgEl) {
      quizImgEl.alt = "";
      if (quizImgEl.getAttribute("src")) quizImgEl.removeAttribute("src");
      quizImgEl.style.display = "none";
    }
    card.classList.add("has-quiz-card");
    card.setAttribute("aria-label", tUI("ui.attr.showQuizCard", "Vis quizkort"));
    return;
  }

  // Fallback: eksisterende bildebaserte quizkort
  if (quizContentEl) {
    quizContentEl.innerHTML = "";
    delete quizContentEl.dataset.placeId;
    quizContentEl.hidden = true;
  }
  if (quizImgEl) {
    quizImgEl.style.display = "";
  }
  setPlaceCardQuizImage(card, quizImgEl, place);
}

/**
 * @param {PlaceCardPlace | PlaceCardRecord | null | undefined} place
 * @returns {Promise<boolean>}
 */
window.openPlaceCard = async function (place) {
  const pcStart = performance.now();
  if (window.HG_DEBUG_PLACECARD_PERF === true) console.debug("[placeCard] openPlaceCard", { placeId: place?.id, placeName: place?.name });
  if (!place || !isPlacesDataReady()) {
    hidePlaceCardUntilReady();
    return false;
  }

  const placeId = String(place.id || "").trim();
  if (!placeId) {
    hidePlaceCardUntilReady();
    return false;
  }

  if (window.HGPlaceOpen?.ensure && !window.HGPlaceOpen.has?.(placeId)) {
    const hydratedPlace = await window.HGPlaceOpen.ensure(place);
    if (hydratedPlace && typeof hydratedPlace === "object") place = hydratedPlace;
  } else {
    place = window.HGPlaceOpen?.getPlace?.(placeId) || place;
  }

  // Place-open hydration replaces the lightweight index row with the canonical
  // payload. Apply the active content locale after that replacement so the
  // async payload cannot overwrite an en/es/pt place translation with nb text.
  place = window.HG_I18N?.localizePlace?.(place) || place;

  if (window.DataHub?.loadFullPlace && !PLACE_CARD_PROGRESSIVE_LOADS.full.has(placeId)) {
    PLACE_CARD_PROGRESSIVE_LOADS.full.add(placeId);
    const fullStart = performance.now();
    void window.DataHub.loadFullPlace(placeId, { cache: "default", place })
      .then((fullPlace) => {
        placeCardPerfMark(placeId, "fullPlace loaded", fullStart);
        if (fullPlace && typeof fullPlace === "object") reopenCurrentPlaceCard(placeId, fullPlace);
      })
      .catch((e) => console.warn("[openPlaceCard.loadFullPlace]", e));
  }

  if (!isPlaceCardPlaceComplete(place)) {
    const galleryDialog = document.getElementById("pcMediaGalleryDialog");
    if (isCurrentPlaceCard(placeId) && galleryDialog instanceof HTMLDialogElement && galleryDialog.open && galleryDialog.dataset.placeId === placeId) return false;
    hidePlaceCardUntilReady();
    return false;
  }
  if (!Array.isArray(window.LESESPOR) && window.DataHub?.loadLesespor && !PLACE_CARD_PROGRESSIVE_LOADS.lesespor.has(placeId)) {
    PLACE_CARD_PROGRESSIVE_LOADS.lesespor.add(placeId);
    const lesesporStart = performance.now();
    void /** @type {any} */ (window.DataHub.loadLesespor)({ cache: "default" })
      .then(() => { placeCardPerfMark(placeId, "lesespor loaded", lesesporStart); reopenCurrentPlaceCard(placeId, place); })
      .catch((e) => console.warn("[openPlaceCard.loadLesespor]", e));
  }

  const tt = tUI;

  // 🎓 Learning: mark seen for place-emner
   if (window.KnowledgeLearning && Array.isArray(place.emne_ids)) {
    place.emne_ids.forEach(emneId => {
     window.KnowledgeLearning.setSeen(emneId);
    });
   }

const card = document.getElementById("placeCard");
const frontCardFlipEl = document.getElementById("pcFrontCardFlip");
const frontImgEl = /** @type {HTMLImageElement|null} */ (document.getElementById("pcFrontImage"));
const quizCardImgEl = /** @type {HTMLImageElement|null} */ (document.getElementById("pcQuizCardImage"));
const quizCardContentEl = document.getElementById("pcQuizCardContent");
const headerHeroEl = document.getElementById("pcHeaderHero");
const headerImgEl = /** @type {HTMLImageElement|null} */ (document.getElementById("pcHeaderImage"));
const titleEl    = document.getElementById("pcTitle");
const favoriteBtn = document.getElementById("pcFavorite");
const metaEl     = document.getElementById("pcMeta");
const descEl     = document.getElementById("pcDesc");
const lesesporEl = document.getElementById("pcLesespor");

const peopleIcon          = document.getElementById("pcPeopleIcon");
const fortellingerIcon    = document.getElementById("pcFortellingerIcon");
// Legacy DOM hooks only: Wonderkammer is no longer a canonical PlaceCard round,
// but older templates/debug harnesses may still expose these nodes defensively.
const wonderkammerIcon    = document.getElementById("pcWonderkammerIcon");
const badgesIcon          = document.getElementById("pcBadgesIcon");
const natureIcon          = document.getElementById("pcNatureIcon");
const playIcon            = document.getElementById("pcPlayIcon");
const trainingIcon        = document.getElementById("pcTrainingIcon");
const forNaIcon           = document.getElementById("pcForNaIcon");
const routesIcon          = document.getElementById("pcRoutesIcon");
const tasksIcon           = document.getElementById("pcTasksIcon");
// Legacy DOM hook only: observations are not a canonical round in the registry.
const observationsIcon    = document.getElementById("pcObservationsIcon");
const civicationStoreIcon = document.getElementById("pcCivicationStoreIcon");
const brandsIcon          = document.getElementById("pcBrandsIcon");
const leksikonIcon        = document.getElementById("pcLeksikonIcon");
const worksIcon           = document.getElementById("pcWorksIcon");
  
const previousPlaceId = String(card.dataset.currentPlaceId || "").trim();
const nextPlaceId = String(place.id || "").trim();
const samePlace = previousPlaceId && previousPlaceId === nextPlaceId;
if (!samePlace) {
  frontCardFlipEl?.dispatchEvent(new Event("hg:quiz-expanded-close"));
  frontCardFlipEl?.classList.remove("is-flipped");
  const scrollBody = card.querySelector(".pc-body");
  if (scrollBody instanceof HTMLElement) scrollBody.scrollTop = 0;
}
card.dataset.currentPlaceId = nextPlaceId;
bindPlaceCardQuizFlip(frontCardFlipEl, quizCardImgEl);
  
const iconsWrap = card ? card.querySelector(".pc-icons-quad") : null;

const peopleEl          = document.getElementById("pcPeopleList");
const fortellingerEl    = document.getElementById("pcFortellingerList");
// Legacy list hook only; Wonderkammer content is surfaced through Leksikon.
const wonderkammerEl    = document.getElementById("pcWonderkammerList");
const badgesEl          = document.getElementById("pcBadgesList");
const natureEl          = document.getElementById("pcNatureList");
const playEl            = document.getElementById("pcPlayList");
const trainingEl        = document.getElementById("pcTrainingList");
const forNaEl            = document.getElementById("pcForNaList");
const routesEl          = document.getElementById("pcRoutesList");
const tasksEl           = document.getElementById("pcTasksList");
// Legacy list hook only; observations are not a canonical round in the registry.
const observationsEl    = document.getElementById("pcObservationsList");
const civicationStoreEl = document.getElementById("pcCivicationStoreList");
const brandsEl          = document.getElementById("pcBrandsList");
const leksikonEl        = document.getElementById("pcLeksikonList");
const worksEl           = document.getElementById("pcWorksList");

const eventsBox         = document.getElementById("pcEventsBox");
  
const btnInfo   = document.getElementById("pcInfo");
const btnQuiz   = document.getElementById("pcQuiz");
const btnUnlock = /** @type {HTMLButtonElement|null} */ (document.getElementById("pcUnlock"));
const btnRoute  = document.getElementById("pcRoute");
const btnNote   = document.getElementById("pcNote");
const btnObs    = document.getElementById("pcObserve");
const btnClose  = document.getElementById("pcClose");

    // ------------------------------------------------------------
  // FIX: Ikke la ikon-klikk boble opp og lukke/kollapse placeCard
  // + Toggle lister uten å påvirke kortet
  // (bindes kun én gang)
  // ------------------------------------------------------------
if (!card.dataset.pcIconsBound) {
  card.dataset.pcIconsBound = "1";

  const closeAllLists = () => {
    peopleEl?.classList.remove("is-open");
    fortellingerEl?.classList.remove("is-open");
    wonderkammerEl?.classList.remove("is-open");
    badgesEl?.classList.remove("is-open");
    natureEl?.classList.remove("is-open");
    playEl?.classList.remove("is-open");
    trainingEl?.classList.remove("is-open");
    forNaEl?.classList.remove("is-open");
    routesEl?.classList.remove("is-open");
    tasksEl?.classList.remove("is-open");
    observationsEl?.classList.remove("is-open");
    civicationStoreEl?.classList.remove("is-open");
    brandsEl?.classList.remove("is-open");
    leksikonEl?.classList.remove("is-open");
    worksEl?.classList.remove("is-open");
  };

  const bindRoundPopup = (iconEl, listEl, title, kind) => {
  const openRoundPopup = async (e) => {
    if (e?.type === "keydown" && !["Enter", " "].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();

    closeAllLists();

    const currentPlaceId = String(card?.dataset?.currentPlaceId || "").trim();
    const currentPlace = /** @type {PlaceCardPlace} */ ((Array.isArray(window.PLACES) ? window.PLACES : []).find(
      p => String(p?.id || "").trim() === currentPlaceId
    ) || place);

    if (kind === "leksikon") {
      if (currentPlaceId && typeof window.HGLeksikon?.openPlace === "function") {
        void window.HGLeksikon.openPlace(currentPlaceId);
      } else {
        window.showToast?.("Leksikon er ikke lastet ennå");
      }
      return;
    }

    // Legacy: If an older template still binds a route round, open the separate route flow.
    if (kind === "routes") {
      if (typeof window.showNavRouteToPlace === "function") {
        void window.showNavRouteToPlace(currentPlace || place);
      } else if (typeof window.showRouteTo === "function") {
        window.showRouteTo(currentPlace || place);
      } else if (typeof window.setLeftPanelMode === "function") {
        window.setLeftPanelMode("routes");
        if (typeof window.renderLeftRoutesList === "function") void window.renderLeftRoutesList();
      } else {
        window.showToast?.("Rute-funksjon ikke lastet");
      }
      return;
    }

    const htmlBase = (listEl && listEl.innerHTML && listEl.innerHTML.trim())
      ? listEl.innerHTML
      : `<div class="pc-empty">Ingen innhold ennå</div>`;

    let html = htmlBase;
    if (kind === "badges") {
      const placeBadge = getBadgeForPlace(currentPlace || place || {}, getBadgesSource());
      const mainBadgeLabel = placeBadge?.name || placeBadge?.title || placeBadge?.id
        || String((currentPlace || place)?.category || "Ukjent fagområde");
      const relevantSubcategories = getRelevantBadgeSubcategories(currentPlace || place || {}, placeBadge);
      const subcategoryItems = relevantSubcategories.length
        ? relevantSubcategories.map((subId) => {
            const imagePath = String(placeBadge?.subBadgeImages?.[subId] || "");
            const thumb = imagePath.startsWith("bilder/merker/") && imagePath.endsWith(".webp")
              ? `<img class="pc-underbadge-thumb" src="${escapePlaceCardHTML(imagePath)}" alt="">`
              : "";
            return `<span class="pc-badges-chip">${thumb}${escapePlaceCardHTML(formatSubcategoryLabel(subId, placeBadge))}</span>`;
          }).join("")
        : `<div class="pc-badges-empty">Ingen stedsspesifikke underbadges registrert ennå</div>`;

      const timeInfo = (typeof window.HGTimeResolver?.resolvePlaceTime === "function")
        ? window.HGTimeResolver.resolvePlaceTime(currentPlace || place || {})
        : null;
      const yearText = Number.isFinite(timeInfo?.year) ? String(timeInfo.year) : "Ikke registrert";
      const epokeText = String(timeInfo?.epokeLabel || "").trim() || "Ikke registrert";
      const isZeitgeist = Boolean(timeInfo?.isZeitgeist);

      const emner = await getRelevantPlaceEmner(currentPlace || place || {});
      const emnerItems = emner.length
        ? emner.map((emne) => {
            const label = emne.shortLabel || emne.title || emne.id;
            const definition = emne.definition
              ? `<div class="pc-badges-topic-definition">${emne.definition}</div>`
              : "";
            return `
              <article class="pc-badges-topic">
                <div class="pc-badges-topic-title">${label}</div>
                ${definition}
              </article>
            `;
          }).join("")
        : `<div class="pc-badges-empty">Ingen emner registrert ennå</div>`;

      html = `
        <div class="pc-badges-profile">
          <section class="pc-badges-section">
            <h3 class="pc-badges-section-title">Fagområde</h3>
            <div class="pc-badges-main">${mainBadgeLabel}</div>
            <div class="pc-badges-empty">Stedets faglige hovedkategori</div>
          </section>

          <section class="pc-badges-section">
            <h3 class="pc-badges-section-title">Tid og epoke</h3>
            <div class="pc-badges-time-grid">
              <div><span class="pc-badges-time-label">År</span><span class="pc-badges-time-value">${yearText}</span></div>
              <div><span class="pc-badges-time-label">Epoke</span><span class="pc-badges-time-value">${epokeText}</span></div>
            </div>
            ${isZeitgeist ? `<div class="pc-badges-empty">Zeitgeist: Nåtid / siste epoke</div>` : ""}
          </section>

          <section class="pc-badges-section">
            <h3 class="pc-badges-section-title">Underbadges</h3>
            <div class="pc-badges-chip-list">${subcategoryItems}</div>
          </section>

          <section class="pc-badges-section">
            <h3 class="pc-badges-section-title">Emner</h3>
            <div class="pc-badges-topic-list">${emnerItems}</div>
          </section>
        </div>
      `;
    }

    if (kind === "fortellinger" && currentPlaceId) {
      if (typeof window.HGStories?.openPlace === "function") {
        void window.HGStories.openPlace(currentPlaceId).catch((err) => {
          console.warn("[HGStories.openPlace]", err);
          if (typeof window.showPlaceCardRoundPopup === "function") {
            window.showPlaceCardRoundPopup({
              title,
              subtitle: currentPlace?.name || "",
              html: `<div class="pc-empty">Fortellinger lastes ikke ennå</div>`,
              place: currentPlace,
              kind
            });
          }
        });
        return;
      }

      html = `<div class="pc-empty">Fortellinger lastes ikke ennå</div>`;
    }

    if (kind === "tasks") html = renderPlaceCardTasksProfile(currentPlace || place);
    if (kind === "observations") html = `<div class="pc-empty">Ingen observasjoner ennå</div>`;
    if (kind === "works") html = renderPlaceCardWorks(currentPlace || place);
    if (kind === "nature") html = renderPlaceCardNatureProfile(currentPlace || place);
    if (kind === "play") html = `<div class="pc-empty">Ingen lekeforslag ennå</div>`;
    if (kind === "training") html = `<div class="pc-empty">Ingen treningsinnhold ennå</div>`;
    if (kind === "før_nå") html = renderPlaceCardForNa(currentPlace || place);

    if (typeof window.showPlaceCardRoundPopup === "function") {
      window.showPlaceCardRoundPopup({
        title,
        subtitle: currentPlace?.name || "",
        html,
        place: currentPlace,
        kind
      });
    }
  };
  iconEl?.addEventListener("click", openRoundPopup);
  iconEl?.addEventListener("keydown", openRoundPopup);
};

iconsWrap?.addEventListener("click", (e) => {
  e.stopPropagation();
});

bindRoundPopup(peopleIcon, peopleEl, "People", "people");
bindRoundPopup(fortellingerIcon, fortellingerEl, "Fortellinger", "fortellinger");
bindRoundPopup(wonderkammerIcon, wonderkammerEl, "Wonderkammer", "wonderkammer");
bindRoundPopup(badgesIcon, badgesEl, "Badges", "badges");
bindRoundPopup(natureIcon, natureEl, "Natur", "nature");
bindRoundPopup(playIcon, playEl, "Lek", "play");
bindRoundPopup(trainingIcon, trainingEl, "Trening", "training");
bindRoundPopup(forNaIcon, forNaEl, "Før / nå", "før_nå");
bindRoundPopup(routesIcon, routesEl, "Ruter", "routes");
bindRoundPopup(tasksIcon, tasksEl, "Oppgaver", "tasks");
bindRoundPopup(observationsIcon, observationsEl, "Observasjoner", "observations");
bindRoundPopup(civicationStoreIcon, civicationStoreEl, "Civication Store", "civication");
bindRoundPopup(brandsIcon, brandsEl, "Brands", "brands");
bindRoundPopup(leksikonIcon, leksikonEl, "Leksikon", "leksikon");
bindRoundPopup(worksIcon, worksEl, "Verk", "works");

peopleEl?.addEventListener("click", (e) => e.stopPropagation());
fortellingerEl?.addEventListener("click", (e) => e.stopPropagation());
wonderkammerEl?.addEventListener("click", (e) => e.stopPropagation());
badgesEl?.addEventListener("click", (e) => e.stopPropagation());
natureEl?.addEventListener("click", (e) => e.stopPropagation());
playEl?.addEventListener("click", (e) => e.stopPropagation());
trainingEl?.addEventListener("click", (e) => e.stopPropagation());
forNaEl?.addEventListener("click", (e) => e.stopPropagation());
routesEl?.addEventListener("click", (e) => e.stopPropagation());
tasksEl?.addEventListener("click", (e) => e.stopPropagation());
observationsEl?.addEventListener("click", (e) => e.stopPropagation());
civicationStoreEl?.addEventListener("click", (e) => e.stopPropagation());
brandsEl?.addEventListener("click", (e) => e.stopPropagation());
leksikonEl?.addEventListener("click", (e) => e.stopPropagation());
worksEl?.addEventListener("click", (e) => e.stopPropagation());
}

// --- pc-actions: ikonmodus (kun på smale skjermer) ---
const isNarrow = window.matchMedia && window.matchMedia("(max-width: 520px)").matches;

const setPcIcon = (btn, icon, label) => {
  if (!btn) return;
  btn.textContent = icon;
  btn.setAttribute("aria-label", label);
  btn.title = label;
  btn.classList.add("pc-iconbtn");
};

const setPcText = (btn, text) => {
  if (!btn) return;
  btn.textContent = text;
  btn.setAttribute("aria-label", text);
  btn.title = text;
  btn.classList.remove("pc-iconbtn");
};

/**
 * @param {HTMLElement | null} el
 * @param {string} emoji
 * @param {number | string | null} [count] Tom streng/null skjuler tallet.
 * @returns {void}
 */
const setRoundLabel = (el, emoji, count = 0) => {
  if (!el) return;
  // Null er en lastet, tom samling – ikke en verdi som skal dominere kortet visuelt.
  // Selve samlingsflaten og ikonet beholdes slik at 2 × 2-komposisjonen alltid er full.
  const hasCount = !(count === "" || count == null || Number(count) === 0);
  el.innerHTML = `
    <div class="pc-round-label">
      <span class="pc-round-emoji">${emoji}</span>
      ${hasCount ? `<span class="pc-round-count">${count}</span>` : ""}
    </div>
  `;
};

/**
 * @param {HTMLElement | null} el
 * @param {string} src
 * @param {string} alt
 * @param {string} fallbackEmoji
 * @param {number} count
 * @returns {void}
 */
const setRoundPreview = (el, src, alt, fallbackEmoji, count) => {
  if (!el) return;
  if (!src) {
    setRoundLabel(el, fallbackEmoji, count);
    el.dataset.roundReady = "false";
    return;
  }
  el.innerHTML = `<img src="${escapePlaceCardHTML(src)}" class="pc-person-img" alt="${escapePlaceCardHTML(alt)}">`;
  el.dataset.roundReady = "true";
  el.querySelector("img")?.addEventListener("error", () => {
    setRoundLabel(el, fallbackEmoji, count);
    el.dataset.roundReady = "false";
  }, { once:true });
};

if (isNarrow) {
  setPcIcon(btnInfo,  "ℹ️", tt("ui.place.moreInfo", "Mer info"));
  setPcText(btnQuiz,  tt("ui.place.takeQuiz", "Ta quiz"));
  setPcText(btnRoute, tt("ui.place.route", "Rute"));
  setPcIcon(btnObs,   "👁️", tt("ui.place.observe", "Observer"));
  setPcIcon(btnNote,  "📝", tt("ui.place.note", "Notat"));
  setPcIcon(btnClose, "✕",  tt("ui.quiz.close", "Lukk"));
} else {
  setPcText(btnInfo,  tt("ui.place.moreInfo", "Mer info"));
  setPcText(btnQuiz,  tt("ui.place.takeQuiz", "Ta quiz"));
  // btnUnlock settes lenger nede av unlock-UI – la den være
  setPcText(btnRoute, tt("ui.place.route", "Rute"));
  setPcText(btnObs,   tt("ui.place.observe", "Observer"));
  setPcText(btnNote,  tt("ui.place.note", "Notat"));
  setPcText(btnClose, tt("ui.quiz.close", "Lukk"));
}

if (btnClose) {
  btnClose.textContent = "";
  btnClose.setAttribute("aria-label", tt("ui.attr.minimize", "Minimer"));
  btnClose.title = tt("ui.attr.minimize", "Minimer");
  btnClose.classList.add("pc-iconbtn");
}

if (!card) return;

  // Smooth “skifte sted”
  if (!samePlace) card.classList.add("is-switching");

  // Basic content: place.image is the landscape place photo; frontImage stays the collectible card art.
  if (headerHeroEl && headerImgEl) {
    if (headerImgEl.dataset.pcHeaderEventsBound !== "1") {
      headerImgEl.dataset.pcHeaderEventsBound = "1";
      headerImgEl.addEventListener("load", () => {
        headerHeroEl.classList.toggle("has-image", headerImgEl.naturalWidth > 0);
      });
      headerImgEl.addEventListener("error", () => {
        headerHeroEl.classList.remove("has-image", "has-photo-source");
        headerImgEl.removeAttribute("src");
      });
    }
    headerHeroEl.classList.remove("has-image");
    headerHeroEl.classList.toggle("has-photo-source", Boolean(String(place.image || "").trim()));
    setPlaceCardImgSrcStable(headerImgEl, place.image || "");
    if (headerImgEl.complete && headerImgEl.naturalWidth > 0) {
      headerHeroEl.classList.add("has-image");
    }
  }
  renderPlaceCardPhotoCaption(headerHeroEl?.querySelector(".pc-heading-content") || null, place.imageMeta);
  renderPlaceCardGallery(headerHeroEl?.querySelector(".pc-heading-content") || null, place.mediaGallery, nextPlaceId);
  // The editor chooses focal points per surface. Never carry one place's
  // inline position into the next place when a player switches cards.
  const imageComposition = /** @type {{ portraitPosition?: string, heroPosition?: string, portraitFit?: string }} */ (place.imageComposition || {});
  const mediaPosition = (position) => {
    const parts = String(position || "").trim().match(/^(\d{1,3})%\s+(\d{1,3})%$/);
    return parts && Number(parts[1]) <= 100 && Number(parts[2]) <= 100
      ? `${parts[1]}% ${parts[2]}%` : "50% 50%";
  };
  if (frontImgEl) {
    frontImgEl.style.objectPosition = mediaPosition(imageComposition.portraitPosition);
    frontImgEl.style.setProperty("--hg-place-media-position", mediaPosition(imageComposition.portraitPosition));
    // Only opt-in portrait crops use cover. Reset when switching places.
    frontImgEl.style.objectFit = imageComposition.portraitFit === "cover" ? "cover" : "";
  }
  if (headerImgEl) {
    headerImgEl.style.objectPosition = mediaPosition(imageComposition.heroPosition);
    headerImgEl.style.setProperty("--hg-place-media-position", mediaPosition(imageComposition.heroPosition));
  }
  setPlaceCardImgSrcStable(frontImgEl, place.frontImage || place.cardImage || place.image || "");
  setPlaceCardQuizImage(frontCardFlipEl, quizCardImgEl, place);
  const quizStart = performance.now();
  void setPlaceCardQuizBack(frontCardFlipEl, quizCardImgEl, quizCardContentEl, place)
    .then(() => placeCardPerfMark(placeId, "quiz loaded", quizStart))
    .catch((e) => console.warn("[openPlaceCard.quiz]", e));
  // ---- MINI PREVIEW BILDE ----
  const miniImgEl = /** @type {HTMLImageElement|null} */ (document.getElementById("pcMiniImg"));
  setPlaceCardImgSrcStable(miniImgEl, frontImgEl?.getAttribute("src") || String(place.image ?? ""));
  
  if (titleEl) {
    titleEl.textContent = String(place.name || "");
    const hasLongPhoneTitle = (place.id === "arbeidersamfunnets_plass" || place.id === "statsministerboligen")
      && window.matchMedia("(max-width: 520px)").matches;
    titleEl.style.fontSize = hasLongPhoneTitle ? "clamp(16px, 4.5vw, 20px)" : "";
    titleEl.style.letterSpacing = hasLongPhoneTitle ? "-.045em" : "";
  }
  if (favoriteBtn) {
    const updatePlaceCardFavorite = () => {
      const active = !!window.HGFavoritePlaces?.has?.(place.id);
      favoriteBtn.classList.toggle("is-active", active);
      favoriteBtn.textContent = active ? "★" : "☆";
      const label = active ? "Fjern favoritt" : "Legg til favoritt";
      favoriteBtn.setAttribute("aria-label", label);
      favoriteBtn.title = label;
    };
    updatePlaceCardFavorite();
    favoriteBtn.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      window.HGFavoritePlaces?.toggle?.(place.id);
      updatePlaceCardFavorite();
      window.HGPlaceCardStatusSurface?.render?.(place);
      if (typeof window.rerenderActiveLeftPanelMode === "function") {
        window.rerenderActiveLeftPanelMode();
      } else if (typeof window.renderNearbyPlaces === "function") {
        window.renderNearbyPlaces();
      }
    };
  }
  const coordinateTrust = typeof window.HGCoordinateTrust?.getCoordinateTrust === "function"
    ? window.HGCoordinateTrust.getCoordinateTrust(place)
    : (typeof window.HGMap?.getCoordinateTrust === "function" ? window.HGMap.getCoordinateTrust(place) : (place.coordinateTrust || "unknown"));
  place.coordinateTrust = coordinateTrust;
  if (card) card.dataset.coordinateTrust = String(coordinateTrust || "unknown");

  // The reused card must never retain the preceding place's badge color.
  if (card) {
    const editorialAccent = placeCardEditorialBadgeAccent(getBadgeForPlace(place, getBadgesSource())?.color);
    if (editorialAccent) card.style.setProperty("--pc-editorial-badge-accent", editorialAccent);
    else card.style.removeProperty("--pc-editorial-badge-accent");
  }

  const categoryLabel = (window.CATEGORY_LIST || []).find(c => String(c?.id || "").trim() === String(place.category || "").trim())?.name || place.category || "";
  const sportProfile = /** @type {any} */ ((place?.category === "sport" && place?.sport_profile && typeof place.sport_profile === "object") ? place.sport_profile : null);
  if (metaEl) {
    const metaLines = [categoryLabel];
    if (sportProfile && sportProfile.groundhopper_relevant !== false) {
      const sports = Array.isArray(sportProfile.sports) ? sportProfile.sports.filter(Boolean).slice(0, 3).join(", ") : "";
      const venueKind = String(sportProfile.venue_kind || "").trim();
      const clubs = Array.isArray(sportProfile.clubs_or_teams) ? sportProfile.clubs_or_teams.filter(Boolean).slice(0, 3).join(" / ") : "";
      metaLines.push("Groundhopper-sted");
      if (sports) metaLines.push(`Sport: ${sports}`);
      if (venueKind) metaLines.push(`Type: ${venueKind}`);
      if (clubs) metaLines.push(`Klubb/spor: ${clubs}`);
    }
    const lineNodes = metaLines.map((line, index) => {
      const row = document.createElement(index === 0 ? "button" : "div");
      if (index === 0) {
        row.className = "pc-category-meta";
        row.setAttribute("type", "button");
        row.setAttribute("aria-label", `Åpne fagområde og epoke for ${String(place.name || "stedet")}`);
        row.title = "Åpne fagområde og epoke";
        row.onclick = (event) => {
          event.preventDefault();
          event.stopPropagation();
          badgesIcon?.click();
        };
      }
      row.textContent = String(line || "");
      return row;
    });
    if (coordinateTrust === "review" || coordinateTrust === "unknown") {
      const qaRow = document.createElement("div");
      qaRow.className = "pc-coordinate-trust-note";
      qaRow.dataset.coordinateTrust = coordinateTrust;
      qaRow.textContent = "Koordinat trenger kontroll";
      lineNodes.push(qaRow);
    }
    metaEl.replaceChildren(...lineNodes);
    // Progressive data loads kan åpne samme kort på nytt og erstatter da
    // innholdet i #pcMeta. Be begge metadata-runtimeene rendere etter hver
    // replaceChildren, slik at epoke og status aldri forsvinner.
    void window.HGPlaceCardEpoke?.render?.(place);
    window.HGPlaceCardStatusSurface?.render?.(place);
  }
  if (descEl)  descEl.textContent  = String(place.desc || "");
  if (lesesporEl) lesesporEl.innerHTML = "";

  // (valgfritt men nyttig): beregn avstand live for NextUp hvis mulig
  try {
    const pos = (typeof window.getPos === "function") ? window.getPos() : null;
    if (pos && typeof window.distMeters === "function") {
      const getTargets = (typeof window.getPlaceDistanceTargets === "function")
        ? window.getPlaceDistanceTargets
        : null;
      const targets = getTargets ? getTargets(place) : [{ lat: place.lat, lon: place.lon }];
      let best = Infinity;
      for (const target of targets) {
        const d = window.distMeters(pos, { lat: target.lat, lon: target.lon });
        if (Number.isFinite(d) && d < best) best = d;
      }
      if (Number.isFinite(best)) place._d = best;
    }
  } catch {}

  // --- PERSONER (robust: støtter både PEOPLE og window.PEOPLE) ---
  const PEOPLE_LIST =
    (typeof PEOPLE !== "undefined" && Array.isArray(PEOPLE)) ? PEOPLE :
    (Array.isArray(window.PEOPLE) ? window.PEOPLE : []);

  const persons = getPeopleForPlace(place.id);
  if (!window.HGAhaMusic?.state?.loaded && !PLACE_CARD_PROGRESSIVE_LOADS.music.has(placeId)) {
    PLACE_CARD_PROGRESSIVE_LOADS.music.add(placeId);
    void window.HGAhaMusic?.load?.()
      .then(() => { placeCardPerfMark(placeId, "music loaded", pcStart); reopenCurrentPlaceCard(placeId, place); })
      .catch((e) => console.warn("[openPlaceCard.music]", e));
  }
  const music = window.HGAhaMusic?.state?.loaded ? window.HGAhaMusic?.getForPlace?.(place.id) : null;

  const musicUnlockables = window.HGAhaMusic?.getUnlockableObjectsForPlace?.(String(place.id || "")) || { artists: [], tracks: [] };
  const musicCount = (musicUnlockables.artists?.length || 0) + (musicUnlockables.tracks?.length || 0);

  // --- FLORA (place.flora = ["flora_id", ...]) ---
  let FLORA_LIST =
    (typeof FLORA !== "undefined" && Array.isArray(FLORA)) ? FLORA :
    (Array.isArray(window.FLORA) ? window.FLORA : []);

  // Hvis flora ikke er lastet globalt ennå: last via DataHub og cache på window.FLORA
  if (!FLORA_LIST.length && window.DataHub?.loadNature && !PLACE_CARD_PROGRESSIVE_LOADS.nature.has(placeId)) {
    PLACE_CARD_PROGRESSIVE_LOADS.nature.add(placeId);
    const natureStart = performance.now();
    void window.DataHub.loadNature()
      .then(() => { placeCardPerfMark(placeId, "nature loaded", natureStart); reopenCurrentPlaceCard(placeId, place); })
      .catch((e) => console.warn("[openPlaceCard.nature]", e));
  }
  if (Array.isArray(window.FLORA)) FLORA_LIST = window.FLORA;

  const floraIds = Array.isArray(place.flora) ? place.flora : [];
  const floraHere = floraIds
    .map(id => FLORA_LIST.find(a => String(a?.id || "").trim() === String(id || "").trim()))
    .filter(Boolean);
  
// --- MiniProfile: send TriNext + Fordi ---
try {
  const completedQuiz = hasCompletedQuiz(place.id);
  const isVisited = !!(window.visited && window.visited[/** @type {string} */ (place.id)]);
  const cat = place.category || "";

  const because = [];
  if (cat) because.push(cat);
  because.push(completedQuiz ? "quiz fullført" : "quiz ikke tatt");
  because.push(isVisited ? "låst opp" : "ikke låst opp");
  if (persons.length) because.push(tfUI("ui.place.peopleHereCount", "{count} personer her", { count: persons.length }));
  const becauseLine = because.join(" • ");

  const nearbyPlaces = Array.isArray(window.NEARBY_PLACES) ? window.NEARBY_PLACES : [];

  window.dispatchEvent(new CustomEvent("hg:mpNextUp", {
    detail: { tri: null, becauseLine }
  }));

  if (window.HGNavigator && typeof window.HGNavigator.buildForPlace === "function" && !PLACE_CARD_PROGRESSIVE_LOADS.nav.has(placeId)) {
    PLACE_CARD_PROGRESSIVE_LOADS.nav.add(placeId);
    void window.HGNavigator.buildForPlace(place, { nearbyPlaces, personsHere: persons })
      .then((tri) => {
        if (!isCurrentPlaceCard(placeId)) return;
        window.dispatchEvent(new CustomEvent("hg:mpNextUp", { detail: { tri, becauseLine } }));
      })
      .catch((e) => console.warn("[mpNextUp]", e));
  }
} catch (e) {
  console.warn("[mpNextUp]", e);
}

 
  
  
// --- PEOPLE LIST ---
if (peopleEl) {
  const popupPersons = Array.isArray(persons) ? persons : [];
  const personIdsInList = new Set(popupPersons.map(p => String(p?.id || "").trim()).filter(Boolean));
  const placeId = String(place?.id || "").trim();
  const peopleById = new Map(PEOPLE_LIST.map(p => /** @type {[string, any]} */ ([String(p?.id || "").trim(), p])).filter(([id]) => id));
  const placesList = Array.isArray(window.PLACES) ? window.PLACES : [];
  const placesById = new Map(placesList.map(p => /** @type {[string, any]} */ ([String(p?.id || "").trim(), p])).filter(([id]) => id));

  const placeRels = (typeof getRelationsForPlace === "function") ? getRelationsForPlace(place.id) : [];
  const curatedPlaceRels = (typeof filterCuratedRels === "function") ? filterCuratedRels(placeRels) : placeRels;

  const readableValue = (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value !== "string") return "";
    const txt = value.trim();
    if (!txt) return "";
    const low = txt.toLowerCase();
    if (low === "undefined" || low === "null" || low === "[object object]") return "";
    return txt;
  };

  const prettifyToken = (value) => readableValue(value).replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();

  const relationMetaValue = (r) => [
    r?.description,
    r?.note,
    r?.why,
    r?.type,
    r?.kind,
    r?.category,
    r?.relation
  ].map(prettifyToken).find(Boolean) || "";

  const relationChipValue = (r) => {
    const base = [r?.type, r?.kind, r?.category].map(prettifyToken).find(Boolean);
    return base ? base.toUpperCase() : tt("ui.place.relationFallback", "RELASJON");
  };

  const getRelationDisplayModel = (r) => {
    const fromId = String(r?.fromId || r?.from_id || r?.sourceId || r?.source_id || "").trim();
    const toId = String(r?.toId || r?.to_id || r?.targetId || r?.target_id || "").trim();
    const fromType = String(r?.fromType || r?.from_type || "").trim();
    const toType = String(r?.toType || r?.to_type || "").trim();
    const placeRelId = String(r?.placeId || r?.place_id || r?.place || "").trim();
    const personRelId = String(r?.personId || r?.person_id || r?.person || "").trim();

    const resolveName = (id, typeHint = "") => {
      const t = String(typeHint || "").trim();
      if (!id) return "";
      if (t === "person") return String(peopleById.get(id)?.name || "").trim();
      if (t === "place") return String(placesById.get(id)?.name || "").trim();
      return String(peopleById.get(id)?.name || placesById.get(id)?.name || "").trim();
    };

    let aId = fromId || placeId;
    let bId = toId || personRelId || placeRelId;
    let aName = resolveName(aId, fromType) || (aId === placeId ? String(place?.name || "").trim() : "");
    let bName = resolveName(bId, toType);

    if (!bName && personRelId) bName = resolveName(personRelId, "person");
    if (!bName && placeRelId && placeRelId !== placeId) bName = resolveName(placeRelId, "place");

    const label = [r?.label, r?.title, r?.name].map(readableValue).find(Boolean) || "";
    const placeName = readableValue(place?.name) || "";
    const title = label || ((aName && bName) ? `${aName} ↔ ${bName}` : ((placeName && bName) ? `${placeName} ↔ ${bName}` : ""));
    const meta = relationMetaValue(r);
    const chip = relationChipValue(r);

    const key = String(r?.id || "").trim() || [
      String(r?.fromId || r?.from_id || r?.sourceId || r?.source_id || "").trim(),
      String(r?.toId || r?.to_id || r?.targetId || r?.target_id || "").trim(),
      String(r?.type || r?.relation || r?.kind || "").trim(),
      String(r?.label || r?.title || r?.name || "").trim()
    ].join("|");

    return { key, title, meta, chip };
  };

  const renderRelationCard = (display) => `
    <article class="pc-relation-card">
      <div class="pc-relation-chip">${display.chip}</div>
      <div class="pc-relation-title">${display.title}</div>
      ${display.meta ? `<div class="pc-relation-meta">${display.meta}</div>` : ""}
    </article>
  `;

  const renderRelationCards = () => {
    const relationCards = [];
    const relationSeen = new Set();

    curatedPlaceRels.forEach(r => {
      const display = getRelationDisplayModel(r);
      if (!display.key || relationSeen.has(display.key) || !display.title) return;
      relationSeen.add(display.key);
      relationCards.push(renderRelationCard(display));
    });

    if (!relationCards.length) return "";
    return `
      <section class="pc-relations-section">
        <h4 class="pc-relations-heading">Relasjoner</h4>
        <div class="pc-relations-list">
          ${relationCards.join("")}
        </div>
      </section>
    `;
  };

  const allPeopleRows = [...popupPersons];

  const peopleHtml = allPeopleRows
    .map(p => {
      // Rundingen er en kort inngang til personprofilen. Den fulle popupDesc-en
      // eies av personpopupen og skal ikke brukes som teaser her.
      const personDesc = String(p.desc || "").trim();
      const personImage = String(p.cardImage || p.imageCard || p.image || "").trim();
      const isIllustration = Boolean(personImage) && (p?.imageMeta?.assetKind === "illustration" || p?.imageKind === "illustration" || p?.imageMeta?.mediaType === "editorial_illustration" || p?.imageMeta?.source === "history_go_editorial_illustration");
      const imageAlt = isIllustration ? `Illustrasjon av ${p.name || "person"}` : (p.name || "");

      return `
        <button class="pc-person" data-person="${escapePlaceCardHTML(p.id)}">
          ${personImage ? `<img src="${escapePlaceCardHTML(personImage)}" class="pc-person-img" alt="${escapePlaceCardHTML(imageAlt)}">` : ""}
          <div class="pc-person-meta">
            <div class="pc-person-name-row">
              <span class="pc-person-name">${escapePlaceCardHTML(p.name || "")}</span>
              ${p.year ? `<span class="pc-person-year">${escapePlaceCardHTML(p.year)}</span>` : ""}
            </div>
            ${isIllustration ? `<div class="pc-person-image-kind">Illustrasjon</div>` : ""}
            ${personDesc ? `<div class="pc-person-desc">${escapePlaceCardHTML(personDesc)}</div>` : ""}
          </div>
        </button>
      `;
    })
    .join("");

  const relationTextHtml = renderRelationCards();

  peopleEl.innerHTML =
    (peopleHtml || relationTextHtml)
      ? `${peopleHtml}${relationTextHtml}`
      : `<div class="pc-empty">Ingen personer ennå</div>`;

  peopleEl.querySelectorAll("[data-person]").forEach((/** @type {HTMLElement} */ btn) => {
    btn.onclick = () => {
      const pr = PEOPLE_LIST.find(x => x.id === btn.dataset.person);
      if (pr) window.showPersonPopup?.(pr);
    };
  });
}

if (peopleEl) {
  // Klikk på CTA-en håndteres av HG_SpotmeetingUI sin delegerte click-handler
  // (data-hg-spotmeeting-open) og åpner canonical Kunnskapsmøte-sheet.
  peopleEl.insertAdjacentHTML("beforeend", renderHGSpotmeetingPlaceCardSection(place));
}
window.HG_SocialDemoAdapter?.attachToPlaceCard?.(peopleEl || card, place);

// People-previewet velger første bildeklare person uten å filtrere popupinnholdet.
if (peopleIcon) {
  const p0 = persons?.find(person => person?.cardImage || person?.imageCard || person?.image) || persons?.[0];
  const previewImage = p0?.cardImage || p0?.imageCard || p0?.image || "";
  const isIllustration = Boolean(previewImage) && (p0?.imageMeta?.assetKind === "illustration" || p0?.imageKind === "illustration" || p0?.imageMeta?.mediaType === "editorial_illustration" || p0?.imageMeta?.source === "history_go_editorial_illustration");
  const previewAlt = isIllustration ? `Illustrasjon av ${p0?.name || "person"}` : (p0?.name || "");
  setRoundPreview(peopleIcon, previewImage, previewAlt, "👥", persons.length);
}


// --- NATURE LIST (nature_profile + flora) ---
if (natureEl) {
  const profileHtml = renderPlaceCardNatureProfile(place);
  const floraHtml = floraHere.length
    ? `
      <div class="pc-flora-row">
        ${floraHere.map(a => {
          const img = a.imageCard || a.image || a.img || "";
          if (!img) return "";
          return `
            <button class="pc-flora" data-flora="${escapePlaceCardHTML(a.id)}" aria-label="${escapePlaceCardHTML(a.name || "")}">
              <img src="${escapePlaceCardHTML(img)}" class="pc-person-img" alt="">
            </button>
          `;
        }).join("")}
      </div>
    `
    : "";

  natureEl.innerHTML = `${profileHtml}${floraHtml}`;

  // flora click (åpne infokort)
  natureEl.querySelectorAll("[data-flora]").forEach((/** @type {HTMLElement} */ btn) => {
    btn.onclick = () => {
      const a = FLORA_LIST.find(x => String(x?.id || "").trim() === String(btn.dataset.flora || "").trim());
      if (a && typeof window.showFloraPopup === "function") window.showFloraPopup(a);
    };
  });
}

// Legacy Wonderkammer DOM, if present in an old template, mirrors Nature.
if (wonderkammerEl) {
  wonderkammerEl.innerHTML = natureEl?.innerHTML || renderPlaceCardNatureProfile(place);
}

// nature icon preview (første flora med bilde)
if (natureIcon) {
  const f0 = floraHere.find(a => (a.imageCard || a.image || a.img));
  const img = f0 ? (f0.imageCard || f0.image || f0.img || "") : "";
  if (img) {
    natureIcon.innerHTML = `<img src="${img}" class="pc-person-img" alt="">`;
  } else {
    const natureProfile = normalizePlaceCardNatureProfile(place);
    const natureCount = (natureProfile.isFallback ? 0 : 1) + floraHere.length;
    setRoundLabel(natureIcon, "🌿", natureCount || "");
  }
}

if (wonderkammerIcon) {
  wonderkammerIcon.innerHTML = natureIcon?.innerHTML || "";
}


/**
 * @param {PlaceCardPlace | PlaceCardRecord | null | undefined} place
 * @param {PlaceCardBadge[] | unknown} badgesSource
 * @returns {PlaceCardBadge | null}
 */
function getBadgeForPlace(place, badgesSource) {
  const badges = Array.isArray(badgesSource)
    ? badgesSource
    : getBadgesSource();

  const categoryId = String(place?.category || "").trim();
  if (!categoryId || !badges.length) return null;

  return badges.find(b => String(b?.id || "").trim() === categoryId) || null;
}

/**
 * @returns {PlaceCardBadge[]}
 */
function getBadgesSource() {
  if (typeof BADGES !== "undefined" && Array.isArray(BADGES)) return BADGES;
  if (Array.isArray(window.BADGES)) return window.BADGES;
  return [];
}

/**
 * @param {unknown} rawValue
 * @returns {string}
 */
function formatSubcategoryLabel(rawValue, placeBadge) {
  const raw = String(rawValue || "").trim();
  if (!raw) return "";
  const normalizedRaw = raw.toLowerCase();
  const groupChildren = Array.isArray(placeBadge?.groups)
    ? placeBadge.groups.flatMap((group) => Array.isArray(group?.children) ? group.children : [])
    : [];
  const childMatch = groupChildren.find((child) => String(child?.id || "").trim().toLowerCase() === normalizedRaw);
  if (childMatch?.name) return String(childMatch.name).trim();
  return raw
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * @param {PlaceCardPlace | PlaceCardRecord | null | undefined} place
 * @param {PlaceCardBadge | null | undefined} placeBadge
 * @returns {string[]}
 */
function getRelevantBadgeSubcategories(place, placeBadge) {
  const groupChildren = Array.isArray(placeBadge?.groups)
    ? placeBadge.groups.flatMap((group) => Array.isArray(group?.children) ? group.children : [])
    : [];
  const badgeSubcategories = groupChildren.length
    ? groupChildren.map((child) => String(child?.id || "").trim()).filter(Boolean)
    : (Array.isArray(placeBadge?.sub) ? placeBadge.sub : []);
  if (!badgeSubcategories.length) return [];

  const normalizeToken = (value) => String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_")
    .replace(/_+/g, "_");

  const badgeSubcategorySet = new Set(
    badgeSubcategories
      .map((sub) => normalizeToken(sub))
      .filter(Boolean)
  );
  if (!badgeSubcategorySet.size) return [];

  const explicitMatches = new Set();
  const appendExplicitToken = (value) => {
    const normalized = normalizeToken(value);
    if (normalized && badgeSubcategorySet.has(normalized)) explicitMatches.add(normalized);
  };

  const extractTokenCandidates = (value) => {
    if (typeof value === "string") return [value];
    if (Array.isArray(value)) return value.flatMap((item) => extractTokenCandidates(item));
    if (value && typeof value === "object") {
      const record = /** @type {Record<string, unknown>} */ (value);
      const keys = ["id", "slug", "key", "value", "label"];
      for (const key of keys) {
        const tokenValue = record[key];
        if (typeof tokenValue === "string" && tokenValue.trim()) return [tokenValue];
      }
    }
    return [];
  };

  const appendFieldTokens = (values, appendTokenFn) => {
    for (const tokenCandidate of extractTokenCandidates(values)) appendTokenFn(tokenCandidate);
  };

  const explicitFields = [
    place?.subcategory,
    place?.subcategory_id,
    place?.subcategoryId,
    place?.subcategoryIds,
    place?.secondaryBadgeIds,
    place?.secondary_badge_ids,
    place?.underbadge_ids,
    place?.sub_badges,
    place?.subBadges,
    place?.badge_subcategories,
    place?.badgeSubcategories,
    place?.underbadges,
    place?.underBadges,
    place?.merke_sub,
    place?.merkeSub
  ];

  for (const fieldValue of explicitFields) {
    appendFieldTokens(fieldValue, appendExplicitToken);
  }

  const fallbackFields = [
    place?.badges,
    place?.badgeIds,
    place?.merker,
    place?.merkeIds
  ];

  if (!explicitMatches.size) {
    for (const fieldValue of fallbackFields) {
      appendFieldTokens(fieldValue, appendExplicitToken);
    }
  }

  return badgeSubcategories
    .map((sub) => normalizeToken(sub))
    .filter((subId, index, arr) => subId && arr.indexOf(subId) === index && explicitMatches.has(subId));
}

window.HGPlaceBadgeRelevantSubcategories = getRelevantBadgeSubcategories;

/**
 * @param {PlaceCardPlace | PlaceCardRecord | null | undefined} place
 * @returns {Promise<Array<{id: string, title: string, shortLabel: string, definition: string}>>}
 */
async function getRelevantPlaceEmner(place) {
  const emneIds = Array.isArray(place?.emne_ids)
    ? place.emne_ids.map((id) => String(id || "").trim()).filter(Boolean)
    : [];
  if (!emneIds.length) return [];

  const subjectId = String(place?.category || "").trim();
  const emnerApi = window.Emner;

  if (!subjectId) {
    return emneIds.map((id) => ({ id, title: "", shortLabel: "", definition: "" }));
  }

  let canResolveWithApi = false;
  try {
    if (emnerApi && typeof emnerApi.loadForSubject === "function") {
      await emnerApi.loadForSubject(subjectId);
      canResolveWithApi = typeof emnerApi.getEmne === "function";
    } else if (typeof window.DataHub?.loadEmner === "function") {
      await window.DataHub.loadEmner(subjectId);
      canResolveWithApi = emnerApi && typeof emnerApi.getEmne === "function";
    }
  } catch (err) {
    console.warn("[placeCard.getRelevantPlaceEmner] emne load failed", err);
    canResolveWithApi = false;
  }

  const mapped = await Promise.all(emneIds.map(async (id) => {
    if (!canResolveWithApi) return { id, title: "", shortLabel: "", definition: "" };
    try {
      const emne = await emnerApi.getEmne(id, subjectId);
      if (!emne || typeof emne !== "object") return { id, title: "", shortLabel: "", definition: "" };
      return {
        id,
        title: String(emne.title || "").trim(),
        shortLabel: String(emne.short_label || "").trim(),
        definition: String(emne.definition || "").trim()
      };
    } catch (err) {
      console.warn("[placeCard.getRelevantPlaceEmner] emne resolve failed", { id, err });
      return { id, title: "", shortLabel: "", definition: "" };
    }
  }));

  return mapped;
}

// --- BADGES LIST + BADGES ICON ---
if (badgesEl) {
  const BADGES_LIST = getBadgesSource();

  const rels = (window.REL_BY_PLACE && window.REL_BY_PLACE[/** @type {string} */ (place.id)]) ? window.REL_BY_PLACE[/** @type {string} */ (place.id)] : [];

  let badgeIds = [];

  for (const r of rels) {
    const id =
      r?.badge || r?.badge_id || r?.badgeId ||
      r?.merke || r?.merke_id || r?.merkeId;
    if (id) badgeIds.push(String(id).trim());
  }

  const placeArrays = [
    place.badges, place.badgeIds, place.merker, place.merkeIds
  ];

  for (const arr of placeArrays) {
    if (Array.isArray(arr)) badgeIds.push(...arr.map(x => String(x).trim()));
  }

  const allBadgeIds = new Set(BADGES_LIST.map(b => String(b.id).trim()));
  if (place.category && allBadgeIds.has(String(place.category).trim())) {
    badgeIds.push(String(place.category).trim());
  }

  if (Array.isArray(place.tags)) {
    for (const t of place.tags) {
      const id = String(t).trim();
      if (allBadgeIds.has(id)) badgeIds.push(id);
    }
  }

  badgeIds = [...new Set(badgeIds)];

  const badges = badgeIds
    .map(id => BADGES_LIST.find(b => String(b.id).trim() === String(id).trim()))
    .filter(Boolean);

  const placeBadge = getBadgeForPlace(place, BADGES_LIST);
  const relevantSubcategories = getRelevantBadgeSubcategories(place, placeBadge);
  const preferredSubBadgeId = relevantSubcategories.find(id => {
    const src = String(placeBadge?.subBadgeImages?.[id] || "");
    return src.startsWith("bilder/merker/") && src.endsWith(".webp");
  });

  badgesEl.innerHTML = placeBadge
    ? `
      <div class="pc-badges-main">
        <strong>${placeBadge.name || placeBadge.title || placeBadge.id || "Badge"}</strong>
      </div>
      ${
        relevantSubcategories.length
          ? relevantSubcategories.map(sub => {
            const src = String(placeBadge?.subBadgeImages?.[sub] || "");
            const thumb = src.startsWith("bilder/merker/") && src.endsWith(".webp")
              ? `<img class="pc-underbadge-thumb" src="${escapePlaceCardHTML(src)}" alt="">`
              : "";
            return `<div class="pc-badges-chip">${thumb}${escapePlaceCardHTML(formatSubcategoryLabel(sub, placeBadge))}</div>`;
          }).join("")
          : `<div class="pc-badges-empty">Ingen stedsspesifikke underbadges registrert ennå</div>`
      }
    `
    : `<div class="pc-empty">Badges.json mangler badge for category: ${String(place?.category || "ukjent").trim() || "ukjent"}</div>`;

  if (badgesIcon) {
    const subBadgeImage = preferredSubBadgeId ? String(placeBadge?.subBadgeImages?.[preferredSubBadgeId] || "") : "";
    const img = subBadgeImage || (placeBadge ? (placeBadge.image || placeBadge.icon || "") : "");
    if (img) {
      const label = preferredSubBadgeId
        ? formatSubcategoryLabel(preferredSubBadgeId, placeBadge)
        : (placeBadge?.name || placeBadge?.title || placeBadge?.id || "Badge");
      badgesIcon.innerHTML = `<img src="${escapePlaceCardHTML(img)}" class="pc-person-img pc-badge-round-img" alt="${escapePlaceCardHTML(label)}" title="${escapePlaceCardHTML(label)}">`;
    } else {
      const badgeCount = placeBadge ? (1 + relevantSubcategories.length) : 0;
      setRoundLabel(badgesIcon, "🏅", badgeCount);
    }
  }
}

// --- CIVICATION STORE LIST + ICON ---
if (civicationStoreEl) {
  const rawStoreItems = [
    ...(Array.isArray(window.CIVICATION_STORE_BY_PLACE?.[/** @type {string} */ (place.id)]) ? window.CIVICATION_STORE_BY_PLACE[/** @type {string} */ (place.id)] : []),
    ...(Array.isArray(place.civication_store) ? place.civication_store : []),
    ...(Array.isArray(place.civicationStore) ? place.civicationStore : []),
    ...(Array.isArray(place.civication_items) ? place.civication_items : []),
    ...(Array.isArray(place.civicationItems) ? place.civicationItems : []),
    ...(Array.isArray(place.civication_store_items) ? place.civication_store_items : []),
    ...(Array.isArray(place.civicationStoreItems) ? place.civicationStoreItems : [])
  ];

  const seenStore = new Set();
  const storeItems = rawStoreItems
    .map((item, i) => {
      if (typeof item === "string") {
        return {
          id: item,
          label: item,
          image: ""
        };
      }

      return {
        id: String(item?.id ?? item?.slug ?? item?.key ?? `civi_${i}`).trim(),
        label: String(item?.title ?? item?.name ?? item?.label ?? item?.id ?? `Objekt ${i + 1}`).trim(),
        image: String(item?.image ?? item?.icon ?? "").trim(),
        placeSpecificReason: String(item?.placeSpecificReason ?? item?.place_specific_reason ?? "").trim(),
        historicalFunction: String(item?.historicalFunction ?? item?.historical_function ?? "").trim(),
        storePrice: item?.storePrice ?? item?.store_price ?? item?.price ?? "",
        currency: String(item?.currency ?? "").trim(),
        civicationUse: Array.isArray(item?.civicationUse) ? item.civicationUse : Array.isArray(item?.civication_use) ? item.civication_use : []
      };
    })
    .filter(item => item.id && item.label)
    .filter(item => {
      if (seenStore.has(item.id)) return false;
      seenStore.add(item.id);
      return true;
    });

  civicationStoreEl.innerHTML = storeItems.length
    ? storeItems.map(item => {
        const price = String(item.storePrice ?? "").trim();
        const currency = String(item.currency || "").trim();
        const civicationUse = item.civicationUse
          .map(value => String(value || "").trim())
          .filter(Boolean)
          .join(", ");

        return `
          <button class="pc-civi-entry" data-civi-store="${escapePlaceCardHTML(item.id)}">
            ${item.image ? `<img src="${escapePlaceCardHTML(item.image)}" class="pc-person-img" alt="">` : `<span class="pc-civi-emoji">🛒</span>`}
            <span class="pc-civi-entry-title">${escapePlaceCardHTML(item.label)}</span>
            ${item.placeSpecificReason ? `<span class="pc-civi-entry-meta">${escapePlaceCardHTML(item.placeSpecificReason)}</span>` : ""}
            ${item.historicalFunction ? `<span class="pc-civi-entry-meta">${escapePlaceCardHTML(item.historicalFunction)}</span>` : ""}
            ${price ? `<span class="pc-civi-entry-meta">Pris: ${escapePlaceCardHTML(price)}${currency ? ` ${escapePlaceCardHTML(currency)}` : ""}</span>` : ""}
            ${civicationUse ? `<span class="pc-civi-entry-meta">Bruk i Civication: ${escapePlaceCardHTML(civicationUse)}</span>` : ""}
          </button>
        `;
      }).join("")
    : `<div class="pc-empty">Ingen stedsspesifikke store-objekter registrert ennå.</div>`;

  civicationStoreEl.querySelectorAll("[data-civi-store]").forEach((/** @type {HTMLElement} */ btn) => {
    btn.onclick = () => {
      const id = String(btn.dataset.civiStore || "").trim();
      if (!id) return;

      if (window.CivicationStore && typeof window.CivicationStore.openEntry === "function") {
        window.CivicationStore.openEntry(id, place);
      } else if (typeof window.openCivicationStoreEntry === "function") {
        window.openCivicationStoreEntry(id, place);
      } else {
        window.showToast?.("Civication Store-handler ikke lastet");
      }
    };
  });

  setRoundLabel(civicationStoreIcon, "🛒", storeItems.length);
}

// --- BRANDS LIST + BRANDS ICON ---
if (brandsEl) {
  const rawBrands = [
    ...(Array.isArray(window.BRANDS_BY_PLACE?.[/** @type {string} */ (place.id)]) ? window.BRANDS_BY_PLACE[/** @type {string} */ (place.id)] : []),
    ...(Array.isArray(place.brands) ? place.brands : []),
    ...(Array.isArray(place.brand_ids) ? place.brand_ids : [])
  ];

  const brandGroups = [
    { kind: "brand", title: "Merker" },
    { kind: "shop", title: "Shops" },
    { kind: "gallery", title: "Gallerier" },
    { kind: "restaurant", title: "Restauranter / kafeer" },
    { kind: "bar_club", title: "Barer / klubber" },
    { kind: "professional", title: "Profesjon" },
    { kind: "legacy", title: "Historiske brands" },
    { kind: "signage", title: "Skilt / signage" }
  ];
  const knownBrandKinds = new Set(brandGroups.map(group => group.kind));
  const normalizeBrandKind = (value) => {
    const kind = String(value || "").trim();
    return knownBrandKinds.has(kind) ? kind : "brand";
  };

  const seenBrands = new Set();

  const brands = rawBrands
    .map((item, i) => {
      if (typeof item === "string") {
        const resolved = window.HGBrands?.getById?.(item);
        return {
          id: item,
          label: resolved?.name || item,
          logo: resolved?.logo || resolved?.image || "",
          brandKind: normalizeBrandKind(resolved?.brand_kind)
        };
      }

      return {
        id: String(item?.id ?? item?.slug ?? `brand_${i}`).trim(),
        label: String(item?.title ?? item?.name ?? item?.label ?? item?.id ?? `Brand ${i + 1}`).trim(),
        logo: String(item?.logo ?? item?.image ?? item?.icon ?? "").trim(),
        brandKind: normalizeBrandKind(item?.brand_kind)
      };
    })
    .filter(item => item.id && item.label)
    .filter(item => {
      if (seenBrands.has(item.id)) return false;
      seenBrands.add(item.id);
      return true;
    });

  const brandGroupsHtml = brandGroups
    .map(group => {
      const groupBrands = brands
        .filter(item => item.brandKind === group.kind)
        .sort((a, b) => a.label.localeCompare(b.label, "no", { sensitivity: "base" }));

      if (!groupBrands.length) return "";

      return `
        <section class="pc-brand-group" data-brand-kind="${group.kind}">
          <h3 class="pc-brand-group-title">${group.title}</h3>
          <div class="pc-brand-group-list">
            ${groupBrands.map(item => `
              <button class="pc-brand-entry" data-brand="${item.id}">
                ${item.logo ? `<img src="${item.logo}" class="pc-person-img" alt="">` : `<span class="pc-brand-emoji">🏷️</span>`}
                <span class="pc-brand-entry-title">${item.label}</span>
              </button>
            `).join("")}
          </div>
        </section>
      `;
    })
    .filter(Boolean)
    .join("");

  brandsEl.innerHTML = brands.length
    ? brandGroupsHtml
    : `<div class="pc-empty">Ingen brands ennå</div>`;

  const b0 = brands.find(b => b.logo);
  setRoundPreview(brandsIcon, b0?.logo || "", b0?.label || "", "🏷️", brands.length);
}


// --- CANONICAL EVENTS / MØTES PLACE-CARD SURFACE ---
// Utforsk eier de globale oversiktene, mens pcEventsBox er stedssnarveien.
// Ikke skjul eller tøm boksen her: HGPlaceOnSiteSurface eier rendering/state.
if (eventsBox) {
  eventsBox.onclick = null;
  window.HGPlaceOnSiteSurface?.decorate?.(true);
}

// --- LEKSIKON LIST + LEKSIKON ICON ---
if (leksikonEl) {
  const leksikonPath = `/leksikon/${String(place.category || "by").trim()}/${String(place.id || "").trim()}.html`;
  const placeId = String(place.id || "").trim();
  leksikonEl.innerHTML = typeof window.HGLeksikon?.renderPlaceList === "function"
    ? window.HGLeksikon.renderPlaceList(placeId, 0)
    : `
      <a class="pc-leksikon-entry" href="${leksikonPath}" target="_blank" rel="noopener">
        <span class="pc-leksikon-entry-title">${tt("ui.place.openLexicon", "Åpne leksikon")}</span>
        <span class="pc-leksikon-entry-meta">${place.name}</span>
      </a>
    `;

  setRoundLabel(leksikonIcon, "📚", 1);
}

// --- WORKS LIST + ICON (verk, musikk og sport/prestasjoner) ---
if (worksEl) {
  const sp = (place?.sport_profile && typeof place.sport_profile === "object")
    ? /** @type {any} */ (place.sport_profile)
    : null;

  const sports = Array.isArray(sp?.sports) ? sp.sports.filter(Boolean) : [];
  const clubs = Array.isArray(sp?.clubs_or_teams) ? sp.clubs_or_teams.filter(Boolean)
    : (Array.isArray(sp?.teams) ? sp.teams.filter(Boolean) : []);
  const venueKind = String(sp?.venue_kind || "").trim();

  const sportRow = (chip, value) => `
    <article class="pc-relation-card">
      <div class="pc-relation-chip">${escapePlaceCardHTML(chip)}</div>
      <div class="pc-relation-title">${escapePlaceCardHTML(value)}</div>
    </article>
  `;

  const footballRows = [
    sports.length ? sportRow("Sport", sports.join(", ")) : "",
    venueKind ? sportRow("Arena", venueKind) : "",
    clubs.length ? sportRow("Klubb / lag", clubs.join(" / ")) : ""
  ].filter(Boolean);

  const placeWorks = normalizePlaceCardWorks(place);
  const placeWorksHtml = placeWorks.length ? renderPlaceCardWorks(place) : "";
  const musicHtml = music ? renderPlaceMusic(music, String(place.id || "")) : "";
  worksEl.innerHTML = [placeWorksHtml, footballRows.join(""), musicHtml].filter(Boolean).join("")
    || `<div class="pc-empty">Ingen verk eller prestasjoner ennå</div>`;

  const worksCount = placeWorks.length + musicCount + (clubs.length || sports.length || (sp ? 1 : 0));
  setRoundLabel(worksIcon, "🎭", worksCount || "");

  worksEl.querySelectorAll("[data-music-unlock-id]").forEach((node) => {
    const btn = /** @type {HTMLButtonElement} */ (node);
    btn.onclick = () => {
      const id = btn.getAttribute("data-music-unlock-id") || "";
      const unlocks = window.HGAhaMusic?.getUnlockableObjectsForPlace?.(String(place.id || "")) || { artists: [], tracks: [] };
      const obj = [...(unlocks.artists || []), ...(unlocks.tracks || [])].find(item => item.id === id);
      const result = obj ? window.HGAhaMusic?.unlockMusicObject?.(obj) : null;
      if (result?.ok) {
        btn.textContent = "Låst opp";
        btn.setAttribute("disabled", "");
        const note = document.createElement("div");
        note.className = "pc-music-unlocked-note";
        note.textContent = "Du har låst opp en musikkoppdagelse.";
        btn.insertAdjacentElement("afterend", note);
      }
    };
  });
}

// --- FØR/NÅ LIST + ICON ---
if (forNaEl) {
  const forNaData = normalizePlaceCardForNa(place);
  forNaEl.innerHTML = renderPlaceCardForNa(place);
  setRoundLabel(forNaIcon, "🕰️", forNaData ? 1 : "");
}

// Legacy route round DOM, if present in old templates, is not canonical.
if (routesEl) {
  routesEl.innerHTML = `<div class="pc-empty">${tt("ui.routes.openForPlace", "Åpne ruter for dette stedet")}</div>`;
  setRoundLabel(routesIcon, "🧭", "");
}

if (fortellingerEl) {
  const storyPlaceId = String(place.id || "").trim();
  const updateStoryRound = () => {
    if (String(card?.dataset?.currentPlaceId || "").trim() !== storyPlaceId) return;
    const stories = window.HGStories?.getByPlace?.(storyPlaceId) || [];
    fortellingerEl.innerHTML = stories.length
      ? stories.map(story => `
          <article class="pc-relation-card" data-story-id="${escapePlaceCardHTML(story.id || "")}">
            <div class="pc-relation-chip">${escapePlaceCardHTML(story.type || "fortelling")}</div>
            <div class="pc-relation-title">${escapePlaceCardHTML(story.title || "Fortelling")}</div>
            ${story.summary ? `<p class="pc-relation-desc">${escapePlaceCardHTML(story.summary)}</p>` : ""}
          </article>
        `).join("")
      : `<div class="pc-empty">Ingen fortellinger ennå</div>`;
    setRoundLabel(fortellingerIcon, "📖", stories.length || "");
  };

  updateStoryRound();
  if (!window.HGStories?.ready && !window.HGPlaceOpen?.has?.(storyPlaceId) && typeof window.HGStories?.init === "function") {
    fortellingerEl.innerHTML = `<div class="pc-empty">Laster fortellinger …</div>`;
    void window.HGStories.init()
      .then(updateStoryRound)
      .catch(err => console.warn("[stories] kunne ikke fylle fortelling-rundingen", err));
  }
}
if (tasksEl) {
  const tasksProfile = normalizePlaceCardTasksProfile(place);
  tasksEl.innerHTML = renderPlaceCardTasksProfile(place);
  setRoundLabel(tasksIcon, "✅", tasksProfile?.tasks?.length || "");
}
if (trainingEl) {
  const trainingProfile = normalizePlaceCardTrainingProfile(place);
  trainingEl.innerHTML = renderPlaceCardTrainingProfile(place);
  setRoundLabel(trainingIcon, "🏃", trainingProfile?.exercises?.length || "");
}
if (observationsEl) {
  observationsEl.innerHTML = `<div class="pc-empty">Ingen observasjoner ennå</div>`;
  setRoundLabel(observationsIcon, "📝", "");
}

// Datastyrt visning: vis kun rundingene stedet deklarerer (krav 3, 4, 10).
window.HGVisualPlaceRounds?.apply?.(place);

  
// --- Mer info ---
  
if (btnInfo) btnInfo.onclick = () => window.showPlacePopup?.(place);

// Footer actions are owned by one global listener below, not by each PlaceCard render.

// --- UNLOCK GATE ---
let _unlockTimer = null;
let _lastUnlockText = null;
let _lastUnlockDisabled = null;

/**
 * @param {boolean} disabled
 * @param {string} text
 * @returns {void}
 */
function setUnlockUI(disabled, text) {
  if (!btnUnlock) return;
  if (_lastUnlockDisabled === disabled && _lastUnlockText === text) return;
  _lastUnlockDisabled = disabled;
  _lastUnlockText = text;
  btnUnlock.disabled = disabled;
  btnUnlock.textContent = text;
}

/**
 * @returns {void}
 */
function updateUnlockUI() {
  if (!btnUnlock) return;

  const isUnlocked = !!(window.visited && window.visited[/** @type {string} */ (place.id)]);

  if (isUnlocked) {
    setUnlockUI(true, `${tt("ui.unlock.unlocked", "Låst opp")} ✅`);
    return;
  }

  if (window.TEST_MODE) {
    setUnlockUI(false, `${tt("ui.unlock.locked", "Lås opp")} (test)`);
    return;
  }

  const gate = canUnlockPlaceNow(place);

  if (!gate.ok) {
    if (gate.reason === "no_pos") {
      setUnlockUI(true, tt("ui.position.loading", "Henter posisjon…"));
      return;
    }

    if (gate.d != null) {
      const left = Math.max(0, Math.ceil(gate.d - gate.r));
      setUnlockUI(true, tfUI("ui.unlock.goCloserMeters", "Gå nærmere: {meters} m", { meters: left }));
      return;
    }

    setUnlockUI(true, tt("ui.unlock.goCloser", "Gå nærmere"));
    return;
  }

  setUnlockUI(false, tt("ui.unlock.locked", "Lås opp"));
}

updateUnlockUI();
_unlockTimer = window.TEST_MODE ? null : setInterval(updateUnlockUI, 1200);

if (btnUnlock) {
  btnUnlock.onclick = () => {
    if (window.visited && window.visited[/** @type {string} */ (place.id)]) {
      window.showToast?.(tt("ui.unlock.alreadyUnlocked", "Allerede låst opp"));
      return;
    }

    const gate = canUnlockPlaceNow(place);
    if (!gate.ok) {
      if (gate.reason === "no_pos") {
        window.showToast?.(`${tt("ui.position.loading", "Henter posisjon…")} (${tt("ui.place.unlock", "Lås opp")})`);
        return;
      }
      const left = gate.d != null ? Math.max(0, Math.ceil(gate.d - gate.r)) : null;
      window.showToast?.(left != null ? tfUI("ui.unlock.goCloserMeters", "Gå nærmere: {meters} m", { meters: left }) : `${tt("ui.unlock.goCloser", "Gå nærmere")} (${tt("ui.place.unlock", "Lås opp")})`);
      return;
    }

    const isGroundhopperRelevant = typeof window.HG_isGroundhopperPlace === "function"
      ? !!window.HG_isGroundhopperPlace(/** @type {any} */ (place))
      : !!(place?.category === "sport" && /** @type {any} */ (place?.sport_profile)?.groundhopper_relevant !== false);

    if (typeof window.saveVisitedFromQuiz === "function") {
      window.saveVisitedFromQuiz(String(place.id));
    } else {
      window.visited = window.visited || {};
      window.visited[/** @type {string} */ (place.id)] = true;
      if (typeof window.HG_updateGroundhopperFromPlace === "function") {
        window.HG_updateGroundhopperFromPlace(/** @type {any} */ (place));
      }
      if (typeof window.saveVisited === "function") window.saveVisited();
    }

    if (window.HGMap) {
      window.HGMap.setVisited(window.visited);
      window.HGMap.refreshMarkers();
    } else if (typeof window.drawPlaceMarkers === "function") {
      window.drawPlaceMarkers();
    }

    if (typeof window.pulseMarker === "function") {
      window.pulseMarker(place.lat, place.lon);
    }

    const badgeId = String(place.badgeId || place.categoryId || "").trim();
    if (badgeId) {
      window.merits = window.merits || {};
      window.merits[badgeId] = window.merits[badgeId] || { points: 0 };
      /** @type {any} */ (window.merits[badgeId]).points++;
      if (typeof window.saveMerits === "function") window.saveMerits();
      if (typeof window.updateMeritLevel === "function") {
        window.updateMeritLevel(badgeId, /** @type {any} */ (window.merits[badgeId]).points);
      }
    }

    window.showToast?.(`Låst opp: ${place.name} ✅`);
    if (isGroundhopperRelevant) {
      window.showToast?.("Groundhopper: sted registrert");
    }
    updateUnlockUI();
  };
}

if (btnClose) {
  const prev = btnClose.onclick;

  btnClose.onclick = (e) => {
    if (_unlockTimer) {
      clearInterval(_unlockTimer);
      _unlockTimer = null;
    }

    if (typeof window.collapsePlaceCard === "function") {
      window.collapsePlaceCard();
      return;
    }

    if (typeof prev === "function") prev.call(btnClose, e);
  };
}

requestAnimationFrame(() => {
  card.classList.remove("is-switching");
});

forcePlaceCardOpenState(card, nextPlaceId,
  Boolean(samePlace && nextPlaceId && card.dataset.userCollapsedPlaceId === nextPlaceId));
window.__HG_LAST_FOOTER_PLACE = place;
placeCardPerfMark(placeId, "first paint", pcStart);
return true;
};


// Read the current place at the time of each click, not when PlaceCard last
// rendered. All five permanent footer buttons work even before first render.
function getFooterActionPlace() {
  const id = String(document.getElementById("placeCard")?.dataset?.currentPlaceId || "").trim();
  if (!id) return null;
  const loaded = window.HGPlaceOpen?.getPlace?.(id);
  if (loaded && String(loaded.id || "").trim() === id) return loaded;
  const last = window.__HG_LAST_FOOTER_PLACE;
  if (last && String(last.id || "").trim() === id) return last;
  const listed = Array.isArray(window.PLACES) ? window.PLACES.find(p => String(p?.id || "").trim() === id) : null;
  return listed || { id, name: String(document.getElementById("pcTitle")?.textContent || id) };
}
function openFooterRoutesDrawer() {
  const select = /** @type {HTMLSelectElement|null} */ (document.getElementById("leftPanelMode"));
  if (select) {
    select.value = "routes";
    select.dispatchEvent(new Event("change", { bubbles:true }));
  }
  if (typeof window.setLeftPanelMode === "function") window.setLeftPanelMode("routes");
  else window.HGLeftPanelMode?.setMode?.("routes");
  window.HGNearbyDrawer?.open?.();
  if (typeof window.renderLeftRoutesList === "function") void window.renderLeftRoutesList();
}
function bindFooterActionsOnce() {
  if (window.__HG_FOOTER_ACTIONS_BOUND__) return;
  window.__HG_FOOTER_ACTIONS_BOUND__ = true;
  const closeRoute = () => window.__closePcRouteMenu?.();
  window.addEventListener("hg:place-selected", closeRoute);
  window.addEventListener("hashchange", closeRoute);
  document.addEventListener("click", (e) => {
    const button = e.target instanceof Element ? e.target.closest("#pcQuiz, #pcRoute, #pcObserve, #pcNote") : null;
    if (!button?.closest(".app-footer")) return;
    e.preventDefault();
    e.stopPropagation();
    const place = getFooterActionPlace();
    if (button.id === "pcRoute") {
      const alreadyOpen = Boolean(document.getElementById("pcRouteMenu"));
      closeRoute();
      if (alreadyOpen) return;
      if (!place) {
        openFooterRoutesDrawer(); // Routes is usable even without a selected place.
        return;
      }
      const footer = button.closest(".app-footer");
      const menu = document.createElement("div");
      menu.id = "pcRouteMenu";
      menu.className = "pc-route-menu";
      menu.setAttribute("role", "menu");
      menu.setAttribute("aria-label", tUI("ui.routes.menuLabel", "Rutevalg"));
      menu.innerHTML = '<button type="button" role="menuitem" data-route-action="go">' +
        tUI("ui.routes.goHere", "Gå Hit") + '</button><button type="button" role="menuitem" data-route-action="routes">' +
        tUI("ui.tabs.routes", "Ruter") + '</button>';
      menu.addEventListener("click", (ev) => {
        const choice = ev.target instanceof Element ? ev.target.closest("[data-route-action]")?.dataset.routeAction : null;
        if (!choice) return;
        ev.preventDefault();
        ev.stopPropagation();
        closeRoute();
        const selected = getFooterActionPlace();
        if (choice === "routes") return openFooterRoutesDrawer();
        if (!selected) return window.showToast?.("Velg et sted på kartet først.");
        if (typeof window.showNavRouteToPlace === "function") return void window.showNavRouteToPlace(selected);
        if (typeof window.showRouteTo === "function") return window.showRouteTo(selected);
        window.showToast?.(tUI("ui.routes.notLoaded", "Rute-funksjon ikke lastet"));
      });
      footer.appendChild(menu);
      const footerRect = footer.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      menu.style.left = String(buttonRect.left - footerRect.left + buttonRect.width / 2) + "px";
      const outside = ev => { if (!menu.contains(ev.target) && !button.contains(ev.target)) closeRoute(); };
      const escape = ev => { if (ev.key === "Escape") closeRoute(); };
      const resize = () => closeRoute();
      window.__closePcRouteMenu = () => {
        menu.remove();
        document.removeEventListener("click", outside);
        document.removeEventListener("keydown", escape);
        window.removeEventListener("resize", resize);
        window.__closePcRouteMenu = null;
      };
      document.addEventListener("click", outside);
      document.addEventListener("keydown", escape);
      window.addEventListener("resize", resize);
      return;
    }
    if (!place) return window.showToast?.("Velg et sted på kartet først.");
    if (button.id === "pcQuiz") {
      const next = "#/quiz/" + encodeURIComponent(String(place.id).trim());
      if (window.HGAppRouter?.navigate) window.HGAppRouter.navigate(next);
      else if (location.hash !== next) location.hash = next;
    } else if (button.id === "pcNote") {
      if (typeof window.handlePlaceNote === "function") window.handlePlaceNote(place);
      else window.showToast?.(tUI("ui.notes.notLoaded", "Notatfunksjonen er ikke klar ennå"));
    } else if (button.id === "pcObserve") {
      if (typeof window.HGObservations?.start !== "function") {
        window.showToast?.(tUI("ui.observations.notLoaded", "Observasjoner er ikke lastet"));
        return;
      }
      void Promise.resolve(window.HGObservations.start({
        target: {
          targetId: String(place.id).trim(), targetType: "place",
          subject_id: "by",
          categoryId: String(place.categoryId || place.category || "by").trim(),
          title: place.name || place.title || String(place.id)
        },
        lensId: "by_byliv"
      })).catch(error => {
        console.warn("[footer observer]", error);
        window.showToast?.("Kunne ikke åpne observasjonen.");
      });
    }
  }, true); // Capture footer taps before other layers can stop bubbling.
}
bindFooterActionsOnce();

// The mini preview may be replaced during PlaceCard hydration or language
// rerenders. Bind through document capture instead of holding a stale node.
if (!window.__HG_PC_MINI_DELEGATED_BOUND__) {
  window.__HG_PC_MINI_DELEGATED_BOUND__ = true;
  document.addEventListener("click", (event) => {
    const mini = event.target instanceof Element ? event.target.closest("#pcMini") : null;
    if (!mini) return;
    event.preventDefault();
    event.stopPropagation();
    expandPlaceCard();
  }, true);
}

// ============================================================
// PLACE CARD – bottom sheet bridge (engine-controlled)
// ============================================================

/**
 * @param {boolean} on
 * @returns {void}
 */
function setPlaceCardMiniVisible(on){
  const mini = document.getElementById("pcMini");
  if (!mini) return;
  mini.style.display = on ? "block" : "none";
  mini.setAttribute("aria-hidden", on ? "false" : "true");
}

/**
 * @returns {HTMLElement | null}
 */
function getPlaceCardEl() {
  return document.getElementById("placeCard");
}

/**
 * @returns {boolean}
 */
function isPlaceCardCollapsed() {
  return !!getPlaceCardEl()?.classList.contains("is-collapsed");
}

/**
 * @returns {void}
 */
function requestMapResize() {}

/**
 * @returns {void}
 */
function collapsePlaceCard(explicitUserAction = true) {
  const galleryDialog = document.getElementById("pcMediaGalleryDialog");
  if (explicitUserAction) galleryDialog?.remove();
  else if (galleryDialog instanceof HTMLDialogElement && galleryDialog.open && galleryDialog.dataset.placeId === getPlaceCardEl()?.dataset.currentPlaceId) return;
  const pc = getPlaceCardEl();
  if (!pc) return;
  // Only user clicks, not init-time restored collapse, prevent late same-place repaints.
  if (explicitUserAction) pc.dataset.userCollapsedPlaceId = String(pc.dataset.currentPlaceId || "").trim();
  else delete pc.dataset.userCollapsedPlaceId;

  // Kompatibilitet: behold flagg + body-hook (hvis andre steder bruker det)
  pc.classList.add("is-collapsed");
  document.body.classList.add("pc-collapsed");

  if (window.LayerManager) {
  LayerManager.setMode(LayerManager.getMode());
}

  try { localStorage.setItem("hg_placecard_collapsed_v1", "1"); } catch {}

  setPlaceCardMiniVisible(true);

 if (window.bottomSheetController?.hide) {
  window.bottomSheetController.hide();
} else if (window.bottomSheetController?.setState) {
  window.bottomSheetController.setState("hidden");
 }
}

/**
 * @returns {void}
 */
function expandPlaceCard() {
  const pc = getPlaceCardEl();
  if (!pc) return;

  delete pc.dataset.userCollapsedPlaceId;
  pc.classList.remove("is-collapsed");
  document.body.classList.remove("pc-collapsed");

  if (window.LayerManager) {
  LayerManager.setMode(LayerManager.getMode());
}

  try { localStorage.setItem("hg_placecard_collapsed_v1", "0"); } catch {}

  setPlaceCardMiniVisible(false);

  if (window.bottomSheetController?.open) {
  window.bottomSheetController.open();
} else if (window.bottomSheetController?.setState) {
  window.bottomSheetController.setState("open"); // fallback
 }
}

/**
 * @returns {void}
 */
function togglePlaceCard() {
  isPlaceCardCollapsed() ? expandPlaceCard() : collapsePlaceCard();
}

/**
 * @returns {void}
 */
function initPlaceCardCollapse() {
  const pc = getPlaceCardEl();
  if (!pc) return;

  const currentPlaceId = String(pc.dataset.currentPlaceId || "").trim();

  if (!currentPlaceId) {
    if (window.bottomSheetController?.hide) {
      window.bottomSheetController.hide();
    } else {
      pc.classList.remove("is-open", "is-collapsed");
      pc.classList.add("is-hidden");
      pc.setAttribute("aria-hidden", "true");
    }
    setPlaceCardMiniVisible(false);
  } else {
    let collapsed = false;
    try {
      collapsed = (localStorage.getItem("hg_placecard_collapsed_v1") === "1");
    } catch {}

    if (collapsed) collapsePlaceCard(Boolean(pc.dataset.userCollapsedPlaceId && pc.dataset.userCollapsedPlaceId === currentPlaceId));
    else expandPlaceCard();
  }

  if (pc.dataset.pcCollapseBound === "1") return;
  pc.dataset.pcCollapseBound = "1";

  const btn = document.getElementById("pcCollapseBtn");
  if (btn) {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      togglePlaceCard();
    });
  }

  const expandBtn = document.getElementById("pcExpandBtn");
  if (expandBtn) {
    expandBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      expandPlaceCard();
    });
  }

  // Direct fallback remains for legacy/isolated controller instances.
  // Document capture above handles real remounted footer thumbnails first.
  const mini = document.getElementById("pcMini");
  if (mini) {
    mini.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      expandPlaceCard();
    });
  }
}

window.initPlaceCardCollapse = initPlaceCardCollapse;
window.collapsePlaceCard = collapsePlaceCard;
window.expandPlaceCard = expandPlaceCard;
window.togglePlaceCard = togglePlaceCard;
window.isPlaceCardCollapsed = isPlaceCardCollapsed;

window.addEventListener("hg:langchange", () => {
  const card = document.getElementById("placeCard");
  const placeId = String(card?.dataset?.currentPlaceId || "").trim();
  if (!placeId || !Array.isArray(window.PLACES)) return;
  const place = window.PLACES.find((p) => String(p?.id || "").trim() === placeId);
  if (place && typeof window.openPlaceCard === "function") {
    window.openPlaceCard(place);
  }
});
