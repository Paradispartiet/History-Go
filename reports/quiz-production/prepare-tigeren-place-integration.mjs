// Tigeren: prepare exact place and EN replacements and claim/hash data.
// Read-only by default; --stage writes candidate files under reports only.
// Does not mark production approved or alter canonical runtime files.
import fs from 'node:fs';
import crypto from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const assert=(v,m)=>{if(!v)throw Error(m)};
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const blob=p=>{const b=fs.readFileSync(p);return crypto.createHash('sha1').update('blob '+b.length+'\\0'.replace('\\0','\0')).update(b).digest('hex')};
const normalize=v=>String(v||'').replace(/\r\n/g,'\n').replace(/[ \t]+/g,' ').trim();
const payload=p=>({name:normalize(p.name),desc:normalize(p.desc),popupDesc:normalize(p.popupDesc||p.popupdesc)});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const p=read('reports/quiz-production/tigeren-place-text-translation-staged-20261204.json');
const source=read(p.source_path);
const en=read(p.proposed_translation.destination);
assert(source.id==='tigeren'&&source.category==='by'&&source.name===p.proposed_place_fields.name,'Wrong place identity');
assert(blob(p.source_path)===p.base_place_blob,'Place changed since editorial review; rebase required');
assert(en.tigeren&&en.tigeren._sourceHash==='340103629d3fbcca','Existing EN entry changed; rebase required');
const next={...source,...p.proposed_place_fields};
const nextEn={...p.proposed_translation.entry,_sourceHash:hash(JSON.stringify(payload(next))).slice(0,16),_status:'machine_translated'};
const locations={visit:'Tigeren på Jernbanetorget: gave, motiv og plassering',donor:'Tigeren i Tigerstaden: dyrestudier, gave og avduking',lex:'Tigerstaden: opphav og byjubileum',snl:'Tigerstaden: litterær forbindelse'};
const kinds={visit:'official',donor:'primary',lex:'institutional',snl:'institutional'};
const coverage={desc:[],popupDesc:[]};
const claims=p.sentence_evidence.map(s=>{
 const id='claim_tigeren_place_'+s.field.toLowerCase()+'_'+s.sentence;
 const [first,...rest]=s.source_ids;
 assert(p.sources[first]&&rest.every(k=>p.sources[k]),'Unknown source');
 coverage[s.field].push({sentence:s.sentence,claimIds:[id]});
 return {id,claim:s.statement,sourceUrl:p.sources[first],sourceLocation:locations[first],sourceType:kinds[first],verifiedAt:'2026-12-04',status:'verified',claimKind:'ordinary',evidenceMode:'explicit',temporalStatus:s.field==='popupDesc'&&s.sentence>=10?'current':s.field==='desc'&&s.sentence===2?'current':'historical',...(rest.length?{independentSourceUrls:rest.map(k=>p.sources[k])}:{})};
});
for(const f of ['desc','popupDesc']){
 const sentences=p.sentence_evidence.filter(s=>s.field===f);
 assert(sentences.every((s,i)=>s.sentence===i+1),'Non-contiguous coverage');
 assert(normalize(next[f]).replace(/\n+/g,' ')===sentences.map(s=>s.statement).join(' '),'Sentence text drift: '+f);
}
assert(claims.length===13&&new Set(claims.map(c=>c.id)).size===13,'Claim inventory drift');
assert(!/Godt mot/.test(next.desc+next.popupDesc),'Old poem title remains');
for(const k of Object.keys(source))if(!['desc','popupDesc','name'].includes(k))assert(equal(next[k],source[k]),'Unrelated place field changed: '+k);
const nextMap={...en,tigeren:nextEn};
assert(Object.keys(nextMap).length===Object.keys(en).length,'Translation count drift');
for(const k of Object.keys(en))if(k!=='tigeren')assert(equal(nextMap[k],en[k]),'Unrelated translation changed: '+k);
const packet={status:'candidate_pending_canonical_validator_and_editorial_closeout',placeId:'tigeren',placeFile:p.source_path,schemaVersion:'4.2',validatorVersion:'4.2.1',identity:{status:'resolved',represents:'Elena Engelsens bronsetiger på Jernbanetorget foran Oslo S.',period:'2000–',excludes:['Jernbanetorget som helhet','Fiktive personifiseringer av tigeren']},metadataSnapshot:{name:next.name,year:next.year,category:next.category,coordinates:{lat:next.lat,lon:next.lon}},textHashes:{algorithm:'sha256',desc:hash(next.desc),popupDesc:hash(next.popupDesc)},claims,sentenceCoverage:coverage,translation:{destination:p.proposed_translation.destination,entry:nextEn},unrelatedEnglishEntries:Object.keys(en).length-1,remaining:['Separate final factual and editorial review; canonical production validator; quiz-readiness and completion fields.','Apply the source, production packet and EN entry together, regenerate place-open and place index.','Quiz translation requires a separate runtime contract.']};
console.log(JSON.stringify({textHashes:packet.textHashes,englishSourceHash:nextEn._sourceHash,claims:claims.length,coverage:coverage.desc.length+coverage.popupDesc.length,unrelatedEnglishEntries:packet.unrelatedEnglishEntries},null,2));
if(process.argv.length===2)console.log('PASS: preflight only');
else if(process.argv.length===3&&process.argv[2]==='--stage'){
 const out='reports/quiz-production/tigeren-place-integration-candidate-20261204.json';
 fs.writeFileSync(out,JSON.stringify({packet,placeFields:p.proposed_place_fields},null,2)+'\n');
 console.log('Wrote '+out+'; canonical files unchanged.');
}else throw Error('Usage: node reports/quiz-production/prepare-tigeren-place-integration.mjs [--stage]');
