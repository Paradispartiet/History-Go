// Read-only proposals for missing end times. Never apply or publish changes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
const indexUrl="https://www.litteraturhuset.no/nb/kalender";
const detailUrl=u=>typeof u==="string"&&/^https:\/\/www\.litteraturhuset\.no\/nb\/arrangement\/[a-z0-9-]+\/?$/.test(u);
const norm=s=>typeof s==="string"?s.normalize("NFKC").trim().replace(/\s+/g," ").replace(/[–—]/g,"-").toLowerCase():"";
const clock=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Oslo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
function instant(s){
 if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+0[12]:00$/.test(s)||!Number.isFinite(Date.parse(s)))return null;
 const date=new Date(s);
 return clock.format(date).replace(" ","T")===s.slice(0,19)?+date:null;
}
function plan(report,registry,existing,now){
 if(report?.mode!=="review_only"||!Array.isArray(report.queue)||!Array.isArray(report.results)||!Number.isFinite(Date.parse(now))||!Number.isFinite(Date.parse(report.generated_at)))throw Error("Invalid source report");
 const age=Date.parse(now)-Date.parse(report.generated_at);
 if(age< -60000||age>86400000)throw Error("Stale source report");
 if(!registry.sources.some(s=>s.place_id==="litteraturhuset"&&s.url===indexUrl))throw Error("Literature index not registered");
 const ids=new Map(existing.map(e=>[e.id,e]));
 if(ids.size!==existing.length)throw Error("Duplicate existing IDs");
 const approved=[],held=[];
 const q=report.queue.filter(c=>c.action==="end_change_review");
 for(const c of q){
  const hold=reason=>held.push({id:c.existing_id,title:c.title,reason});
  const old=ids.get(c.existing_id);
  if(!old||old.place_id!=="litteraturhuset"||c.place_id!==old.place_id||!old.id.startsWith("evt_litteraturhuset_")||old.end!==""){hold("not_missing_literature_end");continue;}
  const start=instant(c.start),end=instant(c.end),oldStart=instant(old.start);
  if(start===null||end===null||oldStart===null||start!==oldStart||norm(c.title)!==norm(old.title)||!norm(old.title)||old.title.length>240){hold("identity_or_time_unconfirmed");continue;}
  if(start<=Date.parse(now)||c.start.slice(0,10)!==c.end.slice(0,10)||end-start<15*60000||end-start>8*3600000||old.status!=="upcoming"){hold("duration_or_status_review");continue;}
  if(c.evidence_kind!=="literature_detail_html"||c.year_inferred!==false||c.structured_status!==""||c.index_url!==indexUrl||!detailUrl(c.source_url)||!Array.isArray(c.source_urls)||c.source_urls.length!==1||c.source_urls[0]!==c.source_url){hold("unverified_detail_source");continue;}
  const link=(report.cultural_discovered||[]).some(l=>l.place_id===old.place_id&&l.url===c.source_url&&norm(l.index_text).includes(norm(old.title)));
  const raw=report.results.filter(r=>r.place_id===old.place_id&&r.source_url===c.source_url&&r.outcome==="html_calendar_events_found").flatMap(r=>r.candidates||[]);
  const matches=raw.filter(o=>o.existing_id===old.id&&o.action===c.action&&o.source_url===c.source_url&&o.index_url===indexUrl&&o.evidence_kind===c.evidence_kind&&o.year_inferred===false&&o.structured_status===""&&norm(o.title)===norm(c.title)&&o.start===c.start&&o.end===c.end);
  const conflicting=report.queue.filter(o=>o.existing_id===old.id).length!==1||raw.some(o=>o.existing_id===old.id&&!matches.includes(o));
  if(!link||matches.length!==1||conflicting||raw.length!==1){hold("conflicting_or_multisession_evidence");continue;}
  approved.push({id:old.id,expected_start:old.start,expected_end:"",expected_source_url:old.source_url,proposed_end:c.end,source_url:c.source_url,verified_at:clock.format(new Date(report.generated_at)).slice(0,10)});
 }
 if(approved.length>50)throw Error("Review batch exceeds 50");
 return {mode:"end_time_review_only",generated_at:now,existing_count:existing.length,approved,held};
}
function fixtures(){
 const now="2026-12-15T10:00:00Z",url="https://www.litteraturhuset.no/nb/arrangement/test",old={id:"evt_litteraturhuset_test",place_id:"litteraturhuset",title:"Test",start:"2027-01-15T18:00:00+01:00",end:"",status:"upcoming",source_url:indexUrl};
 const c={existing_id:old.id,action:"end_change_review",place_id:old.place_id,title:old.title,start:old.start,end:"2027-01-15T19:00:00+01:00",source_url:url,index_url:indexUrl,source_urls:[url],evidence_kind:"literature_detail_html",year_inferred:false,structured_status:""};
 const registry={sources:[{place_id:old.place_id,url:indexUrl}]};
 const run=(entry=c,rows=[old],raw=[entry],links=[{place_id:old.place_id,url,index_text:"Test Vesaas"}],queue=[entry],date=now)=>plan({mode:"review_only",generated_at:date,queue,results:[{place_id:old.place_id,source_url:url,outcome:"html_calendar_events_found",candidates:raw}],cultural_discovered:links},registry,rows,now);
 assert.equal(run().approved.length,1);
 assert.equal(run().approved[0].proposed_end,c.end);
 assert.equal(run(c,[{...old,end:c.end}]).approved.length,0);
 assert.equal(run({...c,end:"2027-01-15T18:02:00+01:00"}).approved.length,0);
 assert.equal(run({...c,end:"2027-01-16T19:00:00+01:00"}).approved.length,0);
 assert.equal(run({...c,end:"2027-01-15T19:00:00+02:00"}).approved.length,0);
 assert.equal(run({...c,year_inferred:true}).approved.length,0);
 assert.equal(run({...c,title:"Other"}).approved.length,0);
 assert.equal(run({...c,source_url:"https://evil.example/"}).approved.length,0);
 assert.equal(run(c,[old],[c,{...c,end:"2027-01-15T20:00:00+01:00"}]).approved.length,0);
 assert.equal(run(c,[old],[c],[]).approved.length,0);
 assert.equal(run(c,[old],[c],[{place_id:old.place_id,url,index_text:"Other"}]).approved.length,0);
 assert.equal(run(c,[old],[c],[{place_id:old.place_id,url,index_text:"Test"}],[c,c]).approved.length,0);
 assert.equal(run(c,[old],[c],[{place_id:old.place_id,url,index_text:"Test"}],[c,{...c}]).approved.length,0);
 assert.equal(run(c,[old],[c],[{place_id:old.place_id,url,index_text:"Test"}],[c,{...c,action:"cancellation_review"}]).approved.length,0);
 assert.equal(run(c,[{...old,id:"evt_auto_litteraturhuset_test"}]).approved.length,0);
 assert.throws(()=>run(c,[old],[c],[],[c],"2026-12-13T10:00:00Z"),/Stale/);
 assert.equal(run(c,[old],[c,{...c,existing_id:null}]).approved.length,0);
 assert.equal(run(c,[{...old,status:"cancelled"}]).approved.length,0);
 console.log("End-time review fixtures passed: 19");
}
fixtures();
if(process.argv.includes("--preview")){
 const read=p=>JSON.parse(readFileSync(new URL("../"+p,import.meta.url),"utf8"));
 const p=plan(read("events-source-review.json"),read("data/events/source-registry.json"),read("data/runtime/events-all.json"),new Date().toISOString());
 writeFileSync(new URL("../events-end-time-review.json",import.meta.url),JSON.stringify(p,null,2)+"\n");
 console.log(JSON.stringify({existing:p.existing_count,end_time_proposals:p.approved.length,held:p.held.length}));
}
