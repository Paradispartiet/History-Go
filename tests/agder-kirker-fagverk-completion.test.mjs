import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read = p=>JSON.parse(fs.readFileSync(p,'utf8'));
const sha = p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const specs=[
 {id:'tromoy_kirke_arendal',coords:[58.449783,8.8641025,300],source:'kartverket-ssr:667925;askeladden-enkeltminne:85672-1',file:'data/places/historie/agder/tromoy_kirke_arendal/tromoy_kirke_arendal.json',
 art:'bilder/kart/steder/tromoy_kirke_arendal-v1.webp',artSha:'877397de86b946049e83f53d2883ba7dcbf9a29bb45de82cbd1406052b17697d',
 heroSha:'bebe26abb21ddfe7dffe588ae27ec9bb88ad859cf360a13d9e9e7e42b3fc7002',frontSha:'cfbf42d405a8e28b383d9f8d1d52886d398fe1afe988d3a4c3d6d2526e83e0d1',
 authors:['AKRJ','Karl Ragnar Gjertsen'],ids:['tromoy_fellesrad_ombygging','tromoy_kommune_sjomerke','tromoy_storemyr_kalk','tromoy_visitas_vedlikehold']},
 {id:'fjaere_kirke_grimstad',coords:[58.36616,8.59471,300],source:'kartverket-ssr:850533;askeladden-enkeltminne:84152-1',file:'data/places/historie/agder/places_historie_agder_batch2/fjaere_kirke_grimstad.json',
 art:'bilder/kart/steder/fjaere_kirke_grimstad-v1.webp',artSha:'8e61a9b5c0403bf957736e51d9317a2b5299f1e17daece984977a556795cc444',
 heroSha:'7ee17de5fac39b0a68f3c3a93de5fdb53a5b2a0a9d1dbb1d8591ac9a01d5a6cd',frontSha:'d8b501bdce2a99798fd076d1e0e805cdfc17550f48a3fc934fe12da01b101eb5',
 authors:['Bjoertvedt','Bjoertvedt'],ids:['fjaere_menighet_kirkested','fjaere_visitas_vern','fjaere_stige_bygningshistorie','fjaere_ibsen_teksthistorie','fjaere_ibsen_dikt']}
];
const registry=read('data/fagverk/fagverk_registry.json').placeLinks;
const logos=read('data/places/map-logos.json').approved;
const scope='agder/lesespor_agder_historie.json';
const local=read('data/lesespor/'+scope);
const global=read('data/runtime/lesespor-all.json');
const manifest=read('data/lesespor/manifest.json');
test('Agder reading scope is registered exactly once and preserves unique reading identities',()=>{
 assert.equal(manifest.files.filter(s=>s===scope).length,1);
 assert.equal(local.city,'agder');assert.equal(local.category,'historie');
 assert.deepEqual(local.items.map(x=>x.id).sort(),specs.flatMap(x=>x.ids).sort());
 for(const x of local.items){assert.equal(x.rights,'link_only');assert.equal(global.filter(y=>y.id===x.id).length,1);assert.deepEqual(global.find(y=>y.id===x.id),x);}
});
for(const s of specs){
 const p=read(s.file), f=p.fagverk, runtime=read('data/runtime/place-open/'+s.id+'.json');
 test(s.id+' retains existing documentary photographs and approved place-specific art',()=>{
  assert.equal(p.id,s.id);assert.deepEqual([p.lat,p.lon,p.r],s.coords);assert.equal(p.sourceObjectId,s.source);assert.equal(p.imageMeta.assetSha256,s.heroSha);assert.equal(p.frontImageMeta.assetSha256,s.frontSha);
  assert.equal(sha(p.image),s.heroSha);assert.equal(sha(p.frontImage),s.frontSha);
  assert.deepEqual([p.imageMeta.creator,p.frontImageMeta.creator],s.authors);
  assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage); assert.notEqual(p.imageMeta.sourceSha256,p.frontImageMeta.sourceSha256);
  assert.equal(logos.find(x=>x.placeId===p.id).src,s.art);assert.equal(sha(s.art),s.artSha);
  assert.equal(runtime.place.lat,p.lat);assert.equal(runtime.place.lon,p.lon);assert.equal(runtime.place.r,p.r);
 });
 test(s.id+' includes full Fagverk and every source in the existing runtime entry',()=>{
  assert.equal(f.level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/).length>=400);
  assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,3);
  assert.equal(registry[s.id].sourceFile,s.file.replace(/^data\//,''));assert.equal(registry[s.id].level,'full');
  assert.deepEqual(runtime.place.fagverk,f);
  for(const url of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===url&&x.label));
  for(const id of s.ids){const row=local.items.find(x=>x.id===id);assert.deepEqual(row.place_ids,[s.id]);assert.ok(f.source_urls.includes(row.url));assert.equal(runtime.lesespor.filter(x=>x.id===id).length,1);}
 });
}
test('Historical evidence boundaries distinguish dated references, architectural phases and literary accounts',()=>{
 const [t,f]=specs.map(s=>read(s.file).fagverk.article.join(' '));
 assert.match(t,/1748–1751/);assert.match(t,/dateringen av den stående steinkirken er fortsatt åpen/);assert.match(t,/Grenland er en foreløpig hypotese, ikke fastslått leveranse/);assert.match(t,/1532/);
 assert.match(f,/prest i 1320 og selve bygningen skriftlig i 1386/);assert.match(f,/rekonstruerte apsisvinduene.*1930-årene/s);assert.match(f,/Terje Vigen ble først publisert i 1862/);assert.match(f,/litterær scene ikke et gravregister/);
});
