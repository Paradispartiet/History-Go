import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTES, SHARED, matches, selectRoutes, manualRoutes } from '../scripts/placecard-oslo-browser-routing.mjs';

test('exact single-site and shared source routing',()=>{
  assert.deepEqual(selectRoutes(['data/runtime/place-open/aker_brygge.json']),['aker']);
  assert.deepEqual(selectRoutes(['data/runtime/place-open/tjuvholmen.json']),['tjuv']);
  assert.deepEqual(selectRoutes(['data/runtime/place-open/akerselva.json']),['akerselva']);
  assert.deepEqual(selectRoutes(['js/ui/place-rounds-visual-collections.js']),['aker','tjuv']);
  assert.deepEqual(selectRoutes(['data/runtime/place-open/aker_brygge.json','data/runtime/place-open/akerselva.json']),['aker','akerselva']);
});
test('original path glob semantics and all literal paths',()=>{
  assert.equal(matches('bilder/kort/brands/x.webp','bilder/kort/brands/*.webp'),true);
  assert.equal(matches('bilder/kort/brands/sub/x.webp','bilder/kort/brands/*.webp'),false);
  assert.equal(matches('bilder/kort/structures/sub/x.webp','bilder/kort/structures/**'),true);
  for (const [key,patterns] of Object.entries(ROUTES)) {
    for (const pattern of patterns) {
      const example=pattern.replace('/**','/nested/sample.webp').replace('*','sample');
      assert.ok(selectRoutes([example]).includes(key), key+': '+pattern);
    }
  }
});
test('shared infrastructure, empty and unknown diff run all; dispatch is explicit',()=>{
  for(const path of SHARED) assert.deepEqual(selectRoutes([path]),['aker','tjuv','akerselva']);
  assert.deepEqual(selectRoutes([]),['aker','tjuv','akerselva']);
  assert.deepEqual(selectRoutes(['unknown']),['aker','tjuv','akerselva']);
  assert.deepEqual(manualRoutes('akerselva'),['akerselva']);
  assert.deepEqual(manualRoutes('all'),['aker','tjuv','akerselva']);
  assert.throws(()=>manualRoutes('unknown'));
});
