import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import * as helper from '../js/i18n/place-media-labels.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const pack=read('data/i18n/content/place-media/pt.json');
const manifest=read('data/cities/criciuma/manifest.json');
const source=id=>read(manifest.places.files.find(p=>p.endsWith('/'+id+'.json')));
const dir='bilder/illustrasjoner/places/';
const cases=[
 ['criciuma_rio_criciuma','image','criciuma_rio_criciuma_2012_oksygen_hero_pt_br.svg'],
 ['criciuma_parque_ecologico_jose_milanese','image','criciuma_parque_ecologico_jose_milanese_bromelia_hero_pt_br.svg'],
 ['criciuma_parque_ecologico_jose_milanese','frontImage','criciuma_parque_ecologico_jose_milanese_bromelia_front_pt_br.svg'],
 ['criciuma_cruz_sao_paulo_apostolo','image','criciuma_cruz_sao_paulo_apostolo_hero_v667_pt_br.svg'],
 ['criciuma_cruz_sao_paulo_apostolo','frontImage','criciuma_cruz_sao_paulo_apostolo_front_v673_pt_br.svg']
];
const select=(p,a,l,k=pack)=>helper.mediaAsset?.(p,a,l,k)??p[a];
for(const [id,role,filename] of cases){
 test(id+' '+role+' reviewed pt-BR diagram, no canonical mutation',()=>{
  const p=source(id),before=structuredClone(p);
  assert.equal(select(p,role,'pt'),dir+filename);
  for(const lang of ['nb','en','es','fr','pt-BR',''])assert.equal(select(p,role,lang),p[role]);
  assert.deepEqual(p,before);
 });
 test(id+' '+role+' rejects stale source and tampered metadata',()=>{
  const p=source(id);
  for(const change of [q=>q[role]+='?stale=1',q=>q[role+'Meta'].assetSha256='0'.repeat(64),q=>q[role+'Meta'].creator='Other',q=>q.id='lisboa_other']){
   const q=structuredClone(p);change(q);assert.equal(select(q,role,'pt'),q[role]);
  }
  const wrong=structuredClone(pack);wrong.entries[id][role].sourceMeta.assetSha256='0'.repeat(64);
  assert.equal(select(p,role,'pt',wrong),p[role]);
  const absent=structuredClone(pack);delete absent.entries[id][role];
  assert.equal(select(p,role,'pt',absent),p[role]);
  assert.equal(select(p,role,'pt',null),p[role]);
 });
}
test('untargeted documentary photo and unrelated asset stay unchanged',()=>{
 const p=source('criciuma_rio_criciuma');
 assert.equal(select(p,'frontImage','pt'),p.frontImage);
 assert.equal(select({...p,quizCardImage:'quiz.jpg'},'quizCardImage','pt'),'quiz.jpg');
});

test("all reviewed variant and canonical asset bytes match the recorded SHA-256",()=>{
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_rio_criciuma_2012_oksygen_hero.svg")).digest("hex"),"98da5b95afc43e258339471ff0bdf981bed6d69a8ab5373dd06b01a628de8f0b");
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_rio_criciuma_2012_oksygen_hero_pt_br.svg")).digest("hex"),"110c5b9f4d0543216164faf6c7a3d0a381d7f06742686cf112bb98efb6564c49");
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_hero.svg")).digest("hex"),"7951e2371f35ecec739fe7a3a2d997f751e1b107f607af4d30b3c1191580adf7");
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_hero_pt_br.svg")).digest("hex"),"17a043ca0a53b517cd1fb33578e36bc3c4e2012fc1a9c5982b20124a55a78040");
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_front.svg")).digest("hex"),"102ea946eccc0b81faaf4ab878f8ecdd256c041377df50cbf0e0500d101ca96b");
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_front_pt_br.svg")).digest("hex"),"939a72abf0a48d3d8eb0fbfd4759d6c2dbfaadb00a3af47bb14a8577b215a744");
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_hero_v667.svg")).digest("hex"),"316ac262d362b1884a7c028670466ad9539224c40affbc734ac2c970ace165f6");
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_hero_v667_pt_br.svg")).digest("hex"),"d7ab22ea4dab62cf52b2a93e309a9559fd14cf8b5facb4c0160a38193fdd4df4");
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_front_v673.svg")).digest("hex"),"9c1ca893239438aa07a1525e40dce0b7d3473f997bac0072e6dbf0b7f537eabf");
 assert.equal(createHash("sha256").update(fs.readFileSync("bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_front_v673_pt_br.svg")).digest("hex"),"a38a4d0cf0059883dc0f72f2c1e637bae4b00e63c13ee208e1da08d1f8b6eaad");
});
