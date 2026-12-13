#!/usr/bin/env node
// PR-only disposable Place activation probe. Never modifies tracked source Places or publishes.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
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
    const result={id:t.id,indexSourceMatches:row.sourceFile===t.file,identityMatches:p?.id===t.id&&p.category===t.cat,sourceUnchanged:digest("data/"+t.file)===t.sourceHash,heroMatches:row.image===t.source.image&&p.image===t.source.image,frontMatches:row.frontImage===t.source.frontImage&&p.frontImage===t.source.frontImage,legacyCardImageAbsent:!row.cardImage&&!p.cardImage,coordinatesPreserved:row.lat===t.source.lat&&row.lon===t.source.lon&&p.lat===t.source.lat&&p.lon===t.source.lon,fagverkPreserved:canonical(p.fagverk)===canonical(t.source.fagverk),objectsPreserved:canonical(p.objects)===canonical(t.source.objects),frontPresent:Boolean(t.source.frontImage),coordinateStatus:t.source.coordStatus,gameplayRadius:t.source.r??null};
    report.targets.push(result);
   }
   report.technical_pass=report.stages.fagverkCuratedGate.passed===true&&report.targets.length===7&&report.targets.every(x=>["indexSourceMatches","identityMatches","sourceUnchanged","heroMatches","frontMatches","legacyCardImageAbsent","coordinatesPreserved","fagverkPreserved","objectsPreserved"].every(k=>x[k]))&&!report.stages.existingPayloads.missing.length&&!report.stages.existingPayloads.changed.length;
   if(!report.technical_pass)process.exitCode=1;
  }finally{fs.writeFileSync(path.join(ROOT,MANIFEST),beforeManifest)}
 }catch(e){report.error=e.stack||String(e);report.technical_pass=false;process.exitCode=1}
 finally{fs.writeFileSync(path.join(out,"result.json"),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2))}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
