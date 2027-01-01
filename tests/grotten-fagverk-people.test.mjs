import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const j=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const pid='grotta',cp='data/places/litteratur/oslo/places_litteratur/grotta.json',rp=id=>'data/runtime/place-open/'+id+'.json';
const place=j(cp),full=j(rp(pid)),registry=j('data/fagverk/fagverk_registry.json').placeLinks,les=j('data/runtime/lesespor-all.json'),owner=j('data/lesespor/oslo/lesespor_oslo_litteratur.json').items;
const people=j('data/people/litteratur/oslo/people_litteratur_oslo.json'),p=id=>people.find(x=>x.id===id),rels=j('data/relations.json');
const images=[['bilder/places/Grotten.JPG','45b1c1266e0ceb641135cdf6a53a2f71bc94040ea106fc381c522c7b9203527e'],['bilder/kort/places/grotta.PNG','2f6cd4aefc642e8819c9bce805525ea8204b5056c5398514507780155cea0ba8'],['bilder/kart/steder/grotta-v1.webp','c5a9fdd049a8dda2606f6eede71a3c44b31e97147c4f8d3eaafe9005d071b5d8']];
test('Grotten gains full source-grounded Fagverk, separating home, alteration, national honour and privacy',()=>{
 const f=place.fagverk;assert.equal(f?.level,'full');assert.equal(registry[pid].level,'full');assert.deepEqual(full.place.fagverk,f);assert.deepEqual([f.lenses.length,f.guiding_questions.length,f.observable_traces.length],[5,6,4]);
 assert.equal(f.article.join(' ').split(/\s+/).length,630);
 assert.match(f.article.join(' '),/1841.*1845.*Linstow.*ikke.*1847–48.*1922.*1924.*1946.*1981.*2011.*ikke.*adgang/s);
 assert(f.source_urls.every(u=>place.externalLinks.some(x=>x.url===u&&x.label)));
 assert.deepEqual(full.place.externalLinks,place.externalLinks);
 const l=les.filter(x=>x.place_ids.includes(pid));assert.equal(l.length,6);assert.deepEqual(full.lesespor,l);
 for(const x of l){assert.equal(x.rights,'link_only');assert.equal(x.curation_status,'approved');assert(f.source_urls.includes(x.url));assert.deepEqual(owner.find(y=>y.id===x.id),x);}
});
test('Grotten People shows only source-backed residents already represented in the person catalogue',()=>{
 assert.deepEqual(full.people.map(x=>x.id).sort(),['arnulf_overland','henrik_wergeland','jon_fosse']);
 assert.equal(full.relations.length,3);
 for(const r of full.relations){assert.ok(r.label&&r.why&&r.source==='https://snl.no/Grotten');assert.equal(r.ui?.contextualTeaser,true,'source-backed context visible beside People circle');assert.ok(!r.id.startsWith('mig_'));assert.deepEqual(rels.find(x=>x.id===r.id),r);}
 assert.equal(p('henrik_wergeland').placeId,pid);assert.ok(p('henrik_wergeland').places.includes('var_frelsers_gravlund'));assert.ok(p('henrik_wergeland').source_urls.includes('https://snl.no/Henrik_Wergeland'));
 assert.match(p('jon_fosse').popupDesc,/tildelt.*2011.*2023/s);
});
test('Bjerke and Hagerup false Grotten ties removed; verified people links and cards preserved',()=>{
 const b=p('andre_bjerke'),h=p('inger_hagerup'),w=p('henrik_wergeland');
 assert.deepEqual(b.places,['vestre_gravlund','nasjonalbiblioteket']);assert.equal(b.placeId,'vestre_gravlund');assert.ok(b.source_urls.includes('https://snl.no/Andr%C3%A9_Bjerke'));
 assert.deepEqual(h.places,['inger_hagerups_plass']);assert.equal(h.placeId,'inger_hagerups_plass');assert.ok(h.source_urls.includes('https://oslobyleksikon.no/side/Inger_Hagerups_plass'));
 assert(!rels.some(r=>['andre_bjerke','inger_hagerup'].includes(r.person)&&['grotta','grotten_utsikt'].includes(r.place)));
 for(const id of b.places){const v=j(rp(id));assert.ok(v.people.some(x=>x.id===b.id));assert.ok(v.relations.some(r=>r.person===b.id&&r.source&&r.ui?.contextualTeaser===true));}
 const v=j(rp('inger_hagerups_plass'));assert.ok(v.people.some(x=>x.id===h.id));assert.ok(v.relations.some(r=>r.person===h.id&&r.source&&r.ui?.contextualTeaser===true));
 assert(!w.places.includes('voienvolden'));assert(!j(rp('voienvolden')).people.some(x=>x.id===w.id));assert.match(w.popupDesc,/Kristiansand.*Eidsvoll.*Grotten/s);
 assert.deepEqual([b.image,b.cardImage,h.image,h.cardImage],['bilder/people/Andre_Bjerke.JPG','bilder/kort/people/andre_bjerke.PNG','bilder/people/inger_hagerup.JPG','bilder/kort/people/inger_hagerup.PNG']);
});
test('existing Grotten images, approved map, identity and display anchor unchanged',()=>{
 assert.deepEqual([place.lat,place.lon,place.r],[59.918721365539604,10.731257963441367,60]);assert.equal(place.coordRole,'display_marker');assert.equal(place.coordStatus,'verified');
 for(const [file,digest] of images)assert.equal(sha(file),digest,file);
 const maps=j('data/places/map-logos.json');assert.ok(maps.approved.some(x=>x.placeId===pid&&x.src===images[2][0]));
 assert.equal(place.image,images[0][0]);assert.equal(place.cardImage,images[1][0]);for(const k of ['id','lat','lon','r','coordRole','coordStatus','image','cardImage'])assert.equal(full.place[k],place[k]);
});

test('source-backed Bjerke archive relation is projected in every existing Nasjonalbiblioteket epoch row',()=>{
 const e=j('data/epoker/epoke-place-index.json');
 const rows=['epochs','parallel_tracks'].flatMap(k=>Object.values(e.domains.historie[k]).flatMap(g=>g.places)).filter(p=>p.place_id==='nasjonalbiblioteket');
 assert.ok(rows.length>=5);assert(rows.every(p=>p.connections.person_ids.includes('andre_bjerke')));
});

test('Civication light People projection matches corrected catalogue entries',()=>{
 const c=j('data/Civication/historyPeople_index.json').categories.litteratur;
 for(const id of ['andre_bjerke','jon_fosse','henrik_wergeland','inger_hagerup']){const q=c.find(x=>x.id===id),s=p(id);assert.equal(q.placeId,s.placeId);assert.equal(q.desc,s.desc);assert.equal(q.image,s.image);assert.equal(q.cardImage,s.cardImage);}
});
test('existing Vestre gravlund quiz context registers the new source-backed relation, without changing question plan',()=>{
 const q=j('data/quiz/production_context/historie/vestre_gravlund.json'),r=rels.filter(x=>x.place==='vestre_gravlund');
 assert.equal(r.length,1);assert.equal(r[0].person,'andre_bjerke');const selection=JSON.stringify(r);
 assert.deepEqual(q.source_files.relations,[{path:'data/relations.json',matches:1,selection_bytes:Buffer.byteLength(selection,'utf8'),selection_sha256:crypto.createHash('sha256').update(selection).digest('hex')}]);
 assert.deepEqual(q.story_units,[{type:'relation',id:r[0].id,source_file:'data/relations.json',summary:r[0].why}]);
});

test('Civication literature scenario pool follows the same corrected People place links',()=>{
 const d=j('data/Civication/scenarioPeople/generated/litteratur.json'),pool=d.people_pool.existing_place_people;
 for(const id of ['andre_bjerke','henrik_wergeland','inger_hagerup','jon_fosse'])assert.equal(pool.find(x=>x.person_id===id).place_id,p(id).placeId);
});
