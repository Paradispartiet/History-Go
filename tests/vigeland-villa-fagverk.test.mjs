import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const reg=j('data/fagverk/fagverk_registry.json').placeLinks,art=j('data/places/map-logos.json').approved,reads=j('data/runtime/lesespor-all.json');
const specs=[
 {id:'vigelandmuseet',coords:[59.92281343368528,10.700466646968607,60],credit:'Helge Høifødt / Wikimedia Commons',sha:['d912278e280ec5bf5e902b863faee335324d18854a6b3145be03d9984a5d04a3','2c4dfa65c06ef82be0fa01e6d4011d7b62546c7a10b2550dd810eb81f4cdf2ab','f79fd3cbea4d51c56e5a5ff58e11e7338190ce50458f6ecf38e61d58f47e7680'],added:10},
 {id:'villa_stenersen',coords:[59.939226276070805,10.698765324399833,70],credit:'Bjoertvedt / Wikimedia Commons',sha:['74a5dcbd0a39606565de66652e14389e18f412fca3532648d2cbfd96089706d7','1d522ea2077bc4395dd2caf9c016300e1f37d6782f6c1ce6e32b94cea592430d','da1e78622b13745fdb65617aefb0921b41977cadd06eb8dce279325a7ec76213'],added:5}
];
for(const s of specs)test(s.id+' full Fagverk and documented architecture',()=>{
 const p=j('data/'+reg[s.id].sourceFile),r=j('data/runtime/place-open/'+s.id+'.json'),f=p.fagverk;
 assert.deepEqual([p.lat,p.lon,p.r],s.coords);assert.equal(p.imageMeta.credit,s.credit);
 assert.deepEqual([p.image,p.frontImage,art.find(x=>x.placeId===s.id).src].map(sha),s.sha);
 assert.equal(f.level,'full');assert.equal(reg[s.id].level,'full');assert.deepEqual(r.place.fagverk,f);
 assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
 const a=f.article.join(' ');
 if(s.id==='vigelandmuseet'){assert.match(a,/1919.*februar 1921.*1924.*1923/);assert.match(a,/1929.*1932.*ulike kildeopplysninger/);assert.match(a,/tre gipsdeler.*én stein/);assert.match(a,/1943.*1947.*1950.*8\. april 2015/);assert.match(a,/fredsprismedaljens utforming i 1901.*første gang i 1902/);}
 else{assert.match(a,/1939.*NMK\.2016\.0063\.002\.077.*1937–1939.*2016/);assert.match(a,/1974.*16\. januar 2012.*2020.*7\. juli 2026/);assert.match(a,/ikke i seg selv at arbeidene er ferdigstilt/);}
 const t=reads.filter(x=>x.place_ids.includes(s.id));assert.equal(t.length,s.added);assert.equal(new Set(t.map(x=>x.url)).size,t.length);
 for(const x of t){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert.ok(f.source_urls.includes(x.url));assert.ok(r.lesespor.some(y=>y.id===x.id));}
});
