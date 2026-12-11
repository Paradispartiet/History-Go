const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const npcSource = fs.readFileSync(path.join(root, "js/Civication/systems/civicationNPCs.js"), "utf8");
const contractSource = fs.readFileSync(path.join(root, "js/Civication/systems/civicationActorRoleContract.js"), "utf8");
const index = JSON.parse(fs.readFileSync(path.join(root, "data/Civication/roleWorlds/index.json"), "utf8"));
const npcs = JSON.parse(fs.readFileSync(path.join(root, "data/Civication/npcs/naeringsliv.json"), "utf8"));

function createHarness(options = {}) {
  const fetched = [];
  const storageChanges = [];
  const document = { readyState: "loading", addEventListener() {} };
  const window = { DEBUG: false };
  const ctx = vm.createContext({
    document,
    window,
    fetch: async url => {
      fetched.push(url);
      if (url === "data/Civication/npcs/naeringsliv.json") return { ok: true, json: async () => npcs };
      if (url === "data/Civication/roleWorlds/index.json") {
        return options.badIndex ? { ok: true, json: async () => ({ schema: "invalid", roles: [] }) } : { ok: true, json: async () => index };
      }
      throw new Error("Unexpected fetch: " + url);
    },
    localStorage: {
      setItem(...args) { storageChanges.push(args); },
      getItem() { return null; }
    }
  });
  vm.runInContext(contractSource, ctx, { filename: "civicationActorRoleContract.js" });
  vm.runInContext(npcSource, ctx, { filename: "civicationNPCs.js" });
  return { api: ctx.window.CivicationNPCs, fetched, storageChanges };
}

test("Explicit role bindings cover only canonically matching NPCs", () => {
  assert.equal(npcs.schema, "civication_npc_catalog_v1");
  const withRole = npcs.npcs.filter(npc => npc.role_ref);
  assert.deepEqual(withRole.map(n => n.id).sort(), [
    ...["amina_qureshi_ekspeditor","dalia_haddad_finansdirektor","daniel_tesfay_fagarbeider","eirik_nguyen_ekspeditor","filip_nowak_formann","henrik_shah_avdelingsleder","ingrid_duarte_lager","jonas_kowalski_renholder","leila_karimi_lager","mariam_solberg_formann","marta_nowak_fagarbeider","mikkel_almeida_administrasjon","minh_tran_controller","nadia_farah_avdelingsleder","nora_hassan_administrasjon","samira_farah_renholder","sara_ahmadi_controller","thomas_nguyen_finansdirektor"], "frode_formann", "inger_avdelingsleder", "stein_peer_mellomleder"
  ].sort());
  for (const npc of withRole) {
    assert.ok(index.roles.some(w => w.category === npc.role_ref.category && w.role_scope === npc.role_ref.role_scope));
  }
  assert.equal(npcs.npcs.length, 28);
  assert.deepEqual(npcs.npcs.slice(0, 10).map(n=>[n.id,n.name,n.title]), [["egil_kontrollrom","Egil Berg","Skiftleder, kontrollrommet"],["marit_hr","Marit Skjelbred","HR-konsulent"],["roger_verneombud","Roger Solem","Verneombud"],["solveig_kollega","Solveig Andresen","Operatør, samme linje"],["bjarne_naboarbeider","Bjarne Røed","Operatør, naboskift"],["tor_verksmester","Tor Sandal","Verksmester"],["liv_laerling","Liv Mæland","Lærling, andre år"],["inger_avdelingsleder","Inger Holm","Avdelingsleder"],["stein_peer_mellomleder","Stein Mæland","Mellomleder, naboavdeling"],["frode_formann","Frode Aas","Formann, B-skift"]]);
  assert.equal(new Set(npcs.npcs.map(n=>n.id)).size,28);
});

test("Existing mail sender lookup is unchanged and never preloads role index", async () => {
  const h = createHarness();
  await h.api.load();
  assert.equal(h.api.all().length, 28);
  assert.equal(h.api.lookup("inger_avdelingsleder").name, "Inger Holm");
  assert.equal(h.api.lookup("inger_avdelingsleder").title, "Avdelingsleder");
  assert.equal(h.api.lookup("roger_verneombud").name, "Roger Solem");
  assert.deepEqual(h.fetched, ["data/Civication/npcs/naeringsliv.json"]);
  assert.equal(await h.api.resolveActor("roger_verneombud"), null);
  assert.equal(h.fetched.length, 1, "An unmapped fictional NPC must not fetch the full role catalog");
});

test("Three existing fictional NPCs resolve to stable actor IDs and shared Role Worlds", async () => {
  const h = createHarness();
  const expected = [
    ["inger_avdelingsleder", "avdelingsleder"],
    ["stein_peer_mellomleder", "mellomleder"],
    ["frode_formann", "formann"]
  ];
  for (const [id, scope] of expected) {
    const actor = await h.api.resolveActor(id);
    assert.equal(actor.actor_id, "npc:" + id);
    assert.equal(actor.actor_type, "fictional_npc");
    assert.equal(actor.control_mode, "simulation");
    assert.equal(actor.world_scope, "solo");
    assert.equal(actor.role_ref.category, "naeringsliv");
    assert.equal(actor.role_ref.role_scope, scope);
    assert.equal(actor.role_ref.role_world_path, `data/Civication/roleWorlds/naeringsliv/${scope}.json`);
    assert.equal(actor.role_history.length, 0);
    assert.equal(actor.relationship, undefined);
    assert.equal(actor.salary, undefined);
  }
  assert.equal(h.fetched.filter(f => f.includes("roleWorlds/index.json")).length, 1);
  assert.deepEqual(h.storageChanges, []);
  assert.equal(h.api.lookup("frode_formann").id, "frode_formann");
});

test("Missing or invalid canonical role index fails closed and does not mutate legacy NPCs", async () => {
  const h = createHarness({ badIndex: true });
  const before = h.api.lookup("frode_formann");
  assert.equal(before, null);
  assert.equal(await h.api.resolveActor("frode_formann"), null);
  assert.equal(h.api.lookup("frode_formann").name, "Frode Aas");
  assert.deepEqual(h.storageChanges, []);
});

test("Shell loads actor contract before NPCs for both normal and legacy modes", () => {
  const shell = fs.readFileSync(path.join(root, "js/Civication/civicationShellLoader.js"), "utf8");
  const contract = '"js/Civication/systems/civicationActorRoleContract.js"';
  const npc = '"js/Civication/systems/civicationNPCs.js"';
  const contractAt = [...shell.matchAll(new RegExp(contract.replaceAll(".", "\\."), "g"))].map(m => m.index);
  const npcAt = [...shell.matchAll(new RegExp(npc.replaceAll(".", "\\."), "g"))].map(m => m.index);
  assert.equal(contractAt.length, 2);
  assert.equal(npcAt.length, 2);
  for (let i = 0; i < 2; i += 1) assert.ok(contractAt[i] < npcAt[i]);
});

test("Eighteen new fictional contacts have exact canonical role bindings and resolve without employment", async () => {
  const h = createHarness();
  await h.api.load();
  const additions=npcs.npcs.filter(n=>n.professional_encounter);
  assert.equal(additions.length,18);
  const scopes=new Set(additions.map(n=>n.role_ref.role_scope));
  assert.equal(scopes.size,9);
  for(const scope of scopes){
    const candidates=h.api.getProfessionalCandidates("naeringsliv",scope);
    assert.equal(candidates.length,2);
    assert.ok(candidates.every(n=>n.type==="fiktiv fagkontakt"&&n.role_scopes[0]===scope&&!n.source_place_id));
    for(const c of candidates){
      const actor=await h.api.resolveActor(c.id);
      assert.equal(actor.actor_id,"npc:"+c.id);
      assert.equal(actor.role_ref.role_scope,scope);
      assert.equal(actor.salary,undefined);
      assert.equal(actor.relationship,undefined);
    }
  }
  assert.deepEqual(h.storageChanges,[]);
  assert.equal(h.api.getProfessionalCandidates("historie","ekspeditor").length,0);
  assert.equal(h.api.getProfessionalCandidates("naeringsliv","unknown").length,0);
  assert.equal(h.api.getProfessionalCandidates("naeringsliv","").length,0);
});
test("Existing character catalog, not a new person list, feeds the role candidate view", async () => {
  const h=createHarness();await h.api.load();
  const engine=fs.readFileSync(path.join(root,"js/Civication/systems/civicationPeopleEngine.js"),"utf8");
  const writes=[];const doc={addEventListener(){}};
  const win={CivicationNPCs:h.api,addEventListener(){},dispatchEvent(){}};
  const ctx=vm.createContext({window:win,document:doc,localStorage:{getItem(){return null;},setItem(k,v){writes.push([k,v]);}},fetch:async()=>({ok:true,json:async()=>({people:[]})})});
  vm.runInContext(engine,ctx);
  const v=await win.CivicationPeopleEngine.rebuildPeopleState({career_id:"naeringsliv",role_scope:"ekspeditor"});
  assert.equal(v.available_people.length,2);
  assert.deepEqual(Array.from(v.available_people,n=>n.id).sort(),["amina_qureshi_ekspeditor","eirik_nguyen_ekspeditor"]);
  assert.ok(v.available_people.every(n=>n.source==="role_base"&&n.type==="fiktiv fagkontakt"));
  assert.ok(writes.every(([k])=>k==="hg_civi_people_v1"));
  const unrelated=await win.CivicationPeopleEngine.rebuildPeopleState({career_id:"naeringsliv",role_scope:"renholder"});
  assert.deepEqual(Array.from(unrelated.available_people,n=>n.id).sort(),["jonas_kowalski_renholder","samira_farah_renholder"]);
});
