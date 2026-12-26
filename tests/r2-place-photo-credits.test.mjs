import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = path => fs.readFileSync(new URL("../"+path, import.meta.url), "utf8");
const places = ["blaa","john_dee","rockefeller","salt"].map(id => JSON.parse(read("data/places/musikk/oslo/places_musikk/"+id+".json")));
function load(path, name, globals={}) {
  const window={setInterval(){return 0;},clearInterval(){}};
  const context={window,URL,document:{readyState:"loading",addEventListener(){}},...globals};
  const source=read(path);
  assert.ok(source.includes("})(window);"));
  vm.runInNewContext(source.replace("})(window);","global.__testRenderSources = renderSources; })(window);"),context);
  return window.__testRenderSources;
}
const popup=load("js/ui/place-popup-tabs.js");
const nodes={fagverkPlaceSourcesSection:{hidden:true},fagverkPlaceSources:{innerHTML:""}};
const fagverk=load("js/fagverk-sted.js","renderSources",{document:{readyState:"loading",addEventListener(){},getElementById(id){return nodes[id];}}});
function assertCredits(html,place) {
  assert.equal((html.match(/class="hg-active-photo-credit"/g)||[]).length,2);
  assert.ok(html.includes("Stedsbilde"));
  assert.ok(html.includes("Stående bilde"));
  for(const field of ["image","frontImage"]){
    const meta=place[field+"Meta"];
    assert.ok(html.includes(meta.credit));
    assert.ok(html.includes(new URL(meta.sourcePage).href.replaceAll("&","&amp;").replaceAll("'","&#039;")));
    assert.ok(html.includes(meta.transformation));
  }
  assert.equal((html.match(/https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\//g)||[]).length,2);
}
for(const place of places) {
  test(place.id+" credits appear under Kilder in both renderers",()=>{
    assertCredits(popup(place,[]),place);
    fagverk({curated:false},place);
    assertCredits(nodes.fagverkPlaceSources.innerHTML,place);
    assert.equal(nodes.fagverkPlaceSourcesSection.hidden,false);
  });
}
test("Reject unlicensed, missing, non-local and unsafe source metadata",()=>{
  for(const changed of [
    {imageMeta:{...places[0].imageMeta,sourcePage:"javascript:alert(1)"}},
    {imageMeta:{...places[0].imageMeta,sourcePage:"https://commons.wikimedia.org.evil.example/wiki/File:x"}},
    {imageMeta:{...places[0].imageMeta,license:"unknown"}},
    {image:"https://example.com/photo.webp"},
    {image:"bilder/places/../photo.webp"},
    {imageMeta:undefined}
  ]){
    const place={...places[0],...changed,frontImageMeta:undefined};
    assert.ok(!popup(place,[]).includes("hg-active-photo-credit"));
    fagverk({curated:false},place);
    assert.equal(nodes.fagverkPlaceSources.innerHTML,"");
    assert.equal(nodes.fagverkPlaceSourcesSection.hidden,true);
  }
});
test("Escape attribution text and preserve existing source rows",()=>{
  const place={...places[0],imageMeta:{...places[0].imageMeta,credit:"<script>bad</script>"},externalLinks:[{label:"Eksisterende kilde",url:"https://example.com/"}]};
  const html=popup(place,[]);
  assert.ok(html.includes("&lt;script&gt;bad&lt;/script&gt;"));
  assert.ok(!html.includes("<script>bad</script>"));
  assert.ok(html.includes("Eksisterende kilde"));
  fagverk({curated:true,fagverk:{source_urls:["https://example.com/"]}},place);
  assert.ok(nodes.fagverkPlaceSources.innerHTML.includes("Eksisterende kilde"));
  assert.ok(nodes.fagverkPlaceSources.innerHTML.includes("&lt;script&gt;bad&lt;/script&gt;"));
});

const mir=JSON.parse(read("data/places/subkultur/oslo/places_subkultur/mir_grunerlokka_lufthavn.json"));
test("MIR exposes the actual 3.0 photograph and marked 4.0-derived illustration credits",()=>{
 const html=popup(mir,[]);fagverk({curated:true,fagverk:mir.fagverk},mir);
 for(const output of [html,nodes.fagverkPlaceSources.innerHTML]){
  assert.ok(output.includes("Roy Olsen"));assert.ok(output.includes("Jan-Tore Egge"));
  assert.ok(output.includes("https://creativecommons.org/licenses/by-sa/3.0/"));
  assert.ok(output.includes("https://creativecommons.org/licenses/by-sa/4.0/"));
  assert.ok(output.includes("Illustrasjon – ikke fotografi"));
  assert.ok(output.includes("Fotoreferanse"));
 }
});
