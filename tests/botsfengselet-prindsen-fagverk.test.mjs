import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p)),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const reg=j('data/fagverk/fagverk_registry.json').placeLinks;
const rows={botsfengselet:{coords:[59.90971506327703,10.774997663433767],sha:['a80f714ad3689ba9c478e83a731b9a57b24d61215bd826a8d0ee490988dedec7','05d9188b0cbbc36ce350698639b4b6d97d0d0fac4ba93dfc707fb7b8c1f1cf3d','5e136630073f7a1f6a7501ed2aaadbd0ae4e098db244d330fe95fe4ba1fce652']},prinds_christian_augusts_minde:{coords:[59.9150905,10.7569061],sha:['4011a4680ba3149e9b771bd17ea5440ea0f83e566391dd100c387cf572848cad','1e061fef778207944343b15b4d3fd3a182bcf22518e8acdc40dbfa1b4da2c723','0c8d2ac25d70d7acd2a4373e870091a978582a82a978fe66bf8f65165c2f9081']}};
for(const [id,x] of Object.entries(rows)){
 const path='data/'+reg[id].sourceFile,p=j(path),f=p.fagverk,r=j('data/runtime/place-open/'+id+'.json');
 test(id+' coordinates, existing documentary crops and distinct map art',()=>{
  assert.deepEqual([p.lat,p.lon],x.coords);
  assert.equal(p.imageMeta.creator,'Ssu');assert.equal(p.frontImageMeta.creator,'Ssu');
  assert.equal(p.imageMeta.license,'CC BY-SA 4.0');assert.equal(p.frontImageMeta.license,'CC BY-SA 4.0');
  assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);
  const art=j('data/places/map-logos.json').approved.find(y=>y.placeId===id).src;
  assert.deepEqual([p.image,p.frontImage,art].map(sha),x.sha);
 });
 test(id+' full Fagverk, source parity and exact runtime/context',()=>{
  assert.equal(f.level,'full');assert.equal(reg[id].level,'full');assert.ok(f.article.join(' ').split(/\s+/).length>=390);
  assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);
  assert.deepEqual(r.place.fagverk,f);for(const u of f.source_urls)assert.ok(p.externalLinks.some(y=>y.url===u));
  const ctx=j('data/quiz/production_context/historie/'+id+'.json').source_files.target;
  assert.equal(ctx.sha256,sha(path));assert.equal(ctx.bytes,fs.statSync(path).size);
 });
 test(id+' eight distinct Lesespor, four existing and four new',()=>{
  const a=j('data/runtime/lesespor-all.json').filter(y=>y.place_ids.includes(id));
  assert.equal(a.length,8);assert.equal(new Set(a.map(y=>y.url)).size,8);
  for(const y of a){assert.equal(y.rights,'link_only');assert.equal(r.lesespor.filter(z=>z.id===y.id).length,1);}
 });
}
test('Institutional histories and source limitations remain separate',()=>{
 const b=j('data/'+reg.botsfengselet.sourceFile).fagverk.article.join(' '),p=j('data/'+reg.prinds_christian_augusts_minde.sourceFile).fagverk.article.join(' ');
 assert.match(b,/1837.*1844–1851/);assert.match(b,/1886–1887.*1963.*1935/);assert.match(b,/1970.*1975.*2017/);assert.match(b,/2014.*2024.*verken en beslutning/);
 assert.match(p,/1698.*1777.*1809.*1812.*1819/);assert.match(p,/1829.*1833.*1838–1840.*1848.*1850.*1862.*1908/);assert.match(p,/1927.*2009.*2024/);
});
