import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const read = p => JSON.parse(fs.readFileSync(p,'utf8'));
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const arr = x => Array.isArray(x) ? x : [];
const norm = x => String(x??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ø/g,'o').replace(/æ/g,'ae').replace(/[^a-z0-9]+/g,' ').trim();
const title = x => norm(String(x??'').replace(/\s*\((?:ft\.?|feat\.?)[^)]*\)/ig,'').replace(/\s+(?:ft\.?|feat\.?)\s+.*$/i,''));
const stage = 'reports/place-production/parkteatret-collections-staging-20261215.json';
const handoff = 'reports/place-production/parkteatret-music-identity-handoff-20261216.json';
const review = 'reports/place-production/parkteatret-graphics-review/review.json';
const m = read('data/places/manifest.json'), idx = read('data/places/places_index.json');
const s = read(stage), h = read(handoff), v = read(review);
const candidates = [...h.preview.tracks,...h.preview.releases];
assert.equal(candidates.length,29);
assert.equal(new Set(candidates.map(x=>x.proposedId)).size,29);
const source = 'places/musikk/oslo/places_musikk/parkteatret.json';
assert.equal(m.files.filter(x=>x===source).length,1);
assert.equal(idx.filter(x=>x.id==='parkteatret').length,1);
const fields = ['works','productions','publications','artworks','books','texts','songs','albums','films','series','performances','releases','tracks'];
const profiles = ['music_profile','music','literature_profile','film_profile','stage_profile','media_profile','subculture_profile','art_profile'];
const inventory=[], records=[], errors=[];
for(const rel of m.files){
 const file=path.join('data',rel);
 try{
  const p=read(file);
  if(!p || Array.isArray(p) || typeof p.id!=='string') throw Error('not a single canonical place');
  inventory.push({file,id:p.id,sha256:hash(file)});
  for(const [owner,keys,prefix] of [[p,fields.filter(x=>x!=='tracks'),''],...profiles.map(k=>[p[k],fields,k+'.'])]){
   if(!owner) continue;
   for(const k of keys) for(const [index,x] of arr(owner[k]).entries()){
    if(typeof x==='string') records.push({file,placeId:p.id,field:prefix+k,index,id:x,title:x,artist:null});
    else if(x && typeof x==='object') records.push({file,placeId:p.id,field:prefix+k,index,id:x.id||x.slug||x.key||null,title:x.title||x.name||x.label||null,artist:x.artist||x.artists||x.creator||x.author||null});
   }
  }
 }catch(e){errors.push({file,error:String(e)});}
}
const candidatesReport=candidates.map(c=>({candidateId:c.candidateId,proposedId:c.proposedId,title:c.title,artist:c.artist,kind:c.kind,matches:records.filter(r=>norm(r.id)===norm(c.proposedId)||norm(r.id)===norm(c.candidateId)||title(r.title)===title(c.title))}));
const graphics=candidates.map(c=>{
 const file=c.imageCandidate?.path;
 const row=v.rows.find(r=>r.id===c.candidateId);
 const exists=!!file&&fs.existsSync(file);
 return {candidateId:c.candidateId,file,exists,hashMatch:exists&&!!row&&hash(file)===row.svgSha256,rendered:row?.rendered===true,visualApproved:false};
});
const slots=h.preview.tracks.map(t=>[t.releaseProposedId,t.editionMetadata?.trackNumber]);
const report={schema:'history_go_parkteatret_phase185_audit_v1',head:process.env.GITHUB_SHA||null,scope:'All manifest-listed canonical place sources and runtime production arrays; not an external recording database or all branches',manifestFiles:m.files.length,filesRead:inventory.length,errors,uniquePlaceIds:new Set(inventory.map(x=>x.id)).size,inventory,productionRows:records.length,comparisons:candidates.length*records.length,candidates:candidatesReport,graphics,graphicsHashMatches:graphics.filter(x=>x.hashMatch).length,reviewStagingHashMatch:hash(stage)===v.stagingSha256,recordingSlotsUnique:new Set(slots.map(JSON.stringify)).size,canonicalIdsAllocated:0,visualApprovalCount:0,activated:false};
fs.mkdirSync('parkteatret-phase185',{recursive:true});
fs.writeFileSync('parkteatret-phase185/music-identity-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({manifestFiles:report.manifestFiles,filesRead:report.filesRead,errors:errors.length,productionRows:report.productionRows,comparisons:report.comparisons,possibleMatches:candidatesReport.filter(x=>x.matches.length).length,graphicsHashMatches:report.graphicsHashMatches,reviewStagingHashMatch:report.reviewStagingHashMatch}));
assert.equal(errors.length,0,'unread canonical place sources');
assert.equal(report.uniquePlaceIds,inventory.length,'duplicate place ID');
assert.equal(report.graphicsHashMatches,29,'graphic review hashes changed');
