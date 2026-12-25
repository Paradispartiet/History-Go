import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {publicCityPlaceFiles} from '../scripts/city-public-place-manifest.cjs';
import {placeSourceHash} from '../scripts/check-place-i18n-freshness.mjs';
test('Criciúma PT has fresh public-only short and long text',()=>{
 const root=process.cwd(),read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
 const manifest=read('data/cities/criciuma/manifest.json'),ids=new Set(manifest.runtimeIntegration.digitalPlaceIds);
 const entries=read('data/i18n/content/places/pt.json'),owners=publicCityPlaceFiles(root).filter(r=>r.id.startsWith('criciuma_'));
 assert(ids.size>=42);assert.deepEqual(new Set(owners.map(r=>r.id)),ids);
 const localizedIds=Object.keys(entries).filter(id=>id.startsWith('criciuma_'));assert(localizedIds.length>=42);assert(localizedIds.every(id=>ids.has(id)),'unadmitted translation');
 for(const row of owners.filter(r=>localizedIds.includes(r.id))){const source=read(row.file),runtime=read('data/runtime/place-open/'+row.id+'.json').place,pt=entries[row.id];
  assert.equal(pt._sourceHash,placeSourceHash(source),row.id);assert.equal(pt._sourceHash,placeSourceHash(runtime),row.id);
  assert.equal(pt.name,source.name);assert(pt.desc.trim()&&pt.popupDesc.trim());assert.notEqual(pt.desc,source.desc);assert.notEqual(pt.popupDesc,source.popupDesc);assert.equal(runtime.physicalVisitDisabled,true)
 }
});
