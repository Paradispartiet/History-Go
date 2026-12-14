// Structured-data discovery only; never changes the canonical Events register.
import {readFileSync,writeFileSync} from "node:fs";
function extractCandidates(html, source, existing) {
  const clean=s=>typeof s==="string"?s.normalize("NFKC").trim().replace(/\s+/g," "):"";
  const norm=s=>clean(s).toLowerCase();
  const valid=s=>{if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(s))return false;const d=new Date(s.slice(0,10)+"T12:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s.slice(0,10)&&Number.isFinite(Date.parse(s));};
  const datesEqual=(a,b)=>a===b||(valid(a)&&valid(b)&&a.includes("T")&&b.includes("T")&&Date.parse(a)===Date.parse(b));
  const types=v=>(Array.isArray(v)?v:[v]).map(t=>typeof t==="string"?t.split(/[\/#]/).pop():"");
  const candidates=[],issues=[],seen=new Set();
  let blocks=0,structured=0;
  function visit(node) {
    if(Array.isArray(node)){node.forEach(visit);return}
    if(!node||typeof node!=="object")return;
    if(types(node["@type"]).some(t=>["Event","ExhibitionEvent","MusicEvent","TheaterEvent","EducationEvent","LiteraryEvent","DanceEvent","ScreeningEvent","Festival","ChildrensEvent","ComedyEvent","SportsEvent","VisualArtsEvent"].includes(t))){
      structured++;
      const title=clean(node.name),start=node.startDate,end=node.endDate||"";
      const loc=Array.isArray(node.location)?node.location:[node.location];
      const atVenue=loc.some(l=>source.aliases.includes(norm(typeof l==="string"?l:l?.name)));
      if(!title||!valid(start)|| (end&&(!valid(end)||Date.parse(end)<Date.parse(start)))||!atVenue){issues.push({title,reason:"incomplete_or_unmapped_event",details:[...(!title?["missing_title"]:[]),...(!valid(start)?["invalid_or_missing_start"]:[]),...(end&&(!valid(end)||Date.parse(end)<Date.parse(start))?["invalid_end"]:[]),...(!atVenue?["unmapped_venue"]:[])],venue_names:loc.map(l=>clean(typeof l==="string"?l:l?.name)).filter(Boolean).slice(0,8),start_value:typeof start==="string"?start.slice(0,80):null});}
      else {
        const status=typeof node.eventStatus==="string"?node.eventStatus.split(/[\/#]/).pop():"";
        const key=JSON.stringify([norm(title),start,end,status]);if(!seen.has(key)){
          seen.add(key);
          const matches=existing.filter(e=>e.place_id===source.place_id&&norm(e.title)===norm(title)&&datesEqual(e.start,start));
          const sameTitle=existing.filter(e=>e.place_id===source.place_id&&norm(e.title)===norm(title));
          let action=matches.length>1?"ambiguous_match":matches.length===1?(status==="EventCancelled"?"cancellation_review":status==="EventPostponed"||status==="EventRescheduled"||status==="EventMovedOnline"?"schedule_review":end&&!datesEqual(matches[0].end,end)?"end_change_review":"matched"):(sameTitle.length||["EventCancelled","EventPostponed","EventRescheduled","EventMovedOnline"].includes(status)?"schedule_review":"new_candidate");
          candidates.push({action,existing_id:matches.length===1?matches[0].id:null,place_id:source.place_id,title,start,end,source_url:source.url,structured_status:status,event_type:types(node["@type"]).find(t=>t!=="Event")||"Event"});
        }
      }
    }
    if(node["@graph"])visit(node["@graph"]);
    for(const k of ["mainEntity","itemListElement","item","subEvent","event"])if(node[k])visit(node[k]);
  }
  for(const m of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){blocks++;try{visit(JSON.parse(m[1]))}catch{issues.push({reason:"invalid_json_ld"})}}
  return {source_url:source.url,place_id:source.place_id,blocks,structured,candidates,issues,outcome:structured?"structured_events_found":"no_structured_events"};
}
function verifyExtractor(){
  const src={url:"https://www.munch.no/en/whats-on/",place_id:"munch_museet",aliases:["munch","munchmuseet"]};
  const old={id:"old",place_id:src.place_id,title:"Tour",start:"2027-01-11T13:00:00+01:00",end:""};
  const evt={"@type":"Event",name:"Tour",startDate:old.start,location:{"@type":"Place",name:"MUNCH"}};
  const html=x=>`<script type="application/ld+json">${JSON.stringify(x)}</script>`;
  const run=x=>extractCandidates(html(x),src,[old]);
  const checks=[
    run(evt).candidates[0]?.action==="matched",
    run({...evt,endDate:"2027-01-11T14:00:00+01:00"}).candidates[0]?.action==="end_change_review",
    run({...evt,eventStatus:"https://schema.org/EventCancelled"}).candidates[0]?.action==="cancellation_review",
    run({...evt,startDate:"2027-01-12T13:00:00+01:00"}).candidates[0]?.action==="schedule_review",
    run({...evt,name:"New event"}).candidates[0]?.action==="new_candidate",
    run({...evt,location:{name:"Other venue"}}).candidates.length===0,
    run({...evt,startDate:"2027-02-30"}).candidates.length===0,
    run({...evt,startDate:"2027-01-11T13:00:00"}).candidates.length===0,
    run({...evt,endDate:"2027-01-10"}).candidates.length===0,
    run({"@graph":[evt,evt]}).candidates.length===1,
    extractCandidates("<p>Nothing here</p>",src,[old]).outcome==="no_structured_events",
    extractCandidates('<script type="application/ld+json">broken</script>',src,[old]).issues.length===1,
    run({...evt,startDate:"2027-01-11T12:00:00Z"}).candidates[0]?.existing_id==="old",
    run({...evt,name:"Other",eventStatus:"EventCancelled"}).candidates[0]?.action==="schedule_review",
    run({...evt,eventStatus:"EventRescheduled"}).candidates[0]?.action==="schedule_review",
    extractCandidates(html(evt),src,[old,{...old,id:"another"}]).candidates[0]?.action==="ambiguous_match"
  ];if(checks.some(x=>!x))throw Error("fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));return checks.length;
}
const venueHosts = {
  munch_museet:"www.munch.no", operahuset:"www.operaen.no",
  nationaltheatret:"www.nationaltheatret.no", det_norske_teatret:"www.detnorsketeatret.no",
  rockefeller:"www.rockefeller.no", john_dee:"www.rockefeller.no", sentrum_scene:"www.rockefeller.no",
  litteraturhuset:"www.litteraturhuset.no"
};
function validatedUrl(source,places){
  const url=new URL(source.url);
  if(url.protocol!=="https:"||!Object.hasOwn(venueHosts,source.place_id)||url.hostname!==venueHosts[source.place_id]||url.port||url.username||url.password||url.hash||!places.has(source.place_id)||!Array.isArray(source.aliases)||!source.aliases.length||source.aliases.some(a=>typeof a!=="string"||!a.trim()||a!==a.trim().toLowerCase()))throw Error("Source not allowed");
  return url;
}
function consolidate(results){
  const groups=new Map(), norm=v=>v.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase(), date=v=>v&&v.includes("T")?new Date(v).toISOString():v;
  for(const r of results)for(const c of r.candidates){
    const key=JSON.stringify([c.place_id,norm(c.title),date(c.start)]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(c);
  }
  return [...groups.values()].map(items=>{
    const distinct=new Set(items.map(c=>JSON.stringify([c.action,c.existing_id,date(c.end),c.structured_status,c.event_type])));
    return {...items[0],action:distinct.size>1?"conflicting_evidence_review":items[0].action,source_urls:[...new Set(items.map(c=>c.source_url))].sort(),observations:items};
  });
}
function verifyMultiSource(){
  const base={url:"https://www.rockefeller.no/",place_id:"john_dee",aliases:["john dee"]};
  const event={"@type":"MusicEvent",name:"Concert",startDate:"2027-01-11T13:00:00+01:00",location:{name:"John Dee"}};
  const run=(e,s=base)=>extractCandidates(`<script type="application/ld+json">${JSON.stringify(e)}</script>`,s,[]);
  const first=run(event);
  const checks=[
    first.candidates.length===1,
    run(event,{...base,place_id:"rockefeller",aliases:["rockefeller"]}).candidates.length===0,
    run(event,{...base,place_id:"sentrum_scene",aliases:["sentrum scene"]}).candidates.length===0,
    consolidate([first,first]).length===1,
    consolidate([first,run({...event,startDate:"2027-01-11T12:00:00Z"})]).length===1,
    consolidate([first,run({...event,eventStatus:"EventCancelled"})])[0].action==="conflicting_evidence_review",
    consolidate([first,run({...event,endDate:"2027-01-11T14:00:00+01:00"})])[0].action==="conflicting_evidence_review",
    consolidate([first,run({...event,startDate:"2027-01-12T13:00:00+01:00"})]).length===2,
    consolidate([{candidates:[]}]).length===0
  ];
  if(checks.some(x=>!x))throw Error("multi-source fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
  return checks.length;
}
function verifySourcePolicy(){
  const places=new Set(Object.keys(venueHosts)), base={url:"https://www.rockefeller.no/",place_id:"john_dee",aliases:["john dee"]};
  const allowed=s=>{try{validatedUrl(s,places);return true}catch{return false}};
  const checks=[allowed(base),!allowed({...base,url:"https://evil.example/"}),!allowed({...base,place_id:"operahuset"}),!allowed({...base,url:"https://www.rockefeller.no.evil.example/"}),!allowed({...base,url:"https://x@www.rockefeller.no/"}),!allowed({...base,aliases:[]}),!allowed({...base,url:"http://www.rockefeller.no/"})];
  if(checks.some(x=>!x))throw Error("source policy fixture failure");
  return checks.length;
}
const checks=verifyExtractor()+verifyMultiSource()+verifySourcePolicy();
console.log("Source discovery fixtures passed:",checks);
if(process.argv.includes("--live")){
 const config=JSON.parse(readFileSync(new URL("../data/events/source-registry.json",import.meta.url),"utf8"));
 const existing=JSON.parse(readFileSync(new URL("../data/runtime/events-all.json",import.meta.url),"utf8"));
 if(config.schema_version!==1||!Array.isArray(config.sources)||config.sources.length>30)throw Error("Invalid source registry");
 const manifest=JSON.parse(readFileSync(new URL("../data/events/events_manifest.json",import.meta.url),"utf8"));
 const places=new Set(manifest.files.map(x=>x.entity_id));
 const results=[], cache=new Map();
 for(const source of config.sources){
  try{
   const url=validatedUrl(source,places);
   if(!cache.has(url.href))cache.set(url.href,fetchHtml(url));
   const html=await cache.get(url.href);
   results.push(extractCandidates(html,source,existing));
  }catch(error){results.push({source_url:source.url,place_id:source.place_id,outcome:"fetch_failed",error:String(error.message),candidates:[]});}
 }
 async function fetchHtml(url){
   const res=await fetch(url,{redirect:"manual",signal:AbortSignal.timeout(15000),headers:{"User-Agent":"HistoryGo-Events-Review/1.0","Accept":"text/html"}});
   if(!res.ok)throw Error("HTTP "+res.status+"; redirect or unavailable");
   if(!res.headers.get("content-type")?.includes("text/html"))throw Error("Not HTML");
   const reader=res.body.getReader();let size=0,html="";const decoder=new TextDecoder();
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4*1024*1024)throw Error("Response too large");html+=decoder.decode(value,{stream:true});}html+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
   return html;
 }
 const queue=consolidate(results);
 const report={generated_at:new Date().toISOString(),mode:"review_only",fixture_checks:checks,results,queue};
 writeFileSync("events-source-review.json",JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify({sources:results.length,structured:results.filter(x=>x.outcome==="structured_events_found").length,fetch_failed:results.filter(x=>x.outcome==="fetch_failed").length,candidates:results.reduce((n,x)=>n+x.candidates.length,0),unique_review_items:queue.length,conflicts:queue.filter(x=>x.action==='conflicting_evidence_review').length,unique_urls:cache.size}));
}
