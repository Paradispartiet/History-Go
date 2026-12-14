#!/usr/bin/env node
// PR-only disposable Place activation probe. Never modifies tracked source Places or publishes.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {validatePeopleClaimsDocument,splitSentences} from "../tools/audit-people-profile-canonical.mjs";
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const MANIFEST="data/places/manifest.json",INDEX="data/places/places_index.json";
const specs=[["by","bentsebrua"],["by","grunerbrua"],["by","voyenbrua"],["by","sagene_brannstasjon"],["utdanning","bjoelsen_skole"],["historie","sagene_folkebad"],["religion","sagene_kirke"]];
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),"utf8"));
const exists=f=>fs.existsSync(path.join(ROOT,f));
const digest=f=>createHash("sha256").update(fs.readFileSync(path.join(ROOT,f))).digest("hex");
const ensure=(x,m)=>{if(!x)throw Error(m)};
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const canonical=x=>JSON.stringify(stable(x));
const fileFor=(cat,id)=>"places/"+cat+"/oslo/"+id+"/"+id+".json";
const payloadFor=id=>"data/runtime/place-open/"+id+".json";
function run(args){
 const x=spawnSync("npm",args,{cwd:ROOT,encoding:"utf8",maxBuffer:10*1024*1024});
 return {command:["npm",...args],status:x.status,stdout:x.stdout?.slice(-8000),stderr:x.stderr?.slice(-8000),error:x.error?.message};
}
export function checkIndex(before,after,targets){
 const targetIds=new Set(targets.map(x=>x.id)),oldIds=new Set(before.map(x=>x.id)),counts=new Map();
 for(const row of after)counts.set(row.id,(counts.get(row.id)||0)+1);
 const priorById=new Map(before.map(x=>[x.id,x]));
 const newIds=after.filter(x=>!oldIds.has(x.id)).map(x=>x.id);
 const missing=before.filter(x=>!counts.has(x.id)).map(x=>x.id);
 // Compare every prior row as an ordered sequence, including any legacy duplicate rows.
 const unchanged=canonical(after.filter(x=>oldIds.has(x.id)))===canonical(before);
 return {oldRows:before.length,newRows:after.length,added:newIds,missing,priorRowsUnchanged:unchanged,collisions:targets.filter(x=>priorById.has(x.id)||counts.get(x.id)!==1).map(x=>x.id),unexpectedAdded:newIds.filter(id=>!targetIds.has(id)),missingTargets:targets.filter(x=>!newIds.includes(x.id)).map(x=>x.id)};
}

// Audit the stronger curated content gate with a temporary registry overlay.
// No source-level approval is implied; restore source bytes even on failure.
function probeFagverk(targets){
 const registryPath="data/fagverk/fagverk_registry.json";
 const registry=read(registryPath),originals=new Map();
 const save=(relative,value)=>{
  const full=path.join(ROOT,relative);
  if(!originals.has(relative))originals.set(relative,fs.readFileSync(full));
  fs.writeFileSync(full,JSON.stringify(value,null,2)+"\n");
 };
 const result={status:"temporary_curated_gate_only",publication_allowed:false,targets:targets.map(t=>t.id),existingRegistryLinks:Object.keys(registry.placeLinks||{}).length};
 try{
  ensure(registry.placeLinks&&typeof registry.placeLinks==="object","Fagverk registry missing");
  for(const t of targets){
   const p=read("data/"+t.file),fv=p.fagverk;
   ensure(fv?.schema==="history_go_place_fagverk_v2"&&fv.status==="in_production"&&!registry.placeLinks[t.id],"unexpected Fagverk state "+t.id);
   // Run the real curated quality gate, not the weaker in-production branch.
   p.fagverk={...fv,status:"curated"};
   registry.placeLinks[t.id]={sourceFile:t.file,field:"fagverk",schema:fv.schema,level:fv.level,status:"curated"};
   save("data/"+t.file,p);
  }
  save(registryPath,registry);
  const x=spawnSync(process.execPath,["scripts/audit-fagverk-place-pages.mjs"],{cwd:ROOT,encoding:"utf8",maxBuffer:10*1024*1024});
  result.audit={status:x.status,stdout:x.stdout?.slice(-8000),stderr:x.stderr?.slice(-12000),error:x.error?.message};
  result.passed=x.status===0;
 }catch(e){result.passed=false;result.error=e.message}
 finally{for(const [relative,bytes] of originals)fs.writeFileSync(path.join(ROOT,relative),bytes)}
 result.sourceRestored=targets.every(t=>digest("data/"+t.file)===t.sourceHash);
 return result;
}


const PEOPLE_MANIFEST="data/people/manifest.json", PEOPLE_INDEX="data/Civication/historyPeople_index.json", ATTRIBUTIONS="data/people/people_image_attributions.json";
const peopleSpecs=[
 ["by","sagene_brannstasjon","balthazar_lange"],
 ["religion","sagene_kirke","christian_furst"],
 ["utdanning","bjoelsen_skole","ove_ekman"],
 ["religion","sagene_kirke","christen_brun"]
];
export function checkPeopleDelta(before,after,expectedIds){
 const target=new Set(expectedIds),old=Object.values(before.categories).flat(),next=Object.values(after.categories).flat(),oldIds=new Set(old.map(x=>x.id));
 const added=next.filter(x=>!oldIds.has(x.id)).map(x=>x.id).sort();
 const oldUnchanged=canonical(next.filter(x=>oldIds.has(x.id)))===canonical(old);
 const duplicates=next.filter((x,i)=>next.findIndex(y=>y.id===x.id)!==i).map(x=>x.id);
 return {before:old.length,after:next.length,added,oldUnchanged,duplicates,passed:oldUnchanged&&!duplicates.length&&expectedIds.every(id=>!oldIds.has(id))&&added.length===target.size&&added.every(id=>target.has(id))&&after.person_count===next.length};
}
export function compareAttributions(before,after){
 const key=x=>JSON.stringify([x.personId,x.file]);
 const prior=new Map(before.map(x=>[key(x),x])),next=new Map(after.map(x=>[key(x),x]));
 const missing=before.filter(x=>!next.has(key(x))).map(x=>({personId:x.personId,file:x.file}));
 const added=after.filter(x=>!prior.has(key(x))).map(x=>({personId:x.personId,file:x.file}));
 const changed=after.filter(x=>prior.has(key(x))&&canonical(prior.get(key(x)))!==canonical(x)).map(x=>({personId:x.personId,file:x.file}));
 const unique=prior.size===before.length&&next.size===after.length;
 return {before:before.length,after:after.length,missing,added,changed,unique,identical:unique&&!missing.length&&!added.length&&!changed.length};
}
// Run inside the temporary Place manifest overlay, never in production.
// Source readiness is intentionally not promoted: this checks integration only.
function probePeople(targets,oldPayloadHashes){
 const manifest=read(PEOPLE_MANIFEST),before=read(PEOPLE_INDEX),original=fs.readFileSync(path.join(ROOT,PEOPLE_MANIFEST)),beforeAttr=read(ATTRIBUTIONS),originalAttributions=fs.readFileSync(path.join(ROOT,ATTRIBUTIONS));
 const result={status:"temporary_people_manifest_probe",publication_allowed:false,targets:[],commands:[]};
 const checked=(args)=>{const r=run(args);result.commands.push(r);ensure(r.status===0,args.join(" ")+" failed")};
 try{
  const index=read(INDEX),people=[];
  for(const [category,placeId,id] of peopleSpecs){
   const rel="people/"+category+"/oslo/"+placeId+"/"+id+".json",person=read("data/"+rel);
   const claimFile="data/people/claims/"+category+"/oslo/"+placeId+"/"+id+".claims.json",claims=read(claimFile);
   ensure(person.id===id&&person.category===category&&person.placeId===placeId&&person.places.includes(placeId),"People identity/anchor "+id);
   ensure(index.some(x=>x.id===placeId)&&targets.some(x=>x.id===placeId),"inactive place "+placeId);
   ensure(!manifest.files.includes(rel)&&claims.person_id===id&&claims.profile_file==="data/"+rel,"existing manifest or claim mismatch "+id);
   ensure(claims.completion.fact_review==="passed"&&claims.completion.editorial_review==="passed","review missing "+id);
   if(person.image)ensure(exists(person.image)&&person.image===person.cardImage&&person.imageMeta?.sourcePage&&person.imageMeta?.licenseUrl,"portrait provenance "+id);
   else ensure(!person.cardImage,"orphan cardImage "+id);
   people.push({id,rel,person,claims,claimFile});
  }
  result.targetClaimValidation=people.map(x=>{
   const errors=validatePeopleClaimsDocument(x.claims,x.person,{claimsPath:x.claimFile});
   for(const field of ["desc","popupDesc"]){
    const mappings=x.claims.sentence_claim_map[field]||[];
    if(mappings.length!==splitSentences(x.person[field]).length)errors.push(field+" coverage mismatch");
   }
   return {id:x.id,errors};
  });
  ensure(result.targetClaimValidation.every(x=>!x.errors.length),"target People claims failed");
  // Preserve the full repository gate, but collect downstream disposable
  // integration diagnostics even if unrelated profiles fail that gate.
  const fullAudit=run(["run","audit:people-profile-canonical"]);
  result.commands.push(fullAudit);
  result.fullRepositoryClaimsPassed=fullAudit.status===0;
  const anchorBaseline=run(["run","audit:people-of-places"]);
  result.commands.push(anchorBaseline);
  const baselineReport=read("reports/people-of-places-status.json");
  result.anchorBaseline={status:anchorBaseline.status,summary:baselineReport.summary,weakAnchors:baselineReport.peopleWithoutStrongAnchor};
  // First regenerate using the unchanged People manifest, distinguishing
  // inherited attribution drift from any regression caused by these four candidates.
  checked(["run","people:images:attributions:write"]);
  const regeneratedBaseline=read(ATTRIBUTIONS);
  result.attributionBaseline=compareAttributions(beforeAttr,regeneratedBaseline);
  manifest.files.push(...people.map(x=>x.rel));
  fs.writeFileSync(path.join(ROOT,PEOPLE_MANIFEST),JSON.stringify(manifest,null,2)+"\n");
  checked(["run","civication:history-people:build"]);
  checked(["run","civication:history-people:check"]);
  result.indexDelta=checkPeopleDelta(before,read(PEOPLE_INDEX),people.map(x=>x.id));
  ensure(result.indexDelta.passed,"Civication index preservation");
  checked(["run","people:images:attributions:write"]);
  const afterAttr=read(ATTRIBUTIONS),ids=new Set(people.map(x=>x.id));
  const newAttr=afterAttr.filter(x=>ids.has(x.personId));
  const untouched=afterAttr.filter(x=>!ids.has(x.personId));
  const candidateDelta=compareAttributions(regeneratedBaseline,untouched);
  const storedDelta=compareAttributions(beforeAttr,untouched);
  const expectedPortraits=people.filter(x=>x.person.image);
  const candidateParity=newAttr.length===expectedPortraits.length&&expectedPortraits.every(x=>newAttr.some(y=>y.personId===x.id&&y.file===x.person.image&&y.sourcePage===x.person.imageMeta.sourcePage&&y.license===x.person.imageMeta.license&&y.licenseUrl===x.person.imageMeta.licenseUrl));
  result.attributions={oldRows:beforeAttr.length,newRows:afterAttr.length,added:newAttr.map(x=>x.personId),candidateDelta,storedDelta,candidateParity};
  ensure(candidateDelta.identical&&candidateParity,"candidate attribution regression");
  result.fullRepositoryAttributionsPassed=result.attributionBaseline.identical&&storedDelta.identical;
  // The inherited drift remains a blocking gate; never use the regenerated
  // file for publication if it removes or changes previously recorded credits.
  const anchorAudit=run(["run","audit:people-of-places"]);
  result.commands.push(anchorAudit);
  const afterAnchorReport=read("reports/people-of-places-status.json");
  result.anchorAudit={status:anchorAudit.status,summary:afterAnchorReport.summary,weakAnchors:afterAnchorReport.peopleWithoutStrongAnchor};
  const candidateIds=new Set(people.map(x=>x.id));
  ensure(!(afterAnchorReport.peopleWithoutStrongAnchor||[]).some(x=>candidateIds.has(x.personId)),"target missing primary anchor");
  ensure(Number(afterAnchorReport.summary.invalidPlaceRefs)===0&&Number(afterAnchorReport.summary.duplicatePeopleIds)===0,"invalid People references or duplicates");
  result.fullRepositoryAnchorPassed=anchorAudit.status===0;
  checked(["run","place-open:build"]);
  checked(["run","place-open:check"]);
  const global=fs.readdirSync(path.join(ROOT,"data/runtime/people-all")).filter(x=>/^part-\d+\.json$/.test(x)).flatMap(x=>read("data/runtime/people-all/"+x));
  for(const x of people){
   const matches=global.filter(y=>y.id===x.id),place=read(payloadFor(x.person.placeId));
   const local=(place.people||[]).filter(y=>y.id===x.id);
   const exact=matches.length===1&&local.length===1&&canonical(matches[0])===canonical(x.person)&&canonical(local[0])===canonical(x.person);
   result.targets.push({id:x.id,placeId:x.person.placeId,globalCount:matches.length,placeCount:local.length,exact,hasPortrait:Boolean(x.person.image)});
   ensure(exact,"People runtime parity "+x.id);
  }
  result.existingPayloadsUnchanged=[...oldPayloadHashes].every(([id,h])=>exists(payloadFor(id))&&digest(payloadFor(id))===h);
  ensure(result.existingPayloadsUnchanged,"existing place payload changed");
  result.integrationPassed=true;
  result.passed=result.fullRepositoryClaimsPassed===true&&result.fullRepositoryAnchorPassed===true&&result.fullRepositoryAttributionsPassed===true;
  if(!result.passed)result.blocker="Full repository People claims, anchor or attribution gate failed; disposable integration evidence does not authorize publication.";
 }catch(e){result.passed=false;result.integrationPassed=false;result.error=e.stack||String(e)}
 finally{fs.writeFileSync(path.join(ROOT,PEOPLE_MANIFEST),original);fs.writeFileSync(path.join(ROOT,ATTRIBUTIONS),originalAttributions)}
 result.manifestRestored=fs.readFileSync(path.join(ROOT,PEOPLE_MANIFEST)).equals(original);
 result.attributionsRestored=fs.readFileSync(path.join(ROOT,ATTRIBUTIONS)).equals(originalAttributions);
 return result;
}

// Compare candidate identities with all manifest-loaded historical event owners.
export // Inventory contract for the expanded production batch. A future member is
// allowed without editing a count here; the existing reviewed IDs must survive.
const requiredCollectionMembers={
  "sagene_kirke": {
    "objects": [
      "sagene_kirke_hollenbach_orgel",
      "sagene_kirke_alterbilde"
    ],
    "productions": [
      "sagene_kirke_lysvesper",
      "sagene_kirke_orgelkonsert_tidebonn",
      "sagene_kirke_innvielsesprosesjon_1891"
    ]
  },
  "sagene_brannstasjon": {
    "objects": [
      "sagene_brannstasjon_vann_roykdykkerbil_ra41585",
      "sagene_brannstasjon_brannlift_ra42508"
    ]
  },
  "bjoelsen_skole": {
    "objects": [
      "bjoelsen_skole_matklokka",
      "bjoelsen_skole_korpsbrev_1940"
    ],
    "productions": [
      "bjoelsen_skole_skolestarterklubben",
      "bjoelsen_skole_tiey",
      "bjoelsen_skole_skolehageundervisning",
      "bjoelsen_skole_korundervisning",
      "bjoelsen_skole_korpsopplaering"
    ]
  },
  "sagene_folkebad": {
    "historical_events": [
      "sagene_folkebad_apning_1900",
      "sagene_folkebad_svommehall_1926",
      "sagene_folkebad_stenging_2000",
      "sagene_folkebad_skolesvomming_2021",
      "sagene_folkebad_gjenapning_2025"
    ]
  }
};
export function auditCollectionInventory(activePlaces, targets, assetExists=exists) {
 const families=["objects","productions","historical_events"];
 const existing=new Set(activePlaces.flatMap(p=>families.flatMap(k=>(Array.isArray(p[k])?p[k]:[]).map(x=>x?.id).filter(Boolean))));
 const seen=new Set(),errors=[],members=[];
 for(const {id,source} of targets){
  for(const k of families){
   const rows=source[k]??[];
   if(!Array.isArray(rows)){errors.push(id+":"+k+":not_array");continue;}
   for(const required of requiredCollectionMembers[id]?.[k]||[])if(!rows.some(x=>x.id===required))errors.push("missing_existing:"+required);
   for(const row of rows){
    const rid=row?.id;
    if(typeof rid!=="string"||!rid.startsWith(id+"_")||existing.has(rid)||seen.has(rid))errors.push("identity_or_collision:"+rid);
    seen.add(rid);
    const meta=row?.imageMeta;
    const sourceCount=new Set((Array.isArray(row?.source_urls)?row.source_urls:[]).filter(u=>typeof u==="string"&&/^https:\/\//.test(u))).size;
    const media=Boolean(row?.image&&assetExists(row.image)&&meta?.source&&meta?.credit&&meta?.license&&(meta?.licenseUrl||meta?.rightsBasis));
    const illustration=row?.imageKind==="illustration"||meta?.mediaType==="editorial_illustration";
    if(!media||illustration&&!meta?.disclosure)errors.push("image_provenance:"+rid);
    if(row?.placeSpecific!==true||!row?.desc||!sourceCount)errors.push("member_content:"+rid);
    if(k==="objects"&&(row.physicalObject!==true||!row.why_here||!row.whereToFind||sourceCount<2))errors.push("object_evidence:"+rid);
    if(k==="historical_events"&&(row.type!=="historical_event"||row.physicalEventAtPlace!==true||!Number.isInteger(row.year)||(row.date!==undefined&&!new RegExp("^"+row.year+"-\\d{2}-\\d{2}$").test(row.date))||sourceCount<2))errors.push("event_evidence:"+rid);
    members.push({placeId:id,family:k,id:rid,sourceCount,media,illustration});
   }
  }
 }
 return {passed:!errors.length,errors,members,count:members.length,byFamily:Object.fromEntries(families.map(k=>[k,members.filter(x=>x.family===k).length]))};
}

// Disposable Brands overlay. The church's prior two memberships are preserved;
// only the documented source and new place association are appended.
const BRAND_MASTER="data/brands/brands_master.json", BRAND_MAP="data/brands/brands_by_place.json";
const brandPlanPath="docs/research/akerselva-nine-sites-20261210/brand-materialization-v84.json";
const normBrand=x=>String(x||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]/g,"");
export function brandIdentityHits(candidate,records){
 const keys=new Set([candidate.id,candidate.name,...(candidate.aliases||[])].map(normBrand).filter(Boolean));
 return records.filter(r=>[r?.id,r?.name,...(r?.aliases||[])].map(normBrand).some(x=>x&&keys.has(x)));
}
function probeBrands(targets,activePlaces,oldPayloadHashes){
 const originalMaster=fs.readFileSync(path.join(ROOT,BRAND_MASTER)),originalMap=fs.readFileSync(path.join(ROOT,BRAND_MAP));
 const result={status:"temporary_brand_registry_probe",publication_allowed:false,targets:[],commands:[]};
 const checked=args=>{const r=run(args);result.commands.push(r);ensure(r.status===0,args.join(" ")+" failed")};
 const write=(f,v)=>fs.writeFileSync(path.join(ROOT,f),JSON.stringify(v,null,2)+"\n");
 try{
  const plan=read(brandPlanPath),master=read(BRAND_MASTER),mapping=read(BRAND_MAP),actors=Object.values(read("data/brands/actors_by_place.json")).flat();
  const embedded=activePlaces.flatMap(p=>[...(Array.isArray(p.brands)?p.brands:[]),...(Array.isArray(p.brand)?p.brand:[])]).filter(x=>x&&typeof x==="object");
  const existing=[...master,...actors,...embedded], beforeCount=master.length, expected=new Map();
  const church=master.find(b=>b.id===plan.reuse.id);
  ensure(church&&master.filter(b=>b.id===church.id).length===1,"church identity");
  ensure(!actors.some(b=>b.id===church.id),"church actor collision");
  const previousChurch=JSON.parse(JSON.stringify(church));
  const oldChurchPlaces=Object.entries(mapping).filter(([id,ids])=>ids.includes(church.id)).map(([id])=>id);
  const priorChurchPayloads=new Map(oldChurchPlaces.map(id=>[id,read(payloadFor(id))]));
  const addMapping=(placeId,id)=>{
   ensure(targets.some(t=>t.id===placeId)&&!mapping[placeId],"target mapping already exists "+placeId);
   mapping[placeId]=[id];
  };
  const validateLogo=record=>{
   ensure(record.logo&&exists(record.logo)&&record.imageMeta?.sourcePage&&record.imageMeta?.rightsBasis&&record.imageMeta?.usageContext==="referential_identification"&&record.imageMeta?.noEndorsement===true&&!record.imageMeta?.generated&&!record.imageMeta?.reconstructed,"logo provenance "+record.id);
   if(record.imageMeta.sha256)ensure(digest(record.logo)===record.imageMeta.sha256,"logo bytes "+record.id);
  };
  for(const record of plan.recordCandidates){
   const hits=brandIdentityHits(record,existing);
   ensure(!hits.length,"candidate identity collision "+record.id);
   validateLogo(record);
   ensure(record.place_ids.length===1,"candidate place scope");
   const materialized={...record,state:"catalog",status:"active",verification:"verified",verified_at:"2026-12-14"};
   master.push(materialized);existing.push(materialized);
   addMapping(record.place_ids[0],record.id);expected.set(record.place_ids[0],materialized);
  }
  validateLogo(church);
  church.place_ids=[...new Set([...church.place_ids,plan.reuse.placeId])];
  church.source_urls=[...new Set([...church.source_urls,...plan.reuse.recordCandidate.source_urls])];
  addMapping(plan.reuse.placeId,church.id);expected.set(plan.reuse.placeId,church);
  ensure(master.length===beforeCount+2&&new Set(master.map(x=>x.id)).size===master.length,"brand master delta");
  write(BRAND_MASTER,master);write(BRAND_MAP,mapping);
  checked(["run","place-open:build"]);checked(["run","place-open:check"]);
  for(const [placeId,record] of expected){
   const rows=read(payloadFor(placeId)).brands||[];
   const exact=rows.length===1&&canonical(rows[0])===canonical(record);
   result.targets.push({placeId,brandId:record.id,exact,logo:record.logo});
   ensure(exact,"brand payload parity "+placeId);
  }
  for(const [id,prior] of priorChurchPayloads){
   const updated=read(payloadFor(id));
   ensure((prior.brands||[]).some(x=>canonical(x)===canonical(previousChurch)),"prior church membership "+id);
   const wanted={...prior,brands:prior.brands.map(x=>x.id===church.id?church:x)};
   ensure(canonical(updated)===canonical(wanted),"unrelated church payload mutation "+id);
  }
  result.existingPayloadsPreserved=[...oldPayloadHashes].every(([id,hash])=>priorChurchPayloads.has(id)||digest(payloadFor(id))===hash);
  ensure(result.existingPayloadsPreserved,"unrelated brand payload changed");
  result.priorChurchMemberships=oldChurchPlaces;
  result.masterBefore=beforeCount;result.masterAfter=master.length;
  result.logoCoverage=result.targets.length===3&&result.targets.every(x=>x.exact&&exists(x.logo));
  result.passed=result.logoCoverage;
 }catch(e){result.passed=false;result.error=e.stack||String(e)}
 finally{
  fs.writeFileSync(path.join(ROOT,BRAND_MASTER),originalMaster);fs.writeFileSync(path.join(ROOT,BRAND_MAP),originalMap);
  const restore=run(["run","place-open:build"]);result.commands.push(restore);
  result.restored=restore.status===0&&fs.readFileSync(path.join(ROOT,BRAND_MASTER)).equals(originalMaster)&&fs.readFileSync(path.join(ROOT,BRAND_MAP)).equals(originalMap)&&[...oldPayloadHashes].every(([id,hash])=>exists(payloadFor(id))&&digest(payloadFor(id))===hash);
 }
 return result;
}

// Reuse existing people via canonical secondary relations, not duplicate profiles.
function probeReusedPeople(targets,oldPayloadHashes){
 const relationFile="data/relations.json",original=fs.readFileSync(path.join(ROOT,relationFile));
 const result={status:"temporary_secondary_relations",publication_allowed:false,targets:[]};
 try{
  const plan=read("docs/research/akerselva-nine-sites-20261210/people-reuse-v87.json"),rows=read(relationFile);
  for(const rel of plan.relations){
   ensure(!rows.some(r=>r.id===rel.id||(r.personId===rel.personId&&r.placeId===rel.placeId)),"relation already present "+rel.id);
   const meta=plan.existingProfiles.find(x=>x.id===rel.personId),src=read(meta.file);
   const person=(Array.isArray(src)?src:[src]).find(x=>x.id===rel.personId);
   ensure(person?.placeId===meta.primaryAnchor&&person.places.includes(meta.primaryAnchor),"existing person anchor "+rel.personId);
   ensure(targets.some(t=>t.id===rel.placeId)&&exists(meta.portrait),"relation target or candidate image "+rel.id);
   rows.push(rel);
  }
  fs.writeFileSync(path.join(ROOT,relationFile),JSON.stringify(rows,null,2)+"\n");
  const build=run(["run","place-open:build"]);ensure(build.status===0,"relation build");
  const check=run(["run","place-open:check"]);ensure(check.status===0,"relation check");
  for(const rel of plan.relations){
   const p=read(payloadFor(rel.placeId)),people=(p.people||[]).filter(x=>x.id===rel.personId),links=(p.relations||[]).filter(x=>x.id===rel.id);
   const exact=people.length===1&&links.length===1&&canonical(links[0])===canonical(rel);
   result.targets.push({personId:rel.personId,placeId:rel.placeId,exact,portraitPresent:Boolean(people[0]?.image)});
   ensure(exact,"secondary relation parity "+rel.id);
  }
  result.existingPayloadsPreserved=[...oldPayloadHashes].every(([id,hash])=>digest(payloadFor(id))===hash);
  ensure(result.existingPayloadsPreserved,"existing payload changed by secondary link");
  result.passed=result.targets.length===3;
 }catch(e){result.passed=false;result.error=e.stack||String(e)}
 finally{
  fs.writeFileSync(path.join(ROOT,relationFile),original);
  const restore=run(["run","place-open:build"]);
  result.restored=restore.status===0&&fs.readFileSync(path.join(ROOT,relationFile)).equals(original)&&[...oldPayloadHashes].every(([id,hash])=>digest(payloadFor(id))===hash);
 }
 return result;
}
// Test the two reviewed original portrait assets without replacing existing files.
// Exercise the canonical People-image apply selector without download or writes.
function probePortraitPipelineDryRun(){
 const plan=read("docs/research/akerselva-nine-sites-20261210/portrait-apply-preparation-v93.json");
 const candidateFile="data/people/people_image_candidates.json",attributionFile="data/people/people_image_attributions.json";
 const candidates=read(candidateFile),selected=plan.candidateIds.map(id=>candidates.filter(x=>x.candidateId===id));
 ensure(selected.length===2&&selected.every(x=>x.length===1),"portrait candidate selection not unique");
 const rows=selected.map(x=>x[0]);
 ensure(new Set(rows.map(x=>x.personId)).size===2&&rows.every(x=>x.approved===false),"unexpected approval or duplicate portrait person");
 const files=[candidateFile,attributionFile,"data/people/manifest.json",...rows.map(x=>x.sourceFile)];
 const before=new Map(files.map(f=>[f,digest(f)]));
 const snapshot=()=>{const dir="bilder/kort/people";const names=fs.readdirSync(path.join(ROOT,dir),{recursive:true}).map(String).sort();return canonical(names.filter(n=>fs.statSync(path.join(ROOT,dir,n)).isFile()).map(n=>[n,digest(path.join(dir,n))]));};
 const imagesBefore=snapshot();
 const payload={version:2,selections:rows.map(x=>({personId:x.personId,candidateId:x.candidateId,approvalMode:"normal"}))};
 const dryRun=run(["run","people:images:apply","--","--review-payload="+JSON.stringify(payload)]);
 const unchanged=[...before].every(([f,h])=>digest(f)===h)&&snapshot()===imagesBefore;
 const matched=rows.every(x=>dryRun.stdout?.includes("[dry-run] would apply "+x.personId+" ("));
 return {status:"canonical_apply_dry_run_only",publication_allowed:false,selected:rows.map(x=>x.personId),command:dryRun.command,exitCode:dryRun.status,matched,unchanged,passed:dryRun.status===0&&matched&&unchanged,stdout:dryRun.stdout,stderr:dryRun.stderr};
}

// Canonical write command against an isolated copy of the People tree.
 // Never use the real checkout as the write command's working directory.
 function probePortraitPipelineWrite(){
  const candidateFile="data/people/people_image_candidates.json",attributionFile="data/people/people_image_attributions.json";
  const plan=read("docs/research/akerselva-nine-sites-20261210/portrait-apply-preparation-v93.json");
  const evidence=read("docs/research/akerselva-nine-sites-20261210/reused-portrait-review-v88.json");
  const rows=read(candidateFile).filter(x=>plan.candidateIds.includes(x.candidateId));
  ensure(rows.length===2&&rows.every(x=>x.approved===false),"portrait write preview selection");
  const scratch=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP,"akerselva-portrait-write-"));
  const result={status:"isolated_canonical_write_preview",publication_allowed:false,targets:[],passed:false};
  const filesIn=(root,dir)=>fs.readdirSync(path.join(root,dir),{recursive:true}).map(String).sort().filter(n=>fs.statSync(path.join(root,dir,n)).isFile()).map(n=>path.join(dir,n));
  const hashes=(root,dir)=>Object.fromEntries(filesIn(root,dir).map(f=>[f,createHash("sha256").update(fs.readFileSync(path.join(root,f))).digest("hex")]));
  const original=hashes(ROOT,"data/people"),originalImages=hashes(ROOT,"bilder/kort/people");
  const parse=f=>JSON.parse(fs.readFileSync(path.join(scratch,f),"utf8"));
  try{
   fs.mkdirSync(path.join(scratch,"data"),{recursive:true});
   fs.cpSync(path.join(ROOT,"data/people"),path.join(scratch,"data/people"),{recursive:true});
   const imageDir="bilder/kort/people";
   fs.mkdirSync(path.join(scratch,imageDir),{recursive:true});
   // Preserve every existing destination for the selected IDs; unrelated images
   // stay in the checkout, whose complete image hashes are checked afterwards.
   const copied=Object.keys(originalImages).filter(f=>rows.some(x=>path.dirname(f)===imageDir&&path.basename(f).startsWith(x.personId+".")));
   for(const f of copied)fs.copyFileSync(path.join(ROOT,f),path.join(scratch,f));
   const selection={version:2,selections:rows.map(x=>({personId:x.personId,candidateId:x.candidateId,approvalMode:"normal"}))};
   const args=[path.join(ROOT,"dist/tools/people-image-pipeline.mjs"),"apply","--write","--review-payload="+JSON.stringify(selection)];
   const runWrite=spawnSync(process.execPath,args,{cwd:scratch,encoding:"utf8",timeout:180000,maxBuffer:10*1024*1024});
   result.command=["node","dist/tools/people-image-pipeline.mjs","apply","--write","--review-payload=<two exact candidate IDs>"];
   result.exitCode=runWrite.status;result.stdout=runWrite.stdout?.slice(-8000);result.stderr=runWrite.stderr?.slice(-8000);
   ensure(runWrite.status===0,"canonical write failed: "+(runWrite.error?.message||runWrite.stderr?.slice(-1000)||"unknown"));
   const after=hashes(scratch,"data/people");
   const allowed=new Set([attributionFile,...rows.map(x=>x.sourceFile)]);
   const changes=[...new Set([...Object.keys(original),...Object.keys(after)])].filter(f=>original[f]!==after[f]);
   ensure(changes.every(f=>allowed.has(f))&&changes.length===allowed.size,"unexpected isolated people file change");
   const credits=parse(attributionFile),prior=read(attributionFile),ids=new Set(rows.map(x=>x.personId));
   ensure(compareAttributions(prior,credits.filter(x=>!ids.has(x.personId))).identical,"prior attribution drift");
   const fields=new Set(["image","cardImage","imageMeta","wikidataId"]);
   const withoutImage=p=>Object.fromEntries(Object.entries(p).filter(([k])=>!fields.has(k)));
   for(const x of rows){
    const before=read(x.sourceFile),afterPeople=parse(x.sourceFile);
    const old=(Array.isArray(before)?before:[before]),next=(Array.isArray(afterPeople)?afterPeople:[afterPeople]);
    ensure(old.length===next.length&&old.every((p,i)=>p.id===next[i].id),"person identity drift");
    const i=old.findIndex(p=>p.id===x.personId),p=next[i];
    ensure(i>=0&&!old[i].image&&!old[i].cardImage,"existing portrait refused");
    ensure(old.every((v,k)=>canonical(k===i?withoutImage(v):v)===canonical(k===i?withoutImage(next[k]):next[k])),"non-image person data drift");
    ensure(p.image&&p.image===p.cardImage&&path.dirname(p.image)===imageDir&&!copied.includes(p.image),"unexpected image path");
    ensure(p.imageMeta?.candidateId===x.candidateId&&p.imageMeta.sourcePage===x.commonsPage&&p.imageMeta.license===x.license,"portrait attribution mismatch");
    const image=fs.readFileSync(path.join(scratch,p.image));
    const sha=createHash("sha256").update(image).digest("hex");
    ensure(sha===evidence.portraits.find(y=>y.personId===x.personId)?.sourceSha256,"downloaded original differs from reviewed source "+x.personId);
    ensure(credits.filter(y=>y.personId===x.personId&&y.file===p.image&&y.sourcePage===x.commonsPage).length===1,"missing unique credit");
    result.targets.push({id:p.id,image:p.image,originalSha256:sha,bytes:image.length,credit:p.imageMeta.credit});
   }
   ensure(copied.every(f=>createHash("sha256").update(fs.readFileSync(path.join(scratch,f))).digest("hex")===originalImages[f]),"existing destination changed");
   result.changedPeopleFiles=changes;result.priorCreditsPreserved=true;result.passed=result.targets.length===2;
  }catch(e){result.error=e.stack||String(e);result.passed=false;}
  finally{
   fs.rmSync(scratch,{recursive:true,force:true});
   result.checkoutUnchanged=canonical(hashes(ROOT,"data/people"))===canonical(original)&&canonical(hashes(ROOT,"bilder/kort/people"))===canonical(originalImages);
   result.passed=result.passed&&result.checkoutUnchanged;
  }
  return result;
 }
 
 function probeReusedPortraits(oldPayloadHashes){
 const plan=read("docs/research/akerselva-nine-sites-20261210/reused-portrait-review-v88.json"),originals=new Map(),updated=new Map(),affected=new Map();
 const result={status:"temporary_portrait_application",publication_allowed:false,targets:[]};
 const attributionFile="data/people/people_image_attributions.json",baseline=read(attributionFile);
 const save=(f,v)=>{if(!originals.has(f))originals.set(f,fs.readFileSync(path.join(ROOT,f)));fs.writeFileSync(path.join(ROOT,f),JSON.stringify(v,null,2)+"\n")};
 try{
  for(const [id] of oldPayloadHashes){
   const p=read(payloadFor(id));
   if((p.people||[]).some(person=>plan.portraits.some(x=>x.personId===person.id)))affected.set(id,p);
  }
  for(const x of plan.portraits){
   const raw=read(x.sourceFile),person=(Array.isArray(raw)?raw:[raw]).find(p=>p.id===x.personId);
   ensure(person&&!person.image&&!person.cardImage,"portrait overwrite refused "+x.personId);
   ensure(exists(x.path)&&digest(x.path)===x.sha256&&x.reviewedSourceIdentity&&x.reviewedSourceLicense,"portrait evidence "+x.personId);
   const prior=JSON.parse(JSON.stringify(person));
   Object.assign(person,{image:x.path,cardImage:x.path,imageMeta:x.imageMeta});
   if(x.mediaType==="portrait_painting")person.popupDesc=person.popupDesc+" Portrettet er et historisk maleri, ikke et fotografi.";
   updated.set(x.personId,{prior,person});
   save(x.sourceFile,raw);
  }
  originals.set(attributionFile,fs.readFileSync(path.join(ROOT,attributionFile)));
  ensure(run(["run","people:images:attributions:write"]).status===0,"attribution generation");
  const after=read(attributionFile),ids=new Set(updated.keys()),newRows=after.filter(x=>ids.has(x.personId));
  result.attributions={prior:baseline.length,new:newRows.length,priorPreserved:compareAttributions(baseline,after.filter(x=>!ids.has(x.personId))).identical};
  ensure(result.attributions.priorPreserved&&newRows.length===2,"attribution preservation");
  for(const x of plan.portraits)ensure(newRows.some(row=>row.personId===x.personId&&row.file===x.path&&row.license===x.license&&row.sourcePage===x.sourcePage),"new credit "+x.personId);
  ensure(run(["run","place-open:build"]).status===0&&run(["run","place-open:check"]).status===0,"portrait payload build/check");
  for(const [id,prior] of affected){
   const expected={...prior,people:prior.people.map(p=>updated.get(p.id)?.person||p)};
   ensure(canonical(read(payloadFor(id)))===canonical(expected),"unrelated existing payload change "+id);
  }
  ensure([...oldPayloadHashes].every(([id,hash])=>affected.has(id)||digest(payloadFor(id))===hash),"unrelated payload changed");
  for(const x of plan.portraits){
   const p=read(payloadFor(updated.get(x.personId).person.placeId));
   ensure((p.people||[]).some(y=>y.id===x.personId&&y.image===x.path),"primary anchor image missing "+x.personId);
   result.targets.push({id:x.personId,image:x.path,primaryAnchor:updated.get(x.personId).person.placeId});
  }
  result.affectedExistingPlaces=[...affected.keys()];result.passed=result.targets.length===2;
 }catch(e){result.passed=false;result.error=e.stack||String(e)}
 finally{
  for(const [f,bytes] of originals)fs.writeFileSync(path.join(ROOT,f),bytes);
  const restore=run(["run","place-open:build"]);
  result.restored=restore.status===0&&[...originals].every(([f,bytes])=>fs.readFileSync(path.join(ROOT,f)).equals(bytes))&&[...oldPayloadHashes].every(([id,hash])=>digest(payloadFor(id))===hash);
 }
 return result;
}

function auditChurchObjects(activePlaces,church){
 const objects=church.objects||[],ids=objects.map(o=>o.id);
 const collisions=activePlaces.flatMap(p=>(Array.isArray(p.objects)?p.objects:[]).filter(o=>ids.includes(o.id)).map(o=>({placeId:p.id,id:o.id})));
 const members=objects.map(o=>({id:o.id,valid:o.physicalObject===true&&o.placeSpecific===true&&o.source_urls?.length>=2&&o.imageMeta?.sourcePage&&o.imageMeta?.licenseUrl&&exists(o.image)}));
 return {count:objects.length,collisions,members,passed:objects.length===2&&new Set(ids).size===2&&!collisions.length&&members.every(x=>x.valid)};
}

function main(){
 ensure(process.env.GITHUB_ACTIONS==="true"&&process.env.AKERSELVA_DISPOSABLE_PREVIEW==="1"&&process.env.RUNNER_TEMP,"disposable CI only");
 const out=path.resolve(process.env.RUNNER_TEMP,"akerselva-place-preview");
 ensure(!out.startsWith(ROOT+path.sep)&&out!==ROOT,"artifact outside checkout required");
 fs.mkdirSync(out,{recursive:true});
 const report={status:"PLACE_INDEX_PROBE_NOT_ACTIVATED",publication_allowed:false,head:spawnSync("git",["rev-parse","HEAD"],{cwd:ROOT,encoding:"utf8"}).stdout?.trim(),targets:[],stages:{},limitations:["This checkout is disposable. No active manifest, generated index or payload committed.","Does not approve geometry, gameplay radius, front images, Fagverk editorial status, collections or actual browser acceptance."]};
 try{
  const before=read(INDEX),manifest=read(MANIFEST),targets=[];
  ensure(Array.isArray(manifest.files)&&Array.isArray(before),"unsupported place layout");
  for(const [cat,id] of specs){
   const file=fileFor(cat,id),p=read("data/"+file);
   ensure(p.id===id&&p.category===cat&&!manifest.files.includes(file)&&!before.some(x=>x.id===id),"canonical collision "+id);
   ensure(!exists(payloadFor(id)),"existing place-open payload "+id);
   ensure(p.image&&exists(p.image)&&p.imageMeta?.sourceSha256,"missing hero provenance "+id);
   if(p.frontImage)ensure(exists(p.frontImage)&&p.frontImageMeta?.sourceSha256&&p.frontImageMeta.sourceSha256!==p.imageMeta.sourceSha256,"invalid independent front "+id);
   targets.push({id,cat,file,source:p,sourceHash:digest("data/"+file)});
  }
  const activePlaces=manifest.files.flatMap(f=>{const p=read("data/"+f);return Array.isArray(p)?p:Array.isArray(p?.places)?p.places:[p]});
  report.stages.churchObjectIdentity=auditChurchObjects(activePlaces,targets.find(t=>t.id==="sagene_kirke").source);
  ensure(report.stages.churchObjectIdentity.passed,"church Object identity or provenance");
  report.stages.collectionInventory=auditCollectionInventory(activePlaces,targets);
  ensure(report.stages.collectionInventory.passed,"collection inventory: "+report.stages.collectionInventory.errors.join("; "));
  const oldPayloadHashes=new Map([...new Set(before.map(x=>x.id))].filter(id=>exists(payloadFor(id))).map(id=>[id,digest(payloadFor(id))]));
  const beforeManifest=fs.readFileSync(path.join(ROOT,MANIFEST),"utf8");
  manifest.files.push(...targets.map(x=>x.file));
  fs.writeFileSync(path.join(ROOT,MANIFEST),JSON.stringify(manifest,null,2)+"\n");
  try{
   report.stages.indexBuild=run(["run","places:index:build"]);ensure(report.stages.indexBuild.status===0,"index builder failed");
   const after=read(INDEX),delta=checkIndex(before,after,targets);
   report.stages.indexDelta=delta;
   ensure(delta.added.length===7&&delta.newRows===delta.oldRows+7&&delta.priorRowsUnchanged&&[delta.missing,delta.collisions,delta.unexpectedAdded,delta.missingTargets].every(x=>!x.length),"place index preservation failed");
   report.stages.fagverkCuratedGate=probeFagverk(targets);
   ensure(report.stages.fagverkCuratedGate.sourceRestored,"Fagverk source restore failed");
   report.stages.payloadBuild=run(["run","place-open:build"]);ensure(report.stages.payloadBuild.status===0,"place-open build failed");
   report.stages.payloadCheck=run(["run","place-open:check"]);ensure(report.stages.payloadCheck.status===0,"place-open check failed");
   report.stages.existingPayloads={checked:oldPayloadHashes.size,missing:[...oldPayloadHashes].filter(([id])=>!exists(payloadFor(id))).map(([id])=>id),changed:[...oldPayloadHashes].filter(([id,h])=>exists(payloadFor(id))&&digest(payloadFor(id))!==h).map(([id])=>id)};
   for(const t of targets){
    const row=after.find(x=>x.id===t.id),payload=read(payloadFor(t.id)),p=payload.place;
    const result={id:t.id,indexSourceMatches:row.sourceFile===t.file,identityMatches:p?.id===t.id&&p.category===t.cat,sourceUnchanged:digest("data/"+t.file)===t.sourceHash,heroMatches:row.image===t.source.image&&p.image===t.source.image,frontMatches:row.frontImage===t.source.frontImage&&p.frontImage===t.source.frontImage,legacyCardImageAbsent:!row.cardImage&&!p.cardImage,coordinatesPreserved:row.lat===t.source.lat&&row.lon===t.source.lon&&p.lat===t.source.lat&&p.lon===t.source.lon,fagverkPreserved:canonical(p.fagverk)===canonical(t.source.fagverk),objectsPreserved:canonical(p.objects)===canonical(t.source.objects),historicalEventsPreserved:canonical(p.historical_events)===canonical(t.source.historical_events),productionsPreserved:canonical(p.productions)===canonical(t.source.productions),frontPresent:Boolean(t.source.frontImage),coordinateStatus:t.source.coordStatus,gameplayRadius:t.source.r??null};
    report.targets.push(result);
   }
   report.technical_pass=report.stages.fagverkCuratedGate.passed===true&&report.targets.length===7&&report.targets.every(x=>["indexSourceMatches","identityMatches","sourceUnchanged","heroMatches","frontMatches","legacyCardImageAbsent","coordinatesPreserved","fagverkPreserved","objectsPreserved","historicalEventsPreserved","productionsPreserved"].every(k=>x[k]))&&!report.stages.existingPayloads.missing.length&&!report.stages.existingPayloads.changed.length;
   if(report.technical_pass){report.stages.brandsPreview=probeBrands(targets,activePlaces,oldPayloadHashes);report.technical_pass=report.stages.brandsPreview.passed&&report.stages.brandsPreview.restored;}
   if(report.technical_pass){report.stages.reusedPeoplePreview=probeReusedPeople(targets,oldPayloadHashes);report.technical_pass=report.stages.reusedPeoplePreview.passed&&report.stages.reusedPeoplePreview.restored;}
   if(report.technical_pass){report.stages.portraitPipelineDryRun=probePortraitPipelineDryRun();report.technical_pass=report.stages.portraitPipelineDryRun.passed;}
   if(report.technical_pass){report.stages.portraitPipelineWrite=probePortraitPipelineWrite();report.technical_pass=report.stages.portraitPipelineWrite.passed;}
   if(report.technical_pass){report.stages.reusedPortraitPreview=probeReusedPortraits(oldPayloadHashes);report.technical_pass=report.stages.reusedPortraitPreview.passed&&report.stages.reusedPortraitPreview.restored;}
   if(report.technical_pass){report.stages.peoplePreview=probePeople(targets,oldPayloadHashes);report.technical_pass=report.stages.peoplePreview.passed&&report.stages.peoplePreview.manifestRestored&&report.stages.peoplePreview.attributionsRestored;}
   if(!report.technical_pass)process.exitCode=1;
  }finally{fs.writeFileSync(path.join(ROOT,MANIFEST),beforeManifest)}
 }catch(e){report.error=e.stack||String(e);report.technical_pass=false;process.exitCode=1}
 finally{fs.writeFileSync(path.join(out,"result.json"),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2))}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
