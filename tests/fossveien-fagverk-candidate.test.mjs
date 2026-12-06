import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const p=read('data/places/natur/oslo/places_oslo_natur_akerselvarute/fossveien_elvestrekning.json'), r=read('data/fagverk/fagverk_registry.json'), f=p.fagverk;
const words=s=>s.trim().split(/\s+/u).length;
test('Fossveien: exact Place-owned Fagverk pointer and canonical subject bindings',()=>{
  assert.deepEqual(r.placeLinks[p.id],{sourceFile:'places/natur/oslo/places_oslo_natur_akerselvarute/fossveien_elvestrekning.json',field:'fagverk',schema:f.schema,level:f.level,status:f.status});
  const chapters=r.subjects.natur.chapters;
  const chapterIds=new Set(chapters.map(c=>c.id)),emneIds=new Set(chapters.flatMap(c=>c.emne_ids||[]));
  assert.ok(f.chapter_ids.every(id=>chapterIds.has(id)));
  assert.ok(f.emne_ids.every(id=>emneIds.has(id)));
  for(const l of f.lenses){
    assert.ok(f.subject_ids.includes(l.subject_id));
    assert.ok(f.emne_ids.includes(l.emne_id));
    assert.ok(words(l.title)>=2&&words(l.prompt)>=8&&l.prompt.endsWith('?')&&words(l.evidence)>=6);
  }
  assert.ok(f.source_urls.every(u=>p.externalLinks.some(x=>x.url===u&&x.label)));
  for(const t of f.observable_traces){
    assert.ok(words(t.title)>=2&&words(t.observation)>=6&&words(t.interpretation_boundary)>=6);
    assert.ok(t.source_urls.length&&t.source_urls.every(u=>f.source_urls.includes(u)));
  }
  assert.ok(words(f.article.join(' '))>=70);
  assert.ok(f.lenses.length>=3&&f.lenses.length<=5);
  assert.ok(f.guiding_questions.length>=4&&f.guiding_questions.length<=6);
  assert.ok(f.guiding_questions.every(q=>words(q)>=7&&q.endsWith('?')));
});
