import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import worker,{ALLOWED,ALLOWED_V2,createWorker} from "../infra/r2-media/worker.mjs";
import {loadVerifiedRows,verifyLive} from "../infra/r2-media/verify-live.mjs";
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

test("PNG delivery is available only through an explicit allowlist; production remains music-only",async()=>{
  const body=await readFile(new URL("../bilder/merker/historie.PNG",import.meta.url));
  const key="media/v1/"+createHash("sha256").update(body).digest("hex")+"/historie.PNG";
  const value={body,size:body.length,httpMetadata:{contentType:"image/png"}};
  let reads=0;
  const pngEnv={MEDIA:{get:async k=>{assert.equal(k,key);reads++;return value;},head:async k=>{assert.equal(k,key);reads++;return value;}}};
  assert.equal((await worker.fetch(request(key),pngEnv)).status,404);
  assert.equal(reads,0);
  const allowed={[key]:body.length};
  const pilot=createWorker(allowed);
  delete allowed[key]; // configuration is copied, not mutable after construction
  const get=await pilot.fetch(request(key),pngEnv);
  assert.equal(get.status,200);
  assert.equal(get.headers.get("content-type"),"image/png");
  assert.equal(get.headers.get("content-length"),String(body.length));
  assert.deepEqual(Buffer.from(await get.arrayBuffer()),body);
  const head=await pilot.fetch(request(key,"HEAD"),pngEnv);
  assert.equal(head.status,200);
  assert.equal(head.headers.get("content-type"),"image/png");
  assert.equal(await head.text(),"");
  assert.equal(reads,2);
  assert.equal((await pilot.fetch(request(key+"?x=1"),pngEnv)).status,404);
  assert.equal((await pilot.fetch(request(key,"PUT"),pngEnv)).status,405);
  assert.equal(reads,2);
  for(const invalid of [{...value,httpMetadata:{contentType:"image/webp"}},{...value,size:body.length-1},{...value,body:null}]){
    const res=await pilot.fetch(request(key),{MEDIA:{get:async()=>invalid}});
    assert.equal(res.status,502);
  }
  const unsupported=key.replace(/\.PNG$/,".svg");
  assert.equal((await createWorker({[unsupported]:body.length}).fetch(request(unsupported),pngEnv)).status,404);
  assert.equal(reads,2);
});

test("V2 candidate matches all 18 active locally verified objects; default still rejects literature",async()=>{
  const rows=await loadVerifiedRows();
  assert.equal(rows.all.length,18);
  assert.equal(rows.all.reduce((n,r)=>n+r.bytes,0),8734594);
  const candidate=createWorker(ALLOWED_V2);
  for(const row of rows.literature){
    const body=await readFile(new URL("../"+row.path,import.meta.url));
    objects.set(row.key,{body,size:body.length,httpMetadata:{contentType:"image/webp"},httpEtag:'"test-v2"'});
    for(const method of ["GET","HEAD"]){
      calls.length=0;
      assert.equal((await worker.fetch(request(row.key,method),env)).status,404);
      assert.equal(calls.length,0);
    }
  }
  for(const row of rows.all){
    calls.length=0;
    const get=await candidate.fetch(request(row.key),env);
    assert.equal(get.status,200);
    assert.equal(get.headers.get("content-type"),"image/webp");
    assert.equal(get.headers.get("content-length"),String(row.bytes));
    assert.equal(get.headers.get("x-content-type-options"),"nosniff");
    assert.equal(createHash("sha256").update(Buffer.from(await get.arrayBuffer())).digest("hex"),row.sha256);
    const head=await candidate.fetch(request(row.key,"HEAD"),env);
    assert.equal(head.status,200);
    assert.equal(head.headers.get("content-length"),String(row.bytes));
    assert.equal(await head.text(),"");
    assert.deepEqual(calls,[["get",row.key],["head",row.key]]);
  }
  assert.equal(Object.isFrozen(ALLOWED_V2),true);
});

test("V2 candidate denies unlisted and malformed paths, writes and unsafe bucket responses",async()=>{
  const rows=await loadVerifiedRows();
  const row=rows.literature[0], candidate=createWorker(ALLOWED_V2);
  const local=await readFile(new URL("../"+row.path,import.meta.url));
  const value={body:local,size:local.length,httpMetadata:{contentType:"image/webp"}};
  calls.length=0;
  for(const key of ["","private/file.json",row.key+"?x=1",row.key+"%2fmore",row.key.replace(row.sha256,"0".repeat(64))]){
    const res=await candidate.fetch(request(key),env);
    assert.equal(res.status,404);
    assert.equal(res.headers.get("cache-control"),"no-store");
  }
  for(const method of ["POST","PUT","PATCH","DELETE","OPTIONS"]){
    const res=await candidate.fetch(request(row.key,method),env);
    assert.equal(res.status,405);
    assert.equal(res.headers.get("allow"),"GET, HEAD");
  }
  assert.equal(calls.length,0);
  for(const [bad,status] of [[null,404],[{...value,size:1},502],[{...value,httpMetadata:{contentType:"text/html"}},502],[{...value,body:null},502]]){
    const res=await candidate.fetch(request(row.key),{MEDIA:{get:async()=>bad}});
    assert.equal(res.status,status);
    assert.equal(res.headers.get("cache-control"),"no-store");
  }
  const err=await candidate.fetch(request(row.key),{MEDIA:{get:async()=>{throw Error("private secret")}}});
  assert.equal(err.status,503);
  assert.doesNotMatch(await err.text(),/private secret/);
});

test("read-only live verifier covers all three fixed target modes with mocked network",async()=>{
  const rows=await loadVerifiedRows();
  const byKey=new Map();
  for(const row of rows.all){
    const body=await readFile(new URL("../"+row.path,import.meta.url));
    byKey.set(row.key,{body,size:body.length,httpMetadata:{contentType:"image/webp"}});
  }
  const bucket={MEDIA:{get:async key=>byKey.get(key)||null,head:async key=>byKey.get(key)||null}};
  for(const [target,count,rejections] of [["direct",18,0],["worker-v1",10,11],["worker-v2",18,3]]){
    const observed=[];
    const responder=target==="worker-v1"?worker:createWorker(ALLOWED_V2);
    const result=await verifyLive(target,{log:()=>{},fetchImpl:async(url,opts)=>{
      assert.ok(["GET","HEAD"].includes(opts.method));
      assert.equal(opts.redirect,"error");
      observed.push([url,opts.method]);
      const response=await responder.fetch(new Request(url,{method:opts.method}),bucket);
      Object.defineProperty(response,"url",{value:url});
      return response;
    }});
    assert.deepEqual(result.failures,[]);
    assert.equal(result.objects,count);
    assert.equal(result.head,count);
    assert.equal(result.get,count);
    assert.equal(result.rejections,rejections);
    assert.equal(observed.length,count*2+rejections);
  }
  await assert.rejects(verifyLive("https://arbitrary.example",{fetchImpl:async()=>{throw Error("must never fetch")}}),/Unknown verification target/);
});

test("live verifier rejects byte corruption even if size and MIME match",async()=>{
  const rows=await loadVerifiedRows();
  const byKey=new Map();
  for(const row of rows.all){
    const body=await readFile(new URL("../"+row.path,import.meta.url));
    byKey.set(row.key,{body,size:body.length,httpMetadata:{contentType:"image/webp"}});
  }
  const key=rows.literature[0].key;
  const original=byKey.get(key);
  const corrupt=Buffer.from(original.body);
  corrupt[corrupt.length-1]^=1;
  byKey.set(key,{...original,body:corrupt});
  const candidate=createWorker(ALLOWED_V2);
  const bucket={MEDIA:{get:async k=>byKey.get(k)||null,head:async k=>byKey.get(k)||null}};
  const result=await verifyLive("direct",{log:()=>{},fetchImpl:async(url,opts)=>{
    const response=await candidate.fetch(new Request(url,{method:opts.method}),bucket);
    Object.defineProperty(response,"url",{value:url});
    return response;
  }});
  assert.equal(result.head,18);
  assert.equal(result.get,17);
  assert.equal(result.failures.length,1);
  assert.match(result.failures[0],/SHA-256 mismatch/);
});
