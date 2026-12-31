import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const id='teater_manu',file='data/places/scenekunst/oslo/teater_manu/teater_manu.json',p=read(file),f=p.fagverk,r=read('data/runtime/place-open/'+id+'.json');
test('Teater Manu preserves anchor, two independent licensed photographs and approved art',()=>{
 assert.deepEqual([p.lat,p.lon],[59.92748781553136,10.765085831638626]);
 assert.equal(p.imageMeta.author,'Mortesle');assert.equal(p.frontImageMeta.author,'Mortesle');assert.equal(p.imageMeta.capturedAt,'2011-08-01');assert.equal(p.frontImageMeta.capturedAt,'2011-08-01');assert.equal(p.imageMeta.licenseShortName,'CC BY-SA 3.0');assert.equal(p.frontImageMeta.license,'CC BY-SA 3.0');
 assert.notEqual(p.imageMeta.pageUrl,p.frontImageMeta.sourcePage);
 assert.equal(sha(p.image),'101f79277851984df97c1509ae56570305b138788c49beeb042b192d135ac035');assert.equal(sha(p.frontImage),'1040c50113c97a026af1ec7f53bff5170b65b791ea072b41cfc54cb8b51c2843');
 const art=read('data/places/map-logos.json').approved.find(x=>x.placeId===id);assert.equal(art.src,'bilder/kart/steder/teater_manu-v1.webp');assert.equal(sha(art.src),'d027833101f25c2fe6409aacfcb6bbb3e098b9b75be77590fce879385ac74149');
});
test('Full article, source-bound lenses and runtime agree',()=>{
 assert.equal(f.level,'full');assert.equal(f.status,'curated');assert.ok(f.article.join(' ').split(/\s+/).length>=780);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,5);assert.equal(read('data/fagverk/fagverk_registry.json').placeLinks[id].level,'full');assert.deepEqual(r.place.fagverk,f);
 for(const u of f.source_urls)assert.ok(p.externalLinks.some(x=>x.url===u&&x.label));
});
test('Ten distinct approved link-only Lesespor attach to the actual PlaceOpen payload',()=>{
 const ids=['history','byleksikon','sceneweb','scenekunstmelding','tegnsprak_nou','capiche','manutalk','doveforbundet','front_photo','entrance_photo'].map(x=>'lesespor_teater_manu_'+x);
 const all=read('data/runtime/lesespor-all.json');const rows=all.filter(x=>ids.includes(x.id));assert.equal(rows.length,10);assert.equal(new Set(rows.map(x=>x.url)).size,10);
 for(const row of rows){assert.equal(row.rights,'link_only');assert.equal(row.curation_status,'approved');assert.deepEqual(row.place_ids,[id]);assert.equal(r.lesespor.filter(x=>x.id===row.id).length,1);}
 const ctx=read('data/quiz/production_context/scenekunst/'+id+'.json').source_files.target;
 assert.equal(ctx.sha256,sha(file));assert.equal(ctx.bytes,fs.statSync(file).size);
});
test('Historical accounts, 2024 programme, 2025 and 2026 announcements are not current performance claims',()=>{
 const a=f.article.join(' ');assert.match(a,/8,680 millioner kroner.*10,008 millioner i 2006/);assert.match(a,/ikke et budsjett for dagens teater/);assert.match(a,/Tegnspråk for livet fra 2023/);assert.match(a,/28\. november 2024/);assert.match(a,/24\. januar 2025/);assert.match(a,/før den annonserte premieren 21\. januar/);assert.match(a,/ikke en anmeldelse/);assert.match(a,/kartillustrasjonen.*ikke brukes som fotografisk dokumentasjon/i);
});
