import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import worker,{ALLOWED} from "../infra/r2-media/worker.mjs";
const manifest = JSON.parse(await readFile(new URL("../docs/R2_MEDIA_VERIFIED_PILOT.json",import.meta.url),"utf8"));
const images = Object.entries(manifest.images);
const request = (key,method="GET") => new Request("https://pilot.example/"+key,{method});
const calls = [];
const objects = new Map();
for (const [path,row] of images) {
  const body = await readFile(new URL("../"+path,import.meta.url));
  assert.equal(body.length,row.bytes);
  assert.equal(createHash("sha256").update(body).digest("hex"),row.sha256);
  objects.set(row.key,{body,size:body.length,httpMetadata:{contentType:"image/webp"},httpEtag:'"test"'});
}
const env = {MEDIA:{get:async key=>{calls.push(["get",key]);return objects.get(key)||null;},head:async key=>{calls.push(["head",key]);return objects.get(key)||null;}}};
test("exact allowlist matches verified manifest, all ten original bytes served",async()=>{
  assert.deepEqual(ALLOWED,Object.fromEntries(images.map(([,r])=>[r.key,r.bytes])));
  for (const [,row] of images) {
    const res=await worker.fetch(request(row.key),env);
    assert.equal(res.status,200);
    assert.equal(res.headers.get("content-type"),"image/webp");
    assert.equal(res.headers.get("content-length"),String(row.bytes));
    assert.equal(res.headers.get("access-control-allow-origin"),"*");
    assert.equal(createHash("sha256").update(Buffer.from(await res.arrayBuffer())).digest("hex"),row.sha256);
  }
});
test("HEAD uses only head and no response body",async()=>{
  const key=images[0][1].key;
  calls.length=0;
  const res=await worker.fetch(request(key,"HEAD"),env);
  assert.equal(res.status,200);
  assert.equal(await res.text(),"");
  assert.deepEqual(calls,[["head",key]]);
});
test("reject arbitrary keys, query strings and write methods before storage access",async()=>{
  calls.length=0;
  const key=images[0][1].key;
  for(const k of ["","private/file.json","media/v1/"+ "a".repeat(64)+"/other.webp",key+"?x=1",key+"%2fmore"]){
    const res=await worker.fetch(request(k),env);assert.equal(res.status,404);assert.equal(res.headers.get("cache-control"),"no-store");
  }
  for(const method of ["PUT","POST","DELETE","PATCH","OPTIONS"]){
    const res=await worker.fetch(request(key,method),env);assert.equal(res.status,405);
  }
  assert.equal(calls.length,0);
});
test("missing, wrong size, wrong type and unavailable bucket fail closed",async()=>{
  const key=images[0][1].key;
  for(const [value,status] of [[null,404],[{...objects.get(key),size:0},502],[{...objects.get(key),httpMetadata:{contentType:"text/html"}},502]]){
    const res=await worker.fetch(request(key),{MEDIA:{get:async()=>value}});assert.equal(res.status,status);assert.equal(res.headers.get("cache-control"),"no-store");
  }
  assert.equal((await worker.fetch(request(key),{MEDIA:{get:async()=>{throw Error("secret internal error")}}})).status,503);
});
test("deployment configuration is closed by default",async()=>{
  const c=JSON.parse(await readFile(new URL("../infra/r2-media/wrangler.json",import.meta.url),"utf8"));
  assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.equal(c.routes,undefined);
  assert.deepEqual(c.r2_buckets,[{binding:"MEDIA",bucket_name:"history-go-media"}]);
});
