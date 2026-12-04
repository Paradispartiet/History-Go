import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBatches, runBatch, PLACE_TIMEOUT_MS } from '../scripts/place-closeout-batches.mjs';

test('empty, single, and uneven batch plans preserve order and exact coverage', () => {
  assert.deepEqual(makeBatches([]), []);
  assert.deepEqual(makeBatches(['a']), [{index: 1, places: ['a']}]);
  const ids = Array.from({length: 21}, (_, i) => 'p_' + i);
  const batches = makeBatches(ids);
  assert.deepEqual(batches.map(b => b.places.length), [4,4,4,4,4,1]);
  assert.deepEqual(batches.flatMap(b => b.places), ids);
});

test('reject duplicate, invalid and oversized targets', () => {
  assert.throws(() => makeBatches(['a','a']));
  assert.throws(() => makeBatches(['../escape']));
  assert.throws(() => runBatch([]));
  assert.throws(() => runBatch(['a','b','c','d','e']));
});

test('verify before browser; failure prevents that browser only and fails result', () => {
  const calls = [];
  const results = runBatch(['a','b'], { now: () => 0, log: () => {}, spawn: (cmd,args,opts) => {
    calls.push([cmd,args,opts.timeout]);
    return {status: args.at(-1) === 'a' ? 1 : 0};
  }});
  assert.equal(calls.length,3);
  assert.deepEqual(calls.map(c=>c[1]), [['run','place:verify','--','a'],['run','place:verify','--','b'],['scripts/verify-place-closeout-browser.mjs','b']]);
  assert.deepEqual(results.map(r=>r.ok),[false,true]);
  assert.ok(calls.every(c=>c[2]===PLACE_TIMEOUT_MS));
});

test('browser failure does not suppress following target; timeout budget shared', () => {
  let time = 0;
  const calls = [];
  const results = runBatch(['a','b'], { now: () => time, log: () => {}, spawn: (cmd,args,opts) => {
    calls.push(opts.timeout); time += 1000;
    return {status: args.at(-1) === 'a' && args[0].startsWith('scripts/') ? 1 : 0};
  }});
  assert.deepEqual(calls,[PLACE_TIMEOUT_MS,PLACE_TIMEOUT_MS-1000,PLACE_TIMEOUT_MS,PLACE_TIMEOUT_MS-1000]);
  assert.deepEqual(results.map(r=>r.ok),[false,true]);
});

test('timeout fails the affected Place and continues with other targets', () => {
  const results = runBatch(['a','b'], { now: () => 0, log: () => {}, spawn: (cmd,args) => args.at(-1)==='a' ? {error:{code:'ETIMEDOUT'},status:null} : {status:0} });
  assert.equal(results[0].failure,'ETIMEDOUT');
  assert.equal(results[1].ok,true);
});
