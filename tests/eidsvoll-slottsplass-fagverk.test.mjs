import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const registry=j('data/fagverk/fagverk_registry.json').placeLinks;
const all=j('data/runtime/lesespor-all.json');
const owner=j('data/lesespor/oslo/lesespor_oslo_politikk.json').items;
const maps=j('data/places/map-logos.json');
const specs=[
 {id:'eidsvolls_plass',coord:[59.91333813065615,10.738953660589342,120],credit:'Jorge Láscar / Wikimedia Commons',hashes:['4819ea966b1159f39c54ba1b23e52dbaf964684164e2d2d5b223f0a1851e3a77','af292a82d04740d2a09640f790049361a7fe8dff6fe94cbf8f2b6ee0540f5b88','955fb4be8e343a00cf185042167a03b7452f72badb10562c7c5b4f2a2a565254'],newCount:4,total:8,words:514,article:/1952.*22\. oktober.*1979.*90 mot 36.*300.*700.*ikke uten videre.*sammenlignbar/s},
 {id:'slottsplassen',coord:[59.91670357078774,10.728956525408432,200],credit:'Wolfmann / Wikimedia Commons',hashes:['a9322cc7c9774f49dc68afa636efeb1be6fb87e9bc3079ade82c0892eb77411c','1ca62863638d8dd9ffb2ce8d88af4efeafa8e70331a238dc069d261b22afd0ff','3c6eb0f756ccbbf5d8f7ce915629f272dd90ba00cb7d96a2acb56f4caed4c29b'],newCount:5,total:9,words:585,article:/1827.*1848.*1875.*1906.*70 millioner.*90,5 millioner.*87,5 millioner.*18 420.*ikke.*eksakt areal/s}
];
for (const s of specs){
 test(s.id+' full Fagverk with bounded institutional history and exact source projection',()=>{
  const pth='data/'+registry[s.id].sourceFile,p=j(pth),runtime=j('data/runtime/place-open/'+s.id+'.json'),f=p.fagverk;
  assert.equal(f.level,'full','existing standard Fagverk must be upgraded');
  assert.equal(registry[s.id].level,'full');
  assert.deepEqual(runtime.place.fagverk,f);
  assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
  assert.equal(f.article.join(' ').split(/\s+/).length,s.words);
  assert.match(f.article.join(' '),s.article);
  const links=all.filter(x=>x.place_ids.includes(s.id));
  assert.equal(links.length,s.total);assert.equal(new Set(links.map(x=>x.url.replace(/\/$/,''))).size,s.total);
  assert.deepEqual(runtime.lesespor,links);
  const added=links.filter(x=>x.id.startsWith('lesespor_'+s.id+'_20270101_'));
  assert.equal(added.length,s.newCount);
  for(const x of added){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert.ok(f.source_urls.some(u=>u.replace(/\/$/,'')===x.url.replace(/\/$/,'')));assert.deepEqual(owner.find(y=>y.id===x.id),x);}
  const ctxt=j('data/quiz/production_context/politikk/'+s.id+'.json');
  assert.equal(ctxt.source_files.target.sha256,sha(pth));assert.equal(ctxt.source_files.target.bytes,fs.statSync(pth).size);
 });
 test(s.id+' every Fagverk source has an exact named operational link',()=>{
  const p=j('data/'+registry[s.id].sourceFile),r=j('data/runtime/place-open/'+s.id+'.json');
  const byUrl=new Map(p.externalLinks.map(link=>[link.url,link]));
  for(const url of p.fagverk.source_urls){assert.ok(byUrl.get(url)?.label,'missing exact named externalLinks source: '+url);}
  assert.deepEqual(r.place.externalLinks,p.externalLinks);
 });
 test(s.id+' existing hero/front and inactive map preserved',()=>{
  const p=j('data/'+registry[s.id].sourceFile),r=j('data/runtime/place-open/'+s.id+'.json'),m=maps.intakeVariants.find(x=>x.placeId===s.id&&x.variantId===s.id+'-v1');
  assert.deepEqual([p.lat,p.lon,p.r],s.coord);assert.equal(p.imageMeta.credit,s.credit);
  assert.deepEqual([p.image,p.frontImage,m.src].map(sha),s.hashes);
  assert.equal(m.approved,false);assert.equal(m.visualReview.approved,false);
  assert.ok(!maps.approved.some(x=>x.placeId===s.id));
  for(const key of ['lat','lon','r','image','frontImage','imageMeta','frontImageMeta','coordStatus','coordRole'])assert.deepEqual(r.place[key],p[key]);
 });
}
