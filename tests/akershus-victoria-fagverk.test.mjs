import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const reg=j('data/fagverk/fagverk_registry.json').placeLinks,art=j('data/places/map-logos.json').approved,reads=j('data/runtime/lesespor-all.json');
const specs=[
 {id:'akershus_festning',coords:[59.906611,10.73625,220],credit:'Bjoertvedt / Wikimedia Commons',sha:['a333926fd088b57a5460ff4005cc2b3984fb551f31be66cdf78f2bdfa6164a71','5f9d7e3663086c88c70c42f523a7f444806aaa9e53f7246e0ba18dc2e1103088','82bfb63c8a3e3ab67916820518179b806a92ec4b70f90d434e634ccab1569ca3'],old:4,added:4},
 {id:'victoria_terrasse',coords:[59.91477868971177,10.729192422176304,60],credit:'Leif Knutsen / Leifern / Wikimedia Commons',sha:['dffa6b21e1aa318fe21f74b1acaf5d1c848fdce4dcc9b6eff797acafd7beab25','212c91d7ea491f6dd19643488a723432234008f3aa2fce8956bce7bc201328c9','f01fbb6a727e93ec429e936b409a6529ed30b5034e373fc1b396b8f3085c002d'],old:0,added:7}
];
for(const spec of specs)test(spec.id+' history boundaries, full Fagverk and preserved place-specific assets',()=>{
 const id=spec.id,p=j('data/'+reg[id].sourceFile),r=j('data/runtime/place-open/'+id+'.json'),f=p.fagverk;
 assert.deepEqual([p.lat,p.lon,p.r],spec.coords);assert.equal(p.imageMeta.credit,spec.credit);
 assert.deepEqual([p.image,p.frontImage,art.find(x=>x.placeId===id).src].map(sha),spec.sha);
 assert.equal(f.level,'full');assert.equal(reg[id].level,'full');assert.deepEqual(f,r.place.fagverk);
 assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
 const a=f.article.join(' ');
 if(id==='akershus_festning'){assert.match(a,/omtrent til 1290.*første skriftlige omtalen i 1300/);assert.match(a,/Liberty Bell.*1905.*1908.*17\. mai 1909/);assert.match(a,/rosevindu.*1916–1920.*1943.*2003.*originale deler og nyproduserte motiver/);}
 else{assert.match(a,/1891–1895.*1905.*1912–1913/);assert.match(a,/2022.*solcellepaneler/);assert.match(a,/21\. mars 2025.*flyttet i 2026.*ikke et bekreftet salg/);}
 const t=reads.filter(x=>x.place_ids.includes(id));assert.equal(t.length,spec.old+spec.added);assert.equal(new Set(t.map(x=>x.url)).size,t.length);
 const n=t.filter(x=>x.id.startsWith('lesespor_'+id+'_'));assert.equal(n.length,spec.added);
 for(const x of n){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert.equal(x.source_quality,'institutional');assert.ok(f.source_urls.includes(x.url))}
 for(const x of t)assert.ok(r.lesespor.some(y=>y.id===x.id),x.id);
});
