// Append-only intake. A plan is never a publication. Apply only in a disposable CI checkout.
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const venues={
  munch_museet:"MUNCH",operahuset:"Den Norske Opera & Ballett",nationaltheatret:"Nationaltheatret",
  det_norske_teatret:"Det Norske Teatret",rockefeller:"Auditorium AS",john_dee:"Auditorium AS",
  sentrum_scene:"Auditorium AS",litteraturhuset:"Litteraturhuset"
};
const categories={MusicEvent:"konsert",TheaterEvent:"teater",DanceEvent:"dans",ExhibitionEvent:"utstilling",VisualArtsEvent:"utstilling",LiteraryEvent:"litteratur",ScreeningEvent:"film",EducationEvent:"foredrag",ChildrensEvent:"familie",ComedyEvent:"standup",Festival:"festival",SportsEvent:"idrett",Event:"event"};
const norm=s=>s.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu," ").trim();
const dateOnly=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s);
function validDate(s){
  if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(s))return false;
  const t=Date.parse(s.slice(0,10)+"T12:00:00Z");
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s.slice(0,10)&&Number.isFinite(Date.parse(s))&&(!s.includes("T")||Number(s.slice(11,13))<24);
}
const canonicalTime=s=>dateOnly(s)?s:new Date(s).toISOString();
const osloDay=s=>dateOnly(s)?s:new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Oslo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(s));
const identity=c=>JSON.stringify([c.place_id,norm(c.title),canonicalTime(c.start)]);
function planImports(report,registry,manifest,existing,now,makeId){
  if(report?.mode!=="review_only"||!Array.isArray(report.queue)||!Array.isArray(report.results)||!Number.isFinite(Date.parse(report.generated_at))||!Number.isFinite(Date.parse(now)))throw Error("Invalid review report");
  const age=Date.parse(now)-Date.parse(report.generated_at);
  if(age< -60000||age>24*3600000)throw Error("Stale review report");
  const allowed=new Set(registry.sources.map(s=>JSON.stringify([s.place_id,s.url])));
  const files=new Map(manifest.files.map(f=>[f.entity_id,f.path]));
  const ids=new Set(existing.map(e=>e.id));
  if(ids.size!==existing.length)throw Error("Duplicate existing IDs");
  const approved=[],held=[],ignored=[];
  const counts=new Map(), raw=new Map();
  for(const r of report.results){
    if(r.outcome!=="structured_events_found"||!Array.isArray(r.candidates))continue;
    for(const c of r.candidates){
      if(typeof c.title!=="string"||!validDate(c.start))continue;
      const k=identity(c); if(!raw.has(k))raw.set(k,[]);
      raw.get(k).push(c);
    }
  }
  for(const c of report.queue){
    if(typeof c.title==="string"&&validDate(c.start)){const k=identity(c);counts.set(k,(counts.get(k)||0)+1);}
  }
  for(const c of report.queue){
    const hold=reason=>held.push({place_id:c.place_id,title:c.title,start:c.start,reason});
    if(c.action==="matched"){ignored.push({title:c.title,place_id:c.place_id,reason:"already_registered"});continue;}
    if(c.action!=="new_candidate"||c.existing_id!==null){hold("requires_editorial_review");continue;}
    if(!Object.hasOwn(venues,c.place_id)||!files.has(c.place_id)||!/^data\/events\/[a-z_]+\/events_[a-z0-9_]+\.json$/.test(files.get(c.place_id))){hold("unmapped_place");continue;}
    if(typeof c.title!=="string"||!norm(c.title)||c.title.length>240||/[<>\u0000-\u001f]/.test(c.title)||!validDate(c.start)||(c.end&&(!validDate(c.end)||dateOnly(c.end)!==dateOnly(c.start)||Date.parse(c.end)<Date.parse(c.start)))){hold("invalid_fields");continue;}
    if(dateOnly(c.start)?osloDay(c.start)<osloDay(now):Date.parse(c.start)<=Date.parse(now)){hold("not_future");continue;}
    if(c.structured_status!=="EventScheduled"||!Object.hasOwn(categories,c.event_type)){hold("unconfirmed_status_or_type");continue;}
    const k=identity(c), observations=raw.get(k)||[];
    if(counts.get(k)!==1||!observations.length||!Array.isArray(c.source_urls)||!c.source_urls.length||!c.source_urls.includes(c.source_url)||!c.source_urls.every(u=>allowed.has(JSON.stringify([c.place_id,u])))){hold("unverified_source_or_duplicate");continue;}
    if(!observations.every(o=>o.action==="new_candidate"&&o.existing_id===null&&o.structured_status===c.structured_status&&o.event_type===c.event_type&&o.end===c.end&&c.source_urls.includes(o.source_url))||!c.source_urls.every(u=>observations.some(o=>o.source_url===u))){hold("conflicting_observations");continue;}
    // A repeated title could be a reschedule, a recurring performance, or a date-only duplicate.
    if(existing.some(e=>e.place_id===c.place_id&&norm(e.title)===norm(c.title))){hold("existing_title_review");continue;}
    if(report.queue.some(o=>o!==c&&o.place_id===c.place_id&&typeof o.title==="string"&&norm(o.title)===norm(c.title))){hold("repeated_title_review");continue;}
    const id=makeId(k);
    if(ids.has(id)){hold("id_collision");continue;}
    ids.add(id);
    const category=categories[c.event_type];
    approved.push({path:files.get(c.place_id),event:{id,place_id:c.place_id,title:c.title,start:c.start,end:c.end||"",status:"upcoming",source:venues[c.place_id],source_url:c.source_url,organizer:venues[c.place_id],category,description:"Se arrangørens program for billettstatus og eventuelle endringer.",tags:["oslo",category],valid_through:osloDay(c.end||c.start),verified_at:osloDay(report.generated_at)}});
  }
  if(approved.length>50)throw Error("Import batch exceeds safety limit");
  return {mode:"append_only_preview",generated_at:now,existing_count:existing.length,approved,held,ignored};
}
function fixtures(makeId){
  const now="2026-12-14T10:00:00Z",url="https://www.munch.no/en/whats-on/",p="munch_museet";
  const manifest={files:[{entity_id:p,path:"data/events/kunst/events_munch_museet.json"}]};
  const registry={sources:[{place_id:p,url}]};
  const base={action:"new_candidate",existing_id:null,place_id:p,title:"New exhibition",start:"2027-01-11T13:00:00+01:00",end:"",source_url:url,source_urls:[url],structured_status:"EventScheduled",event_type:"ExhibitionEvent"};
  const run=(q=[base],old=[],raw=q)=>planImports({mode:"review_only",generated_at:now,queue:q,results:[{outcome:"structured_events_found",candidates:raw}]},registry,manifest,old,now,makeId);
  const a=run(),e=a.approved[0]?.event;
  const checks=[
    a.approved.length===1,e?.category==="utstilling",e?.verified_at==="2026-12-14",e?.end==="",e?.valid_through==="2027-01-11",
    run([base],[e]).approved.length===0,run([base],[e]).existing_count===1,
    run([{...base,action:"schedule_review"}]).held.length===1,
    run([{...base,structured_status:"EventCancelled"}]).approved.length===0,
    run([{...base,structured_status:""}]).approved.length===0,
    run([{...base,event_type:"Unknown"}]).approved.length===0,
    run([{...base,source_urls:["https://evil.example/"]}]).approved.length===0,
    run([{...base,start:"2026-02-30"}]).approved.length===0,
    run([{...base,start:"2026-12-13"}]).approved.length===0,
    run([{...base,start:"2027-01-11T12:00:00"}]).approved.length===0,
    run([{...base,end:"2027-01-10"}]).approved.length===0,
    run([base,base]).approved.length===0,
    run([base,{...base,start:"2027-01-12T13:00:00+01:00"}]).approved.length===0,
    run([base],[],[{...base,structured_status:"EventCancelled"}]).approved.length===0,
    run([base],[{...e,title:"NEW—EXHIBITION",start:"2027-01-11"}]).approved.length===0,
    run([{...base,title:"<script>"}]).approved.length===0,
    run([{...base,place_id:"unknown"}]).approved.length===0,
    run([]).approved.length===0,
    run([base]).approved[0].event.id===e.id,
    run([{...base,start:"2027-01-11T12:00:00Z"}]).approved[0].event.id===e.id
  ];
  if(checks.some(x=>!x))throw Error("Import fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
  return checks.length;
}
const makeId=k=>"evt_auto_"+createHash("sha256").update(k).digest("hex").slice(0,32);
console.log("Import fixtures passed:",fixtures(makeId));
if(process.argv.includes("--preview")){
  const read=p=>JSON.parse(readFileSync(new URL("../"+p,import.meta.url),"utf8"));
  const manifest=read("data/events/events_manifest.json"), registry=read("data/events/source-registry.json");
  const existing=manifest.files.flatMap(f=>{const rows=read(f.path);if(!rows.every(e=>e.place_id===f.entity_id))throw Error("Manifest place mismatch");return rows;});
  const stable=rows=>rows.map(e=>JSON.stringify(Object.fromEntries(Object.entries(e).sort(([a],[b])=>a.localeCompare(b))))).sort().join("\n");
  if(stable(existing)!==stable(read("data/runtime/events-all.json")))throw Error("Runtime out of sync");
  const report=read("events-source-review.json"), plan=planImports(report,registry,manifest,existing,new Date().toISOString(),makeId);
  writeFileSync("events-import-plan.json",JSON.stringify(plan,null,2)+"\n");
  console.log(JSON.stringify({existing:existing.length,approved:plan.approved.length,held:plan.held.length,ignored:plan.ignored.length}));
  if(process.argv.includes("--apply-preview")){
    if(process.env.GITHUB_ACTIONS!=="true")throw Error("Apply preview restricted to disposable Actions checkout");
    if(execFileSync("git",["diff","--name-only"],{encoding:"utf8"}).trim())throw Error("Dirty tracked checkout");
    for(const path of new Set(plan.approved.map(x=>x.path))){
      const rows=read(path);
      rows.push(...plan.approved.filter(x=>x.path===path).map(x=>x.event));
      writeFileSync(path,JSON.stringify(rows,null,2)+"\n");
    }
    if(plan.approved.length){
      execFileSync(process.execPath,["scripts/build-place-open-payloads.mjs"],{stdio:"inherit"});
      execFileSync(process.execPath,["scripts/verify-area-portal.mjs"],{stdio:"inherit"});
      execFileSync(process.execPath,["scripts/audit-events.mjs"],{stdio:"inherit"});
      const after=read("data/runtime/events-all.json"), oldIds=new Set(existing.map(x=>x.id));
      if(stable(after.filter(x=>oldIds.has(x.id)))!==stable(existing)||after.length!==existing.length+plan.approved.length)throw Error("Existing event preservation failed");
      const allowedPaths=new Set(["data/runtime/events-all.json",...plan.approved.flatMap(x=>[x.path,"data/runtime/place-open/"+x.event.place_id+".json"])]);
      if(execFileSync("git",["diff","--name-only"],{encoding:"utf8"}).trim().split("\n").some(p=>!allowedPaths.has(p)))throw Error("Unexpected generated changes");
    }
    writeFileSync("events-import-preview.patch",execFileSync("git",["diff","--binary"],{encoding:"utf8",maxBuffer:16*1024*1024}));
  }
}
