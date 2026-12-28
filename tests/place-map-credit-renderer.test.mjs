import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import vm from "node:vm";
import { JSDOM } from "jsdom";

const code=fs.readFileSync("js/ui/place-map-logos.js","utf8");
const runtime=fs.readFileSync("dist/web/place-unified-surface.js","utf8");
const registry=JSON.parse(fs.readFileSync("data/places/map-logos.json","utf8"));
const src="bilder/kart/steder/a.webp", gitBlob="a".repeat(40), sha256="b".repeat(64);
const good={placeId:"a",src,gitBlob,sha256,approved:true,creator:"Illustratør <A>",license:"CC BY-SA 4.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/",visualReview:{approved:true,reviewedGitBlob:gitBlob,reference:"https://commons.wikimedia.org/wiki/File:A.jpg ; https://example.com/context",note:"Original illustrasjon; bearbeidet & ikke fotografi."}};
const register=(records=[good],active=[{placeId:"a",src}])=>({version:1,approved:active,intakeVariants:records});
function resolver(data) {
  const window={};
  vm.runInNewContext(code,{window,URL,document:{getElementById:()=>null},fetch:async()=>({ok:true,json:async()=>data})});
  return window.HGPlaceMapLogos;
}
test("map credit is tied to the only active, reviewed exact variant",async()=>{
  const api=resolver(register()); await api.load();
  const credit=api.getCredit("a");
  assert.equal(credit.src,src);
  assert.equal(credit.creator,good.creator);
  assert.equal(credit.license,good.license);
  assert.equal(credit.licenseUrl,good.licenseUrl);
  assert.deepEqual([...credit.references],["https://commons.wikimedia.org/wiki/File:A.jpg","https://example.com/context"]);
  assert.equal(credit.reviewNote,good.visualReview.note);
  assert.ok(Object.isFrozen(credit) && Object.isFrozen(credit.references));
  assert.equal(api.get("a").src,src); // existing lookup remains unchanged
  assert.equal(api.getCredit("other"),null);
});
test("incomplete, duplicate, inactive and unsafe credit claims fail closed without changing map art",async()=>{
  const variants=[
    {...good,approved:false},
    {...good,creator:""},
    {...good,sha256:""},
    {...good,license:"Public domain",licenseUrl:"https://creativecommons.org/publicdomain/mark/1.0/"},
    {...good,licenseUrl:"https://example.com/fake-license"},
    {...good,visualReview:{...good.visualReview,approved:false}},
    {...good,visualReview:{...good.visualReview,reviewedGitBlob:"c".repeat(40)}},
    {...good,visualReview:{...good.visualReview,reference:"https://example.com/a ; javascript:alert(1)"}},
    {...good,visualReview:{...good.visualReview,reference:"https://attacker@example.com/a"}},
    {...good,visualReview:{...good.visualReview,note:""}}
  ];
  for(const bad of variants){
    const api=resolver(register([bad])); await api.load();
    assert.equal(api.get("a").src,src);
    assert.equal(api.getCredit("a"),null);
  }
  for(const data of [register([good,good]),register([good],[]),register([good],[{placeId:"a",src:"bilder/kart/steder/b.webp"}])]){
    const api=resolver(data);await api.load();assert.equal(api.getCredit("a"),null);
  }
});
test("project-owned illustration credit does not imply an open licence",async()=>{
  const own={...good,creator:"History Go",license:"project_asset",licenseUrl:null,originalSha256:"c".repeat(64)};
  const api=resolver(register([own]));await api.load();
  assert.equal(api.getCredit("a")?.license,"project_asset");
  assert.equal(api.getCredit("a")?.licenseUrl,null);
  for(const bad of [{...own,creator:"unknown"},{...own,originalSha256:""},{...own,licenseUrl:"https://creativecommons.org/licenses/by/4.0/"}]){
    const other=resolver(register([bad]));await other.load();assert.equal(other.getCredit("a"),null);
  }
});
test("all explicit CC and project map credits on main are tied to actual exact binary bytes",async()=>{
  const api=resolver(registry);await api.load();
  let count=0;
  for(const active of registry.approved){
    const credit=api.getCredit(active.placeId);if(!credit)continue;
    count++;
    const v=registry.intakeVariants.find(x=>x.placeId===active.placeId&&x.src===active.src);
    const bytes=fs.readFileSync(active.src);
    assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),v.sha256,active.placeId);
    assert.equal(crypto.createHash("sha1").update(Buffer.concat([Buffer.from("blob "+bytes.length+"\0"),bytes])).digest("hex"),v.gitBlob,active.placeId);
    assert.equal(credit.src,active.src);
  }
  const expected=registry.intakeVariants.filter(x=>registry.approved.some(a=>a.placeId===x.placeId&&a.src===x.src)&&( /^CC BY(?:-SA)? [234]\.[05](?: NO)?$/.test(x.license||"")&&x.creator&&x.licenseUrl || x.license==="project_asset"&&x.creator==="History Go"&&x.originalSha256&&!x.licenseUrl)).length;
  assert.equal(count,expected);
  assert.ok(count>=86);
});
async function waitFor(f){for(let i=0;i<150;i++){if(f())return;await new Promise(r=>setTimeout(r,10));}throw Error("timeout");}
function scene(lang="nb",data=register(),id="a"){
  const dom=new JSDOM('<!doctype html><html><head></head><body><div id="placeCard" class="is-open"><section data-hg-place-sheet-shell="1" data-place-id="'+id+'"></section></div></body></html>',{url:"https://history-go.test/",runScripts:"outside-only",pretendToBeVisual:true});
  const w=dom.window;
  w.PLACES=[{id,name:"Sted",source_summary:{safe_sources:["Kilde A"]}}];
  w.LEKSIKON_BY_PLACE={[id]:[]};w.HG_I18N={getLang:()=>lang};
  let resolve;
  w.fetch=()=>new Promise(r=>resolve=()=>r({ok:true,json:async()=>data}));
  w.eval(code);w.eval(runtime);
  return {dom,w,resolve:()=>resolve()};
}
test("actual Kilder owner updates delayed map credit without closing dialog or replacing other sources",async()=>{
  const {dom,w,resolve}=scene("pt");
  try{
    w.HGPlaceSheetSections.sources.adopt("a");
    await waitFor(()=>w.document.querySelector('[data-hg-place-sheet-owner="sources"]'));
    const slot=w.document.querySelector('[data-hg-place-sheet-section="sources"]');
    assert.equal(slot.querySelector('[data-image-credit="mapIllustration"]'),null);
    slot.setAttribute("open","");
    const existingSource=slot.querySelector(".hg-place-source-list li");
    const existingOwner=slot.querySelector('[data-hg-place-sheet-owner="sources"]');
    resolve();
    await waitFor(()=>slot.querySelector('[data-image-credit="mapIllustration"]'));
    const card=slot.querySelector('[data-image-credit="mapIllustration"]');
    assert.match(card.textContent,/Ilustração do mapa/);
    assert.match(card.textContent,/Illustratør <A>/);
    assert.match(card.textContent,/CC BY-SA 4.0/);
    assert.match(card.textContent,/não é fotografia/);
    assert.ok(card.querySelector('a[href="https://creativecommons.org/licenses/by-sa/4.0/"]'));
    const references=card.querySelector("details.hg-map-credit-references");
    assert.ok(references);
    assert.equal(references.open,false);
    assert.equal(references.querySelectorAll("li").length,2);
    // The concise credit is visible; the long transformation/source note lives
    // with references in an accessible details disclosure.
    assert.ok(references.textContent.includes(good.visualReview.note));
    assert.match(references.querySelector("summary").textContent,/adaptação/i);
    assert.ok(references.querySelector('a[href="https://commons.wikimedia.org/wiki/File:A.jpg"]'));
    assert.equal(card.querySelector("img"),null);
    assert.equal(card.querySelector("script"),null);
    assert.equal(slot.hasAttribute("open"),true);
    assert.match(slot.textContent,/Kilde A/);
    assert.equal(slot.querySelector(".hg-place-source-list li"),existingSource);
    assert.equal(slot.querySelector('[data-hg-place-sheet-owner="sources"]'),existingOwner);
    assert.equal(slot.querySelectorAll('[data-image-credit="mapIllustration"]').length,1);
  }finally{dom.window.close();}
});

test("a reviewed symbolic map asset shows its localized limitation outside the collapsed references",async()=>{
  const symbolicDisclosure={nb:"Symbolsk materialillustrasjon, ikke en gjengivelse av kunstverket.",pt:"Ilustração simbólica dos materiais, não uma reprodução da obra de arte."};
  const own={...good,creator:"History Go",license:"project_asset",licenseUrl:null,originalSha256:"c".repeat(64),symbolicDisclosure};
  for(const lang of ["nb","pt"]){
    const {dom,w,resolve}=scene(lang,register([own]));
    try{
      w.HGPlaceSheetSections.sources.adopt("a");
      resolve();
      await waitFor(()=>w.document.querySelector('[data-image-credit="mapIllustration"]'));
      const card=w.document.querySelector('[data-image-credit="mapIllustration"]');
      const note=card.querySelector('[data-map-symbolic-disclosure]');
      assert.equal(note?.textContent.trim(),symbolicDisclosure[lang]);
      assert.equal(note.closest("details"),null);
      assert.equal(w.HGPlaceMapLogos.getCredit("a").symbolicDisclosure[lang],symbolicDisclosure[lang]);
      assert.ok(Object.isFrozen(w.HGPlaceMapLogos.getCredit("a").symbolicDisclosure));
    }finally{dom.window.close();}
  }
});
test("malformed symbolic disclosure cannot admit a credit or artwork without both languages",async()=>{
  for(const symbolicDisclosure of [{nb:"Symbolsk",pt:""},null,{nb:7,pt:"texto"},{nb:" ",pt:"texto"}]){
    const api=resolver(register([{...good,symbolicDisclosure}]));
    await api.load();
    assert.equal(api.getCredit("a"),null);
    assert.equal(api.get("a"),null);
  }
});

test("only the three reviewed Criciúma symbolic place motifs carry the exact bilingual visible disclosure",async()=>{
  const ids=["criciuma_monumento_as_etnias","criciuma_monumento_ao_mineiro","criciuma_cruz_sao_paulo_apostolo"];
  const variants=registry.intakeVariants.filter(x=>x.approved&&x.symbolicDisclosure);
  assert.deepEqual(variants.map(x=>x.placeId).sort(),ids.sort());
  for(const variant of variants) for(const lang of ["nb","pt"]){
    const {dom,w,resolve}=scene(lang,registry,variant.placeId);
    try {
      w.HGPlaceSheetSections.sources.adopt(variant.placeId);
      resolve();
      await waitFor(()=>w.document.querySelector('[data-map-symbolic-disclosure]'));
      const note=w.document.querySelector('[data-map-symbolic-disclosure]');
      assert.equal(note.textContent.trim(),variant.symbolicDisclosure[lang]);
      assert.equal(note.closest("details"),null);
      assert.equal(w.HGPlaceMapLogos.get(variant.placeId).src,variant.src);
      assert.equal(w.HGPlaceMapLogos.getCredit(variant.placeId).license,"project_asset");
    }finally{dom.window.close();}
  }
});
