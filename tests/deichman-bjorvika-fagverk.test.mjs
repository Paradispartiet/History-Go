import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='deichman_bjorvika',reg=j('data/fagverk/fagverk_registry.json').placeLinks[id],p=j('data/'+reg.sourceFile),runtime=j('data/runtime/place-open/'+id+'.json'),f=p.fagverk;
test('Deichman Bjørvika: identity and existing map art; legacy illustrated card is not a photo',()=>{
 assert.deepEqual([p.lat,p.lon,p.r],[59.90868907082338,10.75212918471088,60]);
 assert.equal(p.image,'bilder/places/Biblioteket_Bjorvika.PNG');
 assert.equal(p.frontImage??null,null);
 const art=j('data/places/map-logos.json').approved.find(x=>x.placeId===id).src;
 assert.equal(art,'bilder/kart/steder/deichman_bjorvika-v1.webp');
 assert.deepEqual([sha(p.image),sha(art)],['c6b46e8d30be2a1d6ac9df6d0d2a78f9f61214191108a52bfdaa98edd8177e2a','4be2fc6e8a4b89e4919245286639655913869b5e419b8f78ca2032b90c42eaf9']);
});
test('Deichman Bjørvika: full Fagverk and dated source boundaries',()=>{
 assert.equal(f.level,'full');assert.equal(reg.level,'full');assert.deepEqual(f,runtime.place.fagverk);
 assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
 const a=f.article.join(' ');assert.match(a,/16\. januar 2020.*850 elever.*seks tusen barnebøker/);assert.match(a,/30\. desember 2019.*18\. juni 2020/);
 assert.match(a,/2025.*10,7 millioner besøk.*2,2 millioner bøker.*ikke antall unike besøkende/);
 assert.match(a,/Laurie Anderson.*trettende bidragsyter.*våren 2027.*ingen bestemt dato/);
 assert.match(a,/2114/);
 for(const url of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===url),url);
});
test('Deichman Bjørvika: nine unique approved link-only readings, earlier candidate retained',()=>{
 const a=j('data/runtime/lesespor-all.json').filter(x=>x.place_ids.includes(id));assert.ok(a.some(x=>x.id==='lesespor_deichman_001'));
 const newReadings=a.filter(x=>x.id.startsWith('lesespor_deichman_bjorvika_'));
 assert.equal(newReadings.length,9);assert.equal(new Set(newReadings.map(x=>x.url)).size,9);
 for(const x of newReadings){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert.ok(f.source_urls.includes(x.url));assert.ok(runtime.lesespor.some(y=>y.id===x.id))}
});
test('Gamle Deichman: bank loan is a dated source, not a claim of opening or completed construction',()=>{
 const id='gamle_deichman',link=j('data/fagverk/fagverk_registry.json').placeLinks[id],place=j('data/'+link.sourceFile),opened=j('data/runtime/place-open/'+id+'.json');
 assert.equal(place.fagverk.level,'full');assert.deepEqual(place.fagverk,opened.place.fagverk);
 assert.match(place.fagverk.article.join(' '),/15\. desember 2026.*sjuårig lån på 950 millioner.*1,9 milliarder.*oktober 2028.*forventet ferdigstillelse.*annet enn en bekreftet dato for publikumsåpning/);
 const u='https://www.nib.int/loan/moller-eiendom-holding-as-86866';assert.ok(place.fagverk.source_urls.includes(u));
 const read=j('data/runtime/lesespor-all.json').filter(x=>x.id==='lesespor_gamle_deichman_nib_2026');
 assert.equal(read.length,1);assert.equal(read[0].rights,'link_only');assert.deepEqual(read[0].place_ids,[id]);assert.equal(read[0].url,u);
 const map=j('data/places/map-logos.json').approved.find(x=>x.placeId===id).src;
 assert.deepEqual([sha(place.image),sha(place.frontImage),sha(map)],['b3daebf63ef0d2f62d15eec4e96cdf43ccf0795b347ee94f2830481a03bfc203','9d4df851c4ced82caabd86b8b32a692a4d19aed73ab2ce42008a82ad530973dd','f7731b47b4ce35ef89b40a29bd3e3533fd00bf75e4ce2d7a7c83946d03ff9bbf']);
});
