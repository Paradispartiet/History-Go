import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
import {test} from "node:test";
const document={readyState:"loading",addEventListener(){}};
const window={addEventListener(){}};
runInNewContext(readFileSync(new URL("../js/ui/personal-collection-v1.js",import.meta.url),"utf8"),{window,document,URL,Set,Map});
const api=window.HGPersonalCollectionV1;
test("reading collection does not become visit collectors",()=>{
  const defs=api.getCollectorDefinitions();
  assert(defs.length>=100);
  assert(!defs.some(x=>/paradisavisa/i.test(x.label)));
  const rows=api.mergeParadisavisaArticles([]);
  assert(rows.length>=18);
  assert.equal(new Set(rows.map(x=>x.url)).size,rows.length);
  for(const name of ["Tap av persepsjoner","Monopoliserte sosiale rom","Byen under tak","Da natten forsvant","Byen som butikk"])assert(rows.some(x=>x.title===name));
});
test("feed additions are deduplicated and paths restricted",()=>{
  const fallback=api.mergeParadisavisaArticles([]);
  const rows=api.mergeParadisavisaArticles([{title:"New",url:"artikler/new.html"},{title:"Duplicate",url:"artikler/new.html"},{title:"Unsafe",url:"javascript:alert(1)"},{title:"External",url:"https://example.com"},{title:"Traversal",url:"artikler/../new.html"}]);
  assert.equal(rows.length,fallback.length+1);
  assert.equal(rows[0].title,"New");
  assert(rows.every(x=>x.url.startsWith("https://paradispartiet.github.io/Paradisavisa/artikler/")));
});
