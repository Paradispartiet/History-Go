import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { mediaLabel } from '../js/i18n/place-media-labels.mjs';
const read=path=>JSON.parse(fs.readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const pack=read('data/i18n/content/place-media/pt.json');
for(const [id,sub,field,file,dimensions] of [
 ['criciuma_catedral_sao_jose','01','image','criciuma_catedral_sao_jose_hero_v899.webp','1400×788'],
 ['criciuma_estadio_heriberto_hulse','02','frontImage','criciuma_estadio_heriberto_hulse_front_v899.webp','900×1200']
]){
 test(id+' source-based art, exact runtime, honest credit and unchanged digital visit protection',()=>{
   const path='data/places/by/america/brazil/criciuma/places_criciuma_'+sub+'/'+id+'.json';
   const place=read(path),runtime=read('data/runtime/place-open/'+id+'.json').place;
   const src='bilder/steder/criciuma/'+file,meta=place[field+'Meta'];
   assert.equal(place[field],src);assert.equal(runtime[field],src);
   assert.deepEqual(runtime[field+'Meta'],meta);
   assert.equal(place.physicalVisitDisabled,true);assert.equal(runtime.physicalVisitDisabled,true);
   assert.equal(place.cityId,'criciuma');assert.equal(meta.imageKind,'illustration');assert.equal(meta.mediaType,'editorial_illustration');
   assert.match(meta.disclosure,/Illustrasjon – ikke fotografi/);assert.match(meta.disclosure,/Ikke adkomstbevis/);
   assert.equal(meta.outputDimensions,dimensions);
   const bytes=fs.readFileSync(new URL('../'+src,import.meta.url));
   assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');
   assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),meta.assetSha256);
   assert.match(mediaLabel(place,field,'credit','pt',pack),/ilustração original, não fotografia/);
   assert.match(mediaLabel(place,field,'disclosure','pt',pack),/não fotografia/);
   assert.equal(mediaLabel(place,field,'disclosure','nb',pack),meta.disclosure);
   assert.equal(mediaLabel(place,field,'sourcePage','pt',pack),meta.sourcePage);
   const other=structuredClone(place);other[field+'Meta'].assetSha256='stale';
   assert.equal(mediaLabel(other,field,'disclosure','pt',pack),other[field+'Meta'].disclosure);
   if(id==='criciuma_catedral_sao_jose')assert.equal(place.frontImage,'bilder/objects/criciuma/source-photos/catedral_sao_jose_latinov_2013.webp');
   if(id==='criciuma_estadio_heriberto_hulse')assert.equal(place.image,'bilder/steder/criciuma/heriberto_hulse_2023_oversikt.webp');
 });
}
