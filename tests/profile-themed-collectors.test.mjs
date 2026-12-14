import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const window = { addEventListener() {} };
vm.runInNewContext(read('js/ui/personal-collection-v1.js'), { window, document: {readyState:'loading',addEventListener(){}}, URLSearchParams });
const api = window.HGPersonalCollectionV1;
const defs = api.getCollectorDefinitions();
const places = JSON.parse(read('data/places/places_index.json'));
const find = id => defs.find(def => def.id === id);
const rows = (id, visited = [], grounds = [], data = places) => api.collectorRows(find(id), data, new Set(visited), new Set(grounds));

test('six unique thematic collectors and canonical membership', () => {
  assert.equal(defs.length, 6);
  assert.equal(new Set(defs.map(d=>d.id)).size, defs.length);
  for (const def of defs) {
    assert.ok(rows(def.id).length > 0);
    const ids = rows(def.id).map(r=>r.place.id);
    assert.equal(new Set(ids).size,ids.length);
    if (def.ids) assert.equal(ids.length,def.ids.length);
  }
});
test('stave church collection excludes Vang historical site and counts real visits only', () => {
  const ids=rows('stavkirker',['heddal_stavkirke','vang_stavkirke_tomta_valdres','unregistered']);
  assert.ok(ids.some(r=>r.place.id==='heddal_stavkirke' && r.visited));
  assert.ok(!ids.some(r=>r.place.id==='vang_stavkirke_tomta_valdres'));
  assert.equal(ids.filter(r=>r.visited).length,1);
});
test('Groundhopper preserves registered legacy visits and deduplicates canonical IDs', () => {
  const a={id:'a',groundhopper:true}, b={id:'b',groundhopper:true}, c={id:'c',groundhopper:false};
  const result=rows('groundhopper',['a','c'],['a','b','unknown'],[a,a,b,c]);
  assert.equal(result.length,2);
  assert.ok(result.every(r=>r.visited));
  assert.equal(rows('groundhopper').length,places.filter(p=>p.groundhopper===true).length);
});
test('collector definitions cannot be mutated through the public read model',()=>{
  const copy=api.getCollectorDefinitions();
  copy.find(d=>d.id==='stavkirker').ids.length=0;
  assert.ok(rows('stavkirker').length>0);
});
test('profile loads collector surface and stylesheet',()=>{
  const html=read('profile.html');
  assert.match(html,/js\/ui\/personal-collection-v1\.js/);
  assert.match(html,/css\/personal-collection-v1\.css/);
  assert.match(read('css/personal-collection-v1.css'),/\.hg-collector-dialog/);
});
