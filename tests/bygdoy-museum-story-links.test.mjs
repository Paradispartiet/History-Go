import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const index=read('data/places/places_index.json');
const byId=new Map(index.map(x=>[x.id,x]));
const source=read('data/stories/stories_oslo_bygdoy_museumslandskap_batch1.json');
const ctx={window:{}};
vm.runInNewContext(fs.readFileSync('js/stories/story_scoring.js','utf8'),ctx);
const cases=[
  ['norsk_folkemuseum',['gol_stavkirke_bygdoy'],['hans_jacob_aall'],'Gol stavkirke'],
  ['norsk_maritimt_museum',['norsk_folkemuseum'],['hans_jacob_aall','trond_eliassen','birger_lambertz_nilssen'],'Folkemuseum']
];
for(const [place,places,people,reference] of cases){
 test(place+' story owns only explicit narrative people and place links',()=>{
  const s=source.find(s=>s.place_id===place);
  const payload=read('data/runtime/place-open/'+place+'.json');
  assert.ok(s.story.includes(reference),'story does not explain relation');
  assert.deepEqual(s.related_places,places);
  assert.deepEqual(s.related_people,people);
  assert.ok(places.every(id=>byId.has(id) && id!==place));
  assert.ok(people.every(id=>payload.people.some(p=>p.id===id)));
  assert.deepEqual(payload.stories.find(x=>x.id===s.id),s);
  const scored=ctx.window.HGStoryScoring.scoreStory(structuredClone(s));
  assert.deepEqual(JSON.parse(JSON.stringify(scored.score)),s.score);
 });
}
