import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const file='data/places/natur/vestland/langfoss_etne/langfoss_etne.json';
const p=read(file), f=p.fagverk;
test('Langfoss preserves its canonical identity, photo attribution and approved art',()=>{
 assert.equal(p.id,'langfoss_etne');
 assert.equal(p.lat,59.84409);assert.equal(p.lon,6.33989);assert.equal(p.r,320);
 assert.equal(sha(p.image),p.imageMeta.assetSha256);assert.equal(sha(p.frontImage),p.frontImageMeta.assetSha256);
 assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);assert.notEqual(p.imageMeta.sourceSha256,p.frontImageMeta.sourceSha256);
 assert.equal(p.imageMeta.creator,'Randi Hausken');assert.equal(p.frontImageMeta.creator,'Falk Lademann');
 const map=read('data/places/map-logos.json'), logo=map.approved.find(x=>x.placeId===p.id);
 assert.equal(logo.src,'bilder/kart/steder/langfoss_etne-v1.webp');
 assert.equal(sha(logo.src),'1cba4695adef8f68b8c918faf7291b0f6bfb4b3f428087f2b4a116cc1974511f');
});
test('Full Fagverk separates seasonal and all-year protection and the local species observation area',()=>{
 assert.equal(f.level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/).length>=600);
 assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,3);
 const text=f.article.join(' ');
 assert.match(text,/31 kvadratkilometer/);assert.match(text,/1980.*fem sommarmånader.*2005.*heile året/s);
 assert.match(text,/tettegras og småtorvlibelle/);assert.match(text,/250 meter/);assert.match(text,/ikkje heile nedbørfeltet/);
 assert.match(text,/ikkje.*bestemt moseart/s);
 const links=read('data/fagverk/fagverk_registry.json').placeLinks[p.id];
 assert.equal(links.sourceFile,file.replace(/^data\//,''));assert.equal(links.level,'full');
});
test('All four new original source links are present with old link and runtime preserved',()=>{
 const ids=['lesespor_langfoss_001','lesespor_langfoss_nve_verneplan_20261231','lesespor_langfoss_nve_krinslop_20261231','lesespor_langfoss_artsdatabanken_20261231','lesespor_langfoss_stprp75_20261231'];
 const local=read('data/lesespor/etne/lesespor_etne_natur.json').items, global=read('data/runtime/lesespor-all.json');
 for(const id of ids){const x=local.filter(q=>q.id===id);assert.equal(x.length,1);assert.equal(global.filter(q=>q.id===id).length,1);assert.equal(x[0].rights,'link_only');}
});
