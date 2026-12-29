#!/usr/bin/env node
// Browser-free regression for the ordinary toast queue and Civication guidance.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const src = fs.readFileSync(path.join(__dirname, "..", "js/ui/toast.js"), "utf8");
const welcome = fs.readFileSync(path.join(__dirname, "..", "js/ui/onboarding-welcome.js"), "utf8");
const styles = fs.readFileSync(path.join(__dirname, "..", "css/onboarding.css"), "utf8");
const app = fs.readFileSync(path.join(__dirname, "..", "js/app.js"), "utf8");
const gate = app.indexOf("await window.HGLoginGate.ready");
const loadToast = app.indexOf('await safeRun("loadToast"');
const firstCoreDependency = app.indexOf('await safeRun("loadPlaceIdAliases"');
assert.ok(gate >= 0 && gate < loadToast && loadToast < firstCoreDependency,
  "return strip loads after auth but before a later startup failure can strand a player");

function harness({ ready = true, greeted = true, isCivication = false, storage = new Map(), tabStorage = new Map() } = {}) {
  const timers = new Map(), listeners = new Map(), elements = new Map(), documentListeners = new Map();
  let clock = 0, nextId = 1;
  const style = () => ({ display: "", removeProperty(key) { delete this[key]; } });
  function element(tag = "div") {
    return {
      tagName: tag, style: style(), children: [], attributes: {},
      classList: { remove(){}, toggle(){} },
      remove() { if(this.id) elements.delete(this.id); },
      setAttribute(k,v) { this.attributes[k] = v; },
      getAttribute(k) { return this.attributes[k] ?? null; },
      removeAttribute(k) { delete this.attributes[k]; },
      appendChild(e) { this.children.push(e); if(e.id) elements.set(e.id,e); return e; },
      addEventListener(name, handler) { this["on_" + name] = handler; },
      set innerHTML(value) { this.children = []; this._html = value; },
      get innerHTML() { return this._html || ""; }
    };
  }
  const body = element("body");
  body.classList = { contains(k) { return isCivication ? k === "civi-app" : k === "hg-app" || (ready && k === "hg-loaded"); } };
  const toast = element();
  toast.id = "toast";
  body.appendChild(toast);
  if (greeted) storage.set("hg_onboarding_shown_v1", "1");
  const context = {
    window: null,
    document: {
      body, head: element("head"), readyState: "loading",
      createElement: element,
      getElementById(id) { return elements.get(id) || null; },
      querySelector() { return null; },
      addEventListener(type, fn) { documentListeners.set(type, fn); }
    },
    localStorage: {
      getItem(k) { return storage.has(k) ? storage.get(k) : null; },
      setItem(k,v) { storage.set(k,String(v)); },
      removeItem(k) { storage.delete(k); }
    },
    sessionStorage: {
      getItem(k) { return tabStorage.get(k) ?? null; },
      setItem(k,v) { tabStorage.set(k,String(v)); },
      removeItem(k) { tabStorage.delete(k); }
    },
    __HG_APP_READY__: ready,
    addEventListener(name, fn) { (listeners.get(name) || (listeners.set(name, []), listeners.get(name))).push(fn); },
    dispatchEvent(event) { for (const fn of (listeners.get(event.type) || [])) fn(event); },
    setTimeout(fn, delay) { const id = nextId++; timers.set(id,{at:clock + Number(delay || 0), fn}); return id; },
    clearTimeout(id) { timers.delete(id); },
    console, Date, Number, String, Math, Object, Array, JSON,
    location: { hash: "" }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(src, context, { filename: "js/ui/toast.js" });
  function tick(delta) {
    const stop = clock + delta;
    for(let i=0;i<1000;i++) {
      const tasks = [...timers].filter(([,t])=>t.at<=stop).sort((a,b)=>a[1].at-b[1].at||a[0]-b[0]);
      if(!tasks.length) break;
      const [id,t] = tasks[0];
      timers.delete(id);
      clock = t.at;
      t.fn();
      if(i===999) throw new Error("runaway timer loop");
    }
    clock = stop;
  }
  const toastText = () => toast.children.find(x=>x.className==="toast-body")?.textContent;
  return { context, storage, toast, tick, toastText, fire: (type) => context.dispatchEvent({type}),
    click: (selector) => documentListeners.get("click")?.({ target: {closest: key => selector === key || key === "#hgCivicationModeToast" ? {} : null}, preventDefault() {} }) };
}

// Two messages must be shown in full sequence, never overwritten after 350 ms.
{
  const t = harness();
  t.context.showToast("Første melding", 2000);
  t.context.showToast("Andre melding", 2000);
  assert.equal(t.context.HGToastRuntime.getPendingCount(), 2);
  t.tick(260);
  assert.equal(t.toastText(), "Første melding");
  t.tick(500);
  assert.equal(t.toastText(), "Første melding");
  t.tick(1500);
  assert.equal(t.context.HGToastRuntime.isShowing(), false);
  t.tick(120);
  assert.equal(t.toastText(), "Andre melding");
  assert.equal(t.context.HGToastRuntime.getPendingCount(), 0);
  t.tick(2000);
  assert.equal(t.context.HGToastRuntime.isShowing(), false);
}

// Early boot messages must survive until app-ready.
{
  const t = harness({ready:false});
  t.context.showToast("Oppstart", 1800);
  t.tick(5000);
  assert.equal(t.context.HGToastRuntime.getPendingCount(), 1);
  t.context.__HG_APP_READY__ = true;
  t.fire("hg:appReady");
  t.tick(260);
  assert.equal(t.toastText(), "Oppstart");
}

// A first-visit modal must not consume toasts behind the dialog.
{
  const t = harness({greeted:false});
  t.context.HGOnboarding = { FLAG_KEY:"hg_onboarding_shown_v1" };
  t.context.showToast("Etter velkomst", 2000);
  t.tick(600);
  assert.equal(t.context.HGToastRuntime.getPendingCount(), 1);
  t.storage.set("hg_onboarding_shown_v1", "1");
  t.fire("hg:onboardingClosed");
  t.tick(260);
  assert.equal(t.toastText(), "Etter velkomst");
}

// An incoming Civication task must not be hidden behind onboarding's welcome flag.
{
  const t = harness({greeted:false});
  t.context.HGOnboarding = { FLAG_KEY:"hg_onboarding_shown_v1" };
  t.storage.set("hg_civication_mode_v1", JSON.stringify({active:true,title:"Civication-oppdrag"}));
  t.context.showToast("Synlig med aktivt oppdrag", 2000);
  t.tick(260);
  assert.equal(t.toastText(), "Synlig med aktivt oppdrag");
}

// Reward cards and ordinary messages must use the same display slot.
{
  const t = harness();
  const events = [];
  t.context.showToast("Før belønning", 1000);
  t.context.HGToastRuntime.enqueueReward((done) => {
    events.push("reward-shown");
    t.context.setTimeout(() => { events.push("reward-closed"); done(); }, 800);
  });
  t.context.showToast("Etter belønning", 1000);
  t.tick(260);
  assert.equal(t.toastText(), "Før belønning");
  t.tick(1000);
  assert.equal(events.length, 0, "reward cannot cover an active ordinary toast");
  t.tick(120);
  assert.equal(events[0], "reward-shown");
  assert.equal(t.context.HGToastRuntime.isShowing(), true);
  t.tick(800);
  assert.equal(events[1], "reward-closed");
  t.tick(120);
  assert.equal(t.toastText(), "Etter belønning");
  assert.equal(t.context.HGToastRuntime.getPendingCount(), 0);
}

// A cancelled departure can be on screen or still in the shared queue.
for (const active of [true, false]) {
  const t = harness();
  const key = "civication:departure:28:jordal";
  if (!active) t.context.showToast("En annen melding", 800);
  t.context.showToast("Avreise til Jordal", 3800, { key });
  t.context.showToast("Ny avreisetid til Jordal", 3800, { key });
  t.context.showToast("Avreise til en annen aktivitet", 1100, { key: "other-event" });
  t.context.HGToastRuntime.enqueueReward(done => t.context.setTimeout(done, 500));
  t.context.showToast("Avtalen er avlyst");
  t.tick(260);
  assert.equal(t.toastText(), active ? "Avreise til Jordal" : "En annen melding");
  t.context.HGToastRuntime.dismissByKey(key);
  assert.equal(t.context.HGToastRuntime.getPendingCount(), 3);
  assert.equal(t.context.HGToastRuntime.isShowing(), !active);
  t.tick(active ? 120 : 920);
  assert.equal(t.toastText(), "Avreise til en annen aktivitet");
  t.tick(1100 + 120 + 500 + 120);
  assert.equal(t.toastText(), "Avtalen er avlyst");
}

// The Civication mission survives a reload even when older than 24 hours.
{
  const t = harness();
  assert.equal(t.context.HGCivicationMode.saveSession({
    active:true, started_ts: Date.now()-3*86400000,
    title:"Oppdrag fra Civication", target_type:"place", place_id:"akershus_festning"
  }), true);
  assert.equal(t.context.HGCivicationMode.getSession().title, "Oppdrag fra Civication");
  assert.equal(t.context.HGCivicationMode.getSession().place_id, "akershus_festning");
  // Returning to Civication must not destroy the ongoing mission.
  t.context.HGCivicationMode.returnToCivication();
  assert.equal(t.context.location.href, "Civication.html");
  assert.equal(t.context.HGCivicationMode.getSession().place_id, "akershus_festning");
  assert.equal(t.storage.has("hg_civication_mode_v1"), true);
  // An explicit end remains the only operation that discards the session.
  t.context.HGCivicationMode.endSession();
  assert.equal(t.storage.has("hg_civication_mode_v1"), false);
}

// A normal reward tab must not consume a different tab's outbound ticket.
{
  const tab = new Map();
  const civi = harness({isCivication:true,tabStorage:tab});
  const file = path.join(__dirname, "..", "js/Civication/ui/CivicationHistoryGoPlaceLayer.js");
  vm.runInContext(fs.readFileSync(file, "utf8"), civi.context, {filename:file});
  civi.context.CivicationHistoryGoPlaceLayer.visitHistoryGoPlace("karl_johan");
  const key = "hg_civi_map_return_v1";
  const original = civi.storage.get(key);
  const other = harness({storage:civi.storage});
  Object.assign(other.context.location, { pathname: "/index.html", hash: "#/place/karl_johan" });
  assert.equal(other.context.HGCivicationMode.isMapArrivalRoute(),false);
  assert.equal(other.context.HGCivicationMode.render(),null,"another tab at the very same place must be ordinary History Go");
  other.context.HGCivicationMode.returnToCivication();
  assert.equal(other.context.location.href,"Civication.html","a normal navigation cannot consume the other tab's return");
  assert.equal(other.context.HGCivicationMode.hasOwnedMapReturn(),false);
  assert.equal(other.context.HGCivicationMode.returnFromOwnedMap(),false);
  assert.equal(civi.storage.get(key),original);
  const history = harness({storage:civi.storage,tabStorage:tab});
  assert.equal(history.context.HGCivicationMode.hasOwnedMapReturn(),true);
  civi.storage.set(key,JSON.stringify({...JSON.parse(original), started_ts:Date.now()-31*60*1000}));
  assert.equal(history.context.HGCivicationMode.returnFromOwnedMap(),false);
  civi.storage.set(key,original);
  history.context.HGCivicationMode.saveSession({active:true,place_id:"akershus_festning"});
  assert.equal(history.context.HGCivicationMode.returnFromOwnedMap(),false);
  assert.equal(history.context.HGCivicationMode.getSession().place_id,"akershus_festning");
  civi.storage.delete("hg_civication_mode_v1");
  assert.equal(history.context.HGCivicationMode.returnFromOwnedMap(),true);
  assert.equal(history.context.location.href,"Civication.html?civiReturnPlace=karl_johan");
  assert.equal(history.context.HGCivicationMode.returnFromOwnedMap(),false,"single-use ticket");
}

// An explicit side trip should not lose the precise return when another
// History Go mission is active. The mission's own route still works separately.
{
  const tab = new Map();
  const civi = harness({isCivication:true,tabStorage:tab});
  const file = path.join(__dirname, "..", "js/Civication/ui/CivicationHistoryGoPlaceLayer.js");
  vm.runInContext(fs.readFileSync(file, "utf8"), civi.context, {filename:file});
  civi.context.CivicationCalendar = { getClock: () => ({ currentMinutes: 540 }) };
  civi.context.CivicationHistoryGoPlaceLayer.visitHistoryGoPlace("munch_museet");
  const key = "hg_civi_map_return_v1";
  const before = civi.storage.get(key);
  const history = harness({storage:civi.storage,tabStorage:tab});
  Object.assign(history.context.location, {pathname:"/index.html",hash:"#/place/munch_museet"});
  history.context.HGCivicationMode.saveSession({active:true,title:"Oppdrag ved festningen",place_id:"akershus_festning",return_href:"Civication.html?oppdrag=1"});
  const savedMission = history.storage.get("hg_civication_mode_v1");
  history.context.HGCivicationMode.boot();
  const visible = history.context.HGCivicationMode.render();
  assert.match(visible.innerHTML, /Oppdrag ved festningen/);
  assert.match(visible.innerHTML, /data-return-map-detour/);
  assert.match(visible.innerHTML, /Spilltid 09:00/);
  assert.equal(visible.getAttribute("data-map-return"), null, "the mission remains visible");
  history.tick(260);
  assert.match(history.toastText(), /Spillklokka i Civication står på 09:00/);

  const other = harness({storage:civi.storage});
  Object.assign(other.context.location, history.context.location);
  other.context.HGCivicationMode.boot();
  assert.doesNotMatch(other.context.HGCivicationMode.render().innerHTML, /data-return-map-detour/);
  other.click("[data-return-map-detour]");
  assert.equal(other.context.location.href, undefined);
  other.context.HGCivicationMode.returnToCivication();
  assert.equal(other.context.location.href, "Civication.html?oppdrag=1");
  assert.equal(JSON.parse(civi.storage.get(key)).entry_token, JSON.parse(before).entry_token);

  history.click("[data-return-map-detour]");
  assert.equal(history.context.location.href, "Civication.html?civiReturnPlace=munch_museet");
  assert.equal(history.storage.get("hg_civication_mode_v1"), savedMission);
  assert.equal(JSON.parse(civi.storage.get(key)).returning, true);
  assert.doesNotMatch(history.context.HGCivicationMode.render().innerHTML, /data-return-map-detour/);
}

// Civication must load the real ordinary queue before its first producers.
{
  const html = fs.readFileSync(path.join(__dirname, "..", "Civication.html"), "utf8");
  assert.ok(html.includes('id="toast"'));
  assert.ok(html.indexOf('src="js/ui/toast.js"') >= 0);
  assert.ok(html.indexOf('src="js/ui/toast.js"') < html.indexOf('src="js/Civication/lifestory/lifestoryRunner.js"'));
  const civi = harness({ isCivication:true });
  civi.context.showToast("Melding i Civication", 1600);
  civi.tick(260);
  assert.equal(civi.toastText(),"Melding i Civication");
}

// The actual map route carries a labelled return strip across documents.
// It is not an earned visit or a mission and cannot replace an active mission.
{
  const file = path.join(__dirname, "..", "js/Civication/ui/CivicationHistoryGoPlaceLayer.js");
  const tabStorage = new Map();
  const civi = harness({ isCivication:true, tabStorage });
  vm.runInContext(fs.readFileSync(file, "utf8"), civi.context, { filename: file });
  civi.context.CivicationCalendar = { getClock: () => ({ currentMinutes: 495 }) };
  civi.context.showToast("Privat påminnelse fra Civication", 1600);
  civi.context.CivicationHistoryGoPlaceLayer.visitHistoryGoPlace("jernbanetorget");
  assert.equal(civi.context.location.href, "index.html#/place/jernbanetorget");
  assert.ok(!civi.storage.has("visited_places"));
  assert.ok(!civi.storage.has("hg_civication_mode_v1"));
  assert.equal(civi.context.HGCivicationMode.render(), null,"return strip belongs to History Go, not Civication");
  const mapReturn = JSON.parse(civi.storage.get("hg_civi_map_return_v1"));
  civi.storage.set("hg_civi_map_return_v1", JSON.stringify({...mapReturn, place_name:"<Jernbanetorget>"}));
  assert.equal(mapReturn.clock_minute, 495);
  const different = harness({ storage: new Map(civi.storage), greeted: false });
  Object.assign(different.context.location, { pathname: "/index.html", hash: "#/place/aker_brygge" });
  assert.equal(different.context.HGCivicationMode.isMapArrivalRoute(), false);
  different.context.HGCivicationMode.render();
  different.tick(600);
  assert.equal(different.toastText(), undefined, "a different URL does not announce the trip");

  const history = harness({ storage: civi.storage, tabStorage, greeted: false, ready: false });
  history.storage.delete("hg_onboarding_shown_v1");
  Object.assign(history.context.location, { pathname: "/History-Go/index.html", hash: "#/place/jernbanetorget" });
  assert.equal(history.context.HGCivicationMode.isMapArrivalRoute(), true);
  const strip = history.context.HGCivicationMode.render();
  assert.equal(strip.getAttribute("data-map-return"), "true");
  assert.match(strip.style.bottom, /--hg-map-return-bottom/);
  assert.match(strip.innerHTML, /&lt;Jernbanetorget&gt;/);
  assert.match(strip.innerHTML, /Tilbake til Civication/);
  assert.doesNotMatch(strip.innerHTML, /oppdrag|1\/3/);
  assert.match(strip.innerHTML, /08:15/);
  history.tick(1000);
  assert.equal(history.toastText(), undefined, "ready gate still holds");
  history.context.HGOnboarding = { FLAG_KEY: "hg_onboarding_shown_v1" };
  history.context.__HG_APP_READY__ = true;
  history.fire("hg:appReady");
  history.context.HGCivicationMode.render();
  history.tick(500);
  assert.match(history.toastText(), /Spillklokka i Civication står på 08:15/);
  history.context.showToast("Separat melding som skal bli stående");
  history.context.location.hash = "#/quiz/jernbanetorget";
  history.context.HGCivicationMode.render();
  assert.equal(history.toast.style.display, "none", "the clock should not cover quiz choices");
  assert.match(strip.innerHTML, /map-return-clock">Spilltid 08:15/);
  history.tick(120);
  assert.equal(history.toastText(), "Separat melding som skal bli stående");
  history.context.location.hash = "#/place/jernbanetorget";
  history.context.HGCivicationMode.render();
  history.fire("hashchange");
  history.tick(16000);
  assert.equal(history.toast.style.display, "none");
  assert.equal(history.storage.has("hg_onboarding_shown_v1"), false, "the ordinary welcome is not consumed");
  const reload = harness({ storage: civi.storage, tabStorage, greeted: false });
  Object.assign(reload.context.location, history.context.location);
  reload.context.HGCivicationMode.render();
  reload.tick(1000);
  assert.equal(reload.toastText(), undefined, "reload does not repeat the notice");
  history.context.HGCivicationMode.returnToCivication();
  assert.equal(history.context.location.href, "Civication.html?civiReturnPlace=jernbanetorget");
  assert.equal(JSON.parse(civi.storage.get("hg_civi_map_return_v1")).returning, true);
  history.context.HGCivicationMode.saveSession({active:true,title:"Tidligere oppdrag",target_type:"place",place_id:"akershus",return_href:"Civication.html?oppdrag=1"});
  assert.match(history.context.HGCivicationMode.render().innerHTML, /Tidligere oppdrag/);
  assert.equal(history.context.HGCivicationMode.render().getAttribute("data-map-return"), null, "actual missions are not map detours");
  history.context.HGCivicationMode.returnToCivication();
  assert.equal(history.context.location.href, "Civication.html?oppdrag=1");
  assert.ok(!civi.storage.has("hg_civi_map_return_v1"));
  assert.equal(history.context.HGCivicationMode.getSession().title, "Tidligere oppdrag");
  const old = harness();
  old.storage.set("hg_civi_map_return_v1", JSON.stringify({place_id:"old", started_ts: Date.now()-1800001}));
  assert.equal(old.context.HGCivicationMode.render(),null,"old plain visits cannot keep the return strip alive");
}

// Only evidence for the requested quiz may complete a correct-answer mission.
{
  const t = harness();
  const mission = { active:true, target_type:"knowledge", completion_mode:"correct_answer",
    quiz_id:"quiz_specific", category_id:"historie" };
  t.storage.set("merits_by_category", JSON.stringify({ historie:{ points:80 } }));
  assert.equal(t.context.HGCivicationMode.evaluateCompletion(mission).completed, false);
  t.storage.set("hg_unlocks_v1", JSON.stringify({ byQuiz:{ quiz_specific:{ quizId:"quiz_specific" } } }));
  assert.equal(t.context.HGCivicationMode.evaluateCompletion(mission).completed, true);
}

// Every reward producer must enqueue through the shared notification runtime.
for (const file of ["nature-unlock-toast.js", "badge-unlock-toast.js", "person-place-unlock-toast.js"]) {
  const source = fs.readFileSync(path.join(__dirname, "..", "js/ui", file), "utf8");
  assert.match(source, /HGToastRuntime\?\.enqueueReward/, file);
  assert.match(source, /onFinished\?\.\(\)/, file);
}

// Welcome copy reflects the main game, not the test-only mode or card system.
assert.match(welcome, /<ul class="hg-onb-steps">/);
assert.equal((welcome.match(/<li/g) || []).length, 11, "eleven unnumbered onboarding panels including both nature explorers and Språkatlas");
for (const heading of [
  "Utforsk kartet og besøk steder", "Finn fauna", "Finn flora", "Stories", "Lesespor", "Språkatlas Norge", "Psykologirommet",
  "Ta quiz og samle merker", "Se hva du har samlet", "Min profil", "Opplev Civication"
]) assert.ok(welcome.includes(heading), heading);
assert.doesNotMatch(welcome, /stedskort|quizkort|testmodus/i);
assert.match(welcome, /steder du har besøkt/);
assert.match(welcome, /interaktivt læringsmiljø/);
assert.match(welcome, /simulert livsverden/);
assert.match(welcome, /forme din egen vei/);
// The onboarding surface is neutral black; yellow remains an accent, not a background wash.
assert.match(styles, /\.hg-onb-inner\s*\{[\s\S]*?background: #090a0b;/);
assert.match(styles, /\.hg-onb-steps li\s*\{[\s\S]*?background: #151718;/);
assert.doesNotMatch(styles, /rgba\(246, 216, 34, 0\.11\)|rgba\(71, 69, 27/);

// Existing navigation targets remain intact, now embedded in the visible headings.
const cards = welcome.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) || [];
const linkedHeadings = cards.filter((card) => /<strong><(?:a|button)\b[^>]*class="hg-onb-card-link"/.test(card));
assert.equal(linkedHeadings.length, 10, "all ten actionable cards link from their heading");
for (const card of cards) {
  assert.doesNotMatch(card, /<\/p>\s*<(?:a|button)\b[^>]*class="hg-onb-card-link"/, "no duplicate CTA below text");
}
for (const target of ['href="knowledge.html"', 'href="profile.html"', 'href="Civication.html"', 'href="finn-fauna.html"', 'href="finn-flora.html"', 'href="sprakatlas.html"',
  'data-hg-welcome-action="nearby"', 'data-hg-welcome-action="stories"',
  'data-hg-welcome-action="lesespor"', 'data-hg-welcome-action="psychology"']) {
  assert.ok(linkedHeadings.some((card) => card.includes(target)), target);
}
assert.ok(styles.includes(".hg-onb-steps li strong .hg-onb-card-link"), "heading links have dedicated styling");
assert.ok(styles.includes("grid-template-columns: repeat(2, minmax(0, 1fr))"), "desktop card grid");
assert.ok(styles.includes("@media (max-width: 700px)"), "mobile layout");
assert.match(welcome, /hg:onboardingClosed/);
assert.match(welcome, /mission && mission.active === true/);
assert.match(styles, /safe-area-inset-bottom/);
assert.match(styles, /has\(#hgCivicationModeToast\)/);
assert.match(styles, /body\.hg-app\.hg-load-failed > #hgCivicationModeToast\s*\{[^}]*opacity:\s*1[^}]*pointer-events:\s*auto/,
  "a failed History Go load must not hide or disable the Civication return");
console.log("history go toast, welcome and Civication handoff contracts ok");

// Run the real progression engine's boot listener, capturing only its timer
// so asynchronous progress evaluation can complete before the toast assertions.
const { test } = require("node:test");
const onboardingEngine = fs.readFileSync(path.join(__dirname, "..", "js/onboarding/onboardingEngine.js"), "utf8");
test("Only an ordinary entry offers the generic welcome, without silencing Civication progress", async () => {
  const key = "hg_welcome_toast_seen_v1";
  for (const surface of ["civi", "arrival", "history"]) {
    const tab = new Map();
    const t = harness({isCivication:surface === "civi", tabStorage:tab});
    if (surface === "arrival") {
      t.storage.set("hg_civi_map_return_v1",JSON.stringify({place_id:"radhusplassen",started_ts:Date.now()}));
      Object.assign(t.context.location,{pathname:"/index.html",hash:"#/place/radhusplassen"});
      assert.equal(t.context.HGCivicationMode.isMapArrivalRoute(),true);
    }
    t.storage.set("quiz_progress",JSON.stringify({radhusplassen:{completed:["first"]}}));
    let onReady;
    t.context.document.addEventListener = (name, fn) => {
      if (name === "DOMContentLoaded") onReady = fn;
    };
    vm.runInContext(onboardingEngine,t.context,{filename:"js/onboarding/onboardingEngine.js"});
    async function boot() {
      let run;
      const schedule = t.context.setTimeout;
      t.context.setTimeout = fn => { run = fn; return 0; };
      onReady();
      t.context.setTimeout = schedule;
      await run();
    }
    await boot();
    assert.ok(t.context.HGOnboarding.getState().announced.first_quiz,"historic progress still initializes");
    t.tick(500);
    if (surface === "history") {
      assert.match(t.toastText(),/Velkommen tilbake/);
      assert.equal(tab.get(key),"1");
      t.tick(6000);
      await boot();
      t.tick(500);
      assert.equal(t.context.HGToastRuntime.isShowing(),false,"welcome remains session-scoped");
    } else {
      assert.equal(tab.has(key),false,"a game or detour does not consume the welcome");
      assert.equal(t.context.HGToastRuntime.isShowing(),false);
      t.context.CivicationState = {getActivePosition:() => ({career_id:"kunst"})};
      await t.context.HGOnboarding.refresh();
      t.tick(500);
      assert.match(t.toastText(),/Første rolle valgt/);
    }
  }
});

// Only a visible departure notice can cross in the initiating tab. Ordinary
// private feedback, dismissed reminders and queued messages stay in Civication.
{
  const key = "hg_civi_map_return_v1";
  const tab = new Map();
  const civi = harness({isCivication:true,tabStorage:tab});
  const file = path.join(__dirname,"..","js/Civication/ui/CivicationHistoryGoPlaceLayer.js");
  vm.runInContext(fs.readFileSync(file,"utf8"),civi.context,{filename:file});
  civi.context.CivicationCalendar = {getClock:()=>({currentMinutes:1070})};
  const visit=()=>civi.context.CivicationHistoryGoPlaceLayer.visitHistoryGoPlace("jordal_amfi");
  const departure="Snart tid for avreise til Vålerenga – Lillehammer.";
  let shown=0;
  const options={key:"civication:departure:28:jordal_vif_lillehammer_20261217",onShown(){shown++;}};
  civi.context.showToast("Privat melding fra en venn");
  civi.context.showToast(departure,options);
  civi.tick(260);
  visit();
  assert.equal(shown,0,"a queued reminder has not been displayed");
  assert.equal(JSON.parse(civi.storage.get(key)).departure_notice,undefined,"queued notice is not carried");
  civi.toast.children[0].on_click();
  civi.tick(120);
  assert.equal(civi.toastText(),departure);
  assert.equal(shown,1);
  visit();
  assert.equal(JSON.parse(civi.storage.get(key)).departure_notice,departure);

  const arrive=(sessionStorage)=>{
    const hg=harness({storage:civi.storage,tabStorage:sessionStorage});
    Object.assign(hg.context.location,{pathname:"/index.html",hash:"#/place/jordal_amfi"});
    hg.context.HGCivicationMode.boot();
    hg.tick(260);
    return hg;
  };
  const unrelated=arrive(new Map());
  assert.equal(unrelated.context.HGCivicationMode.render(),null);
  assert.equal(unrelated.toastText(),undefined,"an ordinary tab sees neither the clock nor the departure reminder");
  assert.equal(JSON.parse(civi.storage.get(key)).departure_notice,departure,"other tab cannot consume it");
  const hg=arrive(tab);
  assert.equal(hg.toastText(),departure,"the owned view shows the important notice first");
  assert.equal(JSON.parse(civi.storage.get(key)).departure_notice,undefined,"one-shot payload removed");
  hg.toast.children[0].on_click();
  hg.tick(120);
  assert.match(hg.toastText(),/Spillklokka i Civication står på 17:50/);
  assert.notEqual(arrive(tab).toastText(),departure,"no replay on reload");
  civi.toast.children[0].on_click();
  visit();
  assert.equal(JSON.parse(civi.storage.get(key)).departure_notice,undefined,"dismissal is respected");
}

// A canonical queued reminder survives a reload before display in the owning
// map tab. The unrelated message ahead of it stays on the Civication side.
{
  const key="hg_civi_map_return_v1", tab=new Map();
  const civi=harness({isCivication:true,tabStorage:tab});
  const file=path.join(__dirname,"..","js/Civication/ui/CivicationHistoryGoPlaceLayer.js");
  vm.runInContext(fs.readFileSync(file,"utf8"),civi.context,{filename:file});
  civi.context.CivicationCalendar={getClock:()=>({currentMinutes:1084})};
  const flag="departure_notice:14:opera_arya_20261219:depart_now", message="Dra nå til Operaen.";
  civi.context.showToast("Privat melding");
  civi.context.showToast(message,{key:"civication:departure:14:opera_arya_20261219",mapDepartureFlag:flag});
  civi.context.CivicationHistoryGoPlaceLayer.visitHistoryGoPlace("operahuset");
  const arrive=()=>{
    const hg=harness({storage:civi.storage,tabStorage:tab});
    Object.assign(hg.context.location,{pathname:"/index.html",hash:"#/place/operahuset"});
    hg.context.HGCivicationMode.boot();
    return hg;
  };
  arrive();
  assert.equal(tab.has("hg_civi_map_departure_shown"),false);
  const hg=arrive();
  hg.tick(260);
  assert.equal(hg.toastText(),message);
  assert.equal(tab.get("hg_civi_map_departure_shown"),flag);
  assert.equal(JSON.parse(civi.storage.get(key)).pending_departure,undefined);
  const reload=arrive();
  reload.tick(260);
  assert.notEqual(reload.toastText(),message);
}
