import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = fs.readFileSync('js/app.js', 'utf8');
function harness(existing = []) {
  const timers = new Map();
  let sequence = 0;
  const appended = [];
  const document = {
    addEventListener() {},
    scripts: existing,
    baseURI: 'https://example.test/History-Go/',
    createElement() { return { dataset: {} }; },
    head: { appendChild(script) { appended.push(script); } }
  };
  const window = {};
  const context = vm.createContext({
    document, window, URL, console,
    setTimeout(fn, ms) { const id = ++sequence; timers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { timers.delete(id); }
  });
  vm.runInContext(source, context);
  return { load: context.loadScriptOnce, timers, appended };
}

test('concurrent calls share one load and successful load clears timeout', async () => {
  const h = harness();
  const result = h.load('js/example.js');
  assert.equal(result, h.load('js/example.js'));
  assert.equal(h.appended.length, 1);
  assert.equal([...h.timers.values()][0].ms, 30000);
  h.appended[0].onload();
  assert.equal(await result, h.appended[0]);
  assert.equal(h.appended[0].dataset.hgLoaded, '1');
  assert.equal(h.timers.size, 0);
});

test('network error clears timeout and identifies the asset', async () => {
  const h = harness();
  const result = h.load('js/broken.js');
  const rejected = assert.rejects(result, /Kunne ikke laste script: js\/broken.js/);
  h.appended[0].onerror();
  await rejected;
  assert.equal(h.timers.size, 0);
});

test('silent network stall rejects and cannot later resolve the promise', async () => {
  const h = harness();
  const result = h.load('js/stalled.js');
  const rejected = assert.rejects(result, /Tidsavbrudd ved lasting av script: js\/stalled.js/);
  [...h.timers.values()][0].fn();
  h.appended[0].onload();
  await rejected;
  assert.equal(h.timers.size, 0);
});

test('already-loaded script does not append another element or leave a timer', async () => {
  const existing = { dataset: { hgLoaded: '1' }, getAttribute: () => 'js/ready.js' };
  const h = harness([existing]);
  assert.equal(await h.load('js/ready.js'), existing);
  assert.equal(h.appended.length, 0);
  assert.equal(h.timers.size, 0);
});

test('preexisting script without load event also rejects on timeout', async () => {
  const existing = { dataset: {}, getAttribute: () => 'js/pending.js', addEventListener() {} };
  const h = harness([existing]);
  const result = h.load('js/pending.js');
  const rejected = assert.rejects(result, /Tidsavbrudd/);
  [...h.timers.values()][0].fn();
  await rejected;
  assert.equal(h.appended.length, 0);
});
