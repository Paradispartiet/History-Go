#!/usr/bin/env node
// Endings-kontrakten: uka kåres en slutt fra sluttilstanden — akkurat som
// progresjon ellers tolkes fra evidens, aldri skrives direkte. Testen sikrer:
//   - hver rolle har endings med gyldige kriterier og nøyaktig én standard,
//   - to motsatte spillemønstre (forsiktig/ærlig vs hensynsløst) kårer to
//     ulike, tone-riktige slutter,
//   - isFinalDay er sant på siste dag med innhold, usant før,
//   - fallback til standard når ingenting scorer,
//   - validatoren feiler hardt på kriterier som peker på ukjente signaler.
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const Content = require("../js/Civication/lifestory/lifestoryContent.js");
const State = require("../js/Civication/lifestory/lifestoryState.js");
const Runner = require("../js/Civication/lifestory/lifestoryRunner.js");
const Endings = require("../js/Civication/lifestory/lifestoryEndings.js");

const ROOT = path.join(__dirname, "..");
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
const manifest = readJson("data/Civication/lifestory/manifest.json");

function build(roleId) {
  const e = manifest.roles[roleId];
  return Content.buildContent({
    role: readJson(e.role),
    phaseDefinitions: readJson(manifest.shared.phaseDefinitions),
    roleThreads: readJson(e.threads),
    roleScenes: readJson(e.scenes),
    lifeThreads: readJson(manifest.life.threads),
    lifeScenes: readJson(manifest.life.scenes)
  });
}
function playFullWeek(content, pick) {
  let state = State.createInitialState(content);
  let guard = 0;
  for (let dag = 1; ; dag++) {
    while (!state.dagFerdig) {
      const scene = Runner.selectNextScene(state, content);
      Runner.applyChoice(state, content, scene.id, pick(scene));
      assert.ok(++guard < 300, "uka må terminere");
    }
    if (Endings.isFinalDay(state, content)) break;
    state = Runner.startNextDay(state, content);
  }
  return state;
}
const foerste = (s) => s.valg[0].id;
const siste = (s) => s.valg.filter(choice => !choice.skills_requirement).at(-1).id;

const FORVENTET = {
  arbeidsledig: { foerste: "bygget_kompetanse", siste: "kom_i_jobb" },
  renholder: { foerste: "uke3_sporbar_avslutning", siste: "aapen_arbeidsstatus" },
  ekspeditor: { foerste: "trygg_paa_gulvet", siste: "mistet_tilliten" },
  arealplanlegger: { foerste: "faglig_sterk", siste: "politisk_lydig" },
  controller: { foerste: "sporbar_styring", siste: "hard_kontroll" },
  sport_utover: { foerste: "baerekraftig_profesjonell", siste: "statusjageren" },
  barnehageassistent: { foerste: "trygg_voksen", siste: "drift_foran_barn" },
  psykologi_miljoarbeid: { foerste: "presis_og_trygg", siste: "for_lukket" },
  psykologi_arbeids_og_karriereveiledning: { foerste: "selvstendig_og_opplyst", siste: "systemet_styrte" },
  psykolog: { foerste: "trygg_og_samarbeidende", siste: "kontroll_foran_allianse" },
  spesialistpsykolog: { foerste: "kompleksitet_med_ydmykhet", siste: "ekspertrollen_lukket_rommet" },
  fagansvarlig: { foerste: "kvalitet_som_laering", siste: "prosedyren_som_skjold" },
  klinikkleder: { foerste: "retning_med_baerekraft", siste: "tallene_vant" },
  forsker_psykologi: { foerste: "etterprovbar_forsker", siste: "resultatet_foran_metoden" },
  professor_psykologi: { foerste: "miljo_som_taler_imot_deg", siste: "professoren_som_tyngdepunkt" }
};

for (const roleId of Object.keys(manifest.roles)) {
  const content = build(roleId);
  const endings = content.role.endings;
  assert.ok(Array.isArray(endings) && endings.length >= 2, roleId + ": har endings");
  assert.strictEqual(endings.filter((e) => e.standard).length, 1, roleId + ": nøyaktig én standard");
  assert.ok(FORVENTET[roleId], roleId + ": mangler eksplisitt endings-kalibrering");

  const day1 = State.createInitialState(content);
  assert.ok(!Endings.isFinalDay(day1, content), roleId + ": dag 1 er ikke siste dag");

  const forsiktig = playFullWeek(content, foerste);
  assert.ok(Endings.isFinalDay(forsiktig, content), roleId + ": uka endte på siste dag");
  const endF = Endings.resolveEnding(forsiktig, content);
  assert.strictEqual(endF.id, FORVENTET[roleId].foerste,
    `${roleId}: forsiktig/ærlig spill => ${FORVENTET[roleId].foerste}, fikk ${endF.id} (score ${endF.score})`);
  assert.ok(endF.tekst && endF.tekst.length > 40, roleId + ": endingen har fortellende tekst");

  const hensynsloest = playFullWeek(content, siste);
  const endH = Endings.resolveEnding(hensynsloest, content);
  assert.strictEqual(endH.id, FORVENTET[roleId].siste,
    `${roleId}: hensynsløst spill => ${FORVENTET[roleId].siste}, fikk ${endH.id} (score ${endH.score})`);
  assert.notStrictEqual(endF.id, endH.id, roleId + ": to mønstre gir to ulike slutter");
}

// Etter nattlig restitusjon er det ikke gitt at risikovalg alene betyr
// fysisk utmattelse. Begge sluttene skal fortsatt kunne oppstå.
{
  const content = build("sport_utover");
  const statusDriven = playFullWeek(content, siste);
  assert.strictEqual(statusDriven.tidligereValg.sport_presset_videre, true,
    "risikovalget må være tatt før fysisk utmattelse kan vektlegges");
  assert.strictEqual(Endings.resolveEnding(statusDriven, content).id, "statusjageren",
    "etter reell hvile er statussøkingen fortsatt en separat slutt");
  // Isoler energiterskelen; dette er en regeltest, ikke fabrikkert spillerprogresjon.
  statusDriven.meters.energi = 55;
  assert.strictEqual(Endings.resolveEnding(statusDriven, content).id, "presset_for_langt",
    "lav energi pluss presset-videre-valget gir fortsatt utmattelses-slutten");
}

{
  const content = build("renholder");
  const tomState = State.createInitialState(content);
  const end = Endings.resolveEnding(tomState, content);
  const std = content.role.endings.find((e) => e.standard);
  assert.strictEqual(end.id, std.id, "uten signaler faller vi tilbake på standard-endingen");
  assert.strictEqual(end.standard, true, "fallback er merket standard");
}

const arb = manifest.roles.arbeidsledig;
const raw = {
  role: readJson(arb.role),
  phaseDefinitions: readJson(manifest.shared.phaseDefinitions),
  roleThreads: readJson(arb.threads),
  roleScenes: readJson(arb.scenes),
  lifeThreads: readJson(manifest.life.threads),
  lifeScenes: readJson(manifest.life.scenes)
};
Content.buildContent(raw);
assert.throws(() => {
  const broken = JSON.parse(JSON.stringify(raw));
  broken.role.endings[0].kriterier = { meters: { lykke: { min: 5 } } };
  Content.buildContent(broken);
}, /kriterier\.meters ukjent nøkkel/, "kriterium mot ukjent måler skal kaste");
assert.throws(() => {
  const broken = JSON.parse(JSON.stringify(raw));
  broken.role.endings.forEach((e) => { delete e.standard; });
  Content.buildContent(broken);
}, /forventet nøyaktig én standard-ending/, "null standard-endinger skal kaste");

const uiSource = fs.readFileSync(path.join(ROOT, "js/Civication/ui/CivicationLifestoryUI.js"), "utf8");
assert.ok(uiSource.includes("CivicationLifestoryEndings") && uiSource.includes("isFinalDay"),
  "UI-et kårer en slutt på siste dag");
assert.ok(uiSource.includes("civi-lifestory-ending"), "UI-et rendrer ending-seksjonen");

console.log(`civication lifestory endings ok (${Object.keys(manifest.roles).length} roller, forsiktig vs hensynsløst kårer ulike slutter)`);

// Opt-in factual endings require every criterion; unmarked endings retain scoring.
{
 const s=State.createInitialState(build('renholder'));
 const strict={id:'strict',navn:'Observed result',tekst:'Only after every required fact.',kreverAlleKriterier:true,kriterier:{flagg:{one:true,two:true},meters:{energi:{min:10}},relasjoner:{driftsleder:{min:10}},traader:{usynlig_arbeid:'completed'}}};
 const fallback={id:'neutral',navn:'Open status',tekst:'Review recorded and outstanding work.',standard:true};
 const c={role:{endings:[strict,fallback]}};
 s.tidligereValg.one=true;
 assert.strictEqual(Endings.resolveEnding(s,c).id,'neutral','one matched fact cannot select a strict factual ending');
 s.tidligereValg.two=true;s.threadState.usynlig_arbeid.status='completed';
 assert.strictEqual(Endings.resolveEnding(s,c).id,'strict');
 for(const mutate of [x=>delete x.tidligereValg.one,x=>x.meters.energi=0,x=>x.relasjoner.driftsleder=0,x=>x.threadState.usynlig_arbeid.status='active']){
  const missing=JSON.parse(JSON.stringify(s));mutate(missing);assert.strictEqual(Endings.resolveEnding(missing,c).id,'neutral');
 }
 const additive={...strict};delete additive.kreverAlleKriterier;
 const partial=State.createInitialState(build('renholder'));partial.tidligereValg.one=true;
 assert.strictEqual(Endings.resolveEnding(partial,{role:{endings:[additive,fallback]}}).id,'strict','unmarked behavior is preserved');
}
assert.throws(()=>{const broken=JSON.parse(JSON.stringify(raw));broken.role.endings[0].kreverAlleKriterier='true';Content.buildContent(broken);},/kreverAlleKriterier/,'strict mode rejects a string instead of boolean');

// Criterion fixtures isolate every authored renholder ending and every required fact.
{
 const c=build('renholder');const neutral=c.role.endings.find(e=>e.standard);
 for(const ending of c.role.endings.filter(e=>!e.standard)){
  assert.equal(ending.kreverAlleKriterier,true);
  const s=State.createInitialState(c);const k=ending.kriterier;
  Object.assign(s.tidligereValg,k.flagg);
  for(const [key,range] of Object.entries(k.meters||{}))s.meters[key]=range.min??range.max;
  const isolated={role:{endings:[ending,neutral]}};
  assert.equal(Endings.resolveEnding(s,isolated).id,ending.id);
  for(const flag of Object.keys(k.flagg||{})){
   const missing=JSON.parse(JSON.stringify(s));delete missing.tidligereValg[flag];
   assert.equal(Endings.resolveEnding(missing,isolated).id,neutral.id,ending.id+' requires '+flag);
  }
  for(const [key,range] of Object.entries(k.meters||{})){
   const missing=JSON.parse(JSON.stringify(s));missing.meters[key]=range.min!==undefined?range.min-1:range.max+1;
   assert.equal(Endings.resolveEnding(missing,isolated).id,neutral.id,ending.id+' requires '+key);
  }
 }
 const strict={...c.role.endings[0],standard:true};
 const fresh=State.createInitialState(c);
 assert.equal(Endings.resolveEnding(fresh,{role:{endings:[strict]}}),null,'strict fallback cannot bypass its own facts');
 assert.equal(Endings.resolveEnding(fresh,{role:{endings:[strict,neutral]}}).id,neutral.id);
}

// Test the events that lead to each ending, not just ending-score changes.
const { test } = require("node:test");

function runWithConsequences(content, targetIds, initialChoice, finalChoice, legacy) {
  let state = State.createInitialState(content);
  let save;
  global.CivicationStorageAdapter = {
    writeJson(key, value) { save = JSON.stringify(value); },
    readJson(key, fallback) { return save ? JSON.parse(save) : fallback; }
  };
  try {
    const touched = new Set();
    let reloads = 0;
    let steps = 0;
    while (state.dag <= 6) {
      assert.ok(++steps < 150, "seks fortellingsdager må terminere");
      Runner.advance(state, content);
      const { scene } = Runner.getView(state, content);
      if (state.dagFerdig) {
        Runner.startNextDay(state, content);
        continue;
      }
      assert.ok(scene, 'en aktiv dag må tilby en scene');
      const isRoleScene = targetIds.has(scene.id);
      const isOpening = isRoleScene && scene.id.endsWith('_01');
      const choice = isRoleScene
        ? scene.valg.find(v => v.id === (isOpening ? initialChoice : finalChoice))
        : scene.valg.find(v => Runner.getChoiceAvailability(v).available);
      assert.ok(choice, scene.id);
      if (isRoleScene) {
        assert.equal(touched.has(scene.id), false, scene.id);
        touched.add(scene.id);
        assert.equal(new Set(scene.valg.map(v => v.tekst)).size, 2, scene.id);
        assert.equal(new Set(scene.valg.map(v => v.konsekvensTekst)).size, 2, scene.id);
        if (!isOpening) {
          const branch = scene.id.match(/^(.+)_02/)[1];
          const candidates = Runner.getCandidateScenes(state, content).filter(s => s.id.startsWith(branch + '_02'));
          assert.deepEqual(candidates.map(s => s.id), [scene.id]);
        }
      }
      const result = Runner.applyChoice(state, content, scene.id, choice.id);
      if (isRoleScene) {
        assert.ok(result.konsekvensTekst.startsWith(choice.konsekvensTekst));
        if (isOpening) {
          assert.equal(result.laasteOpp.length, 1);
          const originalFollowUp = scene.id.replace(/_01$/, '_02');
          const alternateFollowUp = originalFollowUp + '_alternativ';
          const isAlternate = initialChoice === 'B';
          assert.deepEqual(result.laasteOpp, [isAlternate ? alternateFollowUp : originalFollowUp]);
          const early = Runner.getCandidateScenes(state, content);
          assert.ok(!early.some(s => s.id === alternateFollowUp || s.id === originalFollowUp));
          if (legacy) {
            // Reproduce an older in-progress save: the old B action unlocked
            // the original scene and did not set the new routing flag.
            delete state.tidligereValg[scene.id.replace(/_01$/, '_alternativt_spor')];
            state.opplaasteScener = state.opplaasteScener.map(id => id === alternateFollowUp ? originalFollowUp : id);
          }
          State.save(state);
          state = State.reconcileContent(State.load(), content);
          assert.ok(state.spilteScener.includes(scene.id), 'valget skal overleve gjeninnlasting');
          reloads += 1;
        }
      }
    }
    assert.equal(reloads, 5);
    return state.arkiv.filter(entry => targetIds.has(entry.sceneId));
  } finally {
    delete global.CivicationStorageAdapter;
  }
}

for (const roleId of ['controller', 'sport_utover']) {
  test(roleId + ': begge valg fører til egne scener og avslutninger, også etter gjeninnlasting', () => {
    const role = manifest.roles[roleId];
    const roleScenes = readJson(role.scenes);
    const roleThreads = readJson(role.threads);
    const content = build(roleId);
    const ids = new Set(roleScenes.scenes.map(s => s.id));
    assert.equal(ids.size, 15);
    const route = (first, last, legacy = false) => runWithConsequences(content, ids, first, last, legacy);
    const aa = route('A', 'A');
    const ab = route('A', 'B');
    const ba = route('B', 'A');
    const bb = route('B', 'B');
    const old = route('B', 'A', true);
    for (const history of [aa, ab, ba, bb, old]) assert.equal(history.length, 10);
    for (const { id } of roleThreads.threads) {
      const branch = history => history.filter(entry => entry.threadId === id);
      const [a0,a1] = branch(aa), [,ab1] = branch(ab), [b0,b1] = branch(ba), [,bb1] = branch(bb), [,old1] = branch(old);
      for (const entry of [a0,a1,ab1,b0,b1,bb1,old1]) assert.ok(entry, id);
      assert.equal(a0.sceneId, b0.sceneId);
      assert.notEqual(a0.konsekvensTekst, b0.konsekvensTekst);
      assert.equal(b1.sceneId, a1.sceneId + '_alternativ');
      assert.equal(a1.sceneId, ab1.sceneId);
      assert.equal(b1.sceneId, bb1.sceneId);
      assert.equal(a1.sceneId, old1.sceneId, 'gamle lagringer får ikke et hull');
      assert.equal(new Set([a1,ab1,b1,bb1].map(e => e.konsekvensTekst)).size, 4, id);
      const readScene = entry => roleScenes.scenes.find(s => s.id === entry.sceneId);
      assert.notEqual(readScene(a1).tekst, readScene(b1).tekst, id);
    }
  });
}
