import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read = p=>JSON.parse(fs.readFileSync(p,'utf8'));
const sha = p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const specs=[
  {
    "id": "holt_kirke_tvedestrand",
    "coords": [
      58.60693,
      8.87054,
      300
    ],
    "source": "kartverket-ssr:304336;askeladden-enkeltminne:84613-1",
    "file": "data/places/historie/agder/holt_kirke_tvedestrand/holt_kirke_tvedestrand.json",
    "art": "bilder/kart/steder/holt_kirke_tvedestrand-v1.webp",
    "artSha": "5b6a2f903df74d6020fe8e8ed15971b1d482892526803703761778dc920cdd73",
    "heroSha": "f8dff73bafa1c55e77b99a41c99766a62f509363f51d66c69e9bb5e57587e5ca",
    "frontSha": "c3d9548d84b617dbcc087f40b80735e65410d8e6c08e92d94617c999f45b3973",
    "authors": [
      "Karl Ragnar Gjertsen (Krg)",
      "Karl Ragnar Gjertsen (Krg)"
    ],
    "scope": "tvedestrand/lesespor_tvedestrand_historie.json",
    "ids": [
      "holt_fellesrad_kirkebygg",
      "holt_snl_byggefaser",
      "holt_nasjonalarkivet_sokn",
      "holt_jernverksmuseum_kirkegard",
      "holt_prestegard_seminar"
    ]
  },
  {
    "id": "drobak_kirke",
    "coords": [
      59.66526355521415,
      10.627102938185208,
      220
    ],
    "source": "osm-way:745690085;building-ref:149217290",
    "file": "data/places/by/akershus/drobak_kirke/drobak_kirke.json",
    "art": "bilder/kart/steder/drobak_kirke-v1.webp",
    "artSha": "2288614a7f1b8bbb60dc70fd925a96f22d0b751dd4f9f4d9f929c65c9b7ef28b",
    "heroSha": "d2988785277cc3e9516e7fb42fa27a363f5f4b50bea683c4d21cab378f6a0c85",
    "frontSha": "a5e95642579ab8617191590014fb3fdf9ed06bbc3332c18b7cfd53a6440ca8c6",
    "authors": [
      "Sebbog13",
      "Bohuslen"
    ],
    "scope": "frogn/lesespor_frogn_by.json",
    "ids": [
      "drobak_menighet_giverhistorie",
      "drobak_norges_kirker_1969",
      "drobak_snl_rokokko",
      "drobak_carlsen_institusjoner",
      "drobak_jubileum_giverne"
    ]
  }
];
const registry=read('data/fagverk/fagverk_registry.json').placeLinks;
const logos=read('data/places/map-logos.json').approved;
const global=read('data/runtime/lesespor-all.json');
const manifest=read('data/lesespor/manifest.json');
for (const s of specs) test(s.id+' scope includes exactly its verified sources',()=>{
 const local=read('data/lesespor/'+s.scope);
 assert.equal(manifest.files.filter(x=>x===s.scope).length,1);
 assert.deepEqual(local.items.map(x=>x.id).sort(),s.ids.slice().sort());
 for(const x of local.items){assert.equal(x.rights,'link_only');assert.equal(global.filter(y=>y.id===x.id).length,1);assert.deepEqual(global.find(y=>y.id===x.id),x);}
});
for(const s of specs){
 const local=read('data/lesespor/'+s.scope);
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
test('Different periods and institutional contexts are explicit',()=>{
 const [h,d]=specs.map(s=>read(s.file).fagverk.article.join(' '));
 assert.match(h,/1753/);assert.match(h,/1100-tallet/);assert.match(h,/1861.*1862.*1902/s);assert.match(h,/ikke et klasserom inne i kirken/);
 assert.match(d,/29. oktober 1776/);assert.match(d,/Nordby/);assert.match(d,/alteret i vest/);assert.match(d,/1926/);assert.match(d,/ikke dokumentasjon for en bestemt handelsreise/);
});
