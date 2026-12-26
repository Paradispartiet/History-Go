#!/usr/bin/env node
// K2 disposable preview only. Run on a fresh, expendable checkout with dependencies.
// Never commit generated files or activate candidate places from this script.
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = "data/places/manifest.json";
const indexPath = "data/places/places_index.json";
const targets = [
  ["religion","sagene_kirke",60], ["by","bentsebrua",45],
  ["by","grunerbrua",45], ["by","voyenbrua",45],
  ["by","sagene_brannstasjon",60], ["utdanning","bjoelsen_skole",60],
  ["historie","sagene_folkebad",45]
].map(([category,id,r]) => ({id,category,r,sourceFile:`places/${category}/oslo/${id}/${id}.json`}));
const abs = file => path.join(root,file);
const read = file => JSON.parse(fs.readFileSync(abs(file),"utf8"));
const write = (file,value) => fs.writeFileSync(abs(file),JSON.stringify(value,null,2)+"\n");
const requireCheck = (condition,message) => { if (!condition) throw new Error(message); };
const digest = file => createHash("sha256").update(fs.readFileSync(abs(file))).digest("hex");
// Match canonical index checker: object keys are unordered, array order and values are strict.
const equal = isDeepStrictEqual;
const files = dir => fs.readdirSync(abs(dir),{recursive:true,withFileTypes:true})
  .filter(entry=>entry.isFile())
  .map(entry=>path.relative(root,path.join(entry.parentPath ?? entry.path,entry.name))).sort();
const snapshot = () => new Map(files("data/runtime").map(file=>[file,digest(file)]));
const report = {schema:"akerselva_radius_regeneration_preview_v1",publicationAllowed:false,checks:[],targets:[],passed:false};
function command(exe,args) {
  const result = spawnSync(exe,args,{cwd:root,encoding:"utf8",timeout:240000,maxBuffer:20*1024*1024});
  report.checks.push({command:[exe,...args],exitCode:result.status,stdout:result.stdout?.slice(-4000),stderr:result.stderr?.slice(-4000)});
  requireCheck(result.status===0,`Failed: ${exe} ${args.join(" ")}: ${result.error?.message ?? result.stderr?.slice(-500)}`);
  return result.stdout;
}
requireCheck(process.env.GITHUB_ACTIONS==="true" && process.env.AKERSELVA_DISPOSABLE_PREVIEW==="1" && process.env.RUNNER_TEMP,
  "Requires explicitly disposable GitHub Actions checkout");
const output = path.resolve(process.env.RUNNER_TEMP,"akerselva-radius-regeneration.json");
requireCheck(!output.startsWith(root+path.sep),"Report must be outside checkout");
try {
  report.head = command("git",["rev-parse","HEAD"]).trim();
  requireCheck(command("git",["status","--porcelain","--untracked-files=normal"]).trim()==="","Checkout is not clean");
  const baseline = read(indexPath), manifest=read(manifestPath);
  const priorIds = new Set(baseline.map(row=>row.id));
  requireCheck(Array.isArray(manifest.files) && targets.every(t=>!priorIds.has(t.id)&&!manifest.files.includes(t.sourceFile)),"Candidate already active or invalid manifest");
  const beforeRuntime = snapshot();
  command("npm",["run","places:index:check"]);
  // Fail closed if the current checkout already has generated-data drift.
  command("npm",["run","places:index:build"]);
  requireCheck(equal(read(indexPath),baseline),"Inherited index drift");
  command("npm",["run","place-open:check"]);
  for (const t of targets) {
    const file="data/"+t.sourceFile, source=read(file);
    requireCheck(source.id===t.id&&source.category===t.category&&source.coordStatus==="needs_manual_visual_qa"&&source.r==null&&source.geometry,"Unexpected source state: "+t.id);
    requireCheck(!fs.existsSync(abs("data/runtime/place-open/"+t.id+".json")),"Existing payload: "+t.id);
    t.source=source;
    write(file,{...source,r:t.r});
  }
  manifest.files.push(...targets.map(t=>t.sourceFile)); write(manifestPath,manifest);
  command("npm",["run","places:index:build"]);
  command("npm",["run","place-open:build"]);
  command("npm",["run","place-open:check"]);
  const next=read(indexPath), added=next.filter(row=>!priorIds.has(row.id));
  requireCheck(next.length===baseline.length+targets.length&&equal(next.filter(row=>priorIds.has(row.id)),baseline),"Existing index rows altered");
  requireCheck(added.length===targets.length&&targets.every(t=>added.filter(row=>row.id===t.id).length===1),"Unexpected index additions");
  report.index={before:baseline.length,after:next.length,priorRowsUnchanged:true,comparison:"deep-strict; object key order ignored; array order retained"};
  const afterRuntime=snapshot(), expectedNew=new Set(targets.map(t=>"data/runtime/place-open/"+t.id+".json"));
  const drift=[...beforeRuntime].filter(([file,hash])=>afterRuntime.get(file)!==hash).map(([file])=>file);
  const newFiles=[...afterRuntime.keys()].filter(file=>!beforeRuntime.has(file));
  report.runtime={priorFiles:beforeRuntime.size,changedOrMissing:drift,newFiles};
  requireCheck(!drift.length&&newFiles.length===expectedNew.size&&newFiles.every(file=>expectedNew.has(file)),"Unexpected existing runtime change");
  for (const t of targets) {
    const row=added.find(row=>row.id===t.id), payload=read("data/runtime/place-open/"+t.id+".json").place;
    const checks={
      source:row.sourceFile===t.sourceFile, identity:payload?.id===t.id,
      radius:row.r===t.r&&payload?.r===t.r,
      coordinates:row.lat===t.source.lat&&row.lon===t.source.lon&&payload?.lat===t.source.lat&&payload?.lon===t.source.lon,
      geometry:equal(payload?.geometry,t.source.geometry),
      readiness:row.coordStatus===t.source.coordStatus&&payload?.coordStatus===t.source.coordStatus
    };
    report.targets.push({id:t.id,r:t.r,checks});
    requireCheck(Object.values(checks).every(Boolean),"Radius/geometry parity: "+t.id);
  }
  report.passed=true;
} catch(error) {
  report.error=String(error.stack??error);
  process.exitCode=1;
} finally {
  fs.writeFileSync(output,JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report,null,2));
}
// The runner checkout is intentionally disposable; never push its modified files.
