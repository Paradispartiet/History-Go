import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
const pack=JSON.parse(fs.readFileSync('data/i18n/content/visual-collections/pt.json','utf8'));
const objects=JSON.parse(fs.readFileSync('data/i18n/content/objects/pt.json','utf8'));
const code=fs.readFileSync('js/ui/place-rounds-visual-collections.js','utf8');
const copy=x=>JSON.parse(JSON.stringify(x));
const kinds=['structures','historical_events','productions','competitions','destinations'];
const owners=[...new Set(kinds.flatMap(k=>Object.values(pack.collections[k]).map(x=>x.owner)))];
function make(place,dictionary=pack,language='pt'){
 const d=new JSDOM('<!doctype html><body><div id="placeCard" data-current-place-id="'+place.id+'"><div class="pc-body"><div class="pc-title-row"><h2 id="pcTitle"></h2></div><div class="pc-icons-quad"><div id="pcPeopleIcon" class="pc-round" hidden></div><div id="pcBadgesIcon" class="pc-round" hidden></div></div><div id="pcPeopleList"></div><div id="pcBadgesList"></div><div id="pcBrandsList"></div><div id="pcWorksList"></div><div id="pcCivicationStoreList"></div></div></div><button id="pcQuiz">Ta quiz</button></body>',{url:'https://history-go.test/',runScripts:'outside-only'}),w=d.window;
 let lang=language,calls=[];
 w.PLACES=[copy(place)];w.openPlaceCard=()=>{};w.HG_I18N={getLang:()=>lang};
 w.fetch=async url=>{calls.push(String(url));let p=String(url);assert.ok(['data/i18n/content/objects/pt.json','data/i18n/content/visual-collections/pt.json'].includes(p));return{ok:true,json:async()=>p.includes('/objects/')?objects:dictionary}};
 w.showPlaceCardRoundPopup=payload=>{w.lastPopup=payload};
 w.eval(code);w.document.dispatchEvent(new w.Event('DOMContentLoaded',{bubbles:true}));
 return {d,w,place:w.PLACES[0],calls,setLang:l=>{lang=l;w.dispatchEvent(new w.Event('hg:langchange'));}};
}
const sourcePlace=id=>JSON.parse(fs.readFileSync('data/runtime/place-open/'+id+'.json','utf8')).place;
test('reviewed 84 visual-collection rows render translated content by exact kind, source and owner, without mutating canonical place or provenance',async()=>{
 let seen=0;let counts={};
 for(const id of owners){const p=sourcePlace(id),h=make(p);try{
  await h.w.HGPlaceCardCollections.apply(h.place);
  for(const kind of kinds){
   for(const s of p[kind]??[]){
    const row=pack.collections[kind][s.id];assert.ok(row,s.id);assert.equal(row.owner,p.id);assert.deepEqual(row.source,s);
    const t=row.translation,item=h.w.HGPlaceCardCollections.getItems(h.place,kind).find(x=>x.id===s.id);
    assert.ok(item,s.id);assert.equal(item.title,t.title);assert.equal(item.description,t.description??t.desc);
    assert.equal(item.imageAlt,t.imageAlt);assert.equal(item.imageDisclosure,t.disclosure??t.editorialLimit);
    assert.equal(item.image,s.image);assert.equal(item.imageCredit,s.imageMeta.credit??'');
    assert.equal(item.imageLicense,s.imageMeta.license??'');assert.equal(item.imageLicenseUrl,s.imageMeta.licenseUrl??'');
    assert.deepEqual(copy(item.sourceUrls),s.source_urls);
    assert.equal(item.locale,'pt');
    if(t.period)assert.equal(item.period,t.period);
    if(h.w.HGPlaceCardCollections.getCategoryCollection(h.place)===kind){
     const rowEl=h.w.document.querySelector('#pcCategoryCollectionList [data-visual-round-item="'+s.id+'"]');
     assert.ok(rowEl,s.id);assert.equal(rowEl.querySelector('.pc-person-name').textContent,t.title);assert.equal(rowEl.querySelector('.pc-person-desc').textContent,t.description??t.desc);
     assert.equal(rowEl.querySelector('img').getAttribute('alt'),t.imageAlt);
     const wrapper=rowEl.parentElement;assert.equal(wrapper.dataset.visualLocale,"pt");assert.ok(wrapper.textContent.includes(t.disclosure??t.editorialLimit),s.id);const source=wrapper.querySelector('.pc-structure-source-link');assert(source,s.id);assert.equal(source.getAttribute('href'),s.imageMeta.sourceUrl??s.imageMeta.sourcePage??s.source_urls[0]);assert.equal(source.closest('button'),null);
     assert(wrapper.querySelector('.pc-structure-credit').textContent.includes(s.imageMeta.credit.replace(/^(?:foto|illustrasjon):\s*/i,'')),s.id);
     if(t.period)assert.equal(rowEl.querySelector('.pc-person-period').textContent,t.period);
     if(s.imageMeta.licenseUrl)assert.equal(wrapper.querySelector('.pc-structure-license-link').getAttribute('href'),s.imageMeta.licenseUrl);
    }
    counts[kind]=(counts[kind]||0)+1;seen++;
   }
  }
  assert.deepEqual(copy(h.place),p);assert.equal(h.calls.filter(x=>x.includes('/visual-collections/')).length,1);
 }finally{h.d.window.close()}}
 assert.equal(seen,84);assert.deepEqual(counts,{structures:16,historical_events:27,productions:20,competitions:19,destinations:2});
});
test('stale text, source, kind and wrong owner retain canonical text; NB does not download optional pack; PT→NB→PT recovers view',async()=>{
 const id=owners[0],p=sourcePlace(id),k=kinds.find(k=>(p[k]??[]).length),s=p[k][0],h=make(p);
 try{await h.w.HGPlaceCardCollections.apply(h.place);let get=()=>h.w.HGPlaceCardCollections.getItems(h.place,k).find(x=>x.id===s.id);
 assert.equal(get().title,pack.collections[k][s.id].translation.title);
 h.setLang('nb');await h.w.HGPlaceCardCollections.apply(h.place);assert.equal(get().title,s.title);
 h.setLang('pt');await h.w.HGPlaceCardCollections.apply(h.place);assert.equal(get().locale,'pt');
 for(const patch of [{title:s.title+'!'}, {source_urls:['https://example.test/new-source']},{imageMeta:{...s.imageMeta,credit:'changed'}}]){
  const wrong={...h.place,[k]:[{...s,...patch}]};let row=h.w.HGPlaceCardCollections.getItems(wrong,k).find(x=>x.id===s.id);assert.equal(row.title,wrong[k][0].title);assert.notEqual(row.locale,'pt');
 }
 let wrong={...h.place,id:'criciuma_wrong_owner'};assert.notEqual(h.w.HGPlaceCardCollections.getItems(wrong,k).find(x=>x.id===s.id).locale,'pt');
 const other=kinds.find(x=>x!==k);const wrongKind={...h.place,[k]:[],[other]:[s]};const wk=h.w.HGPlaceCardCollections.getItems(wrongKind,other).find(x=>x.id===s.id);assert.equal(wk.title,s.title);assert.notEqual(wk.locale,'pt');
 const alias={...h.place,[k]:[],buildings:[s]};assert.notEqual(h.w.HGPlaceCardCollections.getItems(alias,'structures').find(x=>x.id===s.id).locale,'pt');
 assert.equal(h.calls.filter(x=>x.includes('/visual-collections/')).length,1);
 }finally{h.d.window.close()}
 const nb=make(p,pack,'nb');try{await nb.w.HGPlaceCardCollections.apply(nb.place);assert.equal(nb.calls.length,0)}finally{nb.d.window.close()}
});
