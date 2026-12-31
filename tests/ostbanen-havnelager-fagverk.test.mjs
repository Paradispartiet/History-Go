import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p));const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const rows={
 ostbanestasjonen:{category:'by',coords:[59.9108317,10.7514325],creator:'Nickrds09',license:'CC BY-SA 3.0 no',words:427,n:5,hashes:['18fa62e707d79ba020402c66f23395313e58345577312ba118b1298572e4a353','cd13925e9ca171cf9f099b311f98e4b5777ab7428f4d61baddd51357d5cda99b','eb9d5d71e16f9c60d3f52825602f9f81e677c10e5a8f5569c04b6ba8045a3e61']},
 havnelageret:{category:'naeringsliv',coords:[59.90760281927637,10.746880614147818],creator:'Leonhard Lenz',license:'CC0',words:400,n:4,hashes:['0ad4610cf8fc20ec923c1770f818b3f86f2c8c6687854cf95dc2445ec8fed471','9d33fea244129597f86d68c4e74d34e95802a3c11e9780c9db771c54c83c64a1','cbe5ab5357ac6b24594dbede86982b233df073f5e08848b7941142aaebffbc0e','33f24a13489a8702e50c9c3f319bb86b9def70901949f809223e5db48fbb8cef']}
};
const reg=j('data/fagverk/fagverk_registry.json').placeLinks;
for(const [id,x] of Object.entries(rows)){
 const path='data/'+reg[id].sourceFile,p=j(path),f=p.fagverk,r=j('data/runtime/place-open/'+id+'.json');
 test(id+' unchanged visual and geographic identity',()=>{
  assert.deepEqual([p.lat,p.lon],x.coords);assert.equal(p.imageMeta.creator,x.creator);assert.equal(p.imageMeta.license,x.license);assert.equal(p.imageMeta.sourcePage,p.frontImageMeta.sourcePage);
  const art=j('data/places/map-logos.json').approved.find(y=>y.placeId===id).src;const imgs=[p.image,p.frontImage,...(p.cardImage?[p.cardImage]:[]),art];assert.deepEqual(imgs.map(sha),x.hashes);
 });
 test(id+' Fagverk with exact native sources/context',()=>{
  assert.equal(f.level,'full');assert.equal(reg[id].level,'full');assert.ok(f.article.join(' ').split(/\s+/).length>=x.words);assert.equal(f.lenses.length,5);assert.equal(f.guiding_questions.length,6);assert.equal(f.observable_traces.length,4);
  assert.deepEqual(r.place.fagverk,f);for(const u of f.source_urls)assert.ok(p.externalLinks.some(y=>y.url===u));
  const ctx=j('data/quiz/production_context/'+x.category+'/'+id+'.json').source_files.target;assert.equal(ctx.sha256,sha(path));assert.equal(ctx.bytes,fs.statSync(path).size);
 });
 test(id+' unique Lesespor and runtime association',()=>{
  const a=j('data/runtime/lesespor-all.json').filter(y=>y.id.startsWith('lesespor_'+id+'_'));assert.equal(a.length,x.n);assert.equal(new Set(a.map(y=>y.url)).size,x.n);for(const y of a){assert.equal(y.rights,'link_only');assert.equal(y.curation_status,'approved');assert.deepEqual(y.place_ids,[id]);assert.equal(r.lesespor.filter(z=>z.id===y.id).length,1);}
 });
}
test('Station dates and warehouse area discrepancies retain source distinctions',()=>{
 const o=j('data/'+reg.ostbanestasjonen.sourceFile).fagverk.article.join(' '),h=j('data/'+reg.havnelageret.sourceFile).fagverk.article.join(' ');
 assert.match(o,/1854.*1872.*1879–1882/);assert.match(o,/1907.*1946.*1976/);assert.match(o,/1980.*1987.*1990/);assert.match(o,/1986.*1993.*2002.*2015/);
 assert.match(h,/27 000.*32 000.*30 000/);assert.match(h,/ikke angir beregningsmetoden/);assert.match(h,/1982–1985.*2003.*2015.*2021/);
});
