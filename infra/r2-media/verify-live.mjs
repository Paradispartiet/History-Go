// Read-only release verification. No credentials, arbitrary origins or writes.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {ALLOWED, ALLOWED_V2} from "./worker.mjs";

const ROOT = new URL("../../", import.meta.url);
const DIRECT = "https://pub-abe2a64010c3432ca0c0f4bb0e8fa547.r2.dev";
const WORKER = "https://history-go-media.history-go-aha.workers.dev";
const TARGETS = Object.freeze({"direct":DIRECT, "worker-v1":WORKER, "worker-v2":WORKER});
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const json = async path => JSON.parse(await readFile(new URL(path, ROOT),"utf8"));
const map = rows => Object.fromEntries(rows.map(row=>[row.key,row.bytes]));

export async function loadVerifiedRows() {
  const [music, literature, activeMusic, activeLiterature, approval] = await Promise.all([
    json("docs/R2_MEDIA_VERIFIED_PILOT.json"), json("docs/R2_MEDIA_LITERATURE_TRANSFER_20261209.json"),
    json("data/badges/musikk.json"), json("data/badges/litteratur.json"),
    json("data/badges/litteratur_eight_visual_candidates_20261124.json")
  ]);
  assert.equal(music.version,1);
  assert.equal(music.scope,"music-pilot");
  assert.equal(music.production_enabled,false);
  assert.equal(music.test_origin,DIRECT);
  assert.equal(literature.version,1);
  assert.equal(literature.scope,"literature-underbadges-transfer-evidence");
  assert.equal(literature.production_enabled,false);
  assert.equal(literature.worker_allowlist_enabled,false);
  assert.equal(approval.visualApprovalReceived,true);
  assert.equal(approval.assetsUploadedToGithub,true);
  assert.equal(approval.visualApproval.date,"2026-11-25");
  assert.equal(activeMusic.id,"musikk");
  assert.equal(activeLiterature.id,"litteratur");
  const musicRows=Object.entries(music.images).map(([path,row])=>({...row,path}));
  const literatureRows=literature.images;
  assert.equal(musicRows.length,10);
  assert.equal(literatureRows.length,8);
  assert.deepEqual(new Set(musicRows.map(r=>r.path)),new Set([activeMusic.image,...Object.values(activeMusic.subBadgeImages)]));
  assert.deepEqual(new Set(literatureRows.map(r=>r.path)),new Set(Object.values(activeLiterature.subBadgeImages)));
  assert.deepEqual(new Set(literatureRows.map(r=>r.id)),new Set(approval.visualApproval.scope));
  assert.equal(approval.candidates.length,8);
  for(const row of literatureRows){
    const candidate=approval.candidates.find(a=>a.id===row.id)?.webp;
    assert.ok(candidate);
    assert.equal(activeLiterature.subBadgeImages[row.id],row.path);
    for(const key of ["path","sha256","bytes"]) assert.equal(row[key],candidate[key]);
  }
  const all=[...musicRows,...literatureRows];
  assert.equal(new Set(all.map(r=>r.path)).size,18);
  assert.equal(new Set(all.map(r=>r.key)).size,18);
  assert.equal(musicRows.reduce((n,r)=>n+r.bytes,0),music.total_bytes);
  assert.equal(literatureRows.reduce((n,r)=>n+r.bytes,0),4069316);
  assert.equal(literature.total_bytes,4069316);
  assert.deepEqual(map(musicRows),ALLOWED);
  assert.deepEqual(map(all),ALLOWED_V2);
  for(const row of all){
    assert.match(row.path,/^bilder\/merker\/(?:musikk-brodert-v1\.webp|musikk\/undermerker\/[a-z_]+-brodert-v2\.webp|litteratur\/undermerker\/[a-z_]+-brodert-v1\.webp)$/);
    assert.match(row.sha256,/^[a-f0-9]{64}$/);
    assert.equal(row.key,`media/v1/${row.sha256}/${row.path.split("/").pop()}`);
    assert.equal(row.content_type,"image/webp");
    assert.ok(Number.isSafeInteger(row.bytes)&&row.bytes>0);
    const bytes=await readFile(new URL(row.path,ROOT));
    assert.equal(bytes.length,row.bytes);
    assert.equal(bytes.subarray(0,4).toString(),"RIFF");
    assert.equal(bytes.subarray(8,12).toString(),"WEBP");
    assert.equal(hash(bytes),row.sha256);
  }
  return {music:musicRows,literature:literatureRows,all};
}

async function exactBody(response, size){
  assert.ok(response.body,"Missing response body");
  const reader=response.body.getReader();
  const chunks=[];
  let length=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done) break;
      length+=value.byteLength;
      if(length>size) throw Error("Response exceeds expected length");
      chunks.push(Buffer.from(value));
    }
    assert.equal(length,size,"Response length");
    return Buffer.concat(chunks,length);
  } finally {
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}

export async function verifyLive(target,{fetchImpl=fetch,log=console.log}={}){
  if(!Object.hasOwn(TARGETS,target)) throw Error("Unknown verification target");
  const rows=await loadVerifiedRows();
  const origin=TARGETS[target];
  const selected=target==="worker-v1"?rows.music:rows.all;
  const failures=[];
  const counts={get:0,head:0,rejections:0};
  async function request(key,method){
    const url=origin+"/"+key;
    const res=await fetchImpl(url,{method,redirect:"error",signal:AbortSignal.timeout(20000),headers:{"Accept-Encoding":"identity","User-Agent":"HistoryGo-R2-ReadOnly-Verification/2.0"}});
    assert.equal(res.url,url,"Unexpected response URL");
    return res;
  }
  for(const row of selected){
    for(const method of ["HEAD","GET"]){
      try{
        const res=await request(row.key,method);
        assert.equal(res.status,200,"HTTP status");
        assert.equal(res.headers.get("content-type")?.split(";")[0].trim().toLowerCase(),row.content_type);
        assert.equal(res.headers.get("content-length"),String(row.bytes));
        if(method==="GET") assert.equal(hash(await exactBody(res,row.bytes)),row.sha256,"SHA-256 mismatch");
        else assert.equal(res.body,null,"HEAD body must be absent");
        counts[method.toLowerCase()]++;
        log(`PASS ${method} ${row.path}`);
      }catch(error){
        failures.push(`${method} ${row.path}: ${error.message}`);
        log("FAIL "+failures.at(-1));
      }
    }
  }
  // Only safe GET probes; never try a write method against a live endpoint.
  if(target!=="direct"){
    const rejected=["","private/file.json",selected[0].key+"?x=1"];
    if(target==="worker-v1") rejected.push(...rows.literature.map(r=>r.key));
    for(const key of rejected){
      try{
        const res=await request(key,"GET");
        try{
          assert.equal(res.status,404,"Unexpected acceptance of non-allowlisted request");
          assert.equal(res.headers.get("cache-control"),"no-store");
        }finally{await res.body?.cancel();}
        counts.rejections++;
        log("PASS rejected "+(key||"(root)"));
      }catch(error){failures.push("Rejection "+key+": "+error.message);log("FAIL "+failures.at(-1));}
    }
  }
  const result={target,objects:selected.length,totalBytes:selected.reduce((n,r)=>n+r.bytes,0),...counts,failures};
  log(JSON.stringify(result));
  return result;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    if(process.argv.length!==3) throw Error("Usage: node infra/r2-media/verify-live.mjs direct|worker-v1|worker-v2");
    const result=await verifyLive(process.argv[2]);
    if(result.failures.length) process.exitCode=1;
  }catch(error){console.error(error.message);process.exitCode=1;}
}
