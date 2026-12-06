import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBatches, runBatch, PLACE_TIMEOUT_MS, spawnCloseoutCommand } from '../scripts/place-closeout-batches.mjs';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { scrollGalleryAction } from '../scripts/place-closeout-gallery-action.mjs';

test('empty, single, and uneven batch plans preserve order and exact coverage', () => {
  assert.deepEqual(makeBatches([]), []);
  assert.deepEqual(makeBatches(['a']), [{index: 1, places: ['a']}]);
  const ids = Array.from({length: 21}, (_, i) => 'p_' + i);
  const batches = makeBatches(ids);
  assert.deepEqual(batches.map(b => b.places.length), [4,4,4,4,4,1]);
  assert.deepEqual(batches.flatMap(b => b.places), ids);
});

test('reject duplicate, invalid and oversized targets', async () => {
  assert.throws(() => makeBatches(['a','a']));
  assert.throws(() => makeBatches(['../escape']));
  await assert.rejects(() => runBatch([]));
  await assert.rejects(() => runBatch(['a','b','c','d','e']));
});

test('verify before browser; failure prevents that browser only and fails result', async () => {
  const calls = [];
  const results = await runBatch(['a','b'], { now: () => 0, log: () => {}, spawn: (cmd,args,opts) => {
    calls.push([cmd,args,opts.timeout]);
    return {status: args.at(-1) === 'a' ? 1 : 0};
  }});
  assert.equal(calls.length,3);
  assert.deepEqual(calls.map(c=>c[1]), [['run','place:verify','--','a'],['run','place:verify','--','b'],['scripts/verify-place-closeout-browser.mjs','b']]);
  assert.deepEqual(results.map(r=>r.ok),[false,true]);
  assert.ok(calls.every(c=>c[2]===PLACE_TIMEOUT_MS));
});

test('browser failure does not suppress following target; timeout budget shared', async () => {
  let time = 0;
  const calls = [];
  const results = await runBatch(['a','b'], { now: () => time, log: () => {}, spawn: (cmd,args,opts) => {
    calls.push(opts.timeout); time += 1000;
    return {status: args.at(-1) === 'a' && args[0].startsWith('scripts/') ? 1 : 0};
  }});
  assert.deepEqual(calls,[PLACE_TIMEOUT_MS,PLACE_TIMEOUT_MS-1000,PLACE_TIMEOUT_MS,PLACE_TIMEOUT_MS-1000]);
  assert.deepEqual(results.map(r=>r.ok),[false,true]);
});

test('timeout fails the affected Place and continues with other targets', async () => {
  const results = await runBatch(['a','b'], { now: () => 0, log: () => {}, spawn: (cmd,args) => args.at(-1)==='a' ? {error:{code:'ETIMEDOUT'},status:null} : {status:0} });
  assert.equal(results[0].failure,'ETIMEDOUT');
  assert.equal(results[1].ok,true);
});

test('Linux timeout stops ordinary descendants before the next Place', { skip: process.platform !== 'linux' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'place-closeout-timeout-'));
  const ready = join(dir, 'ready');
  const survived = join(dir, 'survived');
  try {
    const child = `const fs = require('node:fs'); fs.writeFileSync(${JSON.stringify(ready)}, 'ready'); setTimeout(() => fs.writeFileSync(${JSON.stringify(survived)}, 'survived'), 3000);`;
    const parent = `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(child)}], { stdio: 'ignore' }); setInterval(() => {}, 1000);`;
    const options = { stdio: 'ignore', timeout: 1500, killSignal: 'SIGKILL' };
    const result = await spawnCloseoutCommand(process.execPath, ['-e', parent], options);
    assert.equal(result.error?.code, 'ETIMEDOUT');
    assert.ok(existsSync(ready), 'descendant must actually have started');
    await delay(3200);
    assert.equal(existsSync(survived), false, 'ordinary descendant must not survive timeout');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('preserve real exit codes and report spawn errors without timeout inference', async () => {
  const options = { stdio: 'ignore', timeout: 3000, killSignal: 'SIGKILL' };
  for (const status of [0, 3, 124, 137]) {
    const result = await spawnCloseoutCommand(process.execPath, ['-e', `process.exit(${status})`], options);
    assert.equal(result.status, status);
    assert.equal(result.error, undefined);
  }
  const absent = await spawnCloseoutCommand('/nonexistent/place-closeout-test-executable', [], options);
  assert.equal(absent.error?.code, 'ENOENT');
});

test('four and five target plans execute every real child in order despite a failure', async () => {
  for (const ids of [['a','b','c','d'], ['a','b','c','d','e']]) {
    const calls = [];
    const results = [];
    for (const batch of makeBatches(ids)) {
      results.push(...await runBatch(batch.places, { log: () => {}, spawn: async (cmd,args) => {
        const id = args.at(-1);
        const browser = args[0].startsWith('scripts/');
        calls.push([id, browser]);
        return spawnCloseoutCommand(process.execPath, ['-e', `process.exit(${id === 'b' && browser ? 3 : 0})`], {stdio:'ignore', timeout:3000});
      }}));
    }
    assert.deepEqual(calls, ids.flatMap(id => [[id,false],[id,true]]));
    assert.deepEqual(results.map(r => r.id), ids);
    assert.deepEqual(results.map(r => r.ok), ids.map(id => id !== 'b'));
  }
});

test('gallery scroll re-resolves detached nodes with a shared deadline', async () => {
  let time = 0;
  const calls = [];
  await scrollGalleryAction({async scrollIntoViewIfNeeded({timeout}) {
    calls.push(timeout); time += 100;
    if (calls.length < 3) throw Error('locator.scrollIntoViewIfNeeded: Element is not attached to the DOM');
  }}, {now:()=>time,timeout:1000});
  assert.deepEqual(calls,[1000,900,800]);
});
test('gallery scroll fails closed on non-detach errors and repeated detach', async () => {
  for (const [message,expected] of [['Timeout exceeded',1],['Element is not attached to the DOM',3]]) {
    let calls = 0;
    await assert.rejects(scrollGalleryAction({async scrollIntoViewIfNeeded() { calls++; throw Error(message); } }),{message});
    assert.equal(calls,expected);
  }
  let time=0,calls=0;
  await assert.rejects(scrollGalleryAction({async scrollIntoViewIfNeeded() {
    calls++; time=1000; throw Error('Element is not attached to the DOM');
  }},{now:()=>time,timeout:1000}),/not attached/);
  assert.equal(calls,1);
});
