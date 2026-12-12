import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const window={};
vm.runInNewContext(fs.readFileSync('js/stories/stories_loader.js','utf8'),{window});
const render=window.HGStories.renderIllustration;
const story=JSON.parse(fs.readFileSync('data/stories/stories_fossveien_elvestrekning.json','utf8'))[0];
test('Story illustration uses the documented image and visible disclosure',()=>{
  const html=render(story);
  assert.match(html,/class="pc-story-illustration"/);
  assert.match(html,/src="bilder\/stories\/christiania-seildugsfabrik-illustrasjon\.webp"/);
  assert.match(html,/<figcaption[^>]*>KI-generert illustrasjon/);
  assert.match(html,/alt="Røde fabrikkbygninger/);
});
test('Story illustration rejects missing disclosure, external URLs and traversal',()=>{
  for(const src of ['javascript:alert(1)','https://example.com/image.png','bilder/stories/../secret.webp','bilder/stories/evil.svg','bilder/stories/x.webp" onerror="alert(1)']){
    assert.equal(render({illustration:{src,alt:'image',caption:'credit'}}),'');
  }
  assert.equal(render({illustration:{src:'bilder/stories/x.webp',alt:'image'}}),'');
  assert.equal(render({}),'');
});
test('Story illustration escapes user-facing text',()=>{
  const html=render({illustration:{src:'bilder/stories/x.webp',alt:'"<tag>',caption:'<script>alert(1)</script>'}});
  assert.ok(html.includes('&quot;&lt;tag&gt;'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
});

// Test the canonical TypeScript Place Sheet, not just its legacy preview.
test('Canonical Place Sheet renders the same documented illustration',async()=>{
  const prior=globalThis.window;
  globalThis.window=window;
  try {
    const {renderCanonicalStoriesHtml}=await import('../js/ui/place-sheet/sections/stories.ts');
    const html=renderCanonicalStoriesHtml([story]);
    assert.match(html,/data-hg-place-sheet-owner="stories"/);
    assert.match(html,/class="pc-story-illustration"/);
    assert.match(html,/<figcaption[^>]*>KI-generert illustrasjon/);
    assert.ok(!renderCanonicalStoriesHtml([{...story,illustration:null}]).includes('pc-story-illustration'));
    assert.ok(!renderCanonicalStoriesHtml([{...story,illustration:{src:'javascript:alert(1)',alt:'A',caption:'B'}}]).includes('pc-story-illustration'));
  } finally { if(prior===undefined) delete globalThis.window; else globalThis.window=prior; }
});
