import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

test('late catalog load preserves canonical place-open brands and excludes unhydrated candidates', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const hydrated = {id:'reviewed-place-brand',name:'Reviewed brand',state:'verified',image:'original.webp'};
  const window = {};
  const context = vm.createContext({window, URL, document:{baseURI:'https://historygo.test/'},fetch:async url => {
    await gate;
    return {ok:true,json:async()=>url.includes('brands_master')?[{id:'candidate',name:'Candidate',state:'borderline'}]:url.includes('brands_by_place')?{site:['candidate']}: {}};
  }});
  vm.runInContext(fs.readFileSync('js/brands/brands_loader.js','utf8'),context);
  const loading = window.HGBrands.init();
  window.HGBrands.byPlace.site=[hydrated];
  release();
  await loading;
  assert.deepEqual(Array.from(window.HGBrands.getByPlace('site'),x=>x.id),['reviewed-place-brand']);
  assert.equal(window.HGBrands.getById(hydrated.id).image,'original.webp');
  assert.equal(window.BRANDS_BY_PLACE.site[0].id,hydrated.id);
  assert.equal(window.HGBrands.getCatalog().some(x=>x.id==='candidate'),false);
});
