import fs from 'node:fs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const source='data/places/natur/oslo/places_oslo_natur_akerselvarute/nedre_foss.json';
const report='reports/place-production/nedre-foss-objects-schematic-candidates-20261204.json';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const p=read(source), candidates=read(report);
assert.equal(p.id,'nedre_foss');
assert.equal(candidates.targetId,p.id);
assert.ok(!p.objects?.length,'Existing Objects must be reviewed, never overwritten');
const objects=candidates.objects;
assert.deepEqual(objects.map(x=>x.id),['nedre_foss_privilegiebrev_1651','nedre_foss_park_mollestein']);
assert.equal(new Set(objects.map(x=>x.image)).size,2);
const requiredSources=[
  'https://blogg.oslobyarkiv.no/blog/2016/02/25/kongelig-bevilling-fra-1651/',
  'https://news.cision.com/no/norconsult-asa/r/nedre-foss-bypark-apnet-for-publikum,c3781409'
];
const prior=structuredClone(p);
const legacy=p.civication_store??[];
const existingIds=new Set([...legacy,...(p.works??[]),...(p.historical_events??[])].map(x=>x.id));
for (const [i,o] of objects.entries()) {
  assert.ok(!existingIds.has(o.id),'Do not duplicate another entity');
  assert.equal(o.physicalObject,true);
  assert.equal(o.placeSpecific,true);
  assert.equal(o.imageKind,'illustration');
  assert.ok(o.source_urls.includes(requiredSources[i]));
  assert.match(o.imageMeta.disclosure,/Illustrasjon – ikke fotografi/u);
  assert.match(o.image,/^bilder\/illustrasjoner\/objects\/[a-z0-9_]+_schematic\.svg$/u);
  const svg=fs.readFileSync(o.image,'utf8');
  assert.match(svg,/<desc\b/u);
  assert.match(svg,/Illustrasjon – ikke fotografi/u);
  assert.match(svg,/ikke originalens utseende/u);
  assert.ok(!/<script\b|<image\b|<foreignObject\b|https?:\/\/(?!www\.w3\.org\/2000\/svg)/iu.test(svg),'Only self-contained original vector shapes');
  const meta=await sharp(Buffer.from(svg)).metadata();
  assert.equal(meta.width,900);
  assert.equal(meta.height,1100);
  // Decode actual pixels; mere metadata does not prove the SVG renders.
  const png=await sharp(Buffer.from(svg)).png().toBuffer();
  assert.ok(png.length>1000);
  o.imageMeta.sourcePage=requiredSources[i];
  o.imageMeta.assetKind='illustration';
  o.imageMeta.license='Original illustrasjon produsert for History Go';
  o.imageCaption='Illustrasjon – ikke fotografi. Skjematisk motiv; originalens utseende er ikke dokumentert.';
  o.accessibleDescription=o.imageCaption+' '+o.name;
}
assert.equal(objects[1].year,null,'Unknown millstone date must remain unknown');
console.log('PASS: two distinct documented object candidates; original SVGs decode; illustration disclosure embedded');
if(!process.argv.includes('--write'))process.exit(0);
p.objects=objects;
fs.writeFileSync(source,JSON.stringify(p,null,2)+'\n');
const after=read(source);
assert.deepEqual(Object.fromEntries(Object.entries(after).filter(([k])=>k!=='objects')),Object.fromEntries(Object.entries(prior).filter(([k])=>k!=='objects')));
execFileSync('npm',['run','places:index:build'],{stdio:'inherit'});
execFileSync('npm',['run','places:index:check'],{stdio:'inherit'});
execFileSync('npm',['run','place-open:build'],{stdio:'inherit'});
execFileSync('npm',['run','place-open:check'],{stdio:'inherit'});
execFileSync('npm',['run','quiz:context','--','--category','historie','--target','nedre_foss','--output','data/quiz/production_context/historie/nedre_foss.json'],{stdio:'inherit'});
execFileSync('npm',['run','audit:quiz-production-context'],{stdio:'inherit'});
const runtime=read('data/runtime/place-open/nedre_foss.json');
assert.deepEqual(runtime.place.objects,objects);
assert.deepEqual(runtime.place.civication_store,prior.civication_store);
assert.deepEqual(runtime.place.historical_events,prior.historical_events);
assert.deepEqual(runtime.place.place_card_profile,prior.place_card_profile);
console.log('PASS: Objects synchronized without changing existing collections or marking V1. App rendering and collection profile gate remain.');
