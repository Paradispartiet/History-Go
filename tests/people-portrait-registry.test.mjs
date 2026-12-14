import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source = fs.readFileSync('js/data/people-portraits.js', 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(source, sandbox, { filename: 'people-portraits.js', timeout: 1000 });
const { apply } = sandbox.window.HGPeoplePortraits;
const registryKeys = [...source.matchAll(/^\s{4}"([^"]+)": \{/gm)].map(match => match[1]);
const manifest = JSON.parse(fs.readFileSync('data/people/manifest.json', 'utf8'));
const people = new Set();
for (const file of manifest.files) {
  const value = JSON.parse(fs.readFileSync('data/' + file, 'utf8'));
  const entries = Array.isArray(value) ? value : Array.isArray(value.people) ? value.people : [value];
  for (const entry of entries) if (typeof entry?.id === 'string') people.add(entry.id);
}

test('portrait registry contains unique canonical person IDs', () => {
  assert.ok(registryKeys.length > 0, 'No portrait keys found');
  assert.equal(new Set(registryKeys).size, registryKeys.length, 'Duplicate portrait keys');
  const unknown = registryKeys.filter(id => !people.has(id));
  assert.deepEqual(unknown, [], 'Registry IDs absent from person manifest');
});

test('each registered portrait resolves to an existing WebP and attribution', () => {
  const errors = [];
  for (const id of registryKeys) {
    const result = apply({ id });
    const expected = 'bilder/kort/people/' + id + '.webp';
    if (result.image !== expected || result.cardImage !== expected) errors.push(id + ': path mismatch');
    if (!fs.existsSync(expected)) errors.push(id + ': missing image');
    else {
      const bytes = fs.readFileSync(expected);
      if (bytes.length < 12 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') errors.push(id + ': invalid WebP header');
    }
    for (const field of ['sourcePage', 'credit', 'license', 'licenseUrl']) {
      if (typeof result.imageMeta?.[field] !== 'string' || !result.imageMeta[field].trim()) errors.push(id + ': missing ' + field);
    }
  }
  assert.deepEqual(errors, []);
  console.log('Checked ' + registryKeys.length + ' portrait links against ' + people.size + ' person IDs');
});

test('Rypdal and Bull resolve without overriding explicit profile images', () => {
  for (const id of ['inger_lise_rypdal', 'georg_bull']) {
    assert.ok(people.has(id), id);
    assert.equal(apply({ id }).image, 'bilder/kort/people/' + id + '.webp');
    const explicit = { id, image: 'existing.webp' };
    assert.equal(apply(explicit), explicit);
  }
  const missing = { id: 'not_a_registered_person' };
  assert.equal(apply(missing), missing);
});
