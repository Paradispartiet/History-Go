import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';

const pack=JSON.parse(fs.readFileSync('data/i18n/content/objects/pt.json','utf8'));
const source=fs.readFileSync('js/ui/place-rounds-visual-collections.js','utf8');
const copy=x=>JSON.parse(JSON.stringify(x));
const owners=[...new Set(Object.values(pack.entries).map(x=>x.owner))];
const places=owners.map(id=>JSON.parse(fs.readFileSync('data/runtime/place-open/'+id+'.json','utf8')).place);

function make(place,dictionary=pack,firstLanguage='pt'){
 const d=new JSDOM('<!doctype html><body><div id="placeCard" data-current-place-id="'+place.id+'"><div class="pc-body"><div class="pc-title-row"><h2 id="pcTitle"></h2></div><div class="pc-icons-quad"><div id="pcPeopleIcon" class="pc-round" hidden></div><div id="pcBadgesIcon" class="pc-round" hidden></div></div><div id="pcPeopleList"></div><div id="pcBadgesList"></div><div id="pcBrandsList"></div><div id="pcWorksList"></div><div id="pcCivicationStoreList"></div></div></div><button id="pcQuiz">Ta quiz</button></body>',{url:'https://history-go.test/',runScripts:'outside-only'}),w=d.window;
 let lang=firstLanguage,fetches=0;
 w.PLACES=[copy(place)];w.openPlaceCard=()=>{};w.HG_I18N={getLang:()=>lang};
 w.fetch=async (url)=>{assert.equal(String(url),'data/i18n/content/objects/pt.json');fetches++;return {ok:true,json:async()=>dictionary}};
 w.showPlaceCardRoundPopup=payload=>{w.lastPopup=payload};
 w.eval(source);w.document.dispatchEvent(new w.Event('DOMContentLoaded',{bubbles:true}));
 return {w,d,canonical:w.PLACES[0],fetchCount:()=>fetches,setLang:(l)=>{lang=l;w.dispatchEvent(new w.Event('hg:langchange'))}};
}

test('all 64 Brazilian Portuguese object views use exact owner, title, description, alt and disclosure; canonical records, sources and image rights stay unchanged',async()=>{
 assert.equal(owners.length,27);assert.equal(Object.keys(pack.entries).length,64);
 let seen=0;
 for(const place of places){
  const h=make(place),{w,canonical}=h;try{
   await w.HGPlaceCardCollections.apply(canonical);
   const items=w.HGPlaceCardCollections.getItems(canonical,'objects'),html=w.document.getElementById('pcObjectsList');
   for(const row of canonical.objects){
    const rec=pack.entries[row.id],translated=rec.translation,src=row.imageMeta;
    assert.equal(rec.owner,place.id);assert.deepEqual(rec.source,row);
    const item=items.find(x=>x.id===row.id);assert(item,row.id);
    assert.equal(item.title,translated.title);assert.equal(item.description,translated.description??translated.desc);
    assert.equal(item.imageAlt,translated.imageAlt);assert.equal(item.imageDisclosure,translated.disclosure);
    assert.equal(item.image,row.image);assert.equal(item.imageCredit,src.credit);
    assert.equal(item.imageLicense,src.license||'');assert.equal(item.imageSource,src.sourceUrl||src.sourcePage||'');
    assert.deepEqual(copy(item.sourceUrls),row.source_urls);
    const el=html.querySelector('[data-visual-round-item="'+row.id+'"]');assert(el);
    assert.equal(el.querySelector('.pc-person-name').textContent,translated.title);
    assert.equal(el.querySelector('.pc-person-desc').textContent,translated.description??translated.desc);
    assert.equal(el.querySelector('img').getAttribute('alt'),translated.imageAlt);
    assert.equal(el.querySelector('.pc-object-context').textContent,translated.disclosure);
    assert.equal(el.querySelector('.pc-object-source').href,new URL(src.sourceUrl||src.sourcePage||row.source_urls[0]).href);
    assert.equal(el.querySelector('.pc-object-disclosure')?.textContent??null,row.imageKind==='illustration'?'Ilustração':null);
    assert.equal(el.getAttribute('data-object-locale'),'pt');
    seen++;
   }
   assert.equal(h.fetchCount(),1);assert.deepEqual(copy(canonical),place);
  }finally{h.d.window.close()}
 }
 assert.equal(seen,64);
});

test('Portuguese → Norwegian → Portuguese uses the original object and does not change access, source or identity; unknown, stale and wrong-owner displays fail closed',async()=>{
 const place=places[0],h=make(place),{w,canonical}=h,entry=canonical.objects[0],rec=pack.entries[entry.id];try{
  await w.HGPlaceCardCollections.apply(canonical);assert.equal(w.HGPlaceCardCollections.getItems(canonical,'objects')[0].title,rec.translation.title);
  h.setLang('nb');await w.HGPlaceCardCollections.apply(canonical);assert.equal(w.HGPlaceCardCollections.getItems(canonical,'objects')[0].title,entry.title);
  h.setLang('pt');await w.HGPlaceCardCollections.apply(canonical);assert.equal(w.HGPlaceCardCollections.getItems(canonical,'objects')[0].title,rec.translation.title);
  for(const patch of [{title:entry.title+'!'},{description:entry.description+'!'},{source_urls:['https://example.test/unreviewed']},{imageMeta:{...entry.imageMeta,sourcePage:'https://example.test/unreviewed'}},{placeId:'other'}]){
   const modified={...canonical,objects:[{...entry,...patch}]};const item=w.HGPlaceCardCollections.getItems(modified,'objects')[0];assert.equal(item.title,modified.objects[0].title);
  }
  const wrongOwner={...canonical,id:'criciuma_unreviewed'};assert.equal(w.HGPlaceCardCollections.getItems(wrongOwner,'objects')[0].title,entry.title);
  assert.equal(h.fetchCount(),1);assert.deepEqual(copy(canonical),place);
 }finally{h.d.window.close()}
 const nb=make(place,pack,'nb');try{await nb.w.HGPlaceCardCollections.apply(nb.canonical);assert.equal(nb.fetchCount(),0)}finally{nb.d.window.close()}
});
