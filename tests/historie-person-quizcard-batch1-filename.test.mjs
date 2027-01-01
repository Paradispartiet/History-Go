import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { createHash } from "node:crypto";
import { JSDOM } from "jsdom";

const path = "historie/topp10_historie_person_kort_batch1.json";
const oldPath = "historie/topp10_historie_person_kort_batch1 (1).json";
const continuation = "historie/topp10_historie_person_kort_batch2.json";
const base = "data/quizcards/";
const expected = ["kong_sverre","haakon_vii_krigstid","olav_den_hellige","harald_harfagre","max_manus","christian_frederik","roald_amundsen","fridtjof_nansen"];

test("Manifest path restores the exact existing first collection without changing the continuation", async () => {
  assert.ok(!fs.existsSync(base+oldPath), "old unreferenced suffix is not duplicated");
  assert.equal(createHash("sha256").update(fs.readFileSync(base+path)).digest("hex"),"ce781734fd5bd2da733eb2180b6a4a6ae058849c408d6e2be1102f9a7801bee5");
  const dom=new JSDOM("<!doctype html><body></body>",{url:"https://example.test/History-Go/index.html",runScripts:"outside-only"});
  const w=dom.window,requests=[];
  w.fetch=async input=>{
    const url=new URL(input,w.location.href);
    const rel=decodeURIComponent(url.pathname).replace(/^\/History-Go\//,"");
    requests.push(rel);
    const present=fs.existsSync(rel);
    return {ok:present,status:present?200:404,json:async()=>JSON.parse(fs.readFileSync(rel,"utf8"))};
  };
  w.eval(fs.readFileSync("js/dataHub.js","utf8"));
  const manifest=await w.DataHub.loadQuizCardsCollection("historie/manifest.json");
  assert.ok(manifest.collections.indexOf(path.split("/")[1])<manifest.collections.indexOf(continuation.split("/")[1]),"canonical first card order");
  const first=await w.DataHub.loadQuizCardsCollection(path);
  const second=await w.DataHub.loadQuizCardsCollection(continuation);
  assert.equal(first.collection_id,"historie_person_quizkort_topp10_batch_1");
  assert.equal(second.collection_id,"historie_person_quizkort_videre2_batch_2");
  assert.deepEqual(first.cards.map(c=>c.targetId),expected);
  assert.deepEqual(second.cards.map(c=>c.targetId),expected);
  const ids=new Set(first.cards.map(c=>c.card_id));
  for(const c of first.cards){
    assert.equal(c.questions.length,10);
    const next=second.cards.find(x=>x.targetId===c.targetId);
    assert.equal(next.questions.length,10);
    assert.ok(!ids.has(next.card_id),"distinct continuation card ID");
    const q=new Set(c.questions.map(x=>x.question));
    assert.ok(next.questions.every(x=>!q.has(x.question)),"no verbatim question duplication between the two cards");
  }
  assert.ok(requests.includes(base+path));
  assert.ok(requests.includes(base+continuation));
  dom.window.close();
});

test("Existing PlaceCard runtime selects restored first card for the actual Kalvskinnet person link", async () => {
  const dom=new JSDOM('<!doctype html><body><button id="pcFrontCardFlip"></button><div id="pcQuizCardContent" hidden></div><img id="pcQuizCardImage" alt=""></body>',{url:"https://example.test/History-Go/index.html",runScripts:"outside-only"});
  const w=dom.window,requests=[];
  w.TEST_MODE=true;w.visited={};w.HG_I18N={t:(_key,fallback)=>fallback};w.openPlaceCard=async()=>true;
  w.fetch=async input=>{
    const rel=decodeURIComponent(new URL(input,w.location.href).pathname).replace(/^\/History-Go\//,"");
    requests.push(rel);
    const present=fs.existsSync(rel);
    return {ok:present,status:present?200:404,json:async()=>JSON.parse(fs.readFileSync(rel,"utf8"))};
  };
  w.eval(fs.readFileSync("js/dataHub.js","utf8"));
  w.eval(fs.readFileSync("js/ui/place-card-quizcards-patch.js","utf8"));
  const payload=JSON.parse(fs.readFileSync("data/runtime/place-open/kalvskinnet_slagsted.json","utf8"));
  assert.equal(payload.place.id,"kalvskinnet_slagsted");
  assert.ok(payload.people.some(p=>p.id==="kong_sverre"));
  await w.openPlaceCard({...payload.place,people:payload.people});
  const first=JSON.parse(fs.readFileSync(base+path,"utf8")).cards.find(c=>c.targetId==="kong_sverre");
  const next=JSON.parse(fs.readFileSync(base+continuation,"utf8")).cards.find(c=>c.targetId==="kong_sverre");
  const content=w.document.getElementById("pcQuizCardContent");
  assert.equal(content.hidden,false);
  assert.match(content.textContent,/Kong Sverre/);
  assert.equal(content.querySelectorAll(".pc-rendered-quiz-card li").length,10);
  assert.ok(content.textContent.includes(first.questions[0].question),"manifest-first card is rendered");
  assert.ok(!content.textContent.includes(next.questions[0].question),"continuation does not silently override first card");
  assert.ok(requests.includes(base+path));
  assert.ok(requests.includes(base+continuation),"continuation file retained and reachable");
  dom.window.close();
});
