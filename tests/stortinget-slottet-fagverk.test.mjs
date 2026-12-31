import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const registry=j('data/fagverk/fagverk_registry.json').placeLinks,approved=j('data/places/map-logos.json').approved;
const specs=[
 {id:'stortinget',coords:[59.91321312337565,10.74032524097933,60],credit:'Premeditated / Wikimedia Commons',sha:['f4b8e7d03013f3703f8bf271b4eb20b73714266762247f33337e2fa5bba84674','efc2f73755552294ccd36b9deb75575d54b10d89862df9ee9273dc4f2df092ac','3e8a1a7d00ab4cba72e5f9c1b8b55f90f5c982e2127eaee232bce8b4ca88eb84'],newReadings:4},
 {id:'slottet',coords:[59.917063045432855,10.727724636631736,60],credit:'Leonhard Lenz / Wikimedia Commons',sha:['ba108ad6e6287d8fce46e5fffaf33c4424c7776b8b54080c86c998471525909a','1bd0570b56d64aeff24ee37bf9a7e7a86a72e1636777ad63e3c4e580428705a2','fe88deadb16141a2d72124b281f17621706164d780bb5e9ad34ed025674fb7fb'],newReadings:5}
];
for(const spec of specs){const {id}=spec,p=j('data/'+registry[id].sourceFile),r=j('data/runtime/place-open/'+id+'.json'),f=p.fagverk;test(id+' full Fagverk, separate institutional identity, preserved visual assets',()=>{
 assert.deepEqual([p.lat,p.lon,p.r],spec.coords);assert.equal(p.imageMeta.credit,spec.credit);
 assert.deepEqual([p.image,p.frontImage,approved.find(x=>x.placeId===id).src].map(sha),spec.sha);
 assert.equal(f.level,'full');assert.equal(registry[id].level,'full');assert.deepEqual(f,r.place.fagverk);
 assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
 const article=f.article.join(' ');
 if(id==='stortinget') {assert.match(article,/18\. mai 1860.*59 mot 47/);assert.match(article,/mai 1883.*1884.*2007/);assert.match(article,/1898.*1913.*1911/);}
 else{assert.match(article,/29\. oktober 1822.*150 000 spesidaler.*1825.*1827.*1845.*108 000 spesidaler.*26\. juli 1849/);assert.match(article,/Flintoe.*1841/);assert.match(article,/1990-tallet.*Statsbygg/);}
 for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u),u);
 const a=j('data/runtime/lesespor-all.json').filter(x=>x.place_ids.includes(id));assert.equal(a.length,4+spec.newReadings);
 const n=a.filter(x=>x.id.startsWith('lesespor_'+id+'_')&&x.curation_status==='approved'&&x.source_quality==='institutional');
 assert.ok(n.length>=spec.newReadings);assert.equal(new Set(a.map(x=>x.url)).size,a.length);
 for(const x of a)assert.ok(r.lesespor.some(y=>y.id===x.id),x.id);
});}
