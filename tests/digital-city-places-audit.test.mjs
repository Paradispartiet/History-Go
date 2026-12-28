import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDigitalCityPlaces } from '../scripts/lib/digital-city-places.mjs';

const venue = { id: 'city_archive', cityId: 'city', physicalVisitDisabled: true, coordStatus: 'invalid' };
const city = 'data/cities/city/manifest.json';
const archive = 'data/places/city/archive.json';
const other = 'data/places/city/other.json';

function readFixture({ rows = [venue], digitalPlaceIds = [venue.id] } = {}) {
  const records = new Map([
    ['data/cities/manifest.json', { cities: [{ cityId: 'city', manifest: 'city/manifest.json' }] }],
    [city, { runtimeIntegration: { digitalPlaceIds }, places: { files: [archive, other] } }],
    [archive, { places: rows }],
    [other, { id: 'city_private_candidate', cityId: 'city' }],
  ]);
  return loadDigitalCityPlaces({ exists: (file) => records.has(file), readJson: (file) => records.get(file) });
}

test('audit and build share the canonical owner and omit unselected places', () => {
  assert.deepEqual(readFixture().places, [{ ...venue, sourceFile: 'places/city/archive.json' }]);
});

test('invalid owner, active physical access, missing id and duplicate id fail closed', () => {
  for (const invalid of [
    { ...venue, cityId: 'wrong' },
    { ...venue, physicalVisitDisabled: false },
    { ...venue, coordStatus: 'verified' },
  ]) assert.throws(() => readFixture({ rows: [invalid] }), /check identity and disabled physical access/);
  assert.throws(() => readFixture({ rows: [] }), /place list incomplete/);
  assert.throws(() => readFixture({ rows: [venue, venue] }), /check identity and disabled physical access/);
});

// Real Criciúma source records. Only the in-memory digital opt-in changes;
// this test must never activate an actual place or rewrite its coordinates.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requiredReportsForChanges as historyReports } from '../scripts/audit-historie-place-production.mjs';
import { requiredReportsForChanges as businessReports } from '../scripts/audit-naeringsliv-place-production.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const cityFile = 'data/cities/criciuma/manifest.json';
const registryFile = 'data/cities/manifest.json';
const readActual = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const cityManifest = readActual(cityFile);
const evidenceDirectory = 'data/coordinate-evidence/brasil/santa-catarina/criciuma';
const approvedIds = [
  'criciuma_parque_astronomico',
  'criciuma_satc',
  'criciuma_unesc',
  'criciuma_avenida_centenario',
  'criciuma_pavilhao_jose_ijair_conti',
  'criciuma_ct_antenor_angeloni',
  'criciuma_ginasio_walmir_orsi',
  'criciuma_rio_criciuma',
  'criciuma_parque_ecologico_jose_milanese',
  'criciuma_teatro_elias_angeloni',
  'criciuma_castelo_britanico',
  'criciuma_capela_sao_sebastiao',
  'criciuma_paco_municipal',
  'criciuma_centro_cultural_jorge_zanatta',
  'criciuma_parque_da_prefeitura',
  'criciuma_parque_das_nacoes',
  'criciuma_praca_da_chamine',
  'criciuma_praca_nereu_ramos',
  'criciuma_praca_do_congresso',
  'criciuma_parque_dos_imigrantes',
  'criciuma_monumento_as_etnias',
  'criciuma_casarao_atafona',
];
const ownerFile = id => cityManifest.places.files.find(p => p.endsWith('/' + id + '.json'));
const evidenceFile = id => evidenceDirectory + '/' + id + '.json';
function readCriciuma(ids, edits = new Map()) {
  const manifest = { ...cityManifest, runtimeIntegration: { ...cityManifest.runtimeIntegration, digitalPlaceIds: ids } };
  const records = new Map([[registryFile, { cities: [{ cityId: 'criciuma', manifest: 'criciuma/manifest.json' }] }], [cityFile, manifest], ...edits]);
  return loadDigitalCityPlaces({
    exists: file => records.has(file) ? records.get(file) !== null : fs.existsSync(path.join(root, file)),
    readJson: file => records.has(file) ? records.get(file) : readActual(file)
  });
}

test('all twenty-two source-verified hard-locked Criciúma anchors admit digital content only after explicit opt-in', () => {
  assert.equal(readCriciuma([]).places.length, 0);
  const actual = readCriciuma(approvedIds).places;
  assert.deepEqual(actual.map(x => x.id).sort(), [...approvedIds].sort());
  for (const p of actual) {
    assert.deepEqual(p, {...readActual(ownerFile(p.id)), sourceFile: ownerFile(p.id).slice(5)});
    assert.equal(p.physicalVisitDisabled, true);
  }
});
test('Teatro has the reviewed building-centre anchor only with exact evidence and physical lock', () => {
  const id = 'criciuma_teatro_elias_angeloni';
  const owner = readActual(ownerFile(id));
  assert.equal(owner.coordStatus, 'verified');
  assert.equal(owner.coordRole, 'building_center');
  assert.equal(owner.locatorType, 'building');
  assert.equal(owner.sourceObjectId, 'osm:way:229231448');
  assert.equal(owner.physicalVisitDisabled, true);
  assert.equal(owner.lat, -28.69150255);
  assert.equal(owner.lon, -49.3849541);
  const evidence = readActual(evidenceFile(id));
  assert.equal(evidence.geometryEvidence.way,229231448);
  assert.deepEqual(evidence.geometryEvidence.centroidLatLon,[owner.lat,owner.lon]);
  assert.equal(evidence.geometryEvidence.bothNamedPointsInside,true);
  assert.equal(readCriciuma([id]).places[0].id,id);
  assert.equal(readCriciuma([]).places.length,0);
  // The shared loader legitimately accepts identity evidence for mapped nodes in existing records;
  // assert the exact owner source above and reject an unrelated object or mismatched geometry.
  for (const bad of [{...owner, coordRole:'unlock_point'}, {...owner, physicalVisitDisabled:false}, {...owner, lat:owner.lat+0.001}, {...owner, sourceObjectId:'osm:way:99999'}]) {
    assert.throws(()=>readCriciuma([id],new Map([[ownerFile(id),bad]])), /Cannot expose digital city place/);
  }
  for (const bad of [null, {...evidence, sourceEvidence:[]}, {...evidence, currentCoordinate:{...evidence.currentCoordinate,lon:0}}]) {
    assert.throws(()=>readCriciuma([id],new Map([[evidenceFile(id),bad]])), /Cannot expose digital city place/);
  }
});

test('the two Overture-backed existing digital building anchors match their own named source and remain hard locked', () => {
  const expected = [
    ['criciuma_castelo_britanico','osm:node:9008715120', '1ce22c84-7d51-4e0d-9967-fe2dc3be8a2d', -28.63630517,-49.37177522,90],
    ['criciuma_capela_sao_sebastiao','osm:node:8562276288', '98f7e8d1-0968-41ee-9974-9edcb08b5d13', -28.78663121,-49.38977533,45]
  ];
  for(const [id,osm,footprint,lat,lon,r] of expected){
    const owner=readActual(ownerFile(id));
    assert.equal(owner.coordStatus,'verified');
    assert.equal(owner.coordRole,'building_center');
    assert.equal(owner.locatorType,'building');
    assert.equal(owner.geocodeAccuracy,'building');
    assert.equal(owner.sourceProvider,'manual_research');
    assert.equal(owner.sourceObjectId,osm+';overture:'+footprint);
    assert.deepEqual([owner.lat,owner.lon,owner.r],[lat,lon,r]);
    assert.equal(owner.physicalVisitDisabled,true);
    const evidence=readActual(evidenceFile(id));
    assert.equal(evidence.geometryEvidence.overtureId,footprint);
    assert.equal(evidence.geometryEvidence.centroidInside,true);
    assert.equal(evidence.geometryEvidence.namedOsmInside,true);
    assert.deepEqual(evidence.geometryEvidence.centroidLatLon,[lat,lon]);
    assert.equal(readCriciuma([id]).places[0].id,id);
    assert.equal(readCriciuma([]).places.length,0);
    for(const bad of [{...owner,physicalVisitDisabled:false},{...owner,coordRole:'unlock_point'},{...owner,lat:lat+0.0001},{...owner,sourceObjectId:'osm:node:99999'}]){
      assert.throws(()=>readCriciuma([id],new Map([[ownerFile(id),bad]])),/Cannot expose digital city place/);
    }
  }
});

test('verified branch fails closed for missing evidence, invalid source, unlocked, mismatched, wrong-city and identity split', () => {
  const id = 'criciuma_ct_antenor_angeloni';
  const owner = readActual(ownerFile(id));
  const e = readActual(evidenceFile(id));
  const negativeOwners = [
    {...owner, physicalVisitDisabled: false},
    {...owner, physicalVisitDisabled: undefined},
    {...owner, cityId: 'different'},
    {...owner, coordStatus: 'needs_source'},
    {...owner, coordStatus: 'verified_historical_source'},
    {...owner, lat: owner.lat+0.0001},
    {...owner, r: owner.r+1},
    {...owner, coordSource: 'wrong source'},
    {...owner, coordNote: 'wrong note'},
    {...owner, sourceObjectId: 'osm:way:99999'},
    {...owner, sourceProvider: 'legacy_unknown'},
    {...owner, coordVerifiedAt: ''},
    {...owner, coordRole: 'unlock_point'},
    {...owner, geocodeAccuracy: 'approximate'},
  ];
  for (const bad of negativeOwners) assert.throws(() => readCriciuma([id],new Map([[ownerFile(id),bad]])), /Cannot expose digital city place/);
  for (const bad of [
    null, {...e, placeId: 'wrong'}, {...e, placeFile: 'wrong.json'},
    {...e, evidenceStatus: 'ready_for_coordinate_pr'}, {...e, coordinateDecision: 'needs_identity_split'},
    {...e, physicalVisitDisabled: false}, {...e, coordRole: 'unlock_point'},
    {...e, sourceEvidence: []},
    {...e, sourceEvidence: e.sourceEvidence.slice(0,1)},
    {...e, sourceEvidence: e.sourceEvidence.map(x => ({...x, url:'https://example.com/unrelated'}))},
    {...e, sourceEvidence: e.sourceEvidence.map(x => x.url.includes('openstreetmap.org') ? x : ({...x, url:'https://example.com/unrelated'}))},
    {...e, currentCoordinate: {...e.currentCoordinate, coordType: 'wrong'}}
  ]) assert.throws(() => readCriciuma([id],new Map([[evidenceFile(id),bad]])), /Cannot expose digital city place/);
  // The two approved Nature evidence-backed anchors must pass only in their exact owner/evidence pairing.
  for (const id of ['criciuma_rio_criciuma','criciuma_parque_ecologico_jose_milanese']) {
    const owner = readActual(ownerFile(id)), evidence = readActual(evidenceFile(id));
    assert.equal(readCriciuma([id]).places[0].id, id);
    for (const bad of [
      {...owner, physicalVisitDisabled:false},
      {...owner, coordStatus:'needs_source'},
      {...owner, sourceObjectId:undefined},
      {...owner, lat:owner.lat+0.0001},
      {...owner, coordRole:'unlock_point'},
    ]) assert.throws(() => readCriciuma([id],new Map([[ownerFile(id),bad]])), /Cannot expose digital city place/);
    for (const bad of [null, {...evidence, sourceEvidence:[]}, {...evidence, currentCoordinate:{...evidence.currentCoordinate, lon:0}}])
      assert.throws(() => readCriciuma([id],new Map([[evidenceFile(id),bad]])), /Cannot expose digital city place/);
  }
  // Five remaining Nature candidates must never be admitted just by inclusion or a fabricated lock.
  for (const id of ['criciuma_apa_bosque_do_repouso','criciuma_apa_morro_albino_estevao','criciuma_morro_cechinel','criciuma_morro_casagrande_morro_do_ceu','criciuma_museu_zoologia']) {
    assert.throws(() => readCriciuma([id]), /Cannot expose digital city place/);
    const owner=readActual(ownerFile(id));
    assert.throws(() => readCriciuma([id], new Map([[ownerFile(id), {...owner, physicalVisitDisabled:true}]])), /Cannot expose digital city place/);
  }
  assert.throws(() => readCriciuma([id,id]), /[Dd]uplicate|Cannot expose digital city place/);
  assert.throws(() => readCriciuma(['criciuma_missing']), /incomplete/);
});
test('Historie and Næringsliv report gates include evidence-backed hard-locked digital owners, not unselected or unsupported owners', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hg-digital-evidence-'));
  try {
    const put = (file, value) => {
      const dest = path.join(tmp,file);
      fs.mkdirSync(path.dirname(dest), {recursive:true});
      fs.writeFileSync(dest, JSON.stringify(value));
    };
    const id = 'criciuma_ct_antenor_angeloni', file=ownerFile(id), evidence=readActual(evidenceFile(id));
    put('data/places/manifest.json',{files:[]});
    put(registryFile,{cities:[{cityId:'criciuma',manifest:'criciuma/manifest.json'}]});
    put(cityFile,{cityId:'criciuma', coordinateEvidence:{directory:evidenceDirectory},places:{files:[file]},runtimeIntegration:{digitalPlaceIds:[id]}});
    put(evidenceFile(id),evidence);
    for (const [category,report] of [['historie',historyReports],['naeringsliv',businessReports]]) {
      put(file,{...readActual(file),category});
      assert.deepEqual([...report(tmp,[file],'HEAD').keys()],[id]);
      put(evidenceFile(id),{...evidence,currentCoordinate:{...evidence.currentCoordinate,lat:0}});
      assert.deepEqual([...report(tmp,[file],'HEAD').keys()],[]);
      put(evidenceFile(id),evidence);
    }
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
});

import vm from 'node:vm';
test('admitted verified coordinates do not become GPS targets even at the exact position in test mode', () => {
  const source = fs.readFileSync(path.join(root,'js/ui/popup-utils.js'),'utf8');
  const first = source.indexOf('function getPlaceUnlockAnchors('), last = source.indexOf('function fmtDist(',first);
  assert.ok(first >= 0 && last > first);
  for (const place of readCriciuma(approvedIds).places) {
    const window = {TEST_MODE: true, getPos:() => ({lat:place.lat, lon:place.lon}), distMeters:()=>0};
    const ctx = vm.createContext({window});
    vm.runInContext(source.slice(first,last),ctx);
    assert.equal(window.getPlaceUnlockAnchors(place).length,0);
    assert.equal(window.getPlaceDistanceTargets(place).length,0);
    assert.equal(vm.runInContext('canUnlockPlaceNow',ctx)(place).ok,false);
  }
});

test('actual compiled physical visit service rejects supplied owners and id-only records for all twenty-two admitted places', () => {
  const places = readCriciuma(approvedIds).places;
  const visited = {};
  let writes = 0;
  const window = {
    visited, TEST_MODE: true, PLACES: places, DataHub: {},
    HG_I18N: {t: (_key, fallback) => fallback},
    saveVisitedFromQuiz(id) { writes++; visited[String(id)] = true; },
    openPlaceCard: async () => undefined,
    addEventListener() {}, dispatchEvent() {}, showToast() {}
  };
  const context = vm.createContext({
    window, document: {getElementById(){return null;}},
    CustomEvent: class {}, console,
    setInterval: () => 1, clearInterval() {}, setTimeout: () => 1,
    requestAnimationFrame: fn => fn()
  });
  vm.runInContext(fs.readFileSync(path.join(root,'dist/web/place-card-quizcards-patch.js'),'utf8'),context);
  for (const place of places) {
    for (const arg of [place, place.id]) {
      const result = window.HGPhysicalVisits.record(arg);
      assert.equal(result.ok,false);
      assert.equal(result.reason,'physical_visit_disabled');
    }
  }
  assert.equal(writes,0);
  assert.deepEqual(visited,{});
});


test('Paço Municipal has its exact area-weighted geometric building center in the courtyard, not a roof or entrance',()=>{
 const id='criciuma_paco_municipal',owner=readActual(ownerFile(id)),e=readActual(evidenceFile(id));
 assert.equal(owner.coordStatus,'verified'); assert.equal(owner.coordRole,'building_center');
 assert.equal(owner.sourceObjectId,'osm:relation:6563711');assert.equal(owner.sourceProvider,'osm');
 assert.deepEqual([owner.lat,owner.lon,owner.r],[-28.68970566,-49.38065623,105]);
 assert.equal(owner.physicalVisitDisabled,true);
 assert.equal(e.geometryEvidence.centroidInSolidBuilding,false);assert.equal(e.geometryEvidence.centroidInCourtyard,true);
 assert.equal(e.geometryEvidence.centroidInOuter,true);assert.deepEqual(e.geometryEvidence.centroidLatLon,[owner.lat,owner.lon]);
 assert.equal(e.geometryEvidence.overtureDerivedFrom,'r6563711@7');
 assert.match(owner.coordNote,/gårdsrom/);assert.equal(readCriciuma([id]).places[0].id,id);
 assert.throws(()=>readCriciuma([id],new Map([[ownerFile(id),{...owner,physicalVisitDisabled:false}]])),/Cannot expose digital city place/);
});

test('Jorge Zanatta uses the independently identified H-shaped main building, not the FCC park center or rear rectangle',()=>{
 const id='criciuma_centro_cultural_jorge_zanatta', owner=readActual(ownerFile(id)),e=readActual(evidenceFile(id));
 assert.equal(owner.coordStatus,'verified');assert.equal(owner.coordRole,'building_center');
 assert.equal(owner.sourceObjectId,'osm:way:1219028623;overture:838f0888-0838-497f-91cb-7d2d2bb23a59');
 assert.equal(owner.sourceProvider,'manual_research');assert.deepEqual([owner.lat,owner.lon],[-28.6759165,-49.36697093]);
 assert.equal(owner.physicalVisitDisabled,true);assert.equal(e.geometryEvidence.centroidInside,true);
 assert.equal(e.geometryEvidence.footprintInsideNamedInstitution,true);
 assert.equal(e.geometryEvidence.osmFeatureType,'institutional park boundary, not building');
 assert.equal(e.geometryEvidence.rejectedRearBuilding,'96a1f2e4-45db-4d21-8d16-faa51d42784a');
 assert.equal(readCriciuma([id]).places[0].id,id);
 assert.throws(()=>readCriciuma([id],new Map([[ownerFile(id),{...owner,physicalVisitDisabled:false}]])),/Cannot expose digital city place/);
});

test('Three independent named Criciúma area polygons remain distinct, digital-only and fail closed on source mismatches',()=>{
 const targets=[
 ['criciuma_parque_da_prefeitura','165736583',-28.69040666,-49.38186757],
 ['criciuma_parque_das_nacoes','453621835',-28.68087612,-49.35091543],
 ['criciuma_praca_da_chamine','240565342',-28.67892745,-49.34850260],
 ];
 for(const [id,way,lat,lon] of targets){
  const p=readActual(ownerFile(id)),e=readActual(evidenceFile(id));
  assert.equal(p.coordStatus,'verified_geometry');assert.equal(p.coordRole,'area_anchor');
  assert.equal(p.geocodeAccuracy,'semantic_anchor');assert.equal(p.sourceObjectId,'osm:way:'+way);
  assert.deepEqual([p.lat,p.lon],[lat,lon]);assert.equal(p.physicalVisitDisabled,true);
  assert.equal(e.geometryEvidence.centroidInside,true);assert.equal(e.geometryEvidence.landSurveyClaim,false);
  assert.equal(readCriciuma([id]).places[0].id,id);
  for(const bad of [{...p,physicalVisitDisabled:false},{...p,lat:lat+0.0001},{...p,coordRole:'unlock_point'},{...p,sourceObjectId:'osm:way:123'}])
    assert.throws(()=>readCriciuma([id],new Map([[ownerFile(id),bad]])),/Cannot expose digital city place/);
 }
 assert.notEqual(readActual(ownerFile(targets[1][0])).lat,readActual(ownerFile(targets[2][0])).lat);
});

test('Three named central square and Rio Maina park polygons use exact digital area centroids, never entry anchors',()=>{
 const targets=[
 ['criciuma_praca_nereu_ramos','165773276',-28.67795681,-49.36930665,130],
 ['criciuma_praca_do_congresso','241033487',-28.67518040,-49.36857949,135],
 ['criciuma_parque_dos_imigrantes','682195063',-28.67078589,-49.41582943,210],
 ];
 for(const [id,way,lat,lon,r] of targets){
  const p=readActual(ownerFile(id)),e=readActual(evidenceFile(id));
  assert.equal(p.coordStatus,'verified_geometry');assert.equal(p.coordRole,'area_anchor');
  assert.equal(p.geocodeAccuracy,'semantic_anchor');assert.equal(p.sourceObjectId,'osm:way:'+way);
  assert.deepEqual([p.lat,p.lon,p.r],[lat,lon,r]);assert.equal(p.physicalVisitDisabled,true);
  assert.equal(e.geometryEvidence.centroidInside,true);assert.equal(e.geometryEvidence.landSurveyClaim,false);
  assert.equal(readCriciuma([id]).places[0].id,id);
  for(const bad of [{...p,physicalVisitDisabled:false},{...p,lat:lat+0.0001},{...p,coordRole:'unlock_point'},{...p,sourceObjectId:'osm:way:123'}])
    assert.throws(()=>readCriciuma([id],new Map([[ownerFile(id),bad]])),/Cannot expose digital city place/);
 }
 assert.equal(new Set(targets.map(t=>t[1])).size,3);
});


function etniasContains(ring,x,y) {
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i], [u,v]=ring[j];
    if((b>y)!==(v>y) && x<(u-a)*(y-b)/(v-b)+a) inside=!inside;
  }
  return inside;
}

test('Monumento às Etnias uses an exact concave polygon interior anchor, not exterior centroid or neighboring park',()=>{
  const id='criciuma_monumento_as_etnias',p=readActual(ownerFile(id));
  assert.equal(p.coordStatus,'verified_geometry');
  assert.deepEqual([p.lat,p.lon,p.r],[-28.69077921,-49.38328399,55]);
  assert.equal(p.physicalVisitDisabled,true);
  assert.equal(p.coordRole,'area_anchor');assert.equal(p.locatorType,'poi');
  assert.equal(p.geocodeAccuracy,'semantic_anchor');assert.equal(p.sourceObjectId,'osm:way:165642089');
  const e=readActual(evidenceFile(id)),g=e.geometryEvidence;
  assert.deepEqual(g.pointOnSurfaceLatLon,[p.lat,p.lon]);
  assert.equal(g.centroidInside,false);assert.equal(g.pointOnSurfaceInside,true);
  assert.equal(g.polygonInsideMappedPark,true);
  assert.equal(etniasContains(g.verticesLonLat,p.lon,p.lat),true);
  assert.equal(etniasContains(g.verticesLonLat,g.centroidLatLon[1],g.centroidLatLon[0]),false);
  assert.equal(g.landSurveyClaim,false);assert.match(p.coordNote,/ikke.*besøksinngang/i);
  assert.equal(readCriciuma([id]).places[0].id,id);
});

test('Etnias digital anchor fails closed on alternative source, changed coordinate or removed physical lock',()=>{
  const id='criciuma_monumento_as_etnias',p=readActual(ownerFile(id)),e=readActual(evidenceFile(id));
  for(const bad of [{...p,lat:p.lat+.0001},{...p,physicalVisitDisabled:false},{...p,coordRole:'unlock_point'},{...p,sourceObjectId:'osm:way:165736583'}])
    assert.throws(()=>readCriciuma([id],new Map([[ownerFile(id),bad]])),/Cannot expose digital city place/);
  for(const bad of [null,{...e,currentCoordinate:{...e.currentCoordinate,lat:0}},{...e,sourceEvidence:e.sourceEvidence.filter(s=>!s.url.includes('criciuma.sc.gov.br')&&!s.url.includes('unesc.net'))}])
    assert.throws(()=>readCriciuma([id],new Map([[evidenceFile(id),bad]])),/Cannot expose digital city place/);
});


test('Casarão da Atafona uses its own digitally verified roof centroid, not the surrounding park or event stage',()=>{
  const id='criciuma_casarao_atafona',p=readActual(ownerFile(id));
  assert.equal(p.coordStatus,'verified');
  assert.deepEqual([p.lat,p.lon,p.r],[-28.67074440,-49.41543351,60]);
  assert.equal(p.physicalVisitDisabled,true);
  assert.equal(p.coordRole,'building_center');assert.equal(p.locatorType,'building');
  assert.equal(p.geocodeAccuracy,'building');assert.equal(p.sourceProvider,'manual_research');
  assert.equal(p.sourceObjectId,'osm:way:974121610;overture:8149eebb-1fa4-44e6-967e-e71634ad81e9');
  const e=readActual(evidenceFile(id)),g=e.geometryEvidence;
  assert.deepEqual(g.centroidLatLon,[p.lat,p.lon]);
  assert.equal(g.centroidInside,true);assert.equal(g.polygonInsideMappedPark,true);
  assert.equal(g.overtureDerivedFrom,'w974121610@1');assert.equal(g.overtureSymmetricDifferenceSqM,0);
  assert.equal(etniasContains(g.verticesLonLat,p.lon,p.lat),true);
  const park=readActual(ownerFile('criciuma_parque_dos_imigrantes'));
  assert.notDeepEqual([p.lat,p.lon],[park.lat,park.lon]);
  assert.notEqual(p.sourceObjectId,park.sourceObjectId);
  assert.equal(g.stageWayId,974121630);assert.equal(g.landSurveyClaim,false);
  const runtime=readActual('data/runtime/place-open/'+id+'.json').place;
  for(const key of ['lat','lon','r','coordStatus','coordRole','coordSource','coordType','coordNote','sourceObjectId','physicalVisitDisabled'])
    assert.equal(runtime[key],p[key]);
  assert.equal(readCriciuma([id]).places[0].id,id);
  for(const bad of [{...p,physicalVisitDisabled:false},{...p,lat:p.lat+.0001},{...p,coordRole:'unlock_point'},{...p,sourceObjectId:'osm:way:682195063'},{...p,sourceObjectId:'osm:way:974121630'}])
    assert.throws(()=>readCriciuma([id],new Map([[ownerFile(id),bad]])),/Cannot expose digital city place/);
  for(const bad of [null,{...e,currentCoordinate:{...e.currentCoordinate,lat:0}},{...e,sourceEvidence:e.sourceEvidence.filter(s=>!s.url.includes('criciuma.sc.gov.br'))}])
    assert.throws(()=>readCriciuma([id],new Map([[evidenceFile(id),bad]])),/Cannot expose digital city place/);
});
