import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const pack=JSON.parse(fs.readFileSync(new URL('../data/i18n/content/place-media/pt.json',import.meta.url),'utf8'));
const read=id=>JSON.parse(fs.readFileSync(new URL('../data/runtime/place-open/'+id+'.json',import.meta.url),'utf8')).place;
const modulePath='../js/i18n/place-media-labels.mjs';
async function load(){try{return await import(modulePath)}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return {};throw e}}

test('all 325 reviewed labels match the 43 current canonical media records without renderer mutation',async()=>{
 const {mediaLabel,hasMediaLabels}=await load();assert.equal(typeof mediaLabel,'function','shared display-only helper exists');
 let n=0;
 for(const [id,assets] of Object.entries(pack.entries)){
   const source=read(id),before=structuredClone(source);
   assert(hasMediaLabels(source,'pt',pack),id);
   for(const [asset,e] of Object.entries(assets)){
     assert.equal(source[asset],e.sourcePath);
     assert.deepEqual(source[asset+'Meta'],e.sourceMeta);
     for(const [field,value] of Object.entries(e.fields)){
       assert.equal(mediaLabel(source,asset,field,'pt',pack),value,id+' '+asset+' '+field);
       assert.equal(mediaLabel(source,asset,field,'nb',pack),e.sourceMeta[field]);
       assert.equal(mediaLabel(source,asset,field,'en',pack),e.sourceMeta[field]);
       n++;
     }
     for(const field of ['creator','license','licenseUrl','sourcePage','assetSha256','sourceSha256','date','outputDimensions']){
       assert.equal(mediaLabel(source,asset,field,'pt',pack),source[asset+'Meta'][field]);
     }
   }
   assert.deepEqual(source,before,id+' never mutate data');
   assert.equal(hasMediaLabels(source,'nb',pack),false);
 }
 assert.equal(n,325);
 for(const id of ['criciuma_ginasio_walmir_orsi','criciuma_pavilhao_jose_ijair_conti','criciuma_ct_antenor_angeloni','criciuma_locomovel_praca_da_chamine']){
   for(const asset of ['image','frontImage']) assert.deepEqual(Object.keys(pack.entries[id][asset].fields).sort(),['credit','disclosure','representationScope','transformation']);
 }
});
test('stale original rights, path, owner, forbidden translated credit, omitted fields, and numerals fail closed per asset',async()=>{
 const {mediaLabel}=await load();assert.equal(typeof mediaLabel,'function');
 const id='criciuma_casa_londres',src=read(id),entry=pack.entries[id].image,original=src.imageMeta.transformation;
 const changed=structuredClone(src);changed.imageMeta.sourcePage+='?rev=2';
 assert.equal(mediaLabel(changed,'image','transformation','pt',pack),original);
 assert.equal(mediaLabel(changed,'frontImage','transformation','pt',pack),pack.entries[id].frontImage.fields.transformation);
 const pathChanged=structuredClone(src);pathChanged.image='bilder/unverified.svg';
 assert.equal(mediaLabel(pathChanged,'image','transformation','pt',pack),original);
 const other={...src,id:'lisboa_fake'};const em=structuredClone(pack);em.entries[other.id]=em.entries[id];
 assert.equal(mediaLabel(other,'image','transformation','pt',em),original);
 for(const mutate of [
   e=>delete e.fields.disclosure,
   e=>e.fields.license='CC BY 4.0',
   e=>e.fields.credit='Wrong person',
   e=>e.fields.transformation='Texto 2027',
   e=>e.sourceMeta.creator='Wrong creator',
   e=>e.fields.disclosure=''
 ]){
   const p=structuredClone(pack);mutate(p.entries[id].image);
   assert.equal(mediaLabel(src,'image','transformation','pt',p),original);
 }
 assert.equal(mediaLabel(src,'image','assetSha256','pt',pack),src.imageMeta.assetSha256);
});

import "./criciuma-pt-diagram-assets.test.mjs";
