import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const region=read('data/lesespor/oslo/lesespor_oslo_natur.json').items;
const runtime=read('data/runtime/lesespor-all.json');
const index=read('data/places/places_index.json');
const gold=read('data/places/map-logos.json').approved;
const specs=[
 ['skraperudtjern','places_oslo_natur_ljanselva_rute',59.869215693088535,10.851491730900063,'d728284057d4feb82d26637e2cbb9a3c045966f029e3cf7a1432cf9b2ee3f101','cdfd4e01460afeabb693a58bc11c1c193c0e4effd92831180f77446b7d4eb276','f531324714b1672c1b71c087654b1e926730075c04b62014ecb561de4e8cb9b5'],
 ['bogstadvannet','places_natur',59.9717523,10.6179088,'7db45a5f4172216484feaf21a90809b43cbaeea40dfe1b6c844bf5eb2e145d33','b32cf3a1488a2b037f972604fff4f2ed258e57d8398efa041b2210e2500ab5bd','247366fdd173e1347c4be4fb0cf1172ce99c84c12dea40299e19ede16a553448']];
for(const [id,folder,lat,lon,hero,front,art] of specs) test(id+' retains location, complete sources and unchanged actual media',()=>{
 const p=read('data/places/natur/oslo/'+folder+'/'+id+'.json');assert.equal(p.id,id);assert.equal(p.lat,lat);assert.equal(p.lon,lon);assert.equal(p.locatorType,'natural_area');
 const i=index.find(x=>x.id===id);assert.equal(i.lat,lat);assert.equal(i.lon,lon);
 assert.equal(p.fagverk.level,'full');assert.ok(p.fagverk.article.join(' ').split(/\s+/u).length>=400);assert.equal(p.fagverk.lenses.length,5);assert.equal(p.fagverk.guiding_questions.length,6);assert.equal(p.fagverk.observable_traces.length,3);
 assert.ok(p.fagverk.source_urls.every(u=>p.externalLinks.some(x=>x.url===u)));
 const rows=region.filter(x=>x.place_ids?.includes(id));assert.equal(rows.length,4);assert.equal(new Set(rows.map(x=>x.url)).size,4);assert.ok(rows.every(x=>x.rights==='link_only'&&x.curation_status==='approved'));
 assert.deepEqual(rows.map(x=>x.id).sort(),runtime.filter(x=>x.place_ids?.includes(id)).map(x=>x.id).sort());
 const open=read('data/runtime/place-open/'+id+'.json');assert.equal(open.place.id,id);assert.deepEqual(open.lesespor.map(x=>x.id),rows.map(x=>x.id));
 assert.notEqual(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);
 for(const [path,sha] of [[p.image,hero],[p.frontImage,front],[gold.find(x=>x.placeId===id).src,art]])assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex'),sha);
});
test('Statements keep downstream sampling, 2021 permission and current state separate',()=>{
 const s=read('data/places/natur/oslo/places_oslo_natur_ljanselva_rute/skraperudtjern.json').fagverk.article.join(' ');
 const b=read('data/places/natur/oslo/places_natur/bogstadvannet.json').fagverk.article.join(' ');
 assert.match(s,/2016 og 2017/);assert.match(s,/ikke ferske målinger i Skraperudtjern/);assert.match(s,/ikke en tilstandsgaranti/);
 assert.match(b,/3\. september 2021/);assert.match(b,/ikke et bevis for at tiltaket senere ble utført/);assert.match(b,/kjemiske tilstanden var ukjent/);assert.match(b,/ikke en nåværende vurdering/);
});
