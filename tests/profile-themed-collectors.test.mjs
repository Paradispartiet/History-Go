import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const window = { addEventListener() {} };
vm.runInNewContext(read('js/ui/personal-collection-v1.js'), { window, document: {readyState:'loading',addEventListener(){}}, URLSearchParams });
vm.runInNewContext(read('js/place-snl-links.js'), {window});
const api = window.HGPersonalCollectionV1;
const defs = api.getCollectorDefinitions();
const places = JSON.parse(read('data/places/places_index.json'));
const find = id => defs.find(def => def.id === id);
const rows = (id, visited = [], grounds = [], data = places) => api.collectorRows(find(id), data, new Set(visited), new Set(grounds));

test('one hundred unique thematic collectors and canonical membership', () => {
  assert.equal(defs.length, 100);
  assert.equal(new Set(defs.map(d=>d.id)).size, defs.length);
  for (const def of defs) {
    assert.ok(rows(def.id).length > 0);
    const ids = rows(def.id).map(r=>r.place.id);
    assert.equal(new Set(ids).size,ids.length);
    if (def.ids) {
      assert.ok(def.ids.every(id=>ids.includes(id)));
      assert.equal(ids.length,def.ids.length+(def.pendingEntries||[]).filter(row=>places.some(p=>p.id===row.id)).length);
    }
  }
});
test('stave church collection excludes Vang historical site and counts real visits only', () => {
  const ids=rows('stavkirker',['heddal_stavkirke','vang_stavkirke_tomta_valdres','unregistered']);
  assert.ok(ids.some(r=>r.place.id==='heddal_stavkirke' && r.visited));
  assert.ok(!ids.some(r=>r.place.id==='vang_stavkirke_tomta_valdres'));
  assert.equal(ids.filter(r=>r.visited).length,1);
});
test('Groundhopper preserves registered legacy visits and deduplicates canonical IDs', () => {
  const a={id:'a',groundhopper:true}, b={id:'b',groundhopper:true}, c={id:'c',groundhopper:false};
  const result=rows('groundhopper',['a','c'],['a','b','unknown'],[a,a,b,c]);
  assert.equal(result.length,2);
  assert.ok(result.every(r=>r.visited));
  assert.equal(rows('groundhopper').length,places.filter(p=>p.groundhopper===true).length);
});
test('collector definitions cannot be mutated through the public read model',()=>{
  const copy=api.getCollectorDefinitions();
  copy.find(d=>d.id==='stavkirker').ids.length=0;
  assert.ok(rows('stavkirker').length>0);
});
test('profile loads collector surface and stylesheet',()=>{
  const html=read('profile.html');
  assert.match(html,/js\/ui\/personal-collection-v1\.js/);
  assert.match(html,/css\/personal-collection-v1\.css/);
  assert.match(read('css/themed-collections.css'),/\.hg-collector-dialog/);
});

test('national stave church target is 28, even before all places exist in runtime',()=>{
  const def=find('stavkirker');
  assert.equal(def.target,28);
  assert.equal(def.ids.length + def.pendingEntries.length,def.target);
  assert.equal(new Set(def.pendingEntries.map(row=>row.id)).size,11);
  assert.ok(def.pendingEntries.some(row=>row.name==='Urnes stavkirke'));
  assert.equal(rows('stavkirker').length,17+def.pendingEntries.filter(row=>places.some(p=>p.id===row.id)).length);
  assert.match(def.source,/riksantikvaren\.no/);
});
test('all 28 stave churches have an explicit SNL link before and after activation',()=>{
  const def=find('stavkirker'), get=window.HGPlaceSnlLinks.get;
  const ids=[...def.ids,...def.pendingEntries.map(row=>row.id)];
  assert.equal(new Set(ids.map(get)).size,28);
  for(const id of ids) assert.match(get(id),/^https:\/\/snl\.no\//);
  for(const entry of def.pendingEntries) assert.equal(get(entry.id),entry.source);
  assert.equal(get('garmo_stavkirke_maihaugen'),'https://snl.no/Garmo_stavkirke');
  assert.equal(get('gol_stavkirke_bygdoy'),'https://snl.no/Gol_stavkirke');
  assert.equal(get('akerselva'),'https://snl.no/Akerselva');
  assert.equal(get('vang_stavkirke_tomta_valdres'),null);
  assert.equal(get('__proto__'),null);
});
test('verified SNL batch 2 resolves canonical places and keeps both surface loaders in sync',()=>{
  const expected = {
    "gamle_aker_kirke": "https://snl.no/Gamle_Aker_kirke",
    "oscarsborg_festning": "https://snl.no/Oscarsborg_festning",
    "fredriksten_festning": "https://snl.no/Fredriksten_festning",
    "kongsvinger_festning": "https://snl.no/Kongsvinger_festning",
    "basmo_festning": "https://snl.no/Basmo_festning",
    "haslum_kirke": "https://snl.no/Haslum_kirke",
    "enebakk_kirke": "https://snl.no/Enebakk_kirke",
    "nesodden_kirke": "https://snl.no/Nesodden_kirke",
    "kongsberg_kirke": "https://snl.no/Kongsberg_kirke",
    "bragernes_kirke": "https://snl.no/Bragernes_kirke",
    "fiskum_gamle_kirke": "https://snl.no/Fiskum_gamle_kirke",
    "fossesholm_herregard": "https://snl.no/Fossesholm",
    "boensnes_kirke": "https://snl.no/B%C3%B8nsnes_kirke",
    "ringsaker_kirke": "https://snl.no/Ringsaker_kirke",
    "stange_kirke": "https://snl.no/Stange_kirke",
    "lesja_kirke": "https://snl.no/Lesja_kirke",
    "granavollen_sosterkirkene": "https://snl.no/S%C3%B8sterkirkene",
    "sor_fron_kirke_gudbrandsdalsdomen": "https://snl.no/S%C3%B8r-Fron_kirke",
    "norsk_jernbanemuseum_hamar": "https://snl.no/Norsk_jernbanemuseum",
    "norsk_skogmuseum_elverum": "https://snl.no/Norsk_skogmuseum",
    "norsk_vegmuseum_oyer": "https://snl.no/Norsk_vegmuseum",
    "drammen_museum_marienlyst": "https://snl.no/Drammens_Museum",
    "fredrikstad_festning_gamlebyen": "https://snl.no/Fredrikstad_festning",
    "drobak_kirke": "https://snl.no/Dr%C3%B8bak_kirke",
    "rygge_kirke": "https://snl.no/Rygge_kirke",
    "sarpsfossen": "https://snl.no/Sarpefossen",
    "tomb_herregard": "https://snl.no/Tomb",
    "domkirkeodden_hamar": "https://snl.no/Hamar_domkirkeruin",
    "blaker_skanse": "https://snl.no/Blaker_skanse",
    "klevfos_cellulose": "https://snl.no/Klevfos_Cellulose-_%26_Papirfabrik"
  };
  const get=window.HGPlaceSnlLinks.get;
  for(const [id,url] of Object.entries(expected)){
    assert.ok(places.some(place=>place.id===id),id);
    assert.equal(get(id),url,id);
  }
  assert.equal(new Set(Object.values(expected)).size,30);
  for(const path of ['index.html','profile.html']){
    const html=read(path);
    assert.match(html,/js\/place-snl-links\.js\?v=20261230-v7/);
    assert.ok(html.indexOf('js/place-snl-links.js')<html.indexOf('js/ui/personal-collection-v1.js'));
  }
});
test('SNL batch 3 exactly resolves the documented canonical place IDs',()=>{
  const batch=JSON.parse(read('docs/collections/place-snl-link-batch-03.json'));
  assert.equal(batch.links.length,33);
  for(const {id,url} of batch.links){
    assert.ok(places.some(place=>place.id===id),id);
    assert.equal(window.HGPlaceSnlLinks.get(id),url,id);
  }
  assert.equal(new Set(batch.links.map(row=>row.url)).size,33);
});
test('SNL batch 4 exactly resolves the documented canonical place IDs',()=>{
  const batch=JSON.parse(read('docs/collections/place-snl-link-batch-04.json'));
  assert.equal(batch.links.length,36);
  for(const {id,url} of batch.links){
    assert.ok(places.some(place=>place.id===id),id);
    assert.equal(window.HGPlaceSnlLinks.get(id),url,id);
  }
  assert.equal(new Set(batch.links.map(row=>row.url)).size,36);
});
test('SNL batch 5 exactly resolves the documented canonical place IDs',()=>{
  const batch=JSON.parse(read('docs/collections/place-snl-link-batch-05.json'));
  assert.equal(batch.links.length,25);
  for(const {id,url} of batch.links){
    assert.ok(places.some(place=>place.id===id),id);
    assert.equal(window.HGPlaceSnlLinks.get(id),url,id);
  }
  assert.equal(new Set(batch.links.map(row=>row.url)).size,25);
});
test('SNL batch 6 exactly resolves the documented canonical place IDs',()=>{
  const batch=JSON.parse(read('docs/collections/place-snl-link-batch-06.json'));
  assert.equal(batch.links.length,27);
  for(const {id,url} of batch.links){
    assert.ok(places.some(place=>place.id===id),id);
    assert.equal(window.HGPlaceSnlLinks.get(id),url,id);
  }
  assert.equal(new Set(batch.links.map(row=>row.url)).size,27);
});
test('SNL batch 7 exactly resolves the documented canonical place IDs',()=>{
  const batch=JSON.parse(read('docs/collections/place-snl-link-batch-07.json'));
  assert.equal(batch.links.length,37);
  for(const {id,url} of batch.links){
    assert.ok(places.some(place=>place.id===id),id);
    assert.equal(window.HGPlaceSnlLinks.get(id),url,id);
  }
  assert.equal(new Set(batch.links.map(row=>row.url)).size,37);
});
test('railway and castle collectors exclude unrelated similarly named places',()=>{
  assert.equal(rows('jernbane').length,40);
  assert.ok(!rows('jernbane').some(r=>r.place.id==='majorstuen_tbanestasjon'));
  assert.ok(!rows('slott').some(r=>r.place.id==='roseslottet'));
});

test('new canonical churches activate exactly once, while absent ones stay out of visit progress',()=>{
  const def=find('stavkirker');
  const candidate=def.pendingEntries.find(row=>row.id==='urnes_stavkirke');
  const fixture=places.filter(p=>!def.pendingEntries.some(row=>row.id===p.id));
  const before=rows('stavkirker',[candidate.id],[],fixture);
  assert.equal(before.filter(r=>r.visited).length,0);
  const newPlace={id:candidate.id,name:candidate.name};
  const after=rows('stavkirker',[candidate.id],[],[...fixture,newPlace,newPlace]);
  assert.equal(after.length,18);
  assert.equal(after.filter(r=>r.visited).length,1);
  assert.equal(def.pendingEntries.filter(row=>!after.some(r=>r.place.id===row.id)).length,10);
});
test('pending church source records and production queue agree',()=>{
  const q=JSON.parse(read('docs/collections/stave-church-production-queue.json'));
  const def=find('stavkirker');
  assert.equal(q.target,28);
  assert.equal(q.productionCandidates.length,11);
  assert.equal(q.scope,'research_only_not_live_place_data');
  assert.equal(JSON.stringify(q.productionCandidates.map(row=>row.id)),JSON.stringify(def.pendingEntries.map(row=>row.id)));
  assert.ok(q.productionCandidates.every(row=>row.source.startsWith('https://snl.no/') && row.requiredBeforeActivation.length===6));
});

test('first content batch remains staged and all questions trace to source claims',()=>{
  const q=JSON.parse(read('docs/collections/stave-church-production-queue.json'));
  const batch=JSON.parse(read('docs/collections/stave-church-content-batch-01.json'));
  assert.equal(batch.scope,'research_only_not_live_place_data');
  assert.equal(batch.candidates.length,3);
  for (const candidate of batch.candidates) {
    assert.ok(q.productionCandidates.some(row=>row.id===candidate.id && row.contentDraft));
    assert.equal(candidate.releaseStatus,'research_candidate_not_live');
    assert.equal(candidate.quizDraft.length,5);
    for(const question of candidate.quizDraft) {
      const claim=candidate.claims.find(row=>row.id===question.claimId);
      assert.ok(claim && candidate.sources.some(source=>source.id===claim.sourceId));
      assert.equal(new Set(question.options).size,3);
      assert.ok(Number.isInteger(question.correctIndex) && question.correctIndex>=0 && question.correctIndex<3);
    }
  }
});

test('second content batch has distinct candidates, cited claims and qualified uncertain dates',()=>{
  const queue=JSON.parse(read('docs/collections/stave-church-production-queue.json'));
  const batches=[1,2].map(n=>JSON.parse(read('docs/collections/stave-church-content-batch-0'+n+'.json')));
  const candidates=batches.flatMap(batch=>batch.candidates);
  assert.equal(new Set(candidates.map(row=>row.id)).size,6);
  const batch=batches[1];
  assert.equal(batch.scope,'research_only_not_live_place_data');
  assert.equal(batch.candidates.length,3);
  for(const row of batch.candidates){
    assert.equal(row.releaseStatus,'research_candidate_not_live');
    assert.ok(queue.productionCandidates.some(q=>q.id===row.id&&q.contentDraft==='docs/collections/stave-church-content-batch-02.json'));
    assert.equal(row.claims.length,5);
    assert.equal(row.quizDraft.length,5);
    for(const question of row.quizDraft){
      const claim=row.claims.find(x=>x.id===question.claimId);
      assert.ok(claim&&row.sources.some(source=>source.id===claim.sourceId));
      assert.equal(new Set(question.options).size,3);
      assert.ok(Number.isInteger(question.correctIndex)&&question.correctIndex>=0&&question.correctIndex<3);
    }
  }
  const undredal=batch.candidates.find(row=>row.name==='Undredal stavkirke');
  assert.equal(undredal.yearApprox,null);
  assert.ok(undredal.claims.some(claim=>claim.id==='uncertainty'));
});

test('third content batch preserves Møre church distinctions and revised dating',()=>{
  const queue=JSON.parse(read('docs/collections/stave-church-production-queue.json'));
  const batches=[1,2,3].map(n=>JSON.parse(read('docs/collections/stave-church-content-batch-0'+n+'.json')));
  const candidates=batches.flatMap(batch=>batch.candidates);
  assert.equal(new Set(candidates.map(row=>row.id)).size,9);
  const batch=batches[2];
  assert.equal(batch.scope,'research_only_not_live_place_data');
  assert.equal(batch.candidates.length,3);
  for(const row of batch.candidates){
    assert.equal(row.releaseStatus,'research_candidate_not_live');
    assert.ok(queue.productionCandidates.some(q=>q.id===row.id&&q.contentDraft==='docs/collections/stave-church-content-batch-03.json'));
    assert.equal(row.claims.length,5);
    assert.equal(row.quizDraft.length,5);
    for(const question of row.quizDraft){
      const claim=row.claims.find(x=>x.id===question.claimId);
      assert.ok(claim&&row.sources.some(source=>source.id===claim.sourceId));
      assert.equal(new Set(question.options).size,3);
      assert.ok(Number.isInteger(question.correctIndex)&&question.correctIndex>=0&&question.correctIndex<3);
    }
  }
  const kvernes=batch.candidates.find(row=>row.id==='kvernes_stavkirke');
  assert.equal(kvernes.yearApprox,1633);
  assert.equal(kvernes.claims.find(claim=>claim.id==='dating').sourceId,'research');
  assert.equal(batch.candidates.find(row=>row.id==='rodven_stavkirke').yearApprox,null);
  assert.match(batch.candidates.find(row=>row.id==='grip_stavkirke').claims.find(claim=>claim.id==='bracing').text,/ikke skorder/);
});

test('complete national draft queue covers exactly eleven missing churches and 55 distinct questions',()=>{
  const queue=JSON.parse(read('docs/collections/stave-church-production-queue.json'));
  const batches=[1,2,3,4].map(n=>JSON.parse(read('docs/collections/stave-church-content-batch-0'+n+'.json')));
  const candidates=batches.flatMap(batch=>batch.candidates);
  const ids=candidates.map(row=>row.id);
  assert.equal(ids.length,11);
  assert.equal(new Set(ids).size,11);
  assert.deepEqual([...ids].sort(),queue.productionCandidates.map(row=>row.id).sort());
  assert.ok(candidates.every(row=>row.releaseStatus==='research_candidate_not_live'&&row.remainingGates.length===5));
  assert.equal(candidates.reduce((n,row)=>n+row.claims.length,0),55);
  const questions=candidates.flatMap(row=>row.quizDraft);
  assert.equal(questions.length,55);
  assert.equal(new Set(questions.map(row=>row.id)).size,55);
  for(const [i,batch] of batches.entries())for(const row of batch.candidates){
    assert.equal(row.claims.length,5);
    assert.equal(row.quizDraft.length,5);
    assert.ok(queue.productionCandidates.some(q=>q.id===row.id&&q.contentDraft==='docs/collections/stave-church-content-batch-0'+(i+1)+'.json'));
    for(const question of row.quizDraft){
      const claim=row.claims.find(x=>x.id===question.claimId);
      assert.ok(claim&&row.sources.some(source=>source.id===claim.sourceId));
      assert.equal(new Set(question.options).size,3);
      assert.ok(Number.isInteger(question.correctIndex)&&question.correctIndex>=0&&question.correctIndex<3);
    }
  }
  const haltdalen=candidates.find(row=>row.id==='haltdalen_stavkirke');
  assert.equal(haltdalen.municipality,'Trondheim');
  assert.match(haltdalen.claims.find(claim=>claim.id==='reuse').text,/Ålen/);
  assert.equal(haltdalen.yearApprox,null);
  assert.equal(candidates.find(row=>row.id==='hore_stavkirke').yearApprox,null);
});

test('all pending stave churches have distinct building coordinate candidates with documented provenance',()=>{
  const queue=JSON.parse(read('docs/collections/stave-church-production-queue.json'));
  const geo=JSON.parse(read('docs/collections/stave-church-coordinate-candidates.json'));
  assert.equal(geo.scope,'research_only_not_live_place_data');
  assert.equal(geo.candidates.length,11);
  assert.equal(new Set(geo.candidates.map(row=>row.sourceObjectId)).size,11);
  assert.deepEqual(geo.candidates.map(row=>row.id).sort(),queue.productionCandidates.map(row=>row.id).sort());
  for(const row of geo.candidates){
    assert.equal(row.status,'source_compared_candidate_not_live');
    assert.ok(row.lat>=58&&row.lat<=65&&row.lon>=4&&row.lon<=12);
    assert.match(row.sourceObjectId,/^osm-way:[0-9]+$/);
    assert.ok(row.secondary.deltaMeters<=25);
    assert.ok(queue.productionCandidates.some(q=>q.id===row.id&&q.coordinateDraft==='docs/collections/stave-church-coordinate-candidates.json'));
  }
  const grip=geo.candidates.find(row=>row.id==='grip_stavkirke');
  assert.ok(grip.exceptions.some(row=>row.type==='rejected_conflicting_wikidata_coordinate'&&row.deltaMeters>3000));
  const kvernes=geo.candidates.find(row=>row.id==='kvernes_stavkirke');
  assert.equal(kvernes.sourceObjectId,'osm-way:557722496');
  assert.ok(kvernes.exceptions.some(row=>row.sourceObjectId==='osm-way:557722521'));
  assert.equal(geo.candidates.find(row=>row.id==='haltdalen_stavkirke').municipality,'Trondheim');
});

test('all pending churches have distinct Commons image sources and attribution records without activation',()=>{
  const queue=JSON.parse(read('docs/collections/stave-church-production-queue.json'));
  const images=JSON.parse(read('docs/collections/stave-church-image-candidates.json'));
  assert.equal(images.scope,'research_only_not_live_place_data');
  assert.equal(images.candidates.length,11);
  assert.equal(new Set(images.candidates.map(row=>row.commonsFile)).size,11);
  assert.deepEqual(images.candidates.map(row=>row.id).sort(),queue.productionCandidates.map(row=>row.id).sort());
  for(const row of images.candidates){
    assert.match(row.sourcePage,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.match(row.licenseUrl,/^https:\/\/creativecommons\.org\/licenses\/by-sa\//);
    assert.ok(row.author&&row.credit.includes(row.author));
    assert.equal(row.status,'metadata_only_not_imported');
    assert.ok(row.remaining.includes('inspect_actual_image_and_subject'));
    assert.ok(queue.productionCandidates.some(q=>q.id===row.id&&q.imageDraft==='docs/collections/stave-church-image-candidates.json'));
  }
});

test('image dimensions and uncropped derivative policy are present for every source',()=>{
  const images=JSON.parse(read('docs/collections/stave-church-image-candidates.json'));
  for(const row of images.candidates){
    const {width,height}=row.originalDimensions;
    assert.ok(width>0&&height>0);
    assert.equal(row.orientation,width>height?'landscape':width<height?'portrait':'square');
    assert.equal(row.derivativePolicy.maxLongEdge,1600);
    assert.equal(row.derivativePolicy.crop,false);
    assert.equal(row.derivativePolicy.upscale,false);
  }
});

test('actual image review preserves approved sources and documents all replacements',()=>{
  const review=JSON.parse(read('docs/collections/stave-church-image-review-01.json'));
  const images=JSON.parse(read('docs/collections/stave-church-image-candidates.json'));
  assert.equal(review.items.length,11);
  assert.equal(review.items.filter(row=>row.decision==='accept_candidate').length,6);
  assert.equal(review.items.filter(row=>row.decision==='replace').length,4);
  assert.equal(review.items.filter(row=>row.decision==='download_failed').length,1);
  for(const row of review.items){
    const next=images.candidates.find(candidate=>candidate.id===row.id);
    assert.ok(next);
    if(row.decision==='accept_candidate') assert.equal(next.commonsFile,row.commonsFile);
    else {
      assert.notEqual(next.commonsFile,row.commonsFile);
      assert.equal(next.previousSource.commonsFile,row.commonsFile);
    }
    if(row.cardSha256) assert.match(row.cardSha256,/^[a-f0-9]{64}$/);
  }
});

test('second photo review preserves ten accepted motifs and a third Kaupanger candidate',()=>{
  const review=JSON.parse(read('docs/collections/stave-church-image-review-02.json'));
  const images=JSON.parse(read('docs/collections/stave-church-image-candidates.json'));
  assert.equal(review.items.length,11);
  assert.equal(review.downloaded,11);
  assert.equal(review.verifiedOriginalAndCardHashes,22);
  assert.equal(review.items.filter(row=>row.decision==='accept_candidate').length,10);
  assert.equal(review.items.filter(row=>row.decision==='replace').length,1);
  for(const row of review.items){
    const candidate=images.candidates.find(c=>c.id===row.id);
    assert.ok(candidate);
    assert.match(row.cardSha256,/^[a-f0-9]{64}$/);
    if(row.decision==='accept_candidate')assert.equal(candidate.commonsFile,row.commonsFile);
    else{
      assert.equal(row.id,'kaupanger_stavkirke');
      assert.ok(candidate.rejectedSources.some(old=>old.commonsFile===row.commonsFile));
      assert.notEqual(candidate.commonsFile,row.commonsFile);
      assert.ok(candidate.reviewRound>=3);
    }
  }
});

test('third image review locks accepted originals and cards and retains rejected Kaupanger sources',()=>{
  const review=JSON.parse(read('docs/collections/stave-church-image-review-03.json'));
  const prior=JSON.parse(read('docs/collections/stave-church-image-review-02.json'));
  const images=JSON.parse(read('docs/collections/stave-church-image-candidates.json'));
  assert.equal(review.items.length,11);
  assert.equal(review.verifiedOriginalAndCardHashes,22);
  const accepted=review.items.filter(row=>row.decision==='accept_candidate');
  assert.equal(accepted.length,10);
  for(const row of accepted){
    const old=prior.items.find(item=>item.id===row.id);
    const current=images.candidates.find(item=>item.id===row.id);
    assert.equal(old.cardSha256,row.cardSha256);
    assert.equal(current.commonsFile,row.commonsFile);
    assert.equal(current.licenseUrl,row.licenseUrl);
    assert.match(row.originalSha256,/^[a-f0-9]{64}$/);
    assert.match(row.cardSha256,/^[a-f0-9]{64}$/);
  }
  const k=images.candidates.find(item=>item.id==='kaupanger_stavkirke');
  assert.equal(k.reviewRound,4);
  assert.equal(k.rejectedSources.length,2);
  assert.equal(k.author,'W. Bulach');
  assert.equal(k.originalDimensions.width,2400);
});

test('Explore header drawer loads the shared collection library and profile deep link',()=>{
  const index=read('index.html');
  assert.match(index,/id="nearbyListContainer"/);
  assert.match(index,/data-open-explore-collections/);
  assert.match(index,/js\/ui\/personal-collection-v1\.js/);
  assert.match(index,/css\/themed-collections\.css/);
  assert.match(read('profile.html'),/css\/themed-collections\.css/);
  assert.match(read('js/ui/personal-collection-v1.js'),/index\.html\?exploreCollections=1/);
});
test('final photo review keeps every accepted candidate and hash lock',()=>{
  const review=JSON.parse(read('docs/collections/stave-church-image-review-04.json'));
  assert.equal(review.items.length,11);
  assert.equal(review.items.filter(row=>row.decision==='accept_candidate').length,11);
  const prior=JSON.parse(read('docs/collections/stave-church-image-review-03.json'));
  for(const row of review.items){
    assert.match(row.originalSha256,/^[a-f0-9]{64}$/);
    assert.match(row.cardSha256,/^[a-f0-9]{64}$/);
    const old=prior.items.find(item=>item.id===row.id);
    if(old.decision==='accept_candidate')assert.equal(row.cardSha256,old.cardSha256);
  }
});

test('four new curated collections reuse real places and exclude similarly named non-members',()=>{
  const expected={parker:24,broer:7,biblioteker:4,teatre:48};
  for(const [id,count] of Object.entries(expected)){
    assert.equal(rows(id).length,count);
    assert.equal(new Set(rows(id).map(row=>row.place.id)).size,count);
  }
  assert.ok(!rows('broer').some(row=>row.place.id==='stamford_bridge_london'));
  assert.ok(!rows('parker').some(row=>row.place.id==='raufoss_industripark_ammunisjon'));
  assert.ok(!rows('biblioteker').some(row=>row.place.id==='framtidsbiblioteket_nordmarka'));
  assert.ok(!rows('teatre').some(row=>row.place.id==='nationaltheatret_stasjon'));
  assert.ok(!rows('teatre').some(row=>row.place.id==='det_andre_teatret_intimscenen'));
  assert.equal(rows('parker',['slottsparken']).filter(row=>row.visited).length,1);
});
test('thematic directory groups partition every collector exactly once',()=>{
  const expected={historie:48,kultur:25,by_natur:21,idrett:6};
  for(const [group,count] of Object.entries(expected))assert.equal(defs.filter(def=>def.group===group).length,count);
  assert.ok(defs.every(def=>Object.hasOwn(expected,def.group)));
});

test('six additional heritage collections use explicit canonical IDs and exclude misleading names',()=>{
  const expected={middelalderkirker:39,klostre:9,herregarder:14,industri:37,slagsteder:8,lesekiosker:21};
  for(const [id,count] of Object.entries(expected)){
    assert.equal(rows(id).length,count);
    assert.equal(new Set(rows(id).map(row=>row.place.id)).size,count);
  }
  assert.ok(!rows('middelalderkirker').some(r=>['asker_kirke_kirkested','tune_kirke_kirkested','heddal_stavkirke','frogner_kirke'].includes(r.place.id)));
  assert.ok(!rows('klostre').some(r=>['klosterenga_skulpturpark','klosteroya_union_skien'].includes(r.place.id)));
  assert.ok(!rows('herregarder').some(r=>r.place.id==='talgje_kyrkje'));
  assert.ok(!rows('industri').some(r=>r.place.id==='fabrikken_kulturscene'));
  assert.ok(!rows('slagsteder').some(r=>r.place.id==='menstad_bru_menstadslaget'));
  assert.equal(rows('lesekiosker').length,places.filter(p=>p.id.startsWith('lesekiosk_')&&/^lesekiosk/i.test(p.name)).length);
});
test('shared canonical visit contributes to multiple thematic collections without a new progress store',()=>{
  assert.equal(rows('industri',['kistefos_tresliperi_jevnaker']).filter(r=>r.visited).length,1);
  assert.equal(rows('museer',['kistefos_tresliperi_jevnaker']).filter(r=>r.visited).length,1);
  assert.equal(rows('lesekiosker',['lesekiosk_22_vigelandsparken']).filter(r=>r.visited).length,1);
  assert.equal(rows('parker',['lesekiosk_22_vigelandsparken']).filter(r=>r.visited).length,0);
});

test('eight V4 collections use canonical unique IDs and exclude name-only matches',()=>{
  const expected={verdensarv:5,arkeologi:30,vikingtid:15,bergkunst:5,minnesmerker:22,kunstgallerier:15,universiteter:8,historiske_hotell:6};
  for(const [id,count] of Object.entries(expected)){
    assert.equal(rows(id).length,count);
    assert.equal(new Set(rows(id).map(row=>row.place.id)).size,count);
  }
  assert.ok(!rows('verdensarv').some(r=>['lisbon_museu_do_fado','lisbon_belem_bydel','tynset_stasjon_rorosbanen'].includes(r.place.id)));
  assert.ok(!rows('vikingtid').some(r=>r.place.id==='askim_gummivarefabrikk'));
  assert.ok(!rows('kunstgallerier').some(r=>r.place.id==='the_mini_bottle_gallery'));
  assert.ok(!rows('universiteter').some(r=>r.place.id==='norli_universitetsgata'));
  assert.ok(!rows('historiske_hotell').some(r=>r.place.id==='skanevik_fjordhotel_pippifestivalen'));
});
test('rock art and archaeology share visits, as do Viking and world heritage sites',()=>{
  for(const id of ['bergkunst','arkeologi'])assert.equal(rows(id,['helgaberget_etne']).filter(r=>r.visited).length,1);
  for(const id of ['verdensarv','vikingtid'])assert.equal(rows(id,['jelling_kongsgard']).filter(r=>r.visited).length,1);
  assert.equal(rows('minnesmerker',['ruth_maier_minne']).filter(r=>r.visited).length,1);
});


test('eight V5 collections use canonical membership without name-only matches',()=>{
  const expected={"havner":10,"gravlunder":4,"parlamenter":2,"kinoer":10,"torg":14,"radhus":3,"observatorier":2,"bryggerier":4};
  for(const [id,count] of Object.entries(expected)){
    assert.equal(rows(id).length,count);
    assert.equal(new Set(rows(id).map(r=>r.place.id)).size,count);
  }
  for(const [id,excluded] of [['kinoer','lisbon_doclisboa'],['radhus','radhusplassen'],['gravlunder','peststotten_krist_kirkegard'],['torg','lesekiosk_56_vestgrensa_2']]){
    assert.ok(!rows(id).some(r=>r.place.id===excluded));
  }
  for(const id of ['havner','torg'])assert.equal(rows(id,['etnesjoen_torg_og_kai']).filter(r=>r.visited).length,1);
  for(const id of ['parlamenter','radhus','observatorier'])assert.equal(rows(id,['unregistered']).filter(r=>r.visited).length,0);
});


test('eight V6 collections use unique canonical memberships and exclude unrelated place records',()=>{
  const expected={"kraftverk":14,"kanaler_sluser":8,"gruver":6,"badesteder":5,"fosser":5,"kunstnerhjem":5,"medisinhistorie":6,"konsertscener":7};
  for(const [id,count] of Object.entries(expected)){
    assert.equal(rows(id).length,count);
    assert.equal(new Set(rows(id).map(r=>r.place.id)).size,count);
  }
  for(const [id,excluded] of [['medisinhistorie','rikshospitalet'],['medisinhistorie','radiumhospitalet'],['fosser','ovre_verket_ulefoss'],['konsertscener','elvestrekning_bla_brenneriveien'],['badesteder','sandefjord_kurbad'],['kanaler_sluser','frysjadammen']]){
    assert.ok(!rows(id).some(r=>r.place.id===excluded));
  }
  for(const id of Object.keys(expected))assert.equal(rows(id,['unregistered']).filter(r=>r.visited).length,0);
  assert.equal(rows('kraftverk',['nore_i_kraftverk','nore_i_kraftverk']).filter(r=>r.visited).length,1);
});


test('eight V7 collections use canonical memberships and preserve shared visit progress',()=>{
  const expected={"skolehistorie":7,"moller":4,"rettshistorie":3,"post_tele":2,"kafehistorie":4,"bokhandel":2,"pressehistorie":6,"prestegarder":7};
  const ids=[];
  for(const [id,count] of Object.entries(expected)){
    const members=rows(id).map(r=>r.place.id);
    assert.equal(members.length,count);
    assert.equal(new Set(members).size,count);
    ids.push(...members);
    assert.equal(rows(id,['unregistered']).filter(r=>r.visited).length,0);
    assert.equal(rows(id,[members[0],members[0]]).filter(r=>r.visited).length,1);
  }
  assert.equal(new Set(ids).size,35);
  for(const [id,excluded] of [['moller','mollergata_19'],['rettshistorie','etne_tinghus'],['skolehistorie','ekt_rideskole_husdyrpark'],['bokhandel','lesekiosk_9_akershusstranda_3'],['kafehistorie','nordic_black_theatre_cafeteatret']])assert.ok(!rows(id).some(r=>r.place.id===excluded));
});


test('ten V8 collections use canonical memberships and exclude related but distinct places',()=>{
  const expected={"bla_skilt":26,"oyer":11,"innsjoer":10,"elver":7,"glassverk":6,"jernverk":6,"kirkeruiner":5,"luftfart":3,"forhistoriske_gravminner":10,"kirker_1800":28};
  const all=[];
  for(const [id,count] of Object.entries(expected)){
    const members=rows(id).map(r=>r.place.id);
    assert.equal(members.length,count);
    assert.equal(new Set(members).size,count);
    all.push(...members);
    assert.equal(rows(id,['unregistered']).filter(r=>r.visited).length,0);
    assert.equal(rows(id,[members[0],members[0]]).filter(r=>r.visited).length,1);
  }
  assert.equal(new Set(all).size,112);
  for(const [id,excluded] of [['luftfart','mir_grunerlokka_lufthavn'],['oyer','tjuvholmen'],['innsjoer','ostensjovannet_fugletarn'],['elver','ljanselva_skullerud'],['kirkeruiner','kampen_kirke'],['bla_skilt','bla_skilt_krisesenteret_camilla_waldemar_thranes_gate_70']])assert.ok(!rows(id).some(r=>r.place.id===excluded));
  assert.ok(rows('kirker_1800').every(r=>r.place.year>=1800&&r.place.year<1900));
});


test('twelve V9 collections have canonical memberships and preserve shared visit progress',()=>{
  const expected={"motorsport":11,"skate_bmx":9,"ski_ake":5,"ishockey":4,"friidrett":5,"vitenskapsmuseer":7,"forskningshistorie":6,"elektronikkhistorie":5,"filmhistorie":3,"fado":5,"uavhengige_kulturhus":12,"tekstilindustri":6};
  for(const [id,count] of Object.entries(expected)){
    const members=rows(id).map(r=>r.place.id);
    assert.equal(members.length,count);
    assert.equal(new Set(members).size,count);
    assert.equal(rows(id,['unregistered']).filter(r=>r.visited).length,0);
    assert.equal(rows(id,[members[0],members[0]]).filter(r=>r.visited).length,1);
  }
  for(const [id,excluded] of [['filmhistorie','colosseum_kino'],['forskningshistorie','rikshospitalet'],['motorsport','momarken_markedsplass'],['ski_ake','holmenkollen_kapell'],['uavhengige_kulturhus','kafe_x_tromso']])assert.ok(!rows(id).some(r=>r.place.id===excluded));
});


test('twelve V10 collections have canonical memberships and shared visit progression',()=>{
  const expected={"grunnlovshistorie":10,"historiske_tingsteder":4,"bankhistorie":5,"arbeiderhistorie":7,"verft":8,"geologi":8,"utsiktspunkter":11,"verneomrader":5,"botaniske_hager":3,"rockklubber":6,"kringkasting":4,"funksjonalisme":3};
  for(const [id,count] of Object.entries(expected)){
    const members=rows(id).map(r=>r.place.id);
    assert.equal(members.length,count);
    assert.equal(new Set(members).size,count);
    assert.equal(rows(id,['unregistered']).filter(r=>r.visited).length,0);
    assert.equal(rows(id,[members[0],members[0]]).filter(r=>r.visited).length,1);
  }
  for(const [id,excluded] of [['bankhistorie','bankplassen'],['grunnlovshistorie','raelingen_bygdetun'],['geologi','grotta'],['kringkasting','aftenposten_akersgata'],['verft','schous_bryggeri']])assert.ok(!rows(id).some(r=>r.place.id===excluded));
  for(const id of ['verft','havner'])assert.equal(rows(id).filter(r=>r.visited).length,0);
});


test('fifteen V11 collections have canonical memberships and preserve shared visit progress',()=>{
  const expected={"kirker_1600_1700":24,"kirker_1900":8,"bygdetun":12,"sjofart_kystkultur":8,"markeder":5,"villaarkitektur":5,"palasser":5,"arkiver":3,"treforedling":8,"matindustri":5,"brannhistorie":4,"fjorder":3,"ibsenhistorie":4,"kongsgarder":3,"handelsgater":5};
  for(const [id,count] of Object.entries(expected)){
    const members=rows(id).map(r=>r.place.id);
    assert.equal(members.length,count);
    assert.equal(new Set(members).size,count);
    assert.equal(rows(id,['unregistered']).filter(r=>r.visited).length,0);
    assert.equal(rows(id,[members[0],members[0]]).filter(r=>r.visited).length,1);
  }
  for(const [id,excluded] of [['villaarkitektur','the_villa'],['treforedling','kistefos_tresliperi_jevnaker'],['arkiver','stiftelsen_arkivet_kristiansand'],['kongsgarder','vest_agder_museet_kongsgard'],['fjorder','sandefjord_kurbad'],['kirker_1900','kampen_kirke']])assert.ok(!rows(id).some(r=>r.place.id===excluded));
  assert.ok(rows('kirker_1600_1700').every(r=>r.place.year>=1600&&r.place.year<1800));
  assert.ok(rows('kirker_1900').every(r=>r.place.year>=1900&&r.place.year<2000));
  for(const id of ['markeder','brannhistorie'])assert.equal(rows(id,['kirkeristen_basarene_brannvakten']).filter(r=>r.visited).length,1);
});
