import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as media from '../js/i18n/place-media-labels.mjs';
const root=new URL('../',import.meta.url),read=rel=>readFileSync(new URL(rel,root));
const pack=JSON.parse(read('data/i18n/content/place-media/pt.json'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const entries=Object.entries(pack.entries).flatMap(([id,assets])=>Object.entries(assets).map(([field,a])=>({id,field,...a})));
const candidates=entries.filter(row=>row.illustrationVariant);
function placeFor(row){return {id:row.id,[row.field]:row.sourcePath,[row.field+'Meta']:structuredClone(row.sourceMeta)};}
test('75 exact original illustrations switch display only for PT; original asset, source and rights are immutable',()=>{
 assert.equal(candidates.length,75);
 const unique=new Set();
 for(const row of candidates){
  const place=placeFor(row),before=JSON.stringify(place),v=row.illustrationVariant;
  assert.equal(media.mediaAsset(place,row.field,'pt',pack),v.path);
  assert.equal(media.mediaAsset(place,row.field,'nb',pack),row.sourcePath);
  assert.equal(media.mediaAsset(place,row.field,'en',pack),row.sourcePath);
  assert.equal(JSON.stringify(place),before);
  unique.add(v.path);
  assert.equal(sha(read(v.path)),v.variantSha256);
  assert.equal(sha(read(row.sourcePath)),v.sourceSha256);
 }
 assert.equal(unique.size,75);
});
test('exact source path, original illustration identity, metadata and derived PT local path are required',()=>{
 const row=candidates[0],place=placeFor(row);
 for(const bad of [{...place,id:'oslo_test'},{...place,[row.field]:'bilder/illustrasjoner/places/other.svg'},
  {...place,[row.field+'Meta']:{...row.sourceMeta,source:'wikimedia_commons'}},
  {...place,[row.field+'Meta']:{...row.sourceMeta,credit:'Fake'}}]){
  assert.equal(media.mediaAsset(bad,row.field,'pt',pack),bad[row.field]);
 }
 for(const forged of ['https://example.test/bad.svg','bilder/illustrasjoner/places/pt-BR/../other.svg','bilder/illustrasjoner/places/pt-BR/other.svg']){
  const p=structuredClone(pack);p.entries[row.id][row.field].illustrationVariant.path=forged;assert.equal(media.mediaAsset(place,row.field,'pt',p),row.sourcePath);
 }
 for(const r of entries.filter(r=>!r.illustrationVariant)){
  const p=placeFor(r);assert.equal(media.mediaAsset(p,r.field,'pt',pack),r.sourcePath);
 }
});

test('actual PlaceCard image renderer switches variant and canonical original, and fails back on a missing variant',async()=>{
 const {JSDOM}=await import('jsdom');const dom=new JSDOM('<div class="pc-card-face-front"><img id="front"></div>',{url:'https://example.test/',runScripts:'outside-only'}),w=dom.window;
 try{
  const row=candidates.find(r=>r.field==='frontImage'),place=placeFor(row),img=w.document.getElementById('front');
  let lang='pt';w.HG_I18N={localizeMediaAsset:(p,f)=>media.mediaAsset(p,f,lang,pack)};
  const source=read('js/ui/place-card.js').toString();
  const snippet=source.slice(source.indexOf('function setPlaceCardImgSrcStable('),source.indexOf('function bindPlaceCardQuizFlip('));
  w.eval(snippet+';window.__setArt=setLocalizedPlaceArt;');
  w.__setArt(img,place,'frontImage',row.sourcePath);
  assert.equal(img.getAttribute('src'),row.illustrationVariant.path);
  img.dispatchEvent(new w.Event('error'));assert.equal(img.getAttribute('src'),row.sourcePath);
  lang='nb';w.__setArt(img,place,'frontImage',row.sourcePath);assert.equal(img.getAttribute('src'),row.sourcePath);
  lang='pt';w.__setArt(img,place,'frontImage',row.sourcePath);assert.equal(img.getAttribute('src'),row.illustrationVariant.path);
  lang='nb';w.__setArt(img,place,'frontImage',row.sourcePath);assert.equal(img.getAttribute('src'),row.sourcePath);
 }finally{w.close()}
});
