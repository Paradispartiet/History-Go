import assert from 'node:assert/strict';
import test from 'node:test';
import { isImageOptionalMicroPlace, isPlaceGeographyOnlyJsonChange as geo, isPlaceImageNeutralJsonChange, isPlaceScopeOnlyJsonChange } from '../scripts/lib/place-image-change-classifier.mjs';

test('ren top-level placeScope-metadata klassifiseres som scope-only', () => {
  assert.equal(isPlaceScopeOnlyJsonChange(
    { id: 'sagene', title: 'Sagene', coordRole: 'area_anchor' },
    { id: 'sagene', title: 'Sagene', coordRole: 'area_anchor', placeScope: 'area' },
  ), true);
  assert.equal(isPlaceScopeOnlyJsonChange(
    { places: [{ id: 'a', title: 'A', placeScope: 'area' }, { id: 'b', title: 'B' }] },
    { places: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B', placeScope: 'area' }] },
  ), true);
  assert.equal(isPlaceScopeOnlyJsonChange(
    [{ id: 'a', title: 'A' }],
    [{ id: 'a', title: 'A', placeScope: 'area' }],
  ), true);
});

test('andre Place-endringer blir fortsatt bildeauditerte', () => {
  assert.equal(isPlaceScopeOnlyJsonChange(
    { id: 'sagene', title: 'Sagene' },
    { id: 'sagene', title: 'Sagene bydel', placeScope: 'area' },
  ), false);
  assert.equal(isPlaceScopeOnlyJsonChange(
    { id: 'sagene', coordRole: 'area_anchor' },
    { id: 'sagene', coordRole: 'point', placeScope: 'area' },
  ), false);
  assert.equal(isPlaceScopeOnlyJsonChange(
    { id: 'sagene', image: 'images/old.jpg' },
    { id: 'sagene', image: 'images/new.jpg', placeScope: 'area' },
  ), false);
  assert.equal(isPlaceScopeOnlyJsonChange(
    { id: 'sagene', meta: { placeScope: 'legacy' } },
    { id: 'sagene', meta: { placeScope: 'area' } },
  ), false);
});

test('vedlikehold av quiz-kontrastmål er bilde-nøytral metadata', () => {
  const before = {
    id: 'kunstnerforbundet',
    title: 'Kunstnerforbundet',
    quiz_profile: {
      place_type: 'kunstgalleri',
      contrast_targets: ['vi_vii_gallery', 'fotografiens_hus']
    }
  };
  const after = structuredClone(before);
  after.quiz_profile.contrast_targets = ['oslo_prosjektrom', 'fotografiens_hus'];
  assert.equal(isPlaceImageNeutralJsonChange(before, after), true);

  const changedDescription = structuredClone(after);
  changedDescription.desc = 'Ny beskrivelse.';
  assert.equal(isPlaceImageNeutralJsonChange(before, changedDescription), false);

  const changedQuizIdentity = structuredClone(after);
  changedQuizIdentity.quiz_profile.place_type = 'museum';
  assert.equal(isPlaceImageNeutralJsonChange(before, changedQuizIdentity), false);
});

test('uendret data og ikke-Place objekter unntas ikke', () => {
  const unchanged = { id: 'sagene', placeScope: 'area' };
  assert.equal(isPlaceScopeOnlyJsonChange(unchanged, structuredClone(unchanged)), false);
  assert.equal(isPlaceScopeOnlyJsonChange(
    { metadata: { version: 1 } },
    { metadata: { version: 1 }, placeScope: 'area' },
  ), false);
});

test('bare canonical Micro Places kan mangle bilde i changed-porten', () => {
  assert.equal(isImageOptionalMicroPlace({
    placeTier: 'micro',
    micro_place_profile: { schema: 'history_go_micro_place_profile_v1' },
  }), true);
  assert.equal(isImageOptionalMicroPlace({ placeTier: 'micro' }), false);
  assert.equal(isImageOptionalMicroPlace({
    placeTier: 'standard',
    micro_place_profile: { schema: 'history_go_micro_place_profile_v1' },
  }), false);
});

const a = { id:'x',lat:59,lon:10,title:'Sted',image:'card.webp' };
const b = { ...a,lon:10.1,coordSource:'Kartverket',sourceProvider:'official_address',sourceObjectId:'123',coordType:'address_point' };
const addr = { city:'Oslo',country:'NO',number:'1',postcode:'0150',street:'Gata' };
const options = { allowNewAddress:true };
test('bare geografisk flytting, med gyldig par og kilde', () => {
  assert.equal(geo(a,b),true);
  for (const c of [a,{...b,lon:181},{...b,lat:'59'},{...b,sourceObjectId:''},{...b,coordSource:''}])
    assert.equal(geo(a,c),false);
});
test('ingen innholds-, identitets-, radius- eller bildeendringer', () => {
  for (const extra of [{title:'Nytt'},{desc:'Ny tekst'},{image:undefined},{image:'new.webp'},{cardImage:'replace.webp'},{id:'ny'},{r:5},{city:'Oslo'}])
    assert.equal(geo(a,{...b,...extra}, options),false);
  assert.equal(geo(undefined,b),false);
  assert.equal(geo(null,b),false);
});
test('batch med uendret søsken godtas, men ikke ny plass eller endret søsken', () => {
  const sibling={...a,id:'s'};
  assert.equal(geo([a,sibling],[b,sibling]),true);
  assert.equal(geo([a,sibling],[b,{...sibling,desc:'Endret'}]),false);
  assert.equal(geo([a],[b,sibling]),false);
  assert.equal(geo({places:[a],v:1},{places:[b],v:2}),false);
});
test('besøksadresse er eget valg; ikke erstatning, vilkårlig kilde eller ekstranøkler', () => {
  assert.equal(geo(a,{...b,address:addr}),false);
  assert.equal(geo(a,{...b,address:addr},options),true);
  assert.equal(geo(a,{...b,address:{...addr,image:'hidden.webp'}},options),false);
  assert.equal(geo(a,{...b,address:addr,sourceProvider:'manual_research'},options),false);
  assert.equal(geo({...a,address:{...addr,number:'2'}},{...b,address:addr},options),false);
});
