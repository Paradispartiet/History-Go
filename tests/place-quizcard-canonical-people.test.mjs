import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { JSDOM } from "jsdom";
const read = f => fs.readFileSync(f,"utf8");
const json = f => JSON.parse(read(f));
const payload = id => json("data/runtime/place-open/"+id+".json");
const kalv = payload("kalvskinnet_slagsted");
const church = payload("oslo_domkirke");
const first = json("data/quizcards/historie/topp10_historie_person_kort_batch1.json").cards.find(c=>c.targetId==="kong_sverre");
const load = async file => { try {return json("data/quizcards/"+file)} catch {return null} };
test("canonical relation and direct authored cards from existing manifests",()=>{
  const people = json("data/people/historie/oslo/people_historie_oslo.json");
  const person = (Array.isArray(people)?people:people.people).find(p=>p.id==="kong_sverre");
  assert.ok(person.places.includes(kalv.place.id));
  assert.equal(person.placeIdStatus[kalv.place.id],"active_verified_place");
  assert.equal(kalv.place.people,undefined);
  assert.deepEqual(kalv.people.map(p=>p.id).sort(),["erling_skakke","kong_sverre"]);
  assert.ok(church.people.some(p=>p.id==="kong_sverre"));
});
test("shipping legacy resolver consumes canonical payload, direct place beats linked person, wrong payload ignored",async()=>{
  const source=read("js/ui/place-card.js");
  const begin=source.indexOf("const PLACE_CARD_QUIZ_CARD_MANIFEST_PATHS");
  const end=source.indexOf("\n/**",source.indexOf("function renderPlaceCardQuizData(",begin));
  let current=kalv;
  const box={window:{DataHub:{loadQuizCardsCollection:load},HGPlaceOpen:{get:()=>current}},resolveQuizCardImage:p=>p.quizCardImage||"",fetch:async file=>({ok:true,json:async()=>json(file)}),escapePlaceCardHTML:t=>String(t??""),tUI:(_k,f)=>f};
  vm.createContext(box);
  vm.runInContext(source.slice(begin,end)+"\nglobalThis.resolveCard=resolvePlaceCardQuizData;",box);
  assert.equal((await box.resolveCard(kalv.place))?.card_id,first.card_id);
  current=church;
  assert.equal((await box.resolveCard(church.place))?.targetId,church.place.id);
  assert.equal(await box.resolveCard(kalv.place),null,"mismatching payload cannot leak another place's People");
  current=kalv;
  assert.equal(await box.resolveCard({...kalv.place,quizCardImage:"existing.webp"}),null,"existing place image remains first fallback");
});
test("shipping compatibility bundle uses actual place-open hydration without copying people onto place",async()=>{
  const dom=new JSDOM('<div id="placeCard" data-current-place-id="kalvskinnet_slagsted"></div><button id="pcFrontCardFlip"></button><div id="pcQuizCardContent" hidden></div><img id="pcQuizCardImage">',{url:"https://history-go.test/",runScripts:"outside-only"});
  const w=dom.window;
  try{
    w.TEST_MODE=true;w.visited={};w.openPlaceCard=async()=>true;
    w.fetch=async input=>{
      const file=decodeURIComponent(new URL(input,w.location.href).pathname).slice(1);
      return {ok:fs.existsSync(file),status:fs.existsSync(file)?200:404,json:async()=>json(file)};
    };
    w.eval(read("js/dataHub.js"));
    w.eval(read("js/data/place-open-loader.js"));
    w.eval(read("js/ui/place-card-quizcards-patch.js"));
    const place=await w.HGPlaceOpen.preload(kalv.place);
    await w.openPlaceCard(place);
    const host=w.document.querySelector("#pcQuizCardContent");
    assert.ok(host.textContent.includes(first.questions[0].question));
    assert.equal(host.querySelectorAll("li").length,10);
    assert.equal(w.HGPlaceOpen.getPlace(place.id).people,undefined);
    const direct=await w.HGPlaceOpen.preload(church.place);
    w.document.querySelector("#placeCard").dataset.currentPlaceId=direct.id;
    await w.openPlaceCard(direct);
    assert.match(host.querySelector("h3").textContent,/Oslo domkirke/i);
    const old=host.firstElementChild;
    await w.openPlaceCard(place);
    assert.equal(host.firstElementChild,old,"stale place cannot replace currently displayed card");
  }finally{dom.window.close()}
});
