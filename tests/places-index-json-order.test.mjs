import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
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

test('generator check is read-only and rejects altered rows, extra rows and array reordering', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hg-index-readonly-'));
  try {
    const dir = join(root, 'data/places');
    await mkdir(dir, { recursive: true });
    const generator = fileURLToPath(new URL('../dist/tools/build_places_index.mjs', import.meta.url));
    const index = join(dir, 'places_index.json');
    const source = [{id:'a',name:'A',aliases:['one','two']},{id:'b',name:'B'}];
    await writeFile(join(dir,'manifest.json'), JSON.stringify({files:['places/fixture.json']}));
    await writeFile(join(dir,'fixture.json'), JSON.stringify(source));
    const run = (...args) => spawnSync(process.execPath,[generator,...args],{cwd:root,encoding:'utf8'});
    const built = run();
    assert.equal(built.status,0,built.stderr);
    const rows = JSON.parse(await readFile(index,'utf8'));
    const equivalent = rows.map(row => Object.fromEntries(Object.entries(row).reverse()));
    const cases = [
      [equivalent,0],
      [[{...rows[0],name:'Changed'},rows[1]],1],
      [[rows[1],rows[0]],1],
      [[...rows,{id:'extra'}],1],
      [[{...rows[0],aliases:['two','one']},rows[1]],1],
      [[rows[0]],1],
    ];
    for (const [value,status] of cases) {
      const raw = JSON.stringify(value);
      await writeFile(index,raw);
      const result = run('--check');
      assert.equal(result.status,status,result.stderr);
      assert.equal(await readFile(index,'utf8'),raw,'check must never rewrite the input');
    }
  } finally {
    await rm(root,{recursive:true,force:true});
  }
});
