import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const pfile='data/places/historie/oslo/places_historie_oslo_oppdag_kvadraturen_batch_04/palehaven_paleet.json',tfile='data/places/by/oslo/places/christiania_torv.json',p=j(pfile),t=j(tfile),f=p.fagverk,route='https://www.oslomuseum.no/digitalt/kjenn-din-by-pa-oret/';
test('Paleet retains area anchor and historic photo variants; no new map art',()=>{
 assert.deepEqual([p.lat,p.lon],[59.9100099,10.7516267]);assert.equal(p.imageMeta.date,'1914-06-17');assert.equal(p.imageMeta.license,'CC BY-SA 3.0 NO');assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);
 assert.deepEqual([p.image,p.frontImage,p.cardImage].map(sha),['2be5351d67938908c214249152cf59518790bb11dab437a224c87d31998f7d60','da83a1bd33f9b2a9d54bb8195ba6e8ea2483f8bc2856041120700e26d55eb8cc','3b97fa8c4ed0a334168b31f6825f2f3abf77279414cb9670da446518424da865']);
 assert.equal(j('data/places/map-logos.json').approved.some(x=>x.placeId==='palehaven_paleet'),false);
});
test('Paleet article has five lenses, six questions, four traces; source and chronology',()=>{
 assert.equal(f.level,'full');assert.ok(f.article.join(' ').split(/\s+/).length>=408);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);assert.equal(j('data/fagverk/fagverk_registry.json').placeLinks.palehaven_paleet.level,'full');
 for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u));
 const txt=f.article.join(' ');assert.match(txt,/1801.*1805.*2\. mars.*dagen etter/);assert.match(txt,/1848.*1898.*1903.*1908/);assert.match(txt,/1942.*1942\/43/);assert.match(txt,/områdeanker.*ikke et bevart palé/);
});
test('Route source is assigned once to starting point and not presented as a scheduled event',()=>{
 assert.deepEqual([t.lat,t.lon],[59.9102351,10.7395879]);assert.equal(t.externalLinks.filter(x=>x.url===route).length,1);assert.equal(p.externalLinks.some(x=>x.url===route),false);assert.equal(sha(t.frontImage),'7f70bf40fd40c1e048155d64b35af413cdd2152341940c2440bb189267cd36fa');
 const all=j('data/runtime/lesespor-all.json'),links=all.filter(x=>x.url===route);assert.equal(links.length,1);assert.deepEqual(links[0].place_ids,['christiania_torv']);assert.match(links[0].relevance,/Christian Frederiks plass.*Den gamle Krigsskolen.*Waisenhuset/);assert.equal(links[0].rights,'link_only');
 assert.equal(j('data/runtime/place-open/christiania_torv.json').lesespor.filter(x=>x.url===route).length,1);
 const museum=all.filter(x=>x.id.startsWith('lesespor_palehaven_paleet_'));assert.equal(museum.length,6);assert.equal(new Set(museum.map(x=>x.url)).size,6);for(const x of museum)assert.equal(x.rights,'link_only');
});
test('Both exact production contexts and runtime projections reflect canonical data',()=>{
 for(const [file,cat,id,x] of [[pfile,'historie','palehaven_paleet',p],[tfile,'by','christiania_torv',t]]){
  const ctx=j('data/quiz/production_context/'+cat+'/'+id+'.json').source_files.target;
  assert.equal(ctx.sha256,sha(file));assert.equal(ctx.bytes,fs.statSync(file).size);const r=j('data/runtime/place-open/'+id+'.json');assert.deepEqual(r.place.fagverk,x.fagverk);
 }
});
