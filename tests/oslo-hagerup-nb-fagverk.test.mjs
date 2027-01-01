import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p,'utf8')),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const ids=['inger_hagerups_plass','nasjonalbiblioteket'],owner=id=>'data/places/litteratur/oslo/places_litteratur/'+id+'.json',run=id=>'data/runtime/place-open/'+id+'.json';
const reg=j('data/fagverk/fagverk_registry.json'),les=j('data/runtime/lesespor-all.json'),ownerLes=j('data/lesespor/oslo/lesespor_oslo_litteratur.json').items;
const expected={inger_hagerups_plass:{sources:5,words:518,links:5},nasjonalbiblioteket:{sources:9,words:551,links:9}};
for(const id of ids)test(id+' has full structured learning; public source/PlaceOpen/Lesespor parity',()=>{
 const p=j(owner(id)),r=j(run(id)),f=p.fagverk,e=expected[id];assert.equal(f?.level,'full');assert.equal(reg.placeLinks[id]?.level,'full');assert.deepEqual(r.place.fagverk,f);assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
 assert.equal(f.article.join(' ').split(/\s+/).length,e.words);assert.equal(f.source_urls.length,e.sources);assert(f.source_urls.every(u=>p.externalLinks.some(x=>x.url===u&&x.label)));
 assert.deepEqual(r.place.externalLinks,p.externalLinks);
 for(const c of f.chapter_ids)assert(Object.values(reg.subjects).some(s=>s.chapters.some(x=>x.id===c)),c);
 const l=les.filter(x=>x.place_ids.includes(id)&&x.id.startsWith('lesespor_'+id+'_20270101_'));assert.equal(l.length,e.links);assert.deepEqual(r.lesespor.filter(x=>x.id.startsWith('lesespor_'+id+'_20270101_')),l);
 for(const x of l){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert(f.source_urls.includes(x.url));assert.deepEqual(ownerLes.find(y=>y.id===x.id),x);}
});
test('Hagapynten chronology and biography distinguish local public memory from private home',()=>{
 const p=j(owner(ids[0])),r=j(run(ids[0])),a=p.fagverk.article.join(' ');assert.match(a,/1999.*1974.*1972.*1927.*1939.*1943.*1945.*1950/s);assert.match(a,/ikke.*museum.*ikke.*fri adgang/s);
 assert.ok(r.people.some(x=>x.id==='inger_hagerup'));assert.ok(r.relations.some(x=>x.person==='inger_hagerup'&&x.ui?.contextualTeaser===true&&x.source));
 const portrait=les.find(x=>x.id==='lesespor_inger_hagerups_plass_20270101_portrait');assert.equal(portrait.rights,'link_only');assert.equal(portrait.url,'https://www.nb.no/items/39ba5d4d94210286cb1be4eca5d0d9dd');
});
test('Nationalbiblioteket separates building completion from use, national history and rights',()=>{
 const p=j(owner(ids[1])),a=p.fagverk.article.join(' ');assert.match(a,/1811.*1815.*1883.*1913.*1914.*1999.*1989.*2005/s);
 assert.match(a,/arkivering, digital tilgang og tillatelse til videre publisering er tre separate forhold/i);
 assert.match(a,/manglende treff.*ennå ikke er digitalisert/s);
 assert.ok(j(run(ids[1])).people.some(x=>x.id==='andre_bjerke'));
});
test('preserved image originals and canonical coordinate/readiness data',()=>{
 const imageHashes={'bilder/places/inger_hagerups_plass.JPG':'9bc9be981bed9a252da923735bb90c6c30a58e899452ea88df5b5994d35338bf','bilder/places/Nasjonalbiblioteket.JPG':'1ada499e05a4edae68cb8e0469b29860ccddea7fdefb12b9c3a3afa851dd05d6','bilder/kort/places/nasjonalbiblioteket_kort.PNG':'7dbc715357164c45c8de0ff820697aa8db0100d5fd7155986f9d06a4163a7a89'};
 for(const [p,h] of Object.entries(imageHashes))assert.equal(sha(p),h,p);
 for(const id of ids){const p=j(owner(id)),r=j(run(id)),i=j('data/places/places_index.json').find(x=>x.id===id);
 for(const k of ['id','lat','lon','r','coordRole','coordStatus','image','cardImage']){assert.equal(r.place[k],p[k]);if(i[k]!==undefined)assert.equal(p[k],i[k]);}}
});
test('all learning lenses link to established subject and emne IDs',()=>{
 for(const id of ids){const f=j(owner(id)).fagverk;for(const l of f.lenses){assert(f.subject_ids.includes(l.subject_id));assert(f.emne_ids.includes(l.emne_id));assert(reg.subjects[l.subject_id]);}}
});
