import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const checker = fileURLToPath(new URL('../dist/tools/check_places_index_sync.mjs', import.meta.url));

test('index sync ignores JSON object key order but rejects real changes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hg-index-order-'));
  try {
    const dir = join(root, 'data/places');
    await mkdir(dir, { recursive: true });
    const write = (name, value) => writeFile(join(dir, name), JSON.stringify(value));
    const source = {id:'fixture',name:'Fixture', imageMeta:{source:'editorial',credit:'HG',nested:{a:1,b:2}, sequence:['a','b']}};
    await write('manifest.json', {files:['places/fixture.json']});
    await write('fixture.json', [source]);
    const indexed = {...source,sourceFile:'places/fixture.json',imageMeta:{sequence:['a','b'],nested:{b:2,a:1},credit:'HG',source:'editorial'}};
    const check = () => spawnSync(process.execPath,[checker],{cwd:root,encoding:'utf8'});
    await write('places_index.json',[indexed]);
    const valid = check();
    assert.equal(valid.status,0,valid.stderr);
    for (const metadata of [
      {...indexed.imageMeta,credit:'Changed'},
      {...indexed.imageMeta,sequence:['b','a']},
      {...indexed.imageMeta,nested:{a:1,b:3}},
      {...indexed.imageMeta,extra:true},
      {source:'editorial',credit:'HG',nested:{a:1,b:2}}
    ]) {
      await write('places_index.json',[{...indexed,imageMeta:metadata}]);
      const invalid = check();
      assert.equal(invalid.status,1,invalid.stderr);
      assert.match(invalid.stderr,/value_mismatch field=imageMeta/);
    }
  } finally {
    await rm(root,{recursive:true,force:true});
  }
});
