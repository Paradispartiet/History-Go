import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='gamle_trikkestallen', file='data/places/by/oslo/gamle_trikkestallen/gamle_trikkestallen.json',p=j(file),f=p.fagverk,r=j('data/runtime/place-open/'+id+'.json');
test('Trikkestallen retains canonical place, same original photo metadata, and exact approved art',()=>{
 assert.deepEqual([p.lat,p.lon],[59.93283549643305,10.768161829321377]);assert.equal(p.imageMeta.creator,'Jan-Tore Egge');assert.equal(p.frontImageMeta.creator,'Jan-Tore Egge');assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.equal(p.imageMeta.date,'2016-09-28');assert.equal(p.frontImageMeta.date,'2016-09-28');assert.equal(p.imageMeta.license,'CC BY-SA 4.0');assert.equal(p.frontImageMeta.license,'CC BY-SA 4.0');
 assert.equal(sha(p.image),'0c3af360d4b3eb9216113dc0bcc90edd843eafe1b2f5969c5bfb1e9efb07c648');assert.equal(sha(p.frontImage),'f1f6ed1b39ca2dd34db7382ee0aabeae3ef3206bdcccf6ea32d08a70a6041995');const a=j('data/places/map-logos.json').approved.find(x=>x.placeId===id);assert.equal(a.src,'bilder/kart/steder/gamle_trikkestallen-v1.webp');assert.equal(sha(a.src),'9b1d52ef2c4f8cc89d2050f2ad5d6660dade2221786f2507495d18aa503f679e')
});
test('Trikkestallen Fagverk and exact native payload',()=>{
 assert.equal(f.level,'full');assert.ok(f.article.join(' ').split(/\s+/).length>=560);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);assert.deepEqual(r.place.fagverk,f);assert.equal(j('data/fagverk/fagverk_registry.json').placeLinks[id].level,'full');for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u&&x.label),u);
 const ctx=j('data/quiz/production_context/by/gamle_trikkestallen.json').source_files.target;assert.equal(ctx.sha256,sha(file));assert.equal(ctx.bytes,fs.statSync(file).size)
});
test('Six new plus four preserved approved source links',()=>{
 const old=['lesespor_trikkestallen_sporveien','lesespor_trikkestallen_sceneweb','lesespor_trikkestallen_unima','lesespor_trikkestallen_ungmedia'];const newIds=['byleksikon','sagene_ring','siste_forestilling','egal','egal_scene','foto_2016'].map(x=>'lesespor_'+id+'_'+x);const ids=[...old,...newIds];const all=j('data/runtime/lesespor-all.json').filter(x=>ids.includes(x.id));assert.equal(all.length,10);assert.equal(new Set(all.map(x=>x.url)).size,10);for(const a of all){assert.equal(a.rights,'link_only');assert.equal(a.curation_status,'approved');assert.ok(a.place_ids.includes(id));assert.equal(r.lesespor.filter(x=>x.id===a.id).length,1);}
});
test('Date and operator boundaries do not confuse transport, theatre or photos',()=>{
 const a=f.article.join(' ');assert.match(a,/28 vogner.*1902 og 1914/);assert.match(a,/1957.*1977.*1974/);assert.match(a,/18\. februar 2003.*220 mennesker/);assert.match(a,/15\. mars 2025.*Centralteatret.*ikke kulturhuset som fysisk sted/);assert.match(a,/28\. september 2016.*to utsnitt/);
});
