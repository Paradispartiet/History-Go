import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const reg=j('data/fagverk/fagverk_registry.json').placeLinks,art=j('data/places/map-logos.json').approved,reads=j('data/runtime/lesespor-all.json');
const specs=[
{id:'museumsleiligheten_grabein',coords:[59.9149775365696,10.769036218785557,55],credit:'T. Grevstad-Nordbrock / Wikimedia Commons',sha:['97df81db8d188a7e41a48e6868d1dc63f047e340f71a04d6a78242b251a0bd80','2681c9c4038081b43884d071703d60e399904b1fc7be9829829fe903848a6201','84bb0429fc85804ad4ff1d9f3eaa0fe248b2f18da0f7411b1a17bd4a59b87ea1'],added:5,prior:2},
{id:'valerenga_kirke',coords:[59.906858612988856,10.788310607669317,60],credit:'Carsten R D / Wikimedia Commons',sha:['e9103f9f81d7a30ae373c2c28861dcfcc12943336dd8a56ddcc3596966011d1e','7e5b3afaa7b2ef3cdb5fbb61f7e1c0a443d83c248eca0a58821c2b35cb80c9b7','0a9b24cb17b9d1d5aa21be325a3d5d0feadfe95ba9158482305f385747b23458'],added:5,prior:0}
];
for(const s of specs)test(s.id+' Fagverk and preserved documentary media',()=>{
 const p=j('data/'+reg[s.id].sourceFile),r=j('data/runtime/place-open/'+s.id+'.json'),f=p.fagverk;
 assert.deepEqual([p.lat,p.lon,p.r],s.coords);assert.equal(p.imageMeta.credit,s.credit);
 assert.deepEqual([p.image,p.frontImage,art.find(x=>x.placeId===s.id).src].map(sha),s.sha);
 assert.equal(f.level,'full');assert.equal(reg[s.id].level,'full');assert.deepEqual(r.place.fagverk,f);
 assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
 const a=f.article.join(' ');
 if(s.id==='museumsleiligheten_grabein') {assert.match(a,/1888.*sju gårder.*212.*1891/);assert.match(a,/1894.*tretten gårder.*450/);assert.match(a,/Hvilken leilighet familien faktisk bodde i, er ikke sikkert kjent/);assert.match(a,/ikke bekrefte at han bygde nettopp denne gården/);assert.match(a,/gatefotoene dokumenterer utsiden, ikke det rekonstruerte interiøret/);}
 else {assert.match(a,/1902.*1979.*1984/);assert.match(a,/Jens Boge Bergs.*Carsten Lunds.*1986.*1985.*Annar Milledal.*1986–88/);assert.match(a,/1998/);assert.match(a,/november 2025.*fragmenter.*Paulus menighetshus.*digitale rekonstruksjoner/);assert.match(a,/2025.*19. mars 2026.*desember 2025.*dreneringsarbeid som planlagt/);}
 const t=reads.filter(x=>x.place_ids.includes(s.id));assert.equal(t.length,s.added+s.prior);assert.equal(new Set(t.map(x=>x.url)).size,t.length);
 const n=t.filter(x=>x.id.startsWith('lesespor_'+s.id+'_')&&f.source_urls.includes(x.url));for(const x of n){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert.ok(r.lesespor.some(y=>y.id===x.id));}
 assert.ok(n.length>=s.added);
});
