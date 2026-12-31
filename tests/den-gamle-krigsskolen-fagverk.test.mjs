import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)); const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='den_gamle_krigsskolen', file='data/places/historie/oslo/places_historie_oslo_oppdag_kvadraturen_batch_01/'+id+'.json', p=j(file), f=p.fagverk, r=j('data/runtime/place-open/'+id+'.json');
test('Krigsskolen retains precise address, prior documentary source and exact map illustration',()=>{
 assert.deepEqual([p.lat,p.lon],[59.909991452797726,10.745557526064319]);assert.equal(p.address.street,'Tollbugata');assert.equal(p.address.number,'10');
 assert.equal(p.imageMeta.creator,'Ssu');assert.equal(p.imageMeta.license,'CC BY-SA 4.0');assert.equal(p.frontImageMeta.sourcePage,p.imageMeta.sourcePage);assert.equal(p.cardImageMeta.sourcePage,p.imageMeta.sourcePage);
 assert.equal(sha(p.heroImage),'3e21c30b47a71f50d5fbe59b2aefb43051ce132a54d704e5279c9c48b8c6a1b6');
 assert.equal(sha(p.frontImage),'a7d7ba6f42ff8550219547540f545ee5e750e7584a67b2e14bb591941ed0e556');
 assert.equal(sha(p.cardImage),'d87b929f4b17b3a08ba0ba08e4f5278363dfbe63fbf385a750c255f1b495c1e6');
 const art=j('data/places/map-logos.json').approved.find(x=>x.placeId===id);assert.equal(art.src,'bilder/kart/steder/den_gamle_krigsskolen-v1.webp');assert.equal(sha(art.src),'0e6ab6e878c49352ab6d24ae99fd805660ed8f1b96e355a3927b8a6a25c5ae7c');
});
test('Full Fagverk, deterministic runtime and production context',()=>{
 assert.equal(f.level,'full');assert.ok(f.article.join(' ').split(/\s+/).length>=487);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);assert.deepEqual(r.place.fagverk,f);assert.equal(j('data/fagverk/fagverk_registry.json').placeLinks[id].level,'full');for(const url of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===url&&x.label),url);const ctx=j('data/quiz/production_context/historie/'+id+'.json').source_files.target;assert.equal(ctx.sha256,sha(file));assert.equal(ctx.bytes,fs.statSync(file).size);
});
test('Six unique links only, present exactly once in source and runtime',()=>{
 const ids=['kvadraturen','byleksikon','snl','stortinget','arkitektskap','foto_2019'].map(s=>'lesespor_'+id+'_'+s);const all=j('data/runtime/lesespor-all.json').filter(x=>ids.includes(x.id));assert.equal(all.length,6);assert.equal(new Set(all.map(x=>x.url)).size,6);for(const x of all){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert.ok(x.place_ids.includes(id));assert.equal(r.lesespor.filter(y=>y.id===x.id).length,1);}
});
test('Historical sequence distinguishes institution, ownership, teaching and photo',()=>{
 const article=f.article.join(' ');assert.match(article,/1750.*1802.*1803/);assert.match(article,/1815.*1858.*1841/);assert.match(article,/1969/);assert.match(article,/2021.*ti kroner/);assert.match(article,/29\. oktober 2019/);
});
