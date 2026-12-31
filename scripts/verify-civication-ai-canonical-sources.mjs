// Read-only canonical source audit. A known place is not a confirmed event.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(ROOT,p),'utf8'));
const prefix='docs/civication/character-candidates-108';
const walking=new Set(['gåtur','rolig gåtur','spasertur','rolig spasertur','ettermiddagstur','kveldstur','søndagstur']);
const require=(ok,msg)=>{if(!ok)throw Error(msg);};
function blob(bytes){return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');}
export function audit(){
 const source=read(prefix+'.json'),proposals=read(prefix+'.place-proposals.json'),crosswalk=read(prefix+'.activity-crosswalk.json'),bindings=read(prefix+'.actor-bindings.json');
 const candidates=source.batches.flatMap(b=>b.people),candidateIds=new Set(candidates.map(p=>p.candidate_id));
 require(candidates.length===108&&candidateIds.size===108,'Population partition changed');
 const places=proposals.places.map(p=>{
  require(typeof p.source_path==='string'&&p.source_path.startsWith('data/places/')&&!p.source_path.includes('..'),'Invalid canonical place path');
  const raw=fs.readFileSync(path.join(ROOT,p.source_path)),v=JSON.parse(raw);
  require(v.id===p.place&&Number.isFinite(v.lat)&&Math.abs(v.lat)<=90&&Number.isFinite(v.lon)&&Math.abs(v.lon)<=180,'Invalid canonical geometry: '+p.place);
  const sha=blob(raw);
  return {id:v.id,name:v.name,sourcePath:p.source_path,sourceBlobSha:sha,unchanged:sha===p.source_blob_sha,lat:v.lat,lon:v.lon,coordinateStatus:v.coordStatus??'unknown',availabilityVerified:false};
 });
 const byPlace=new Map(places.map(p=>[p.id,p])),byRoutine=new Map(crosswalk.rows.map(r=>[r.routine_id,r]));
 require(byPlace.size===places.length&&byRoutine.size===crosswalk.rows.length,'Duplicate canonical place or routine');
 const rows=proposals.rows.map(r=>{
  const q=byRoutine.get(r.routine_id);
  require(q&&q.candidate_id===r.candidate_id&&q.activity===r.activity&&candidateIds.has(r.candidate_id),'Routine mismatch: '+r.routine_id);
  const options=r.place_options??[];
  require(options.every(id=>byPlace.has(id)),'Unrecognized canonical place');
  const pilot=r.status==='place_proposed'&&r.location_category_id==='park'&&walking.has(r.activity)&&options.length===1&&(options[0]==='st_hanshaugen_park'&&r.activity!=='søndagstur'||options[0]==='sognsvann'&&r.activity==='søndagstur');
  require(q.activation_status==='blocked'&&q.confirmed_occurrences.length===0&&r.confirmed_occurrences.length===0,'Review new activation evidence: '+r.routine_id);
  return {routineId:r.routine_id,candidateId:r.candidate_id,activity:r.activity,placeOptions:options,reviewReason:q.reason,authoredWalkPilot:pilot,canonicalActivityConfirmed:false,executionAllowed:false};
 });
 require(new Set(rows.map(r=>r.routineId)).size===rows.length&&rows.length===crosswalk.rows.length,'Routine partition mismatch');
 const blockedByReason={};for(const r of rows)blockedByReason[r.reviewReason]=(blockedByReason[r.reviewReason]??0)+1;
 return {version:1,status:'canonical_source_audit_only',counts:{candidates:candidates.length,roleBindings:bindings.bindings.length,held:bindings.held.length,places:places.length,unchangedPlaces:places.filter(p=>p.unchanged).length,verifiedCoordinates:places.filter(p=>['verified','verified_geometry'].includes(p.coordinateStatus)).length,routines:rows.length,withPlaces:rows.filter(r=>r.placeOptions.length).length,withoutPlaces:rows.filter(r=>!r.placeOptions.length).length,authoredWalkPilot:rows.filter(r=>r.authoredWalkPilot).length,confirmedActivities:0,activated:0},blockedByReason,places,rows};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(audit(),null,2));
