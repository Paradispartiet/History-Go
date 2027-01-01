import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {mediaAsset,mediaLabel} from '../js/i18n/place-media-labels.mjs';
const pack=JSON.parse(fs.readFileSync('data/i18n/content/place-media/pt.json','utf8'));
const manifest=JSON.parse(fs.readFileSync('data/cities/criciuma/manifest.json','utf8'));
const read=id=>JSON.parse(fs.readFileSync(manifest.places.files.find(p=>p.endsWith('/'+id+'.json')),'utf8'));
const root=process.env.HG_DIAGRAM_RENDERER_ROOT||'.';
const cardCode=fs.readFileSync(root+'/js/ui/place-card.js','utf8');
const functionStart=cardCode.indexOf('function restorePlaceCardCanonicalImage(')>=0?cardCode.indexOf('function restorePlaceCardCanonicalImage('):cardCode.indexOf('function setPlaceCardImgSrcStable(');
const functions=cardCode.slice(functionStart,cardCode.indexOf('function bindPlaceCardQuizFlip('));
const blockStart=cardCode.indexOf('  // Canonical image fields')>=0?cardCode.indexOf('  // Canonical image fields'):cardCode.indexOf('  // Basic content:');
const blockEnd=cardCode.indexOf('  if (titleEl)',blockStart);
const renderBlock=cardCode.slice(blockStart,blockEnd);
const viewerCode=fs.readFileSync(root+'/js/ui/place-card-image-viewer.js','utf8');
const viewerStart=viewerCode.indexOf('  function describe(image)');
const viewerEnd=viewerCode.indexOf('  function originalCredit(image)',viewerStart);
const base='https://history-go.test/History-Go/';
const expected='bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_hero_v667_pt_br.svg';
const expectedFront='bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_front_v673_pt_br.svg';
test('real PlaceCard media render block selects PT hero/front/mini, restores NB and falls back after image error',()=>{
 const p=read('criciuma_cruz_sao_paulo_apostolo'),untouched=structuredClone(p);
 const rio=read('criciuma_rio_criciuma');
 const dom=new JSDOM('<div id="placeCard" data-current-place-id="'+p.id+'"><div id="hero"><img id="pcHeaderImage"><div class="pc-heading-content"></div></div><div class="pc-card-face-front"><img id="pcFrontImage"></div><img id="pcMiniImg"></div>',{url:base,runScripts:'outside-only'});
 const w=dom.window;let locale='pt';let active=p;
 w.HG_I18N={localizeMediaAsset:(q,a)=>mediaAsset(q,a,locale,pack),localizeMediaLabel:(q,a,f)=>mediaLabel(q,a,f,locale,pack)};
 w.HGPlaceUnifiedSurface={currentPlace:()=>active};
 w.eval(functions+'\nwindow.paint=(place)=>{const headerHeroEl=document.getElementById("hero"),headerImgEl=document.getElementById("pcHeaderImage"),frontImgEl=document.getElementById("pcFrontImage"); const frontCardFlipEl=null,quizCardImgEl=null,quizCardContentEl=null,placeId=place.id;const renderPlaceCardPhotoCaption=()=>{},setPlaceCardQuizImage=()=>{},setPlaceCardQuizBack=()=>Promise.resolve(),placeCardPerfMark=()=>{};'+renderBlock+'};');
 w.eval('const card=document.getElementById("placeCard");'+viewerCode.slice(viewerStart,viewerEnd)+'window.captionForTest=describe;');
 const img=id=>w.document.getElementById(id);
 const path=id=>img(id).getAttribute('src');
 try{
  w.paint(p);
  assert.equal(path('pcHeaderImage'),expected);
  assert.equal(path('pcFrontImage'),expectedFront);
  assert.equal(path('pcMiniImg'),expectedFront);
  assert(w.captionForTest(img('pcHeaderImage')).includes('History Go · ilustração original, não fotografia'));
  for(const [id,original] of [['pcHeaderImage',p.image],['pcFrontImage',p.frontImage],['pcMiniImg',p.frontImage]]){
   img(id).dispatchEvent(new w.Event('error'));
   assert.equal(path(id),original);
   assert.equal(img(id).dataset.pcLocalizedFallback,undefined);
  }
  locale='nb';w.paint(p);
  assert.equal(path('pcHeaderImage'),p.image);assert.equal(path('pcFrontImage'),p.frontImage);assert.equal(path('pcMiniImg'),p.frontImage);
  locale='pt';w.paint(p);assert.equal(path('pcHeaderImage'),expected);
  active=rio;w.document.getElementById('placeCard').dataset.currentPlaceId=rio.id;w.paint(rio);
  assert.equal(path('pcFrontImage'),rio.frontImage);assert.equal(path('pcMiniImg'),rio.frontImage);
  assert.equal(img('pcFrontImage').dataset.pcLocalizedFallback,undefined);
  assert.deepEqual(p,untouched);
 }finally{w.close();}
});
test('standalone Fagverk uses reviewed PT hero only when original hero is selected, and load error restores exact source',()=>{
 const p=read('criciuma_rio_criciuma'),before=structuredClone(p);
 const code=fs.readFileSync(root+'/js/fagverk-sted.js','utf8');
 const start=code.indexOf('      const canonicalImage =')>=0?code.indexOf('      const canonicalImage ='):code.indexOf('      const imageUrl =');
 const end=code.indexOf('      renderCoverageStatus(model);',start);
 assert(start>=0&&end>start);
 const dom=new JSDOM('<img id="fagverkPlaceImage" hidden>',{url:base,runScripts:'outside-only'});
 const w=dom.window;w.ptMediaAssetHelper=mediaAsset;w.ptMediaPack=pack;
 try{
  w.eval('const text=v=>String(v??"").trim();window.paintHero=(place,ptPlaceView)=>{const title=place.name;'+code.slice(start,end)+'};');
  const image=w.document.getElementById('fagverkPlaceImage');
  w.paintHero(p,true);
  assert.equal(image.getAttribute('src'),'bilder/illustrasjoner/places/criciuma_rio_criciuma_2012_oksygen_hero_pt_br.svg');
  image.dispatchEvent(new w.Event('error'));assert.equal(image.getAttribute('src'),p.image);
  w.paintHero(p,false);assert.equal(image.getAttribute('src'),p.image);
  w.paintHero({...p,popupImage:'bilder/another.webp'},true);assert.equal(image.getAttribute('src'),'bilder/another.webp');
  assert.deepEqual(p,before);
 }finally{w.close();}
});
