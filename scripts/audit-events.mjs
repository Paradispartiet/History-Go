// Read-only Events maintenance audit; never cancels or rewrites records.
import {readFileSync, appendFileSync} from "node:fs";
function auditEvents(events, asOf, maxAgeDays=7) {
  if (!Array.isArray(events) || !Number.isFinite(Date.parse(asOf)) || !Number.isInteger(maxAgeDays) || maxAgeDays<1) throw Error("Invalid audit input");
  const now=Date.parse(asOf), fmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Oslo",year:"numeric",month:"2-digit",day:"2-digit"}), day=ms=>fmt.format(new Date(ms)), today=day(now);
  const only=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v);
  const valid=v=>{if(typeof v!=="string")return false;const d=v.slice(0,10);const t=Date.parse(d+"T12:00:00Z");return only(d)&&Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d&&(only(v)||(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v))));};
  const https=v=>typeof v==="string"&&/^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?(?:[/?#][^\s]*)?$/i.test(v);
  const dayNumber=d=>Date.parse(d+"T00:00:00Z")/86400000;
  const states={},venues=Object.create(null),review=[],duplicates=[],seenIds=new Set(),seenKeys=new Map(),errors=[];
  for(const e of events){
    if(!e||typeof e!=="object"||typeof e.id!=="string"||!e.id.trim()||typeof e.title!=="string"||!e.title.trim()||typeof e.place_id!=="string"||!e.place_id.trim()){errors.push({id:e?.id||null,reason:"missing_identity"});continue}
    if(seenIds.has(e.id))errors.push({id:e.id,reason:"duplicate_id"});seenIds.add(e.id);
    const reasons=[],start=e.start,end=e.end||start,sd=valid(start)?(only(start)?start:day(Date.parse(start))):null,ed=valid(end)?(only(end)?end:day(Date.parse(end))):null;
    let state;
    if(!sd||!ed||ed<sd||(!only(start)&&!only(end)&&Date.parse(end)<Date.parse(start))){state="invalid";errors.push({id:e.id,reason:"invalid_period"})}
    else if(!["upcoming","ongoing","past","cancelled"].includes(e.status)){state="invalid";errors.push({id:e.id,reason:"invalid_status"})}
    else if(e.status==="cancelled")state="cancelled";
    else if(e.status==="past")state="archived";
    else if(only(end)?ed<today:Date.parse(end)<now)state=e.end?"elapsed":only(start)?"elapsed":"start_elapsed_end_unknown";
    else if(sd>today||(!only(start)&&Date.parse(start)>now))state="upcoming";
    else if(only(start)&&!e.end)state="date_only_today";
    else state="current_period";
    states[state]=(states[state]||0)+1;
    const v=venues[e.place_id]||(venues[e.place_id]={total:0,review:0});v.total++;
    const active=["upcoming","date_only_today","current_period"].includes(state);
    if(active){
      if(!https(e.source_url))reasons.push("missing_https_source");
      if(!only(e.verified_at)||!valid(e.verified_at))reasons.push("missing_verification");
      else {const age=dayNumber(today)-dayNumber(e.verified_at);if(age<0)reasons.push("future_verification");else if(age>=maxAgeDays)reasons.push("verification_due")}
      if(e.valid_through&&(!only(e.valid_through)||!valid(e.valid_through)))reasons.push("invalid_valid_through");
      else if(e.valid_through&&e.valid_through<today)reasons.push("validity_expired");
      if(only(start)&&!e.end)reasons.push("time_unconfirmed");
    }
    if(reasons.length){review.push({id:e.id,place_id:e.place_id,title:e.title,source_url:e.source_url||"",reasons});v.review++}
    if(sd){const key=JSON.stringify([e.place_id,e.title.normalize("NFKC").trim().toLocaleLowerCase("nb").replace(/\s+/g," "),only(start)?start:new Date(start).toISOString()]);if(seenKeys.has(key))duplicates.push({first:seenKeys.get(key),second:e.id});else seenKeys.set(key,e.id)}
  }
  const reasons={};for(const item of review)for(const r of item.reasons)reasons[r]=(reasons[r]||0)+1;
  return {asOf,today,total:events.length,uniqueIds:seenIds.size,states,venues,reviewCount:review.length,reasons,review,duplicates,errors};
}
function testAudit(){
 const e={id:"x",title:"Test",place_id:"venue",start:"2026-12-14",end:"",status:"upcoming",source_url:"https://example.org/",verified_at:"2026-12-07",valid_through:"2026-12-14"}, now="2026-12-14T12:00:00+01:00";
 const test=(condition,label)=>{if(!condition)throw Error(label)};
 const a=auditEvents([e],now);test(a.states.date_only_today===1,"date-only not known ongoing");test(a.reasons.time_unconfirmed===1,"unknown time");test(a.reasons.verification_due===1,"seven days");
 test(auditEvents([e],"2026-12-14T23:00:00Z").states.elapsed===1,"Oslo midnight");
 test(auditEvents([{...e,status:"cancelled"}],now).states.cancelled===1,"cancelled");
 test(auditEvents([{...e,start:"2026-02-30"}],now).errors.length===1,"invalid date");
 test(auditEvents([{...e,start:"2026-12-14T10:00:00+01:00"}],now).states.start_elapsed_end_unknown===1,"unknown end");
 test(auditEvents([{...e,start:"2026-12-14T10:00:00+01:00",end:"2026-12-14T14:00:00+01:00"}],now).states.current_period===1,"current interval");
 test(auditEvents([{...e,start:"2026-12-15",end:"2026-12-14"}],now).errors.length===1,"inverted");
 test(auditEvents([e,{...e,id:"y",title:" TEST "}],now).duplicates.length===1,"potential duplicate");
 test(auditEvents([e,e],now).errors.some(x=>x.reason==="duplicate_id"),"id duplicate");
 test(auditEvents([{...e,source_url:"http://example.org",verified_at:"2026-12-15"}],now).reasons.future_verification===1,"future verification");
 test(auditEvents([{...e,source_url:"http://example.org"}],now).reasons.missing_https_source===1,"source");
 test(auditEvents([{...e,valid_through:"2026-12-13"}],now).reasons.validity_expired===1,"validity");
 test(!auditEvents([e],now).reasons.missing_https_source,"valid source");
 return 15;
}
const tests=testAudit();
const arg=process.argv.indexOf("--as-of");
const asOf=arg<0?new Date().toISOString():process.argv[arg+1];
const events=JSON.parse(readFileSync(new URL("../data/runtime/events-all.json",import.meta.url),"utf8"));
const report=auditEvents(events,asOf);
console.log(JSON.stringify({tests,...report},null,2));
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,["## Events maintenance",`As of: ${report.asOf}`,`Total: ${report.total}; review: ${report.reviewCount}; potential duplicates: ${report.duplicates.length}; errors: ${report.errors.length}`,"","| State | Count |","|---|---:|",...Object.entries(report.states).map(([k,v])=>`| ${k} | ${v} |`),"","| Review reason | Count |","|---|---:|",...Object.entries(report.reasons).map(([k,v])=>`| ${k} | ${v} |`),""].join("\n"));
if(report.errors.length)process.exitCode=1;
