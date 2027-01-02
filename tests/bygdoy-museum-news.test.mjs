import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const expected={
 norsk_folkemuseum:{
  norsk_folkemuseum_news_lek_20260625:['2026-06-25','https://norskfolkemuseum.no/nesten-5-millioner-fra-sparebankstiftelsen-til-ny-barneutstilling-pa-norsk-folkemuseum'],
  norsk_folkemuseum_news_bargolokta_20270122:['2027-01-22','https://norskfolkemuseum.no/Samisk-kultur']
 },
 norsk_maritimt_museum:{
  norsk_maritimt_museum_news_undervannsarkeologi_20261126:['2026-11-26','https://marmuseum.no/prosjekt.-ny-undervannsarkeologisk-utstilling']
 }
};
for(const [placeId,entries] of Object.entries(expected))test(placeId+' dated source-based news separate from history',()=>{
 const rows=JSON.parse(fs.readFileSync('data/leksikon/places/oslo/historie/leksikon_'+placeId+'.json','utf8'));
 assert.ok(rows.some(r=>r.place_id===placeId && r.type!=='news_note'));
 for(const [id,[date,url]] of Object.entries(entries)){
  const notes=rows.filter(x=>x.id===id);
  assert.equal(notes.length,1,id);
  const row=notes[0];
  assert.equal(row.place_id,placeId);
  assert.equal(row.date,date);
  assert.equal(row.type,'news_note');
  assert.equal(row.verifiedAt,'2027-01-02');
  assert.equal(row.sources[0].url,url);
  assert.ok(row.summary.one_liner.length>80);
  assert.ok(row.popupDesc.length>120);
  if(date==='2027-01-22'){assert.equal(row.status,'upcoming');assert.equal(row.date_type,'event');}
 }
});
