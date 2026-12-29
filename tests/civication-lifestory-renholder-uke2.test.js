#!/usr/bin/env node
// Renholder uke 2: arbeid, avtale og mottak må holdes atskilt.
// Dette tester rollelokal Life Story etter en faktisk spilt første uke.
// Ansettelse og dag-8-utbetaling er bevist i egen ekte browser-E2E (#7303).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const Content = require("../js/Civication/lifestory/lifestoryContent.js");
const State = require("../js/Civication/lifestory/lifestoryState.js");
const Runner = require("../js/Civication/lifestory/lifestoryRunner.js");
function read(relative) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relative), "utf8"));
}
const manifest = read("data/Civication/lifestory/manifest.json");
const entry = manifest.roles.renholder;
const raw = {
  role: read(entry.role),
  phaseDefinitions: read(manifest.shared.phaseDefinitions),
  roleThreads: read(entry.threads),
  roleScenes: read(entry.scenes),
  lifeThreads: read(manifest.life.threads),
  lifeScenes: read(manifest.life.scenes)
};
const content = Content.buildContent(raw);
const ids = raw.roleScenes.scenes.filter(scene => scene.dag === 8 || scene.dag === 9).map(scene => scene.id);
assert.deepEqual(ids.sort(), [
  "ren_u2_d8_ukeplan",
  "ren_u2_d9_tilkomst",
  "ren_u2_d9_soner",
  "ren_u2_d9_belastning",
  "ren_u2_d9_kari_mottak"
].sort());
assert.equal(raw.roleThreads.threads.filter(t => t.id === "renholder_uke2_oppfolging").length, 1);
assert.equal(raw.roleThreads.threads.find(t => t.id === "renholder_uke2_oppfolging").startDag, 8);

function playDay(state, picks = {}, label = "") {
  let steps = 0;
  while (!state.dagFerdig) {
    const scene = Runner.selectNextScene(state, content);
    assert.ok(scene, label + ": found playable scene on day " + state.dag);
    const chosen = picks[scene.id] || scene.valg.find(v => !v.skills_requirement)?.id;
    assert.ok(chosen, label + ": choice exists for " + scene.id);
    Runner.applyChoice(state, content, scene.id, chosen);
    assert.ok(++steps < 120, label + ": day terminates");
  }
  assert.equal(state.dagFerdig, true, label + ": day completed");
  return state;
}
function nextDay(state) {
  assert.equal(state.dagFerdig, true);
  const before = state.dag;
  Runner.startNextDay(state, content);
  assert.equal(state.dag, before + 1, "one story-day rollover");
  return state;
}

// Generate an ordinary first-week archive via the production runner. No
// invented job, progress, receipt, payment, or direct state mutation.
const week1 = State.createInitialState(content);
for (let day = 1; day <= 7; day++) {
  assert.equal(week1.dag, day);
  playDay(week1, {}, "week 1 day " + day);
  if (day < 7) nextDay(week1);
}
const earlierArchive = week1.arkiv.map(row => [row.sceneId, row.valgId]);
assert.ok(earlierArchive.length > 30, "first week is genuinely played");
assert.ok(!week1.spilteScener.includes("ren_u2_d8_ukeplan"), "week two did not fire early");

const cases = [
  {choice:"ettersporr_tilkomst", branch:"ren_u2_d9_tilkomst",
    plan:"tilkomst", day9:"behold_sperring", status:"tilkomst_uavklart", receipt:"overlever_kari"},
  {choice:"avklar_andre_soner", branch:"ren_u2_d9_soner",
    plan:"soner", day9:"utfor_korridor", status:"korridor_utfort", receipt:"overlever_kari"},
  {choice:"avklar_andre_soner", branch:"ren_u2_d9_soner",
    plan:"soner", day9:"meld_hindring", status:"korridor_utsatt", receipt:"behold_utkast"},
  {choice:"ta_opp_belastning", branch:"ren_u2_d9_belastning",
    plan:"belastning", day9:"stopp_uforsvarlig", status:"sikker_tilkomst_venter", receipt:"behold_utkast"}
];

for (const c of cases) {
  const state = JSON.parse(JSON.stringify(week1));
  nextDay(state);
  assert.equal(state.dag, 8);
  assert.ok(Runner.getCandidateScenes(state, content).some(s => s.id === "ren_u2_d8_ukeplan"),
    "day 8 opens the new real work-plan decision");
  playDay(state, {ren_u2_d8_ukeplan:c.choice}, c.plan + " day 8");
  assert.equal(state.tidligereValg.ren_u2_spor, c.plan);
  assert.equal(state.tidligereValg.ren_u2_korridor_utfort, undefined,
    "a day-8 plan never marks cleaning as performed");
  assert.equal(state.tidligereValg.ren_u2_kari_mottatt, undefined,
    "day-8 plan is not a receipt");

  nextDay(state);
  assert.equal(state.dag, 9);
  const branchScene = raw.roleScenes.scenes.find(x => x.id === c.branch);
  assert.ok(branchScene && Runner.conditionsMet(state,branchScene),
    "day-9 branch follows the actual day-8 choice");
  for (const id of ["ren_u2_d9_tilkomst", "ren_u2_d9_soner", "ren_u2_d9_belastning"]) {
    const row = raw.roleScenes.scenes.find(x => x.id === id);
    assert.equal(Runner.conditionsMet(state,row), id === c.branch, "only matching branch is eligible");
  }
  playDay(state, {[c.branch]:c.day9,ren_u2_d9_kari_mottak:c.receipt}, c.plan + " day 9");
  assert.equal(state.tidligereValg.ren_u2_d9_status, c.status);
  assert.equal(state.tidligereValg.ren_u2_korridor_utfort === true,c.day9==="utfor_korridor",
    "only an actually played corridor work choice counts as completed");
  assert.equal(state.tidligereValg.ren_u2_kari_mottatt===true,c.receipt==="overlever_kari",
    "a note left as draft is not a confirmed handover");
  assert.equal(state.tidligereValg.ren_u2_kari_mottak_venter===true,c.receipt==="behold_utkast",
    "pending receipt is explicitly separate");
  assert.ok(!state.tidligereValg.ren_u2_lager_utfort,
    "no branch fabricates access or completes the blocked storage room");
  assert.ok(!state.tidligereValg.ren_u2_drift_utbedret,
    "drift contact is not a repair");
  const visited = state.arkiv.map(row => row.sceneId);
  assert.equal(visited.filter(id => id === c.branch).length, 1);
  assert.equal(visited.filter(id => id === "ren_u2_d9_kari_mottak").length, 1);
  assert.equal(new Set(visited).size,visited.length,"scenes are never played twice");
  assert.deepEqual(state.arkiv.slice(0,earlierArchive.length).map(row => [row.sceneId,row.valgId]),
    earlierArchive,"week-1 history survives week-2 choices");
  const restored = JSON.parse(JSON.stringify(state));
  assert.deepEqual(restored.tidligereValg,state.tidligereValg,"choice evidence survives save/reload");
  assert.ok(Runner.getSymposium(restored,content).tidslinje.some(x=>x.sceneId===c.branch && x.valgId===c.day9),
    "Symposium records the actual chosen response");
// The same actually played first-week state continues through day 14.
  // Every conditional branch is reached from a choice, never inserted flags.
  const week2Picks = c.plan === "tilkomst" ? {
    ren_u2_d10_status:"ettersend_status",ren_u2_d10_runde:"utfor_rom204",
    ren_u2_d10_egenkontroll:"vis_egenkontroll",ren_u2_d11_soel:"ta_avgrenset_runde",
    ren_u2_d11_rengjor:"vask_etter_sikring",ren_u2_d12_metode:"bruk_kjent_metode",
    ren_u2_d12_arbeid:"utfor_kontrollert",ren_u2_d13_tilkomst:"verifiser_fri",
    ren_u2_d13_lagerarbeid:"vask_lager",ren_u2_d14_oversikt:"skille_kategorier",
    ren_u2_d14_rapport:"send_status",ren_u2_d14_kari_mottak:"bekreft_mottak",
    ren_u2_d14_ukeslutt:"for_oppfolging"
  } : c.receipt === "behold_utkast" ? {
    ren_u2_d10_status:"behold_utkast",ren_u2_d10_runde:"utsett_runde",
    ren_u2_d10_utsatt:"meld_restliste",ren_u2_d11_soel:"be_om_risikovurdering",
    ren_u2_d11_avklaring:"overlever_sperret",ren_u2_d12_metode:"avklar_metode",
    ren_u2_d12_veiledning:"for_behov",ren_u2_d13_tilkomst:"fremdeles_sperret",
    ren_u2_d13_sperret:"registrer_rest",ren_u2_d14_oversikt:"be_om_hjelp",
    ren_u2_d14_rapport:"lagre_utkast",ren_u2_d14_utkast:"behold_som_utkast",
    ren_u2_d14_ukeslutt:"avklar_kapasitet"
  } : {
    ren_u2_d10_status:"ettersend_status",ren_u2_d10_runde:"utfor_korridor",
    ren_u2_d10_egenkontroll:"ettersporr_kvalitet",ren_u2_d11_soel:"ta_avgrenset_runde",
    ren_u2_d11_rengjor:"stans_ved_tvil",ren_u2_d12_metode:"bruk_kjent_metode",
    ren_u2_d12_arbeid:"utfor_kontrollert",ren_u2_d13_tilkomst:"fremdeles_sperret",
    ren_u2_d13_sperret:"ta_korridor",ren_u2_d14_oversikt:"skille_kategorier",
    ren_u2_d14_rapport:"send_status",ren_u2_d14_kari_mottak:"avvent_svar",
    ren_u2_d14_ukeslutt:"for_oppfolging"
  };
  const balanceBeforeStory = state.meters.penger;
  for (let day = 10; day <= 14; day++) {
    nextDay(state);
    assert.equal(state.dag, day);
    const daysBefore = new Set(state.arkiv.map(x => x.sceneId));
    playDay(state, week2Picks, c.plan + " day " + day);
    const today = state.arkiv.filter(row => row.dag === day && row.sceneId.startsWith("ren_u2_"));
    assert.ok(today.length >= 2, "day " + day + " has at least two authored decisions");
    assert.ok(today.every(row => !daysBefore.has(row.sceneId)), "new scenes did not replay earlier chapters");
    const saved = JSON.parse(JSON.stringify(state));
    assert.deepEqual(saved.arkiv, state.arkiv, "day " + day + " archive survives serialization");
    assert.deepEqual(saved.tidligereValg, state.tidligereValg, "day " + day + " flags survive save/reload");
  }
  assert.equal(state.meters.penger,balanceBeforeStory,
    "Life Story choices do not mint salaries; wallet payroll belongs to canonical economy");
  assert.ok(!state.tidligereValg.ren_u2_drift_utbedret,
    "a status message must never fabricate a technical repair");
  const verified = state.tidligereValg.ren_u2_d13_lager_tilkomst === "fri";
  assert.equal(state.tidligereValg.ren_u2_lager_utfort===true,
    verified && week2Picks.ren_u2_d13_lagerarbeid==="vask_lager",
    "only actual work after verified physical access completes the blocked room");
  assert.equal(state.tidligereValg.ren_u2_d14_rapport_sendt===true,
    week2Picks.ren_u2_d14_rapport==="send_status",
    "draft cannot be silently sent");
  assert.equal(state.tidligereValg.ren_u2_d14_kari_mottatt===true,
    week2Picks.ren_u2_d14_kari_mottak==="bekreft_mottak",
    "sending and receiving are separate actions");
  assert.ok(state.tidligereValg.ren_u2_uke2_oppsummert);
  const complete = state.tidligereValg.ren_u2_d10_arbeid_utfort===true
    && state.tidligereValg.ren_u2_d14_rapport_sendt===true
    && state.tidligereValg.ren_u2_d14_kari_mottatt===true;
  const Endings=require("../js/Civication/lifestory/lifestoryEndings.js");
  assert.equal(Endings.isFinalDay(state,content),false, "week two is a checkpoint; day 21 now closes the continued story");
  assert.equal(Endings.resolveEnding(state,content)?.id==="uke2_sporbar_avslutning",complete,
    "week-two evidence remains strict even when chapter three is available");
  assert.deepEqual(state.arkiv.slice(0,earlierArchive.length).map(row => [row.sceneId,row.valgId]),
    earlierArchive,"first-week history remains unchanged through day 14");
  assert.equal(new Set(state.arkiv.map(x => x.sceneId)).size,state.arkiv.length,
    "no duplicated scenes through two weeks");
  assert.ok(Runner.getSymposium(JSON.parse(JSON.stringify(state)),content).tidslinje.some(row=>
    row.sceneId==="ren_u2_d14_ukeslutt"),"Symposium contains the played week-two closeout");
}
const weekTwo = raw.roleScenes.scenes.filter(scene => scene.dag >= 10 && scene.dag <= 14);
assert.equal(weekTwo.length,18);
assert.deepEqual([...new Set(weekTwo.map(scene => scene.dag))].sort(),[10,11,12,13,14]);
assert.ok(roleEndingsAreSafe(), "week-two ending must be strict and evidence based");
function roleEndingsAreSafe() {
  const ending=raw.role.endings.find(e=>e.id==="uke2_sporbar_avslutning");
  return !!ending && ending.kreverAlleKriterier === true
    && Object.keys(ending.kriterier.flagg).length===4
    && Object.values(ending.kriterier.flagg).every(v=>v===true)
    && raw.role.ukesluttDager.includes(14);
}

// Payroll is deliberately a separate boundary from story dialogue.
// Replay the canonical game calendar/wallet: seven actual employed days are
// accrued as daily checkpoints, then paid once at day 15. The end-of-week job
// can be lost without erasing already-earned wages.
{
  function storage(seed = {}) {
    const map = new Map(Object.entries(seed));
    return {
      get length() { return map.size; },
      key(i) { return [...map.keys()][i] ?? null; },
      getItem(key) { return map.get(key) ?? null; },
      setItem(key, value) { map.set(key, String(value)); },
      removeItem(key) { map.delete(key); }
    };
  }
  const json = (store, key, fallback) => JSON.parse(store.getItem(key) || JSON.stringify(fallback));
  function earnedWeekEnvironment(store) {
    const window = {
      localStorage: store, setInterval() {}, dispatchEvent() {},
      document: { getElementById: () => null, addEventListener() {} }
    };
    window.HG_CAREERS = read("data/Civication/hg_careers.json").careers;
    const catalog = read("data/Civication/hg_careers.json");
    window.CIVI_CAREER_RULES = [{ global_rules: catalog.global_rules }];
    window.BADGES = [{ id:"naeringsliv", tiers:[{threshold:0,label:"Renholder"}] }];
    window.CivicationObligationEngine = { getQuizCountLastWeek: () => 2 };
    window.CivicationState = {
      getState() { return json(store,"hg_civi_state_v1",{}); },
      setState(patch) {
        const state = { ...this.getState(), ...patch };
        store.setItem("hg_civi_state_v1",JSON.stringify(state));
        return state;
      },
      getWallet() { return json(store,"hg_civi_wallet_v1",{balance:0,last_tick_day_index:8}); },
      updateWallet(wallet) { store.setItem("hg_civi_wallet_v1",JSON.stringify(wallet)); },
      getActivePosition() { return json(store,"hg_active_position_v1",null); },
      setActivePosition(position) { store.setItem("hg_active_position_v1",JSON.stringify(position)); }
    };
    const safeMath = Object.create(Math);
    safeMath.random = () => 1;
    const context = vm.createContext({
      window, localStorage:store, Math:safeMath, Date, console,
      weekKey:()=>"2026-W44",deriveTierFromPoints:()=>({tierIndex:0}),
      Event:class { constructor(type){this.type=type;} },
      CustomEvent:class { constructor(type,opts){this.type=type;this.detail=opts?.detail;} },
      clearTimeout(){},setTimeout(){return 0;}
    });
    for (const script of [
      "js/Civication/core/civicationCalendar.js",
      "js/Civication/core/civicationEconomyEngine.js"
    ]) vm.runInContext(fs.readFileSync(path.join(ROOT,script),"utf8"),context);
    return window;
  }
  const store = storage({
    hg_civi_wallet_v1:JSON.stringify({balance:110,last_tick_day_index:8}),
    merits_by_category:JSON.stringify({naeringsliv:{points:8}})
  });
  const app = earnedWeekEnvironment(store);
  const calendar = app.CivicationCalendar, wallet = () => app.CivicationState.getWallet();
  const economy = app.CivicationEconomyEngine;
  calendar.advanceByMinutes(7*24*60); // A completed first week is the fixture boundary.
  assert.equal(calendar.getClock().dayIndex,8);
  app.CivicationState.setActivePosition({career_id:"naeringsliv",role_key:"renholder",title:"Renholder"});
  const initialBalance = wallet().balance;
  for (let day = 8; day <= 14; day++) {
    assert.equal(calendar.getClock().dayIndex,day);
    economy.recordCompletedDay(day);
    economy.recordCompletedDay(day); // Replay is idempotent.
    assert.equal(wallet().completed_game_days_v1.length,day-7,"one work record per played day");
    economy.tickWeekly();
    assert.equal(wallet().balance,initialBalance,"no salary before the seven actual workdays");
    calendar.advanceByMinutes(24*60);
  }
  assert.equal(calendar.getClock().dayIndex,15);
  const earned = wallet().completed_game_days_v1;
  assert.equal(earned.length,7);
  assert.ok(earned.every(r=>r.careerId==="naeringsliv" && r.weeklyNet > 0));
  const expected = Math.floor(earned.reduce((sum,r)=>sum+r.weeklyNet,0)/7);
  assert.ok(expected>0,"a full workweek has earned positive catalog salary");
  app.CivicationState.setActivePosition(null); // A legitimate job end before payday.
  economy.tickWeekly();
  assert.equal(wallet().balance,initialBalance+expected,"week-2 accrued wages survive job end");
  assert.equal(wallet().last_tick_day_index,15,"week-2 settlement uses game day 15");
  assert.equal(wallet().completed_game_days_v1.length,0,"settled workday records are consumed");
  economy.tickWeekly();
  assert.equal(wallet().balance,initialBalance+expected,"the same week cannot be paid twice");
  const restored = earnedWeekEnvironment(store);
  assert.equal(restored.CivicationCalendar.getClock().dayIndex,15,"saved calendar reopens on payday");
  restored.CivicationEconomyEngine.tickWeekly();
  assert.equal(wallet().balance,initialBalance+expected,"reload cannot duplicate settled salary");

  // Continue the same canonical calendar for an actual third employed game week.
  // Narrative choices never produce these daily records or automatic payment.
  restored.CivicationState.setActivePosition({career_id:"naeringsliv",role_key:"renholder",title:"Renholder"});
  const beforeWeek3 = wallet().balance;
  for (let day=15;day<=21;day++) {
    assert.equal(restored.CivicationCalendar.getClock().dayIndex,day);
    restored.CivicationEconomyEngine.recordCompletedDay(day);
    restored.CivicationEconomyEngine.recordCompletedDay(day);
    assert.equal(wallet().completed_game_days_v1.length,day-14,
      "exactly one week-three work record per earned game day");
    restored.CivicationEconomyEngine.tickWeekly();
    assert.equal(wallet().balance,beforeWeek3,"no week-three salary before game day 22");
    restored.CivicationCalendar.advanceByMinutes(24*60);
  }
  assert.equal(restored.CivicationCalendar.getClock().dayIndex,22);
  const thirdWeekEarned=wallet().completed_game_days_v1;
  assert.equal(thirdWeekEarned.length,7);
  assert.ok(thirdWeekEarned.every(r=>r.careerId==="naeringsliv" && r.weeklyNet>0));
  const expectedThirdWeek=Math.floor(thirdWeekEarned.reduce((sum,r)=>sum+r.weeklyNet,0)/7);
  assert.ok(expectedThirdWeek>0);
  restored.CivicationState.setActivePosition(null); // Earned wages survive job loss.
  restored.CivicationEconomyEngine.tickWeekly();
  assert.equal(wallet().balance,beforeWeek3+expectedThirdWeek,"week-three wages settle once on day 22");
  assert.equal(wallet().last_tick_day_index,22);
  assert.equal(wallet().completed_game_days_v1.length,0,"paid work records are consumed");
  restored.CivicationEconomyEngine.tickWeekly();
  assert.equal(wallet().balance,beforeWeek3+expectedThirdWeek,"no duplicate day-22 salary");
  const weekThreeReload=earnedWeekEnvironment(store);
  assert.equal(weekThreeReload.CivicationCalendar.getClock().dayIndex,22);
  weekThreeReload.CivicationEconomyEngine.tickWeekly();
  assert.equal(wallet().balance,beforeWeek3+expectedThirdWeek,"no duplicate payroll after reload");
}

console.log("renholder week-2 day 8–14: 4 actual playthroughs; day-15 and day-22 canonical payroll boundaries passed");

// These authored moments use the shared Lilleborg clock when played in the
// mapped job. Keep morning checks, work, report and receipt distinct.
const thirdWeekClosingScenes = [
  [17, "klage", "etterkontroll", "avklaring", "spor", "kontroll", "avklaring"],
  [18, "hms", "utforsel", "avvent", "rute", "avgrenset", "avventer"],
  [19, "tilkomst", "romarbeid", "opptatt", "tilkomst", "fri", "opptatt"],
  [20, "avstemming", "sporbar_liste", "uavklart_liste", "oversikt", "etterprovbar", "avklaring"]
].flatMap(([day,opening,followA,followB,flag,valA,valB]) => {
  const id = "ren_u3_d"+day+"_";
  return [
    {day,id:id+opening,target:"forenoon",start:"morning",authored:"morgen",early:"morning",earlyMinute:480,minute:540,
      trace:["morning"],played:[],thread:"renholder_uke2_oppfolging",shift:true},
    ...[[followA,valA],[followB,valB]].map(([follow,value]) => ({
      day,id:id+follow,target:"workday",early:"forenoon",earlyMinute:540,minute:600,
      trace:["forenoon"],played:[id+opening],thread:"renholder_uke2_oppfolging",flag:[id+flag,value]
    }))
  ];
});
thirdWeekClosingScenes.push(
  {day:21,id:"ren_u3_d21_ukeoversikt",target:"forenoon",start:"morning",authored:"morgen",early:"morning",earlyMinute:480,minute:540,
    trace:["morning"],played:[],thread:"renholder_uke2_oppfolging",shift:true},
  {day:21,id:"ren_u3_d21_rapport",target:"afternoon",early:"lunch",earlyMinute:720,minute:900,
    trace:["forenoon","workday","lunch"],played:["ren_u3_d21_ukeoversikt"],thread:"renholder_uke2_oppfolging",caption:"Etter vakta"},
  ...[["mottak","sendt"],["utkast","utkast"],["ukeslutt","sendt"]].map(([scene,report]) => ({
    day:21,id:"ren_u3_d21_"+scene,target:"evening",early:"dinner",earlyMinute:1020,minute:1140,authored:"kveld",
    trace:["forenoon","workday","lunch","afternoon","dinner"],thread:"renholder_uke2_oppfolging",
    played:["ren_u3_d21_ukeoversikt","ren_u3_d21_rapport"].concat(scene==="ukeslutt"?["ren_u3_d21_mottak"]:[]),
    flag:["ren_u3_d21_rapport_status",report]
  }))
);

for (const timing of [
  ...thirdWeekClosingScenes,
  ...[[11,"soel"],[12,"metode"]].map(([day,name])=>({
    day,id:"ren_u2_d"+day+"_"+name,target:"forenoon",start:"morning",authored:"morgen",
    early:"morning",earlyMinute:480,minute:540,trace:["morning"],played:[],
    thread:"renholder_uke2_oppfolging",shift:true
  })),
  {day:8,id:"wave_e_life21_d8_foerste_spor",target:"afternoon",early:"lunch",earlyMinute:720,minute:900,
    trace:["forenoon","workday","lunch"],played:["ren_u2_d8_ukeplan"],thread:"wave_e_life21"},
  {day:9,id:"wave_e_life21_d9_utkastet",target:"afternoon",early:"forenoon",earlyMinute:540,minute:900,
    authored:"formiddag",trace:["forenoon","workday","lunch"],played:["wave_e_life21_d8_foerste_spor","ren_u2_d9_soner"],thread:"wave_e_life21",
    flag:["life21_initial_focus","skape"],caption:"Etter vakta"},
  {day:9,id:"wave_e_life21_d9_runden",target:"afternoon",early:"forenoon",earlyMinute:540,minute:900,
    authored:"formiddag",trace:["forenoon","workday","lunch"],played:["wave_e_life21_d8_foerste_spor","ren_u2_d9_soner"],thread:"wave_e_life21",
    flag:["life21_initial_focus","narmiljo"],caption:"Etter vakta"},
  {day:9,id:"wave_e_life21_d9_meldingen",target:"afternoon",early:"forenoon",earlyMinute:540,minute:900,
    authored:"formiddag",trace:["forenoon","workday","lunch"],played:["wave_e_life21_d8_foerste_spor","ren_u2_d9_soner"],thread:"wave_e_life21",
    flag:["life21_initial_focus","relasjoner"],caption:"Etter vakta"},
  {day:9,id:"ren_u2_d9_kari_mottak",target:"evening",early:"dinner",earlyMinute:1020,minute:1140,
    trace:["forenoon","workday","lunch","afternoon","dinner"],
    played:["ren_u2_d9_soner","wave_e_life21_d9_utkastet"],thread:"renholder_uke2_oppfolging"},
  {day:11,id:"ren_u2_d11_rengjor",target:"workday",early:"forenoon",earlyMinute:540,minute:600,
    trace:["forenoon"],played:["ren_u2_d11_soel"],thread:"renholder_uke2_oppfolging",route:"arbeid"},
  {day:11,id:"ren_u2_d11_avklaring",target:"workday",early:"forenoon",earlyMinute:540,minute:600,
    trace:["forenoon"],played:["ren_u2_d11_soel"],thread:"renholder_uke2_oppfolging",route:"avklar"},
  {day:12,id:"ren_u2_d12_arbeid",target:"workday",early:"forenoon",earlyMinute:540,minute:600,
    trace:["forenoon"],played:["ren_u2_d12_metode"],thread:"renholder_uke2_oppfolging",method:"kjent"},
  {day:12,id:"ren_u2_d12_veiledning",target:"workday",early:"forenoon",earlyMinute:540,minute:600,
    trace:["forenoon"],played:["ren_u2_d12_metode"],thread:"renholder_uke2_oppfolging",method:"avklaring"},
  {day:13,id:"ren_u2_d13_tilkomst",target:"forenoon",early:"morning",earlyMinute:480,minute:540,
    trace:["morning"],played:[],thread:"renholder_uke2_oppfolging",start:"morning",authored:"morgen",shift:true},
  {day:13,id:"ren_u2_d13_lagerarbeid",target:"workday",early:"forenoon",earlyMinute:540,minute:600,
    trace:["forenoon"],played:["ren_u2_d13_tilkomst"],thread:"renholder_uke2_oppfolging",access:"fri"},
  {day:13,id:"ren_u2_d13_sperret",target:"workday",early:"forenoon",earlyMinute:540,minute:600,
    trace:["forenoon"],played:["ren_u2_d13_tilkomst"],thread:"renholder_uke2_oppfolging",access:"sperret"},
  {day:14,id:"ren_u2_d14_rapport",target:"afternoon",early:"lunch",earlyMinute:720,minute:900,
    trace:["forenoon","workday","lunch"],played:["ren_u2_d14_oversikt"],thread:"renholder_uke2_oppfolging",caption:"Etter vakta"},
  {day:14,id:"ren_u2_d14_kari_mottak",target:"evening",early:"dinner",earlyMinute:1020,minute:1140,authored:"kveld",
    trace:["forenoon","workday","lunch","afternoon","dinner"],played:["ren_u2_d14_oversikt","ren_u2_d14_rapport"],
    thread:"renholder_uke2_oppfolging",report:"sendt"},
  {day:14,id:"ren_u2_d14_utkast",target:"evening",early:"dinner",earlyMinute:1020,minute:1140,authored:"kveld",
    trace:["forenoon","workday","lunch","afternoon","dinner"],played:["ren_u2_d14_oversikt","ren_u2_d14_rapport"],
    thread:"renholder_uke2_oppfolging",report:"utkast"},
  {day:15,id:"ren_u3_d15_arbeid",target:"workday",early:"forenoon",earlyMinute:540,minute:600,
    trace:["forenoon"],played:["ren_u3_d15_status"],thread:"renholder_uke2_oppfolging"},
  {day:15,id:"ren_u3_d15_lonnsstatus",target:"evening",early:"dinner",earlyMinute:1020,minute:1140,authored:"kveld",
    trace:["forenoon","workday","lunch","afternoon","dinner"],played:["ren_u3_d15_status","ren_u3_d15_arbeid"],thread:"renholder_uke2_oppfolging"},
  {day:15,id:"ren_u3_d15_status",target:"confirmed handover",start:"morning",authored:"morgen",played:[],thread:"renholder_uke2_oppfolging",
    report:"sendt",carriedStatus:"utfort",receipt:true,copy:/Kari bekreftet at hun fikk ukesrapporten.*står som rengjort/},
  {day:15,id:"ren_u3_d15_status",target:"unsent draft",start:"morning",authored:"morgen",played:[],thread:"renholder_uke2_oppfolging",
    report:"utkast",carriedStatus:"sperret",copy:/Kari har ikke fått den.*Lageret var fortsatt sperret/},
  {day:15,id:"ren_u3_d15_status",target:"receipt pending",start:"morning",authored:"morgen",played:[],thread:"renholder_uke2_oppfolging",
    report:"sendt",access:"fri",copy:/har ikke bekreftet mottak.*ikke ført lageret som rengjort/},
  {day:15,id:"ren_u3_d15_status",target:"an older save",start:"morning",authored:"morgen",played:[],thread:"renholder_uke2_oppfolging",
    copy:/Kari ber deg se over romlista fra forrige uke/},
  {day:16,id:"ren_u3_d16_materiell",target:"forenoon",start:"morning",authored:"morgen",early:"morning",earlyMinute:480,minute:540,
    trace:["morning"],played:[],thread:"renholder_uke2_oppfolging",shift:true},
  {day:16,id:"ren_u3_d16_kjent_rute",target:"workday",early:"forenoon",earlyMinute:540,minute:600,
    trace:["forenoon"],played:["ren_u3_d16_materiell"],thread:"renholder_uke2_oppfolging",material:"kjent_rute"},
  {day:16,id:"ren_u3_d16_mangel",target:"workday",early:"forenoon",earlyMinute:540,minute:600,
    trace:["forenoon"],played:["ren_u3_d16_materiell"],thread:"renholder_uke2_oppfolging",material:"mangel_meldt"}
]) require("node:test").test("Lilleborg: "+timing.id+" waits for "+timing.target, async () => {
  const {JSDOM}=require("jsdom");
  const dom=new JSDOM('<body><section id="civiLifestoryPanel"></section></body>',{
    url:"https://example.test/Civication.html",runScripts:"outside-only"
  });
  const w=dom.window;
  try {
    const fs=require("node:fs"), path=require("node:path");
    const read=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
    const position={career_id:"naeringsliv",role_key:"renholder",title:"Renholder",
      place_id:"lilleborg_fabrikker",employer_context:{place_id:"lilleborg_fabrikker",source:"renholder_commute_pilot"}};
    w.CivicationState={getActivePosition:()=>position};
    w.fetch=async resource=>{
      try {const json=JSON.parse(read(String(resource).replace(/^\.?\//,"")));return {ok:true,json:async()=>json};}
      catch{return {ok:false,status:404};}
    };
    const load=(...names)=>names.forEach(file=>w.eval(read("js/Civication/"+file)));
    load("core/CivicationStorageAdapter.js","core/civicationJsonStore.js","core/civicationCalendar.js",
      "systems/day/dayCalendarBridge.js","systems/civicationCareerRoleResolver.js",
      "lifestory/lifestoryContent.js","lifestory/lifestoryState.js","lifestory/lifestoryRunner.js",
      "lifestory/lifestoryEndings.js");
    const C=w.CivicationLifestoryContent,S=w.CivicationLifestoryState,cal=w.CivicationCalendar;
    const saved=S.createInitialState(await C.loadContent("renholder"));
    const {id,day,target}=timing;
    Object.assign(saved,{dag:day,livsdag:day,kalenderDag:day,fase:timing.authored || (day===9?"kveld":"ettermiddag"),
      threadState:{[timing.thread]:{status:"active",step:0,lastSceneId:null}},
      spilteScener:timing.played.slice()});
    if (day===9) saved.tidligereValg.ren_u2_spor="soner";
    if (timing.route) saved.tidligereValg.ren_u2_d11_rute=timing.route;
    if (timing.method) saved.tidligereValg.ren_u2_d12_metode=timing.method;
    if (timing.access) saved.tidligereValg.ren_u2_d13_lager_tilkomst=timing.access;
    if (timing.report) saved.tidligereValg.ren_u2_d14_rapport_status=timing.report;
    if (timing.carriedStatus) saved.tidligereValg.ren_u2_d13_lager_status=timing.carriedStatus;
    if (timing.carriedStatus==="utfort") saved.tidligereValg.ren_u2_lager_utfort=true;
    if (timing.receipt) saved.tidligereValg.ren_u2_d14_kari_mottatt=true;
    if (timing.material) saved.tidligereValg.ren_u3_d16_materiell=timing.material;
    if (timing.flag) saved.tidligereValg[timing.flag[0]]=timing.flag[1];
    const start=timing.start || "forenoon";
    S.save(saved);cal.setClock({dayIndex:day,phase:start,currentMinutes:start==="morning"?480:540});
    const trace=[];
    w.CivicationDayProgression={
      inspect:()=>({canAdvance:true}),
      advancePhaseIfReady:async()=>{
        const before=cal.getPhase();trace.push(before);
        cal.setPhase(cal.DAY_PHASES[cal.DAY_PHASES.indexOf(before)+1]);
        w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
        return {advanced:true};
      }
    };
    const isHour = id === "wave_e_life21_d8_foerste_spor";
    if (isHour) {
      w.CivicationDailyMailBuilder = { inspect: () => ({ runtime: { calendar_day: day, items: [] } }) };
      load("systems/civicationSpatialDayBridge.js");
    }
    load("ui/CivicationLifestoryUI.js");
    const panel=w.document.getElementById("civiLifestoryPanel");
    const select=()=>panel.querySelector('[data-lifestory-scene="'+id+'"][data-lifestory-choice]');
    const wait=()=>panel.querySelector('[data-cleaning-calendar-advance="'+target+'"]');
    const until=async(fn)=>{
      for(let i=0;i<75;i++){if(fn())return;await new Promise(resolve=>setTimeout(resolve,15));}
      throw Error("Expected the calendar-aware story view");
    };
    await until(()=>wait()||select());
    if (timing.copy) {
      assert.match(panel.querySelector('[data-lifestory-audio-scene="'+id+'"] p').textContent,timing.copy);
      assert.equal(S.load().tidligereValg.ren_u2_d14_kari_mottatt===true,!!timing.receipt);
      assert.equal(S.load().spilteScener.includes(id),false);
      assert.equal(cal.getClock().currentMinutes,480);
      return;
    }
    assert.equal(select(),null,"choices must not appear before the correct shift phase");
    assert.ok(wait());
    const ui=w.CivicationLifestoryUI;
    assert.equal(ui.getCurrentSceneInfo().sceneId,null);
    assert.equal(ui.calendarStoryCheckpoint(start),null);
    wait().click();await until(select);
    // The phase event renders before the async calendar handler finishes.
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(trace,timing.trace);
    assert.equal(cal.getPhase(),target);
    assert.equal(ui.calendarStoryCheckpoint(target).id,"cleaning-calendar-story:"+id);
    const caption=timing.caption || (target==="workday" || timing.shift ? "I vakta" : null);
    if (caption) assert.ok(panel.querySelector(".civi-lifestory-kicker").textContent.includes(caption));
    const stale=select();
    cal.setClock({phase:timing.early,currentMinutes:timing.earlyMinute});stale.click();
    assert.ok(!S.load().spilteScener.includes(id));
    cal.setClock({phase:target,currentMinutes:timing.minute});ui.refresh();
    if (isHour) {
      w.CivicationPlayerMeetForecast = { leisureArrivalWarning: () => ({ startMinute: 930 }) };
      ui.refresh();
      assert.ok(select().disabled);
      assert.match(select().textContent,/ikke tid før neste avtale/);
      select().click();
      assert.equal(cal.getClock().currentMinutes,900);
      assert.ok(!S.load().spilteScener.includes(id));
      delete w.CivicationPlayerMeetForecast;
      cal.setClock({currentMinutes:1000});
      ui.refresh();
      assert.ok(select().disabled, "do not cross the calendar boundary to fit an hour");
      assert.match(select().textContent,/mindre enn en time igjen/);
      cal.setClock({currentMinutes:900});
      ui.refresh();
      assert.match(select().textContent,/60 spillminutter · ferdig kl\. 16\.00/i);
      const save = S.save;
      S.save = () => {};
      select().click();
      S.save = save;
      assert.equal(cal.getClock().currentMinutes,900,"an unsuccessful story save cannot consume the hour");
      assert.equal(cal.getClock().dailyFlags?.civi_life21_creative_hour,undefined);
      assert.ok(!S.load().spilteScener.includes(id));
    }
    select().click();
    assert.equal(S.load().spilteScener.filter(x=>x===id).length,1);
    assert.equal(cal.getClock().dayIndex,day);
    if (isHour) {
      assert.equal(cal.getClock().currentMinutes,960);
      assert.deepEqual(JSON.parse(JSON.stringify(cal.getClock().dailyFlags.civi_life21_creative_hour)),
        { day:8,start:900,end:960 });
      stale.click();
      assert.equal(cal.getClock().currentMinutes,960,"a stale choice does not spend another hour");
      assert.equal(S.load().spilteScener.filter(x=>x===id).length,1);
    }
  }finally{dom.window.close();}
});
