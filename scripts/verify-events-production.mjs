// Verify public Pages data against the checked-out canonical runtime snapshot.
// No writes to canonical data; network failures never imply cancellations.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";

const root=new URL("../",import.meta.url);
const base=new URL("https://paradispartiet.github.io/History-Go/");
const aggregate="data/runtime/events-all.json";
const read=path=>JSON.parse(readFileSync(new URL(path,root),"utf8"));
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const serial=x=>JSON.stringify(stable(x));
const hash=x=>createHash("sha256").update(serial(x)).digest("hex");
function index(rows){
 if(!Array.isArray(rows)||rows.some(e=>!e||typeof e.id!=="string"||!e.id||typeof e.place_id!=="string"||!e.place_id))throw Error("Invalid event array");
 const byId=new Map(rows.map(e=>[e.id,e]));
 if(byId.size!==rows.length)throw Error("Duplicate event IDs");
 return byId;
}
function compare(expected,actual){
 const e=index(expected),a=index(actual);
 const missing=[...e.keys()].filter(id=>!a.has(id));
 const extra=[...a.keys()].filter(id=>!e.has(id));
 const changed=[...e.keys()].filter(id=>a.has(id)&&serial(e.get(id))!==serial(a.get(id)));
 return {expected:e.size,actual:a.size,matched:e.size-missing.length-changed.length,missing,extra,changed,expected_sha256:hash([...e.values()].sort((a,b)=>a.id.localeCompare(b.id))),actual_sha256:hash([...a.values()].sort((a,b)=>a.id.localeCompare(b.id))),status:missing.length||extra.length||changed.length?"divergent":"exact"};
}
function target(path){
 if(path!==aggregate&&!/^data\/runtime\/place-open\/[a-z0-9_]+\.json$/.test(path))throw Error("Unexpected verification path");
 const url=new URL(path,base);
 if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))throw Error("Unexpected verification origin");
 return url;
}
async function fetchJson(path){
 const url=target(path);
 // Query value avoids a stale intermediate response; endpoint and origin are fixed.
 url.searchParams.set("hg_events_verify",String(Date.now()));
 const r=await fetch(url,{redirect:"manual",signal:AbortSignal.timeout(20000),headers:{"Accept":"application/json","Cache-Control":"no-cache","User-Agent":"HistoryGo-Events-Production-Verify/1.0"}});
 if(!r.ok)throw Error("HTTP "+r.status);
 if(!r.headers.get("content-type")?.toLowerCase().includes("json"))throw Error("Response is not JSON");
 const reader=r.body.getReader();let size=0,body="";const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16*1024*1024)throw Error("JSON exceeds size limit");body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
 return {json:JSON.parse(body),http_status:r.status,etag:r.headers.get("etag"),last_modified:r.headers.get("last-modified")};
}
async function check(path,expected,place=null){
 try{
  const r=await fetchJson(path),rows=place?r.json?.events:r.json;
  if(place&&Array.isArray(rows)&&rows.some(x=>x.place_id!==place))throw Error("Payload contains another place");
  return {path,place,http_status:r.http_status,etag:r.etag,last_modified:r.last_modified,...compare(expected,rows)};
 }catch(error){return {path,place,status:"unavailable",expected:expected.length,error:String(error.message).slice(0,200)};}
}
function reportStatus(checks){return checks.some(c=>c.status==="unavailable")?"incomplete":checks.some(c=>c.status!=="exact")?"divergent":"exact";}
function fixtures(){
 const a={id:"a",place_id:"p",title:"A",start:"2027-01-01"},b={...a,id:"b"},c={...a,id:"c"};
 assert.equal(compare([a,b],[b,a]).status,"exact");
 assert.equal(compare([a],[{start:a.start,title:a.title,place_id:a.place_id,id:a.id}]).status,"exact");
 assert.deepEqual(compare([a,b],[a,c]).missing,["b"]);
 assert.deepEqual(compare([a,b],[a,c]).extra,["c"]);
 assert.deepEqual(compare([a],[{...a,title:"B"}]).changed,["a"]);
 assert.equal(compare([a],[a]).expected_sha256,compare([a],[a]).actual_sha256);
 assert.throws(()=>compare([a],[a,a]),/Duplicate/);
 assert.throws(()=>compare([a],{}),/Invalid/);
 assert.throws(()=>target("../evil.json"),/Unexpected/);
 assert.throws(()=>target("https://elsewhere.example/events.json"),/Unexpected/);
 assert.equal(target(aggregate).href,base.href+aggregate);
 assert.equal(reportStatus([{status:"exact"},{status:"divergent"}]),"divergent");
 assert.equal(reportStatus([{status:"divergent"},{status:"unavailable"}]),"incomplete");
 assert.equal(reportStatus([{status:"exact"}]),"exact");
 console.log("Production verification fixtures passed: 14");
}
fixtures();
if(process.argv.includes("--live")){
 const expected=read(aggregate);index(expected);
 const places=[...new Set(expected.map(e=>e.place_id))].sort();
 const checks=[await check(aggregate,expected)];
 for(let i=0;i<places.length;i+=4){
  checks.push(...await Promise.all(places.slice(i,i+4).map(place=>check("data/runtime/place-open/"+place+".json",expected.filter(e=>e.place_id===place),place))));
 }
 const report={schema_version:1,generated_at:new Date().toISOString(),expected_commit:process.env.GITHUB_SHA||null,base_url:base.href,status:reportStatus(checks),expected_events:expected.length,expected_places:places.length,exact_places:checks.slice(1).filter(c=>c.status==="exact").length,checks};
 writeFileSync(new URL("events-production-review.json",root),JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify({status:report.status,expected_events:expected.length,aggregate:checks[0],exact_places:report.exact_places,expected_places:places.length}));
 if(process.argv.includes("--strict")&&report.status!=="exact")process.exitCode=1;
}
