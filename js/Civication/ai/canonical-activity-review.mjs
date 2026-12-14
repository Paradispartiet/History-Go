// 9B: Canonical place audit and review-only routine options. No actual presence,
// opening hours, bookings, invitations, travel or spending are inferred.
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o??{},k);
const text=x=>typeof x==='string'&&x.trim().length>0;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const coord=(n,max)=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=max;
function unique(rows,key){const m=new Map();for(const r of rows){const k=r[key];if(!text(k)||m.has(k))throw Error('Duplicate or missing '+key);m.set(k,r);}return m;}
export function reviewCanonicalActivities({proposals,crosswalk,placeEvidence}){
 if(!Array.isArray(proposals?.places)||!Array.isArray(proposals?.rows)||crosswalk?.schema!=='civication_population_activity_crosswalk_v1'||!Array.isArray(crosswalk.rows)||!Array.isArray(crosswalk.reviewed_venues)||!Array.isArray(crosswalk.reviewed_activity_types)||!Array.isArray(placeEvidence))throw Error('Invalid review inputs');
 const places=unique(proposals.places,'place'),evidence=unique(placeEvidence,'placeId'),bindings=unique(proposals.rows,'routine_id'),rows=unique(crosswalk.rows,'routine_id'),venues=unique(crosswalk.reviewed_venues,'id'),types=unique(crosswalk.reviewed_activity_types,'kind');
 if(bindings.size!==rows.size||[...bindings.keys()].some(id=>!rows.has(id)))throw Error('Routine partition mismatch');
 const verified=new Set();
 const placeRows=[...places.values()].map(p=>{
  const e=evidence.get(p.place);
  const ok=e?.sourcePath===p.source_path&&e?.blobSha===p.source_blob_sha&&e?.record?.id===p.place&&coord(e.record.lat,90)&&coord(e.record.lon,180);
  if(ok)verified.add(p.place);
  return {placeId:p.place,sourcePath:p.source_path,blobSha:e?.blobSha??null,identityVerified:ok,accessVerified:false};
 });
 const routines=[...rows.values()].map(r=>{
  const b=bindings.get(r.routine_id);
  if(r.candidate_id!==b.candidate_id||r.activity!==b.activity||!Array.isArray(b.place_options)||!Array.isArray(r.reviewed_venue_options)||!int(r.duration_minutes)||r.duration_minutes===0)throw Error('Routine evidence mismatch');
  const placeIds=[...new Set(b.place_options.filter(id=>verified.has(id)))];
  const t=types.get(r.proposed_kind);
  const options=t&&t.activities.includes(r.activity)&&int(t.duration)&&t.duration>0&&t.duration===r.target_duration_minutes&&t.duration<=r.duration_minutes&&['duration_mismatch','requires_runtime_validation'].includes(r.reason)?[...new Set(r.reviewed_venue_options)].filter(id=>{
   const v=venues.get(id);return placeIds.includes(id)&&v?.type===t.type&&v.locationId==='place:'+id&&v.blob===places.get(id)?.source_blob_sha;
  }).map(id=>({placeId:id,kind:t.kind,durationMinutes:t.duration,partial:t.duration<r.duration_minutes})):[]; 
  return {candidateId:r.candidate_id,routineId:r.routine_id,activity:r.activity,placeIds,options,status:options.length?'review_only':placeIds.length?'place_only':'unresolved',originalReason:r.reason,activationAllowed:false,confirmedPresence:false};
 });
 const counts={places:placeRows.length,verifiedPlaces:verified.size,routines:routines.length,reviewOptions:routines.filter(r=>r.options.length).length,placeOnly:routines.filter(r=>r.status==='place_only').length,unresolved:routines.filter(r=>r.status==='unresolved').length,activated:0};
 return {version:1,counts,places:placeRows,routines};
}
// Fysen rows are already sanitized by the existing public-menu adapter. This
// evaluates a price quote only, never kitchen service or access.
export function menuQuoteForReview(row,{restaurantId,nowMs}={}){
 if(!text(restaurantId)||!Number.isFinite(nowMs)||row?.restaurant?.id!==restaurantId||row.restaurant.city!=='Oslo'||!text(row.dish?.name)||row.dish.currency!=='NOK'||row.dish.priceKind!=='exact'||!int(row.dish.priceMinor)||row.dish.priceMinor>5000000)return null;
 const seen=Date.parse(row.menu?.observedAt),checked=Date.parse(row.menu?.lastCheckedAt),until=Date.parse(row.menu?.freshUntil);
 if(![seen,checked,until].every(Number.isFinite)||seen>checked||checked>nowMs||until<=nowMs)return null;
 let source;try{source=new URL(row.menu.sourceUrl);}catch{return null;}
 if(source.protocol!=='https:'||source.username||source.password)return null;
 return {restaurantId,dish:row.dish.name,priceOre:row.dish.priceMinor,currency:'NOK',sourceUrl:source.href,checkedAt:row.menu.lastCheckedAt,freshUntil:row.menu.freshUntil,status:'price_review_only',kitchenOpen:false,accessVerified:false,activationAllowed:false};
}
