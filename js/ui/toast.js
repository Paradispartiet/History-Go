// A single FIFO queue for ordinary messages, including messages emitted during boot.
// Showing a second toast must never overwrite the first before its own timeout expires.
const HG_TOAST_READY_DELAY_MS = 260;
const HG_TOAST_NEXT_DELAY_MS = 120;
const pendingToasts = [];
let toastReadyListenerBound = false;
let toastActive = false;
let activeToastKey = null;
let activeDepartureNotice = null;
let toastQueueTimer = null;

function getToastDuration(msg) {
  const len = String(msg || "").trim().length;
  if (len <= 20) return 1800;
  if (len <= 55) return 2600;
  if (len <= 110) return 3800;
  return 5200;
}

function ensureToastElement() {
  let toast = window.el?.toast || document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    document.body?.appendChild(toast);
  }
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  toast.setAttribute("aria-atomic", "true");
  window.el = window.el || {};
  window.el.toast = toast;
  return toast;
}

function isWaitingForIndexAppReady() {
  if (!document.body) return true;
  return document.body.classList.contains("hg-app")
    && window.__HG_APP_READY__ !== true
    && !document.body.classList.contains("hg-loaded");
}

function isHistoryGoQuizRoute() {
  return /^#\/quiz\/[^/?#]+/.test(window.location?.hash || "");
}

function onboardingBlocksToasts() {
  const modal = document.getElementById("hgOnboardingModal");
  if (modal && modal.getAttribute("aria-hidden") !== "true") return true;
  // An inbound Civication mission bypasses first-visit onboarding.
  // Do not let the missing welcome flag block notifications forever.
  try {
    const mission = JSON.parse(localStorage.getItem("hg_civication_mode_v1") || "null");
    if (mission && mission.active === true) return false;
  } catch {}
  const mode = /** @type {any} */ (window).HGCivicationMode;
  if (mode?.isMapArrivalRoute?.() || (isHistoryGoQuizRoute() && mode?.hasOwnedMapReturn?.())) return false;
  // A first-visit modal is scheduled shortly after appReady. Do not consume
  // queued messages invisibly behind it before it has had time to open.
  try {
    const key = window.HGOnboarding?.FLAG_KEY;
    return !!key && localStorage.getItem(key) !== "1";
  } catch {
    return false;
  }
}

function normalizeToastArgs(ms, options) {
  if (ms && typeof ms === "object" && !Array.isArray(ms)) {
    return { ms: null, options: ms };
  }
  return { ms, options: options && typeof options === "object" ? options : {} };
}

function applyToastPresentation(toast, closeBtn, options = {}) {
  const compact = options.compact === true;
  if (compact) {
    toast.style.width = "auto";
    toast.style.maxWidth = "min(420px, calc(100vw - 24px))";
    toast.style.padding = "12px 18px";
    toast.style.borderRadius = "14px";
    closeBtn.style.display = "none";
    return;
  }
  for (const property of ["width", "max-width", "padding", "border-radius"]) {
    toast.style.removeProperty(property);
  }
  closeBtn.style.removeProperty("display");
}

function finishToast() {
  const t = window.el?.toast || document.getElementById("toast");
  if (t) {
    clearTimeout(t._hide);
    t._hide = null;
    t.style.display = "none";
  }
  toastActive = false;
  activeToastKey = null;
  activeDepartureNotice = null;
  flushPendingToasts(HG_TOAST_NEXT_DELAY_MS);
}

function showToastNow(msg, ms = null, options = {}) {
  const tt = (key, fallback) => window.HG_I18N?.t?.(key, fallback) || fallback;
  const t = ensureToastElement();
  clearTimeout(t._hide);
  t.innerHTML = "";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "toast-close";
  closeBtn.setAttribute("aria-label", tt("ui.toast.closeMessage", "Lukk melding"));
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", finishToast);

  const body = document.createElement("div");
  body.className = "toast-body";
  body.textContent = String(msg || "");
  t.appendChild(closeBtn);
  t.appendChild(body);

  const compactByDuration = Number.isFinite(ms) && Number(ms) <= 1600;
  applyToastPresentation(t, closeBtn, {
    ...options,
    compact: options.compact === true || (options.compact !== false && compactByDuration)
  });
  t.style.display = "block";
  try { options.onShown?.(); } catch (error) { console.warn("[HGToastRuntime]", error); }

  const duration = Number.isFinite(ms) ? Number(ms) : getToastDuration(msg);
  if (duration > 0) t._hide = setTimeout(finishToast, duration);
}

function ensureToastReadyListener() {
  if (toastReadyListenerBound) return;
  toastReadyListenerBound = true;
  window.addEventListener("hg:appReady", () => {
    toastReadyListenerBound = false;
    flushPendingToasts();
  }, { once: true });
}

function flushPendingToasts(delay = HG_TOAST_READY_DELAY_MS) {
  if (toastActive || toastQueueTimer !== null || !pendingToasts.length) return;
  if (isWaitingForIndexAppReady()) {
    ensureToastReadyListener();
    return;
  }
  if (onboardingBlocksToasts()) return;

  toastQueueTimer = setTimeout(() => {
    toastQueueTimer = null;
    if (isWaitingForIndexAppReady() || onboardingBlocksToasts()) {
      flushPendingToasts();
      return;
    }
    const item = pendingToasts.shift();
    if (!item) return;
    toastActive = true;
    activeToastKey = item.options?.key ?? null;
    if (item.kind === "reward") {
      try { item.render(finishToast); }
      catch (error) {
        console.error("[HGToastRuntime] Kunne ikke vise belønning", error);
        finishToast();
      }
      return;
    }
    // A map detour may carry this one already visible public programme
    // reminder. Do not copy the queue, private mail, or rewards.
    activeDepartureNotice = /^civication:departure:[0-9]+:[a-z0-9_-]+$/.test(activeToastKey ?? "")
      && typeof item.msg === "string" && item.msg.length <= 240 ? item.msg : null;
    showToastNow(item.msg, item.ms, item.options);
  }, delay);
}

function showToast(msg, ms = null, options = null) {
  const normalized = normalizeToastArgs(ms, options);
  pendingToasts.push({ msg, ms: normalized.ms, options: normalized.options });
  flushPendingToasts();
}

// Remove obsolete feedback without affecting unrelated messages or rewards.
function dismissToastByKey(key) {
  if (typeof key !== "string" || !key) return;
  for (let i = pendingToasts.length - 1; i >= 0; i--) {
    if (pendingToasts[i].options?.key === key) pendingToasts.splice(i, 1);
  }
  if (activeToastKey === key) finishToast();
}

// Reward cards use the same display slot and sequence as ordinary messages.
// The reward renderer calls done() only after its card has left the screen.
function enqueueReward(render) {
  if (typeof render !== "function") return false;
  pendingToasts.push({ kind: "reward", render });
  flushPendingToasts();
  return true;
}

window.addEventListener?.("hg:onboardingClosed", () => flushPendingToasts());
window.addEventListener?.("pageshow", () => flushPendingToasts());

const earlyToastQueue = Array.isArray(window.__HG_EARLY_TOAST_QUEUE__)
  ? window.__HG_EARLY_TOAST_QUEUE__.splice(0)
  : [];

// The early config.js bridge must delegate to this runtime after boot.
window.__HG_REAL_SHOW_TOAST__ = showToast;
window.showToast = showToast;
window.API = window.API || {};
window.API.showToast = showToast;
window.HGToastRuntime = {
  getPendingCount: () => pendingToasts.length,
  isShowing: () => toastActive,
  getActiveDepartureNotice: () => activeDepartureNotice,
  getPendingDepartureNotice: () => {
    const item = pendingToasts.find(item => item.options?.mapDepartureFlag &&
      /^civication:departure:[0-9]+:[a-z0-9_-]+$/.test(item.options.key));
    return item ? { message: item.msg, flag: item.options.mapDepartureFlag } : null;
  },
  enqueueReward,
  dismissByKey: dismissToastByKey
};

earlyToastQueue.forEach((args) => {
  if (Array.isArray(args)) showToast(...args);
});

// Persistent Civication mission toast mode.
// Civication mission mode for History Go. State lives only in shared localStorage.
(function () {
  "use strict";
  const W = /** @type {any} */ (window), KEY = "hg_civication_mode_v1", ROOT = "hgCivicationModeToast";
  const MAP_RETURN_KEY = "hg_civi_map_return_v1", MAP_RETURN_MAX_AGE = 30 * 60 * 1000;
  const MAP_RETURN_TAB_KEY = "hg_civi_map_return_tab_v1";
  const MAP_CLOCK_TOAST_KEY = "civication:map-clock";
  const MAP_DEPARTURE_TOAST_KEY = "civication:map-departure";
  const s = (v) => v == null ? "" : String(v).trim();
  const j = (k, f = {}) => { try { return JSON.parse(localStorage.getItem(k) || "") ?? f; } catch { return f; } };
  const a = (v) => Array.isArray(v) ? v.map(s).filter(Boolean) : (s(v) ? [s(v)] : []);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"})[c]);
  function norm(v) {
    if (!v || typeof v !== "object" || v.active === false) return null;
    // An active Civication mission is explicit user state; it cannot vanish at a 24h TTL.
    const ts = Number(v.started_ts || Date.parse(s(v.started_at)) || 0);
    const p = v.payload && typeof v.payload === "object" ? { ...v.payload } : {};
    const x = (k) => s(v[k] || p[k]);
    return { ...v, active:true, started_ts:ts||Date.now(), started_at:s(v.started_at)||new Date().toISOString(), title:x("title")||"Civication-oppdrag", description:x("description"), target_type:x("target_type"), target_id:x("target_id"), place_id:x("place_id"), person_id:x("person_id"), quiz_id:x("quiz_id"), category_id:x("category_id"), emne_id:x("emne_id"), debate_id:x("debate_id"), conflict_id:x("conflict_id"), unlock_id:x("unlock_id"), required_kind:x("required_kind"), completion_mode:x("completion_mode"), return_href:s(v.return_href)||"Civication.html", expanded:v.expanded===true, payload:p };
  }
  const get = () => norm(j(KEY, null));
  function getMapReturn() {
    const v = j(MAP_RETURN_KEY, null);
    const age = Date.now() - Number(v?.started_ts);
    return v?.place_id && Number.isFinite(age) && age >= 0 && age < MAP_RETURN_MAX_AGE ? v : null;
  }
  function isMapArrivalRoute(v = getVisibleMapReturn()) {
    if (!v || v.returning === true || !(W.location?.pathname || "").endsWith("/index.html")) return false;
    const route = (W.location?.hash || "").match(/^#\/place\/([^/?#]+)$/);
    try { return !!route && decodeURIComponent(route[1]) === v.place_id; }
    catch { return false; }
  }
  function pausedClock(v) {
    const minute = v.clock_minute;
    if (!Number.isInteger(minute) || minute < 0 || minute >= 1440) return "";
    return String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
  }
  function clearMapReturn() { try { localStorage.removeItem(MAP_RETURN_KEY); } catch {} }
  let queuedDepartureEntry = "";
  function notifyMapClock(v, clock = pausedClock(v)) {
    // The dock already shows the paused clock. Do not cover quiz choices
    // with the same information, or change unrelated notifications.
    if (isHistoryGoQuizRoute()) {
      dismissToastByKey(MAP_CLOCK_TOAST_KEY);
      dismissToastByKey(MAP_DEPARTURE_TOAST_KEY);
    }
    // A fresh inbound map trip can carry its own short message and the
    // visible departure reminder, once and only in the tab that left Civication.
    const pending = v.pending_departure;
    if (pending && v.entry_token && getTabMapReturn()?.entry_token === v.entry_token &&
        isMapArrivalRoute(v) && queuedDepartureEntry !== v.entry_token &&
        typeof pending.message === "string" && pending.message.length <= 240 &&
        /^departure_notice:[0-9]+:[a-z0-9_-]+:(depart_soon|depart_now|late)$/.test(pending.flag)) {
      queuedDepartureEntry = v.entry_token;
      showToast(pending.message, { key: MAP_DEPARTURE_TOAST_KEY, onShown() {
        const current = getTabMapReturn();
        if (current?.entry_token !== v.entry_token) return;
        const { pending_departure, ...ticket } = current;
        localStorage.setItem(MAP_RETURN_KEY, JSON.stringify(ticket));
        W.sessionStorage.setItem("hg_civi_map_departure_shown", pending.flag);
      } });
    }
    if (clock && !isWaitingForIndexAppReady() && v.clock_notice_shown !== true && isMapArrivalRoute(v)) {
      try {
        const { departure_notice: notice, ...ticket } = v;
        if (v.entry_token && getTabMapReturn()?.entry_token !== v.entry_token) return;
        localStorage.setItem(MAP_RETURN_KEY, JSON.stringify({ ...ticket, clock_notice_shown: true }));
        if (v.entry_token && typeof notice === "string" && notice.trim() && notice.length <= 240
            && Date.now() - Number(v.started_ts) < 60000) {
          showToast(notice, { key: MAP_DEPARTURE_TOAST_KEY });
        }
        showToast(`Spillklokka i Civication står på ${clock}. Denne avstikkeren bruker ikke spilltid.`, { key: MAP_CLOCK_TOAST_KEY });
      } catch {}
    }
  }
  function renderMapReturn(v) {
    css();
    let n = document.getElementById(ROOT);
    if (!n) {
      n = document.createElement("aside");
      n.id = ROOT;
      document.body.appendChild(n);
    }
    n.classList.remove("open", "pc");
    n.setAttribute("data-map-return", "true");
    n.setAttribute("aria-label", "Tilbake fra History Go");
    const clock = pausedClock(v);
    notifyMapClock(v, clock);
    const returnFocused = n.contains?.(document.activeElement);
    n.innerHTML = `<div class="top"><div class="toggle"><span class="mark">C</span><span class="copy"><small>${clock ? `<span class="map-return-origin">Fra Civication-kartet · </span><span class="map-return-clock">Spilltid ${clock}</span>` : "Fra Civication-kartet"}</small><strong>${esc(v.place_name || v.place_id)}</strong></span></div><button type="button" class="return" data-return>Tilbake til Civication</button></div>`;
    if (returnFocused) {
      const returnButton = /** @type {HTMLButtonElement | null} */ (n.querySelector("button[data-return]"));
      returnButton?.focus({ preventScroll: true });
    }
    n.style.bottom = "var(--hg-map-return-bottom, calc(env(safe-area-inset-bottom,0px) + 86px))";
    setNotificationOffset(n);
    return n;
  }
  function setNotificationOffset(n) {
    const top = n.getBoundingClientRect?.().top;
    if (Number.isFinite(top)) {
      document.body?.style?.setProperty?.("--hg-mission-notification-bottom", `${Math.ceil(innerHeight - top + 12)}px`);
    }
  }
  const save = (x) => { x = norm(x); if (!x) return false; try { localStorage.setItem(KEY, JSON.stringify(x)); return true; } catch { return false; } };
  function end() { try { localStorage.removeItem(KEY); } catch {} remove(); return true; }
  const sub = (k,n) => { const x=j(k,{}); return x&&typeof x[n]==="object"?x[n]:{}; };
  const set = (v) => new Set(Array.isArray(v)?v.map(s).filter(Boolean):Object.keys(v||{}).filter(k=>v[k]));
  function state() { return { visitedPlaces:set(j("visited_places",[])), unlockByQuiz:sub("hg_unlocks_v1","byQuiz"), quizProgress:j("quiz_progress",{}), quizSets:j("hg_quiz_sets_v1",{}), merits:j("merits_by_category",{}), readLeksikon:sub("hg_reads_v1","leksikon"), readStories:sub("hg_reads_v1","stories"), readPersons:sub("hg_reads_v1","persons"), debateById:sub("hg_debate_log_v1","byId"), debateByConflict:sub("hg_debate_log_v1","byConflict") }; }
  const has = (b,f,id) => { id=s(id); return !!(id && (b[id] || Object.values(b).some(r=>r&&f&&s(r[f])===id))); };
  function done(v, st=state()) {
    const x=norm(v); if(!x) return {completed:false,correct:false,source:null}; const q=(id)=>!!(s(id)&&st.unlockByQuiz[s(id)]), out=(ok,source,correct=ok)=>({completed:!!ok,correct:!!correct,source:ok?source:null}), m=x.completion_mode;
    if(x.target_type==="place") { if(m==="open_place"||m==="visit_place") return out(st.visitedPlaces.has(x.place_id),"visited_places"); if(m==="place_quiz") return out(q(x.quiz_id),"unlock_index"); if(m==="read_story") return out(has(st.readStories,"placeId",x.place_id||x.target_id),"reads_story"); }
    if(x.target_type==="person") { if(m==="person_quiz") return out(q(x.quiz_id),"unlock_index"); return out(has(st.readPersons,null,x.person_id||x.target_id),"reads_person"); }
    if(x.target_type==="knowledge"&&m==="explore_category") return out(false,null);
    if(x.target_type==="knowledge"&&m==="badge_points") { const required=Number(x.required_points||x.payload.required_points),points=Number(st.merits?.[x.category_id]?.points||0); return out(!!x.category_id&&Number.isFinite(required)&&required>0&&points>=required,"merits"); }
    if(x.target_type==="knowledge") {
      if(m==="correct_answer") return out(q(x.quiz_id),"unlock_index");
      if(m==="quiz_completed") {
        if(q(x.quiz_id)) return out(true,"unlock_index");
        const setResult = st.quizSets?.[x.quiz_id];
        // quiz_progress is category-level, not proof that this exact quiz was completed.
        // Likewise, unrelated points in the category cannot satisfy the task.
        return out(setResult?.completed===true,"quiz_sets",
          setResult?.completed===true && Number(setResult.score)===Number(setResult.total) && Number(setResult.total)>0);
      }
      if(m==="read_leksikon") return out(
        has(st.readLeksikon,"emneId",x.emne_id) ||
        has(st.readLeksikon,"categoryId",x.category_id) ||
        has(st.readLeksikon,null,x.target_id), "reads_leksikon");
      return out(x.category_id&&Number(st.merits?.[x.category_id]?.points||0)>0,"merits");
    }
    if(x.target_type==="unlock") return out(q(x.unlock_id)||st.visitedPlaces.has(x.unlock_id),"unlock_index");
    if(x.target_type==="debate") { const ids=[x.debate_id,x.conflict_id,x.target_id].filter(Boolean), r=ids.map(id=>st.debateById[id]||st.debateById[st.debateByConflict[id]]).find(Boolean); return out(r&&(m==="position_chosen"?r.position:r.participated),"debate_log"); }
    return out(false,null);
  }
  function progress(v,st) { if(done(v,st).completed) return {current:3,total:3,completed:true}; const x=norm(v), h=s(location.hash), on=(x?.place_id&&h===`#/place/${encodeURIComponent(x.place_id)}`)||(x?.quiz_id&&h===`#/quiz/${encodeURIComponent(x.quiz_id)}`)||((x?.debate_id||x?.conflict_id)&&h===`#/debate/${encodeURIComponent(x.debate_id||x.conflict_id)}`); return {current:on?2:1,total:3,completed:false}; }
  function dist(p) { const q=W.HG_POS||W.currentPos||{}, lat=Number(q.lat??W.userLat), lon=Number(q.lon??W.userLon); if(!Number.isFinite(lat)||!Number.isFinite(lon)) return null; try { const d=Number(W.HGNearbyPlaceSelector?.getPlaceDistanceMeters?.(p,{lat,lon})); if(Number.isFinite(d)) return d; } catch{} const y=Number(p?.lat),x=Number(p?.lon); if(!Number.isFinite(y)||!Number.isFinite(x)) return null; const r=Math.PI/180,A=Math.sin((y-lat)*r/2)**2+Math.cos(lat*r)*Math.cos(y*r)*Math.sin((x-lon)*r/2)**2; return 12742000*Math.atan2(Math.sqrt(A),Math.sqrt(1-A)); }
  function score(p,v) { const x=norm(v); if(!x||!p||p.hidden||p.stub||!s(p.id)) return -Infinity; const T=new Set([p.id,p.name,p.title,p.category,p.category_id,p.domain,p.subject_id,...a(p.categories),...a(p.tags),...a(p.emne_ids),...a(p.emner),...a(p.knowledge?.tags)].map(z=>s(z).toLowerCase()).filter(Boolean)); const id=s(p.id).toLowerCase(), exact=[x.place_id,x.target_type==="place"?x.target_id:"",x.required_kind==="place"?x.unlock_id:""].map(z=>s(z).toLowerCase()), strong=[x.emne_id,...a(x.payload.emne_ids)].map(z=>s(z).toLowerCase()), broad=[x.category_id,...a(x.payload.category_ids),...a(x.payload.subject_ids),...a(x.payload.tags)].map(z=>s(z).toLowerCase()); let n=exact.includes(id)?1000:0; if(strong.some(z=>T.has(z)))n+=240;if(broad.some(z=>T.has(z)))n+=110;const d=dist(p);if(Number.isFinite(d))n+=Math.max(0,45-Math.min(45,d/500));return n; }
  function suggestions(v, explicit) { let src=Array.isArray(explicit)?explicit:[]; if(!src.length)try{src=W.HGNearbyPlaceSelector?.select?.()?.items||[];}catch{} if(!src.length)src=Array.isArray(W.PLACES)?W.PLACES.slice():[]; const x=norm(v), exact=s(x?.place_id||(x?.target_type==="place"?x?.target_id:"")); if(exact&&!src.some(p=>s(p?.id)===exact)){const p=(W.PLACES||[]).find(p=>s(p?.id)===exact);if(p)src.unshift(p);} return src.map(place=>({place,score:score(place,v),distance:dist(place)})).filter(r=>Number.isFinite(r.score)&&r.score>0).sort((u,v)=>v.score-u.score||(u.distance??Infinity)-(v.distance??Infinity)).slice(0,3); }
  const fd=(m)=>!Number.isFinite(m)?"":m<1000?`${Math.max(10,Math.round(m/10)*10)} m`:`${(m/1000).toFixed(m<10000?1:0).replace(".",",")} km`;
  function css(){if(document.getElementById(ROOT+"Css"))return;const e=document.createElement("style");e.id=ROOT+"Css";e.textContent=`#${ROOT}{position:fixed;z-index:2147482000;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 86px);transform:translateX(-50%);width:min(700px,calc(100vw - 16px));background:#090a0ef5;color:#fff;border:1px solid #ffffff2b;border-radius:14px;font:13px system-ui;box-shadow:0 12px 40px #0007}#${ROOT} button{font:inherit;cursor:pointer}#${ROOT} .top,#${ROOT} .row,#${ROOT} .actions{display:flex;align-items:center;gap:8px}#${ROOT} .top{padding:9px}#${ROOT} .toggle{flex:1;display:flex;align-items:center;gap:8px;min-width:0;border:0;background:none;color:#fff;text-align:left}#${ROOT} .mark{display:grid;place-items:center;width:25px;height:25px;border-radius:7px;background:#fff;color:#000;font-weight:900}#${ROOT} .copy{min-width:0}#${ROOT} small{display:block;color:#ffffffa8}#${ROOT} strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${ROOT} .return{border:0;border-radius:9px;padding:7px 9px;font-weight:800}#${ROOT} .detour{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:4px 9px 8px}#${ROOT} .detour button{min-height:34px}#${ROOT} .body{display:none;border-top:1px solid #ffffff1c;padding:9px}#${ROOT}.open .body{display:block}#${ROOT}.pc .body{display:none!important}#${ROOT} p{margin:0 0 7px;color:#ffffffcf}#${ROOT} .row{justify-content:space-between;padding:5px 0}#${ROOT} .places{display:grid;gap:5px;margin:4px 0 8px}#${ROOT} .place,#${ROOT} .action{border:1px solid #ffffff24;background:#ffffff10;color:#fff;border-radius:8px;padding:6px 8px}#${ROOT} .place{display:flex;justify-content:space-between}#${ROOT} .muted{color:#ffffff88;white-space:nowrap}`;document.head.appendChild(e);}
  const card=()=>document.getElementById("placeCard")||document.querySelector(".place-card"), cardOpen=()=>{const c=card();return!!(c&&c.getAttribute("aria-hidden")!=="true")};
  const goPlace=(id)=>W.HGAppRouter?.toPlace?.(id)??(location.hash=`#/place/${encodeURIComponent(id)}`,true), goQuiz=(id)=>W.HGAppRouter?.toQuiz?.(id)??(location.hash=`#/quiz/${encodeURIComponent(id)}`,true);
  function primary(v){const x=norm(v);if(!x)return false;if(x.place_id)return goPlace(x.place_id);if(x.quiz_id)return goQuiz(x.quiz_id);if(x.debate_id||x.conflict_id)return W.HGAppRouter?.toDebate?.(x.debate_id||x.conflict_id)??false;return W.HGAppRouter?.toMap?.()??false;}
  // A reward also appears in ordinary History Go play. Only the tab that
  // started the detour should offer to consume its map-return ticket.
  function getTabMapReturn() {
    const v = getMapReturn();
    if (!v?.entry_token) return null;
    try {
      return W.sessionStorage.getItem(MAP_RETURN_TAB_KEY) === v.entry_token ? v : null;
    } catch { return null; }
  }
  function getVisibleMapReturn() {
    const v = getMapReturn();
    if (!v || v.returning === true) return null;
    // Older tickets had no tab marker. New tickets, their clock and the
    // return action belong only to the tab that opened the side trip.
    return v.entry_token ? getTabMapReturn() : v;
  }
  function getOwnedMapReturn() {
    const v = getTabMapReturn();
    return !get() && v?.returning !== true ? v : null;
  }
  function getMapDetourWhileOnMission() {
    const v = getTabMapReturn();
    return v?.returning === true ? null : v;
  }
  function commitMapReturn(mapReturn) {
    if (!mapReturn) return false;
    try {
      localStorage.setItem(MAP_RETURN_KEY, JSON.stringify({ ...mapReturn, returning: true }));
      location.href = `Civication.html?civiReturnPlace=${encodeURIComponent(mapReturn.place_id)}`;
      return true;
    } catch { return false; }
  }
  function hasOwnedMapReturn() { return getOwnedMapReturn() !== null; }
  function returnFromOwnedMap() { return commitMapReturn(getOwnedMapReturn()); }
  function back() {
    const mission = get();
    if (!mission && commitMapReturn(getVisibleMapReturn())) return true;
    // Taking the mission's return path must not consume another tab's
    // map detour. Clear only an owned ticket or a legacy unscoped one.
    if (getTabMapReturn() || !getMapReturn()?.entry_token) clearMapReturn();
    const raw = s(mission?.return_href) || "Civication.html";
    location.href = /^Civication\.html(?:[?#].*)?$/i.test(raw) ? raw : "Civication.html";
    return true;
  }
  function render(){if(typeof document==="undefined"||!document.body)return null;
  if (document.body.classList.contains("civi-app")) return null;
  const x=get();if(!x){const mapReturn=getVisibleMapReturn();if(mapReturn)return renderMapReturn(mapReturn);remove();return null;}
  const detour = getMapDetourWhileOnMission();
  if (detour) notifyMapClock(detour);
  const detourClock = detour && pausedClock(detour);
  const detourHtml = detour ? `<div class="detour"><small>${detourClock ? `Spilltid ${detourClock}` : "Avstikker fra kartet"}</small><button type="button" class="action" data-return-map-detour>Tilbake til kartet i Civication</button></div>` : "";
  css();const st=state(),d=done(x,st),p=progress(x,st),S=suggestions(x),first=S[0],label=s(x.role_label||x.life_role_label||x.role_id||x.life_role_id)||"oppdrag";let n=document.getElementById(ROOT);if(!n){n=document.createElement("aside");n.id=ROOT;n.setAttribute("aria-label","Civication-modus");document.body.appendChild(n);}n.removeAttribute("data-map-return");n.classList.toggle("open",x.expanded&&!cardOpen());n.classList.toggle("pc",cardOpen());const detourFocused = document.activeElement?.matches?.("[data-return-map-detour]") && n.contains(document.activeElement);const rows=S.length?S.map(r=>`<button class="place" data-place="${esc(r.place.id)}"><span>${esc(r.place.name||r.place.title||r.place.id)}</span><span class="muted">${esc(fd(r.distance))}</span></button>`).join(""):`<div class="row"><span>Ingen sikre stedsforslag ennå</span><span class="muted">Bruk kartet</span></div>`,next=x.completion_mode==="explore_category"?(x.category_id?`Du har ${Number(st.merits?.[x.category_id]?.points||0)} poeng i ${x.category_id}. Se videre krav i Civication.`:"Utforsk History Go, og se livsposisjoner i Civication.") :x.completion_mode==="badge_points"?(()=>{const points=Number(st.merits?.[x.category_id]?.points||0),needed=Number(x.required_points||x.payload.required_points);return d.completed?`Du har ${points} av ${needed} poeng. Tilbake i Civication kan du velge livsposisjonen.`:`${points} av ${needed} poeng i ${x.category_id}. Ta relevante quizer i History Go.`;})():d.completed?"Oppgaven er registrert. Du kan gå tilbake til Civication.":first?`Neste relevante sted: ${s(first.place.name||first.place.title||first.place.id)}`:"Fortsett oppgaven i History Go.";n.innerHTML=`<div class="top"><button class="toggle" data-toggle><span class="mark">C</span><span class="copy"><small>Civication · ${esc(label)} · ${p.current}/${p.total}</small><strong>${d.completed?"✓ ":""}${esc(x.title)}</strong></span></button><button class="return" data-return>${detour ? "Til oppdraget i Civication" : "Tilbake til Civication"}</button></div>${detourHtml}<div class="body">${x.description?`<p>${esc(x.description)}</p>`:""}<div class="row"><strong>${esc(next)}</strong>${first?`<span class="muted">${esc(fd(first.distance))}</span>`:""}</div><div class="places">${rows}</div><div class="actions">${x.quiz_id?`<button class="action" data-quiz="${esc(x.quiz_id)}">Ta quiz</button>`:""}${x.place_id?`<button class="action" data-primary>Vis målsted</button>`:""}<button class="action" data-map>Vis kart</button></div></div>`;if (detourFocused) n.querySelector("[data-return-map-detour]")?.focus({preventScroll:true});const c=card();// A full-screen PlaceCard must not push the mission strip beyond the viewport.
  n.style.bottom=cardOpen()&&c?`${Math.min(Math.round(innerHeight*0.55),Math.max(12,Math.round(innerHeight-c.getBoundingClientRect().top+8)))}px`:"calc(env(safe-area-inset-bottom,0px) + 86px)";
  setNotificationOffset(n);
  return n;}
  function click(e){const t=e?.target;if(!t?.closest||!t.closest(`#${ROOT}`))return;if(t.closest("[data-return-map-detour]")){e.preventDefault();commitMapReturn(getMapDetourWhileOnMission());return;}if(t.closest("[data-return]")){e.preventDefault();back();return;}if(t.closest("[data-toggle]")){e.preventDefault();const x=get();x.expanded=!x.expanded;save(x);render();return;}const p=t.closest("[data-place]");if(p){e.preventDefault();goPlace(p.getAttribute("data-place"));return;}const q=t.closest("[data-quiz]");if(q){e.preventDefault();goQuiz(q.getAttribute("data-quiz"));return;}if(t.closest("[data-primary]")){e.preventDefault();primary(get());return;}if(t.closest("[data-map]")){e.preventDefault();W.HGAppRouter?.toMap?.();}}
  function remove(){
    try { document.getElementById(ROOT)?.remove(); } catch {}
    document.body?.style?.removeProperty?.("--hg-mission-notification-bottom");
  }
  let queued=false;function schedule(){if(queued)return;queued=true;setTimeout(()=>{queued=false;try{render();}catch{}},0);}let booted=false;function boot(){if(booted||typeof document==="undefined")return false;booted=true;document.addEventListener("click",click);["hashchange","hg:appReady","hg:routerReady","hg:geo","hg:placeDiscovered","hg:target-unlock","hg:unlocks","hg:debate-participated","updateProfile","resize","storage","pageshow"].forEach(n=>window.addEventListener(n,schedule));render();setTimeout(schedule,1000);return true;}
  W.HGCivicationMode={SESSION_KEY:KEY,normalizeSession:norm,getSession:get,saveSession:save,endSession:end,readHistoryGoState:state,evaluateCompletion:done,getProgress:progress,scorePlace:score,suggestPlaces:suggestions,formatDistance:fd,navigatePrimary:primary,returnToCivication:back,hasOwnedMapReturn,returnFromOwnedMap,isMapArrivalRoute,render,boot,remove};
  if(typeof document!=="undefined")document.readyState==="loading"?document.addEventListener("DOMContentLoaded",boot,{once:true}):boot();
})();
