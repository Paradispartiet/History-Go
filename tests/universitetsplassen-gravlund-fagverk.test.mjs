import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const registry=j('data/fagverk/fagverk_registry.json').placeLinks;
const all=j('data/runtime/lesespor-all.json');
const maps=j('data/places/map-logos.json');
const specs=[
 {id:'universitetsplassen',cat:'by',coord:[59.9154,10.7355,150],hashes:['3f90db83180aa6cdfd4d031858f92293e32171b79cdfc8f024c325965d9f992d','5b1a85ead0501d89eec1d92c81016a44b51e8feaafa5497845187448e25a24b6'],newCount:8,total:12,words:611,article:/1837.*1852.*1851.*Gamle festsal.*1911.*1916.*1930–31.*1933.*ikke.*tilgang/s},
 {id:'var_frelsers_gravlund',cat:'historie',coord:[59.9215,10.7435,220],hashes:['1f4fc3e84bff91bd3af4743eea640c0f3b7335425f3d40d21b636a7dc1136b15'],newCount:5,total:8,words:603,article:/1805.*1807.*1808.*1881.*1897.*1903.*1981.*1864.*2003.*2009.*midlertidig.*respekt/s}
];
for (const s of specs){
 test(s.id+' full Fagverk with source-backed place history and exact projection',()=>{
  const pth='data/'+registry[s.id].sourceFile,p=j(pth),runtime=j('data/runtime/place-open/'+s.id+'.json'),f=p.fagverk;
  const owner=j('data/lesespor/oslo/lesespor_oslo_'+s.cat+'.json').items;
  assert.equal(f.level,'full','existing standard Fagverk must be upgraded');assert.equal(registry[s.id].level,'full');assert.deepEqual(runtime.place.fagverk,f);
  assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
  assert.equal(f.article.join(' ').split(/\s+/).length,s.words);assert.match(f.article.join(' '),s.article);
  const links=all.filter(x=>x.place_ids.includes(s.id));assert.equal(links.length,s.total);assert.equal(new Set(links.map(x=>x.url.replace(/\/$/,''))).size,s.total);
  assert.deepEqual(runtime.lesespor,links);const added=links.filter(x=>x.id.startsWith('lesespor_'+s.id+'_20270101_'));assert.equal(added.length,s.newCount);
  for(const x of added){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert.ok(f.source_urls.some(u=>u.replace(/\/$/,'')===x.url.replace(/\/$/,'')));assert.deepEqual(owner.find(y=>y.id===x.id),x);}
  const ctxt=j('data/quiz/production_context/'+s.cat+'/'+s.id+'.json');assert.equal(ctxt.source_files.target.sha256,sha(pth));assert.equal(ctxt.source_files.target.bytes,fs.statSync(pth).size);
 });
 test(s.id+' exact named sources and external link parity',()=>{
  const p=j('data/'+registry[s.id].sourceFile),r=j('data/runtime/place-open/'+s.id+'.json');const byUrl=new Map(p.externalLinks.map(link=>[link.url,link]));
  for(const url of p.fagverk.source_urls)assert.ok(byUrl.get(url)?.label,'missing exact named externalLinks source: '+url);
  assert.deepEqual(r.place.externalLinks,p.externalLinks);
 });
 test(s.id+' original media, coordinates and map hold unchanged',()=>{
  const p=j('data/'+registry[s.id].sourceFile),r=j('data/runtime/place-open/'+s.id+'.json');
  assert.deepEqual([p.lat,p.lon,p.r],s.coord);assert.deepEqual([p.image,p.frontImage].filter(Boolean).map(sha),s.hashes);
  for(const k of ['approved','candidates','intakeVariants'])assert.ok(!maps[k].some(x=>x.placeId===s.id));
  for(const key of ['lat','lon','r','image','frontImage','imageMeta','frontImageMeta','coordStatus','coordRole'])assert.deepEqual(r.place[key],p[key]);
 });
}

test('Vår Frelsers editorial text passes native placeholder guard, retaining exact named URLs',()=>{
 const p=j('data/'+registry.var_frelsers_gravlund.sourceFile);
 const editorialPayload=JSON.stringify(p.fagverk,(_key,value)=>typeof value==='string'&&/^https?:\/\/\S+$/iu.test(value)?'':value);
 assert.doesNotMatch(editorialPayload,/(?:lorem|todo|tbd|kommer senere|fyll inn|generisk|standardspørsmål|eksempeltekst)/iu);
 assert.ok(p.fagverk.source_urls.includes('https://oslobyleksikon.no/side/V%C3%A5r_Frelsers_ortodokse_kirke'));
 assert.match(p.fagverk.article.join(' '),/Moskvapatriarkatet/);
});
