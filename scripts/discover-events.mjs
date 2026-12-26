// Structured-data discovery only; never changes the canonical Events register.
import {readFileSync,writeFileSync} from "node:fs";
import {verifyConcertAdapter,discoverConcerts} from "./events-concert-adapter.mjs";
import {verifyVenueProgrammeAdapter,discoverVenueProgrammes} from "./events-venue-calendar-adapter.mjs";
// Venue aliases scoped to the exact organizer and detail-page namespace.
const munchDetail=url=>typeof url==="string"&&/^https:\/\/www\.munch\.no\/en\/exhibitions\/[a-z0-9]+(?:-+[a-z0-9]+)*\/$/.test(url);
const munchFloors=new Set(["floor 3","floor 9","floor 10"]);
function venueMatches(source,names){
  if(source.place_id==="munch_museet"&&munchDetail(source.url)&&names.length===1&&munchFloors.has(names[0]))return true;
  return names.some(name=>source.aliases.includes(name));
}
// A dedicated exhibition URL may identify one existing record despite a shorter title.
function sourceIdentity(source,existing){
  if(source.place_id!=="munch_museet"||!munchDetail(source.url))return [];
  return existing.filter(e=>e.place_id===source.place_id&&e.source_url===source.url);
}
function detailLinks(html,source){
  if(source.place_id!=="munch_museet"||source.url!=="https://www.munch.no/en/whats-on/?tab=exhibitions")return [];
  const links=new Set();
  for(const m of html.matchAll(/\bhref\s*=\s*["']([^"'<>\s]+)["']/gi)){
    const path=m[1],url=path.startsWith("/en/exhibitions/")?"https://www.munch.no"+path:path;
    if(munchDetail(url))links.add(url);
  }
  return [...links].sort().slice(0,50);
}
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
      const names=loc.map(l=>norm(typeof l==="string"?l:l?.name)).filter(Boolean);
      const atVenue=venueMatches(source,names);
      if(!title||!valid(start)|| (end&&(!valid(end)||Date.parse(end)<Date.parse(start)))||!atVenue){issues.push({title,reason:"incomplete_or_unmapped_event",details:[...(!title?["missing_title"]:[]),...(!valid(start)?["invalid_or_missing_start"]:[]),...(end&&(!valid(end)||Date.parse(end)<Date.parse(start))?["invalid_end"]:[]),...(!atVenue?["unmapped_venue"]:[])],venue_names:loc.map(l=>clean(typeof l==="string"?l:l?.name)).filter(Boolean).slice(0,8),start_value:typeof start==="string"?start.slice(0,80):null});}
      else {
        const status=typeof node.eventStatus==="string"?node.eventStatus.split(/[\/#]/).pop():"";
        const key=JSON.stringify([norm(title),start,end,status]);if(!seen.has(key)){
          seen.add(key);
          const matches=existing.filter(e=>e.place_id===source.place_id&&norm(e.title)===norm(title)&&datesEqual(e.start,start));
          const sameTitle=existing.filter(e=>e.place_id===source.place_id&&norm(e.title)===norm(title));
          const bySource=sourceIdentity(source,existing);
          const ids=new Set([...matches,...bySource].map(e=>e.id));
          const matched=ids.size===1?[...matches,...bySource][0]:null;
          let action=ids.size>1?"ambiguous_match":matched?(status==="EventCancelled"?"cancellation_review":["EventPostponed","EventRescheduled","EventMovedOnline"].includes(status)||!datesEqual(matched.start,start)?"schedule_review":end&&!datesEqual(matched.end,end)?"end_change_review":norm(matched.title)!==norm(title)?"title_review":"matched"):(sameTitle.length||["EventCancelled","EventPostponed","EventRescheduled","EventMovedOnline"].includes(status)?"schedule_review":"new_candidate");
          if(source.discovery_only&&action==="new_candidate")action="unregistered_source_review";
          candidates.push({action,existing_id:matched?.id||null,place_id:source.place_id,title,start,end,source_url:source.url,structured_status:status,event_type:types(node["@type"]).find(t=>t!=="Event")||"Event"});
        }
      }
    }
    if(node["@graph"])visit(node["@graph"]);
    for(const k of ["mainEntity","itemListElement","item","subEvent","event"])if(node[k])visit(node[k]);
  }
  for(const m of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)){blocks++;try{visit(JSON.parse(m[1]))}catch{issues.push({reason:"invalid_json_ld"})}}
  return {source_url:source.url,place_id:source.place_id,blocks,structured,candidates,issues,detail_links:detailLinks(html,source),outcome:structured?"structured_events_found":"no_structured_events"};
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
  litteraturhuset:"www.litteraturhuset.no", kunstnernes_hus:"kunstnerneshus.no", astrup_fearnley:"www.afmuseet.no", nasjonalmuseet:"www.nasjonalmuseet.no", vega_scene:"www.vegascene.no", blaa:"www.blaaoslo.no", kulturkirken_jakob_litteratur:"www.jakob.no"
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
function verifyMunchAdapter(){
  const url="https://www.munch.no/en/exhibitions/john-savio/",source={url,place_id:"munch_museet",aliases:["munch"]};
  const evt={"@type":"ExhibitionEvent",name:"John Savio",startDate:"2026-12-04",endDate:"2027-04-18",location:{name:"Floor 9"}};
  const prior={id:"legacy",place_id:source.place_id,source_url:url,title:"John Savio – Voice of Resistance",start:evt.startDate,end:evt.endDate};
  const run=(e=evt,s=source,existing=[prior])=>extractCandidates(`<script type="application/ld+json">${JSON.stringify(e)}</script>`,s,existing);
  const calendar={...source,url:"https://www.munch.no/en/whats-on/?tab=exhibitions"};
  const links=detailLinks('<a href="/en/exhibitions/john-savio/">A</a><a href="https://www.munch.no/en/exhibitions/monet/">B</a><a href="/en/exhibitions/john-savio/">repeat</a><a href="https://evil.example/en/exhibitions/no/">bad</a><a href="/en/exhibitions/monet/?test=1">query</a>',calendar);
  const checks=[
    run().candidates[0]?.action==="title_review",run().candidates[0]?.existing_id==="legacy",
    run({...evt,name:prior.title}).candidates[0]?.action==="matched",
    run({...evt,startDate:"2026-12-05"}).candidates[0]?.action==="schedule_review",
    run({...evt,endDate:"2027-04-19"}).candidates[0]?.action==="end_change_review",
    run({...evt,eventStatus:"EventCancelled"}).candidates[0]?.action==="cancellation_review",
    run(evt,source,[prior,{...prior,id:"other"}]).candidates[0]?.action==="ambiguous_match",
    run(evt,calendar).candidates.length===0,
    run(evt,{...source,url:"https://evil.example/en/exhibitions/john-savio/"}).candidates.length===0,
    run(evt,{...source,place_id:"operahuset"}).candidates.length===0,
    run({...evt,location:{name:"Floor 3"}}).candidates.length===1,
    run({...evt,location:{name:"Floor 10"}}).candidates.length===1,
    run({...evt,location:{name:"Floor 99"}}).candidates.length===0,
    run({...evt,location:[{name:"Floor 9"},{name:"Other venue"}]}).candidates.length===0,
    run(evt,{...source,discovery_only:true},[]).candidates[0]?.action==="unregistered_source_review",
    run(evt,source,[]).candidates[0]?.action==="new_candidate",
    links.length===2,links.includes(url),
    detailLinks('<a href="/en/exhibitions/monet/">x</a>',source).length===0
  ];
  if(checks.some(x=>!x))throw Error("MUNCH adapter fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
  return checks.length;
}
// Read-only adapter for the official Opera calendar. No inferred end times or ticket status.
const operaUrl="https://www.operaen.no/program/";
const weekdays=["søndag","mandag","tirsdag","onsdag","torsdag","fredag","lørdag"];
const osloDate=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Oslo",year:"numeric",month:"2-digit",day:"2-digit"});
const osloClock=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Oslo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const entityMap={amp:"&",nbsp:" ",shy:"",quot:'"',apos:"'",aring:"å",oslash:"ø",aelig:"æ",eacute:"é",ndash:"–",mdash:"—"};
function operaText(html){
 return html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ").replace(/<[^>]*>/g," ").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(whole,key)=>{
   if(key[0]==="#"){const n=key[1].toLowerCase()==="x"?parseInt(key.slice(2),16):Number(key.slice(1));return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):whole;}
   return Object.hasOwn(entityMap,key)?entityMap[key]:whole;
 }).replace(/[\u00ad\u200b]/g,"").replace(/\s+/g," ").trim();
}
function operaDay(heading,now){
 const m=heading.toLowerCase().match(/^(søndag|mandag|tirsdag|onsdag|torsdag|fredag|lørdag)\s+(\d{1,2})\/(\d{1,2})$/u);
 if(!m||!Number.isFinite(Date.parse(now)))return null;
 const today=osloDate.format(new Date(now)),year=Number(today.slice(0,4)), hits=[];
 for(const y of [year,year+1]){
   const d=new Date(Date.UTC(y,Number(m[3])-1,Number(m[2]),12));
   if(d.getUTCMonth()!==Number(m[3])-1||d.getUTCDate()!==Number(m[2])||weekdays[d.getUTCDay()]!==m[1])continue;
   const day=d.toISOString().slice(0,10),delta=(Date.parse(day)-Date.parse(today))/86400000;
   if(delta>=0&&delta<=370)hits.push(day);
 }
 return hits.length===1?hits[0]:null;
}
function operaStart(day,clock){
 if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock))return null;
 const hits=["+01:00","+02:00"].map(offset=>day+"T"+clock+":00"+offset).filter(s=>osloDate.format(new Date(s))===day&&osloClock.format(new Date(s))===clock);
 return hits.length===1?hits[0]:null;
}
const operaStages=["Hovedscenen","Scene 2","Formidlingssenteret","Foajeen","Prøvesalen"];
const operaType={Opera:"TheaterEvent",Ballett:"DanceEvent",Konsert:"MusicEvent"};
function operaCalendar(html,source,existing,now){
 const candidates=[],issues=[],seen=new Set();
 if(source.url!==operaUrl||source.place_id!=="operahuset")return {candidates,issues,days:0,rows:0};
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const headings=[...body.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3\s*>/gi)];
 let days=0,rows=0,previousDay="";
 const norm=s=>s.normalize("NFKC").replace(/[\u00ad\u200b]/g,"").replace(/[–—]/g,"-").replace(/\s+/g," ").trim().toLowerCase();
 for(let i=0;i<headings.length;i++){
   const h=headings[i],label=operaText(h[1]),day=operaDay(label,now);
   if(!day){if(/^\w+\s+\d+\/\d+/u.test(label))issues.push({reason:"unresolved_calendar_date",heading:label});continue;}
   if(previousDay&&day<previousDay){issues.push({reason:"nonchronological_calendar",heading:label});continue;}
   previousDay=day;days++;
   const section=body.slice(h.index+h[0].length,headings[i+1]?.index??body.length);
   const links=[...section.matchAll(/<a\b[^>]*\bhref\s*=\s*["']((?:https:\/\/www\.operaen\.no)?\/forestillinger\/[a-z0-9-]+\/)["'][^>]*>([\s\S]*?)<\/a\s*>/gi)];
   for(let j=0;j<links.length;j++){
     const link=links[j];rows++;
     const titleText=operaText(link[2]),title=titleText.replace(/\s+(?:Utsolgt|Avlyst|Få billetter)$/i,"").trim();
     const before=operaText(section.slice(j?links[j-1].index+links[j-1][0].length:0,link.index));
     const after=operaText(section.slice(link.index+link[0].length,links[j+1]?.index??section.length));
     const first=before.match(/(?:^|\s)(\d{2}:\d{2})$/);
     const second=after.match(/^(\d{2}:\d{2})\s+(Opera|Ballett|Konsert)(?:\s*\/\s*(?:Opera|Ballett|Konsert|formidling|annet))*\s*\/\s*(Hovedscenen|Scene 2|Formidlingssenteret|Foajeen|Prøvesalen)(?=\s|$)/i);
     if(!title||!first||!second||first[1]!==second[1]){issues.push({reason:"unconfirmed_time_or_stage",title:title.slice(0,160),heading:label});continue;}
     const stage=operaStages.find(s=>s.toLowerCase()===second[3].toLowerCase()),category=Object.keys(operaType).find(s=>s.toLowerCase()===second[2].toLowerCase());
     const start=operaStart(day,first[1]);if(!stage||!category||!start){issues.push({reason:"invalid_time_or_stage",title,heading:label});continue;}
     const detail_url=link[1].startsWith("/")?"https://www.operaen.no"+link[1]:link[1];
     const key=JSON.stringify([norm(title),Date.parse(start),stage,detail_url]);
     if(seen.has(key))continue;seen.add(key);
     const exact=existing.filter(e=>e.place_id===source.place_id&&norm(e.title)===norm(title)&&Date.parse(e.start)===Date.parse(start));
     const cancelled=/\bavlyst\b/i.test(titleText)||/^\s*avlyst\b/i.test(after.slice(second[0].length));
     const action=exact.length>1?"ambiguous_match":cancelled?"cancellation_review":exact.length===1?"matched":"html_calendar_review";
     candidates.push({action,existing_id:exact.length===1?exact[0].id:null,place_id:source.place_id,title,start,end:"",source_url:source.url,detail_url,stage,event_type:operaType[category],structured_status:cancelled?"EventCancelled":"",evidence_kind:"opera_calendar_html"});
   }
 }
 return {candidates,issues,days,rows};
}
function verifyOperaAdapter(){
 const now="2026-12-14T07:00:00Z",source={url:operaUrl,place_id:"operahuset"};
 const row=(title="Nøtteknekkeren",time="18:00",stage="Hovedscenen",time2=time)=>'<li><span>'+time+'</span><a href="/forestillinger/notteknekkeren-ballett/">'+title+'</a><p>'+time2+' Ballett / '+stage+'</p><span>Utsolgt</span></li>';
 const group=(heading,rows)=>'<h3>'+heading+'</h3><ul>'+rows+'</ul>';
 const old={id:"legacy",place_id:"operahuset",title:"Nøtteknekkeren",start:"2026-12-14T18:00:00+01:00"};
 const run=(h=group("Mandag 14/12",row()),s=source,existing=[old])=>operaCalendar(h,s,existing,now);
 const a=run().candidates[0],checks=[
  a?.action==="matched",a?.existing_id==="legacy",a?.start===old.start,a?.stage==="Hovedscenen",a?.end==="",
  run(group("Mandag 14/12",row("Nøtteknekkeren Utsolgt"))).candidates[0]?.title===old.title,
  run(group("Mandag 14/12",row("Nøtteknekkeren Avlyst"))).candidates[0]?.action==="cancellation_review",
  run(group("Mandag 14/12",row("Tenn lys!","18:00","Trefoldighetskirken"))).candidates.length===0,
  run(group("Mandag 14/12",row("Nøtteknekkeren","18:00","Hovedscenen","19:00"))).candidates.length===0,
  run(group("Mandag 14/12",row("Nøtteknekkeren","18:00","Scene 2"))).candidates[0]?.stage==="Scene 2",
  run(group("Mandag 14/12",row("Nøtteknekkeren","18:00","Scene 20"))).candidates.length===0,
  run(group("Lørdag 2/1",row())).candidates[0]?.start==="2027-01-02T18:00:00+01:00",
  run(group("Mandag 2/1",row())).candidates.length===0,
  run(group("Mandag 14/12",row()+row("Nøtteknekkeren","19:00"))).candidates.length===2,
  run(group("Mandag 14/12",row("Ny forestilling"))).candidates[0]?.action==="html_calendar_review",
  run(group("Mandag 14/12",row()),{...source,url:"https://evil.example/"}).candidates.length===0,
  run(group("Mandag 14/12",row()),source,[old,{...old,id:"other"}]).candidates[0]?.action==="ambiguous_match",
  operaStart("2027-06-01","18:00")==="2027-06-01T18:00:00+02:00",
  operaStart("2027-03-28","02:30")===null,operaStart("2027-10-31","02:30")===null,
  run(group("Mandag 14/12",row("N&oslash;tte&shy;knekkeren"))).candidates[0]?.title===old.title,
  run(group("Mandag 14/12",row()+row())).candidates.length===1,
  run(group("Mandag 14/12",row("Ina - Christmas")),source,[{...old,title:"Ina – Christmas"}]).candidates[0]?.action==="matched"
 ];
 if(checks.some(x=>!x))throw Error("Opera adapter fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
 return checks.length;
}
// Nationaltheatret's monthly public calendar; HTML evidence is review-only.
const nationalUrl="https://www.nationaltheatret.no/kalender";
const nationalMonths=["januar","februar","mars","april","mai","juni","juli","august","september","oktober","november","desember"];
const nationalStages=["Hovedscenen","Amfiscenen","Vestibyle","Theaterbaren","Kongelosjen"];
const nationalExternal=["Torshovteatret","Malersalen"];
const nationalTypes={Forestilling:"TheaterEvent",Omvisning:"EducationEvent",Arrangement:"Event"};
function nationalOffset(url){
 if(url===nationalUrl)return 0;
 const m=typeof url==="string"&&url.match(/^https:\/\/www\.nationaltheatret\.no\/kalender\?monthOffset=([1-5])$/);
 return m?Number(m[1]):null;
}
function nationalDay(label,now,offset){
 const m=label.toLowerCase().match(/^(søndag|mandag|tirsdag|onsdag|torsdag|fredag|lørdag)\s+(\d{1,2})\.\s+([a-zæøå]+)(?:\s+(\d{4}))?$/u);
 if(!m||!Number.isFinite(Date.parse(now))||offset===null)return null;
 const today=osloDate.format(new Date(now)), month=nationalMonths.indexOf(m[3]);
 if(month<0)return null;
 const target=new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-1+offset,1,12));
 const year=target.getUTCFullYear();
 if(target.getUTCMonth()!==month||(m[4]&&Number(m[4])!==year))return null;
 const d=new Date(Date.UTC(year,month,Number(m[2]),12));
 if(d.getUTCMonth()!==month||weekdays[d.getUTCDay()]!==m[1])return null;
 const day=d.toISOString().slice(0,10);
 return day>=today?day:null;
}
function nationalCalendar(html,source,existing,now){
 const candidates=[],issues=[],seen=new Set();
 const offset=nationalOffset(source.url);
 if(source.place_id!=="nationaltheatret"||offset===null)return {candidates,issues,days:0,rows:0,external:0};
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const headings=[...body.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2\s*>/gi)];
 let days=0,rows=0,external=0,previous="";
 const norm=s=>s.normalize("NFKC").replace(/\s+/g," ").trim().toLowerCase();
 for(let i=0;i<headings.length;i++){
   const h=headings[i],label=operaText(h[1]),day=nationalDay(label,now,offset);
   if(!day){if(/^\S+\s+\d+\./u.test(label))issues.push({reason:"unresolved_calendar_date",heading:label});continue;}
   if(day<previous){issues.push({reason:"nonchronological_calendar",heading:label});continue;}
   previous=day;days++;
   const section=body.slice(h.index+h[0].length,headings[i+1]?.index??body.length);
   const links=[...section.matchAll(/<a\b[^>]*\bhref\s*=\s*["']((?:https:\/\/www\.nationaltheatret\.no)?\/(?:forestillinger\/[a-z0-9-]+|hva-skjer\/[a-z0-9-]+\/[a-z0-9-]+)\/?)["'][^>]*>([\s\S]*?)<\/a\s*>/gi)];
   for(let j=0;j<links.length;j++){
     const link=links[j],title=operaText(link[2]);
     if(!title)continue;
     rows++;
     const before=operaText(section.slice(j?links[j-1].index+links[j-1][0].length:0,link.index));
     const after=operaText(section.slice(link.index+link[0].length,links[j+1]?.index??section.length));
     const clock=before.match(/(?:^|\s)(\d{2}:\d{2})$/);
     const labelMatch=after.match(/^(.{1,80}?)\s+(Forestilling|Omvisning|Arrangement)(?=\s|$)/i);
     const stage=labelMatch&&nationalStages.find(s=>norm(s)===norm(labelMatch[1]));
     if(labelMatch&&nationalExternal.some(s=>norm(s)===norm(labelMatch[1]))){external++;continue;}
     if(!clock||!stage||!labelMatch){issues.push({reason:"unconfirmed_time_or_stage",title:title.slice(0,160),heading:label});continue;}
     const start=operaStart(day,clock[1]);
     const type=Object.keys(nationalTypes).find(s=>norm(s)===norm(labelMatch[2]));
     if(!start||!type){issues.push({reason:"invalid_time_or_type",title,heading:label});continue;}
     const detail_url=link[1].startsWith("/")?"https://www.nationaltheatret.no"+link[1]:link[1];
     const key=JSON.stringify([norm(title),Date.parse(start),stage,detail_url]);
     if(seen.has(key))continue;seen.add(key);
     const exact=existing.filter(e=>e.place_id===source.place_id&&norm(e.title)===norm(title)&&Date.parse(e.start)===Date.parse(start));
     const statusText=after.slice(labelMatch[0].length).replace(/\s+\d{2}:\d{2}$/,"").trim();
     const cancelled=/^(?:avlyst|kansellert)(?:\s|$)/i.test(statusText);
     const action=exact.length>1?"ambiguous_match":cancelled?"cancellation_review":exact.length===1?"matched":"html_calendar_review";
     candidates.push({action,existing_id:exact.length===1?exact[0].id:null,place_id:source.place_id,title,start,end:"",source_url:source.url,detail_url,stage,event_type:nationalTypes[type],structured_status:cancelled?"EventCancelled":"",evidence_kind:"nationaltheatret_calendar_html"});
   }
 }
 return {candidates,issues,days,rows,external};
}
function verifyNationalAdapter(){
 const now="2026-12-14T07:00:00Z",source={url:nationalUrl,place_id:"nationaltheatret"};
 const row=(title="Affekt",time="19:00",stage="Amfiscenen",type="Forestilling",status="Kjøp billetter",path="/forestillinger/affekt")=>'<li><span>'+time+'</span><a href="'+path+'">'+title+'</a><span>'+stage+'</span><span>'+type+'</span><button>'+status+'</button></li>';
 const group=(label,rows)=>'<h2>'+label+'</h2><ul>'+rows+'</ul>';
 const day="onsdag 16. desember",old={id:"legacy",title:"Affekt",place_id:source.place_id,start:"2026-12-16T19:00:00+01:00"};
 const run=(h=group(day,row()),s=source,existing=[old])=>nationalCalendar(h,s,existing,now);
 const a=run().candidates[0];
 const jan={...source,url:nationalUrl+"?monthOffset=1"};
 const checks=[
 a?.action==="matched",a?.existing_id==="legacy",a?.stage==="Amfiscenen",a?.start===old.start,
 run(group(day,row("Ny forestilling"))).candidates[0]?.action==="html_calendar_review",
 run(group(day,row("Affekt","19:00","Amfiscenen","Forestilling","Avlyst"))).candidates[0]?.action==="cancellation_review",
 run(group(day,row("Affekt","19:00","Amfiscenen","Forestilling","Utsolgt"))).candidates[0]?.action==="matched",
 run(group(day,row("Høstsonaten","18:00","Torshovteatret"))).external===1,
 run(group(day,row("Høstsonaten","18:00","Torshovteatret"))).candidates.length===0,
 run(group(day,row("Test","19:00","Annet lokale"))).candidates.length===0,
 run(group(day,row("Test","25:00"))).candidates.length===0,
 run(group(day,row()+row("Affekt","20:00"))).candidates.length===2,
 run(group(day,row()+row())).candidates.length===1,
 run(group(day,row()),source,[old,{...old,id:"other"}]).candidates[0]?.action==="ambiguous_match",
 run(group("lørdag 2. januar 2027",row()),jan).candidates[0]?.start==="2027-01-02T19:00:00+01:00",
 run(group("lørdag 2. januar 2027",row()),source).candidates.length===0,
 run(group("mandag 2. januar 2027",row()),jan).candidates.length===0,
 run(group("lørdag 2. januar 2026",row()),jan).candidates.length===0,
 run(group(day,row("Omvisning for alle","11:30","Vestibyle","Omvisning","Kjøp billetter","/hva-skjer/omvisninger/omvisninger"))).candidates[0]?.event_type==="EducationEvent",
 run(group(day,row("Barnas jul","11:30","Theaterbaren","Arrangement"))).candidates[0]?.event_type==="Event",
 run(group(day,row("Test","19:00","Amfiscenen","Unknown"))).candidates.length===0,
 nationalOffset(nationalUrl+"?monthOffset=6")===null,
 nationalOffset(nationalUrl+"?monthOffset=1&foo=bar")===null,
 nationalOffset("https://evil.example/kalender?monthOffset=1")===null,
 run(group(day,row()),{...source,place_id:"operahuset"}).candidates.length===0,
 run(group(day,row("A &amp; B"))).candidates[0]?.title==="A & B",
 nationalDay("torsdag 1. april 2027",now,4)==="2027-04-01"
 ];
 if(checks.some(x=>!x))throw Error("Nationaltheatret adapter fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
 return checks.length;
}
// DNT public stage index and performance detail pages; bounded, review-only discovery.
const dntUrl="https://www.detnorsketeatret.no/framsyningar";
const dntStages=["Hovudscenen","Scene 2","Scene 3","Bikuben","Det Norske Teatret"];
const dntMonths=["jan","feb","mar","apr","mai","jun","jul","aug","sep","okt","nov","des"];
const dntWeekdays=["søndag","måndag","tysdag","onsdag","torsdag","fredag","laurdag"];
const dntNorm=s=>s.normalize("NFKC").replace(/[\u00ad\u200b]/g,"").replace(/^[«“"]|[»”"]$/g,"").replace(/\s+/g," ").trim().toLowerCase();
function dntDetailUrl(path){
 if(typeof path!=="string")return null;
 const m=path.match(/^(?:https:\/\/www\.detnorsketeatret\.no)?\/(framsyningar|innsikt)\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);
 return m?"https://www.detnorsketeatret.no/"+m[1]+"/"+m[2]:null;
}
function dntLinks(html,source){
 if(source.url!==dntUrl||source.place_id!=="det_norske_teatret")return [];
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const heads=[...body.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2\s*>/gi)], map=new Map(), ambiguous=new Set();
 for(let i=0;i<heads.length;i++){
  const h=heads[i],stage=dntStages.find(s=>dntNorm(s)===dntNorm(operaText(h[1])));
  if(!stage)continue;
  const section=body.slice(h.index+h[0].length,heads[i+1]?.index??body.length);
  for(const link of section.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'<>\s]+)["'][^>]*>([\s\S]*?)<\/a\s*>/gi)){
   const url=dntDetailUrl(link[1]),title=operaText(link[2]);
   if(!url||!title||title.length>200||/^(kjøp billett|sjå alle tilgjengelege datoar|les meir)$/i.test(title))continue;
   const prior=map.get(url);
   if(prior&&(prior.stage!==stage||dntNorm(prior.title)!==dntNorm(title)))ambiguous.add(url);
   else map.set(url,{url,stage,title});
  }
 }
 return [...map.values()].filter(x=>!ambiguous.has(x.url)).slice(0,30);
}
function dntStart(text,now){
 const m=text.match(/^(søndag|måndag|tysdag|onsdag|torsdag|fredag|laurdag)\s+(\d{1,2})\.\s+(jan|feb|mars?|apr|mai|juni?|jul|aug|sep|okt|nov|des)\.?\s+(\d{4})\s*\/\s*(\d{2}:\d{2})(?=\s|$)/i);
 if(!m)return null;
 const month=dntMonths.indexOf(({mars:"mar",juni:"jun"})[m[3].toLowerCase()]||m[3].toLowerCase()),year=Number(m[4]),day=Number(m[2]),d=new Date(Date.UTC(year,month,day,12));
 if(d.getUTCMonth()!==month||d.getUTCDate()!==day||dntWeekdays[d.getUTCDay()]!==m[1].toLowerCase())return null;
 const date=d.toISOString().slice(0,10),today=osloDate.format(new Date(now)),delta=(Date.parse(date)-Date.parse(today))/86400000;
 if(delta<0||delta>550)return null;
 const start=operaStart(date,m[5]);
 return start?{start,rest:text.slice(m[0].length).trim()}:null;
}
function dntCalendar(html,source,existing,now){
 const candidates=[],issues=[],seen=new Set();
 if(source.place_id!=="det_norske_teatret"||source.url!==dntDetailUrl(source.url)||source.index_url!==dntUrl||!dntStages.includes(source.stage)||typeof source.title!=="string")return {candidates,issues,rows:0};
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const heading=body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i),h1=heading?operaText(heading[1]):"";
 const title=source.title,normalized=dntNorm(title);
 if(!normalized||![normalized,normalized+" "+normalized,dntNorm(title+" "+title)].includes(dntNorm(h1))){
  issues.push({reason:"detail_title_not_confirmed",title,detail_heading:h1.slice(0,200)});return {candidates,issues,rows:0};
 }
 let rows=0;
 for(const item of body.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi)){
  const line=operaText(item[1]);
  if(!/^(søndag|måndag|tysdag|onsdag|torsdag|fredag|laurdag)\s+\d{1,2}\./i.test(line))continue;
  rows++;
  const parsed=dntStart(line,now);
  if(!parsed){issues.push({reason:"invalid_or_past_date",title,line:line.slice(0,180)});continue;}
  const status=parsed.rest.match(/^(Ledige billettar|Få billettar|Utselt|Utseld|Utsolgt|Ikkje i sal|Avlyst|Kansellert)(?=\s|$)/i);
  if(!status){issues.push({reason:"unconfirmed_performance_row",title,line:line.slice(0,180)});continue;}
  const cancelled=/^(avlyst|kansellert)$/i.test(status[1]),key=JSON.stringify([normalized,Date.parse(parsed.start),cancelled]);
  if(seen.has(key))continue;seen.add(key);
  const exact=existing.filter(e=>e.place_id===source.place_id&&dntNorm(e.title)===normalized&&Date.parse(e.start)===Date.parse(parsed.start));
  const action=exact.length>1?"ambiguous_match":cancelled?"cancellation_review":exact.length===1?"matched":"html_calendar_review";
  candidates.push({action,existing_id:exact.length===1?exact[0].id:null,place_id:source.place_id,title,start:parsed.start,end:"",source_url:source.url,index_url:source.index_url,stage:source.stage,event_type:source.url.includes("/innsikt/")?"EducationEvent":"TheaterEvent",structured_status:cancelled?"EventCancelled":"",evidence_kind:"dnt_detail_html"});
 }
 return {candidates,issues,rows};
}
// Rendered evidence is held to the same date, title, venue and status checks.
function dntRenderedCalendar(data,source,existing,now){
 const escape=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 const rows=Array.isArray(data.rows)?data.rows.filter(r=>typeof r.text==="string"&&r.text.length<=240&&r.related===false):[];
 const result=dntCalendar("<h1>"+escape(data.heading||"")+"</h1><ul>"+rows.map(r=>"<li>"+escape(r.text)+"</li>").join("")+"</ul>",source,existing,now);
 for(const c of result.candidates)c.evidence_kind="dnt_rendered_detail";
 return result;
}
// Only public date-list controls are eligible; links and form submission are excluded.
function dntExpansionLabel(text){
 return /^(?:sjå alle (?:tilgjengelege )?datoar|vis (?:alle|fleire) datoar|sjå fleire datoar|vis alle framsyningar)\s*[»›]?\s*$/i.test(String(text||"").replace(/\s+/g," ").trim());
}
function mergeDntObservations(before,after){
 if(before.heading!==after.heading)return before;
 const rows=new Map([...before.rows,...after.rows].map(x=>[x.text,x]));
 return {...after,rows:[...rows.values()].slice(0,400),samples:[...new Set([...before.samples,...after.samples])].slice(0,24)};
}
// Only the observed numeric programme-list URL is permitted, not ticket URLs.
function dntProgrammeUrl(href){
 return typeof href==="string"&&/^\/framsyningar\?id=[1-9]\d{0,11}$/.test(href)?"https://www.detnorsketeatret.no"+href:null;
}
function dntProgrammeTarget(labels){
 const urls=[...new Set(labels.filter(x=>x.tag==="A"&&!x.inside_form&&dntExpansionLabel(x.text)).map(x=>dntProgrammeUrl(x.href)).filter(Boolean))];
 return urls.length===1?urls[0]:null;
}
function dntProgrammeCalendar(data,source,existing,now,baseline){
 const empty={candidates:[],issues:[{reason:"programme_card_not_corroborated"}],rows:0};
 if(!data||data.title_confirmed!==true||data.card_count!==1||!Array.isArray(data.rows)||!baseline.candidates.length)return empty;
 const parsed=dntRenderedCalendar({heading:source.title,rows:data.rows},source,existing,now);
 const before=new Set(baseline.candidates.map(c=>c.start));
 // At least two shared dates when available; a completely unrelated programme cannot pass.
 const overlap=new Set(parsed.candidates.filter(c=>before.has(c.start)).map(c=>c.start)).size;
 if(overlap<Math.min(2,before.size))return {...empty,rows:parsed.rows};
 for(const c of parsed.candidates){c.evidence_kind="dnt_programme_card";c.programme_url=data.programme_url;}
 return parsed;
}
async function discoverDntRendered(details,existing,now){
 const {chromium}=await import("playwright");
 const browser=await chromium.launch({headless:true});
 const results=[],diagnostics={details:0,accepted:0,rows:0,failed:0,unvisited:0,coverage:"bounded_rendered_detail_and_programme_cards",stop:null,programme_attempts:0,programme_confirmed:0,programme_rows:0,programme_accepted:0};
 const began=Date.now();
 try{
  const ctx=await browser.newContext({acceptDownloads:false,locale:"nn-NO",timezoneId:"Europe/Oslo"});
  const page=await ctx.newPage();
  await ctx.route("**/*",async route=>{
   const req=route.request();
   if(req.isNavigationRequest()&&req.frame()===page.mainFrame()&&!req.url().startsWith("https://www.detnorsketeatret.no/"))return route.abort();
   if(["image","media","font"].includes(req.resourceType()))return route.abort();
   return route.continue();
  });
  for(const detail of details.slice(0,30)){
   if(Date.now()-began>=8*60*1000){diagnostics.stop="time_budget";break;}
   const source={...detail,index_url:dntUrl,place_id:"det_norske_teatret"};
   diagnostics.details++;
   try{
    if(dntDetailUrl(source.url)!==source.url||!dntStages.includes(source.stage))throw Error("Unmapped detail");
    await page.goto(source.url,{waitUntil:"domcontentloaded",timeout:15000});
    if(dntDetailUrl(page.url())!==source.url)throw Error("Unexpected detail redirect");
    // Wait only for public programme text; no booking, consent or ticket interaction.
    await page.waitForFunction(()=>/(?:Ledige billettar|Få billettar|Utselt|Utseld|Ikkje i sal)/i.test(document.body.innerText),{},{timeout:6000}).catch(()=>{});
    const readRendered=()=>page.evaluate(()=>{
     const clean=s=>s.replace(/\s+/g," ").trim();
     const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=="hidden";
     const pattern=/^(søndag|måndag|tysdag|onsdag|torsdag|fredag|laurdag)\s+\d{1,2}\./i;
     const full=/(søndag|måndag|tysdag|onsdag|torsdag|fredag|laurdag)\s+\d{1,2}\./gi;
     const status=/(?:Ledige billettar|Få billettar|Utselt|Utseld|Utsolgt|Ikkje i sal|Avlyst|Kansellert)(?=\s|$)/i;
     const current=location.pathname.replace(/\/$/,"");
     const related=e=>[...e.querySelectorAll("a[href]")].some(a=>{
       try{const u=new URL(a.href);return u.origin===location.origin&&/^\/(?:framsyningar|innsikt)\//.test(u.pathname)&&u.pathname.replace(/\/$/,"")!==current;}catch{return true;}
     });
     const root=document.querySelector("main")||document.body;
     const rows=new Map(),samples=new Set();
     for(const e of root.querySelectorAll("li,tr,[role=listitem],time,div,p,span")){
      if(!visible(e))continue;
      let t=clean(e.innerText||"");
      if(!pattern.test(t)||t.length>240||(t.match(full)||[]).length!==1)continue;
      if(samples.size<12)samples.add(t.slice(0,180));
      // Ascend only within one date row to join a split date/time and status.
      let node=e;
      for(let i=0;i<4&&node&&node!==root;i++,node=node.parentElement){
       if(!visible(node))break;
       t=clean(node.innerText||"");
       if(t.length>240||!pattern.test(t)||(t.match(full)||[]).length!==1)break;
       if(!status.test(t))continue;
       // Inspect immediate surrounding card too, so linked related productions aren't mislabelled.
       const isRelated=related(node)||(node.parentElement!==root&&node.parentElement&&related(node.parentElement));
       if(!isRelated&&!rows.has(t))rows.set(t,{text:t,related:false});
       break;
      }
      if(rows.size>=400)break;
     }
     const heading=[...root.querySelectorAll("h1")].filter(visible).map(e=>clean(e.innerText)).join(" ");
     return {heading,rows:[...rows.values()],samples:[...samples],frame_count:document.querySelectorAll("iframe").length,body_date_lines:document.body.innerText.split(/\n+/).filter(x=>pattern.test(clean(x))).length};
    });
    let data=await readRendered();
    const beforeRows=data.rows.length;
    const expansion={before_rows:beforeRows,after_rows:beforeRows,eligible:0,clicked:false,controls:[],reason:"no_safe_control"};
    // Inspect exact visible buttons only. Require a local date-list container, no form
    // and no links to a different production. Never follow a ticket or programme link.
    const controls=await page.locator("main button, main [role=button], body button").evaluateAll(nodes=>{
     const date=/(?:søndag|måndag|tysdag|onsdag|torsdag|fredag|laurdag)\s+\d{1,2}\./gi;
     const norm=t=>String(t||"").replace(/\s+/g," ").trim();
     const label=/^(?:sjå alle (?:tilgjengelege )?datoar|vis (?:alle|fleire) datoar|sjå fleire datoar|vis alle framsyningar)\s*[»›]?\s*$/i;
     const root=document.querySelector("main")||document.body;
     return nodes.flatMap((e,index)=>{
      const text=norm(e.innerText||e.getAttribute("aria-label"));
      if(!label.test(text)||!e.getClientRects().length||getComputedStyle(e).visibility==="hidden")return [];
      const current=location.pathname.replace(/\/$/,"");
      const target=e.getAttribute("aria-controls")?document.getElementById(e.getAttribute("aria-controls")):null;
      let scope=e.parentElement,validScope=false;
      for(let i=0;i<5&&scope&&scope!==root;i++,scope=scope.parentElement){
       const n=(norm(scope.innerText).match(date)||[]).length;
       if(n<2||n>60)continue;
       const other=[...scope.querySelectorAll("a[href]")].some(a=>{
        try{const u=new URL(a.href);return u.origin===location.origin&&/^\/(?:framsyningar|innsikt)\//.test(u.pathname)&&u.pathname.replace(/\/$/,"")!==current;}catch{return true;}
       });
       if(!other&&(!target||scope.contains(target))){validScope=true;break;}
      }
      const safe=e.tagName==="BUTTON"&&!e.closest("form")&&!e.hasAttribute("form")&&!e.hasAttribute("formaction")&&!e.disabled&&root.contains(e)&&e.getAttribute("aria-expanded")!=="true"&&validScope;
      return [{index,text,tag:e.tagName,expanded:e.getAttribute("aria-expanded"),controls:e.getAttribute("aria-controls"),safe}];
     }).slice(0,20);
    });
    // Read-only inspection of all exact date-expansion labels, including non-button
    // elements and anchors. Do not activate or follow them; the diagnostic determines
    // the next site-specific adapter change.
    expansion.label_elements=await page.evaluate(()=>{
     const norm=t=>String(t||"").replace(/\s+/g," ").trim();
     const label=/^(?:sjå alle (?:tilgjengelege )?datoar|vis (?:alle|fleire) datoar|sjå fleire datoar|vis alle framsyningar)\s*[»›]?\s*$/i;
     const root=document.querySelector("main")||document.body;
     const found=[];
     for(const e of root.querySelectorAll("a,button,[role=button],[aria-controls],[aria-label],summary,div,span")){
      if(!e.getClientRects().length||getComputedStyle(e).visibility==="hidden")continue;
      const text=norm(e.innerText||e.getAttribute("aria-label"));
      if(text.length>100||!label.test(text))continue;
      const actual=e.closest("a,button,[role=button],summary")||e;
      const link=actual.getAttribute("href");let href=null;
      if(link){try{const u=new URL(link,location.href);href=u.origin===location.origin?u.pathname+u.search+u.hash:"external";}catch{href="invalid";}}
      const entry={text,tag:actual.tagName,role:actual.getAttribute("role"),href,expanded:actual.getAttribute("aria-expanded"),controls:actual.getAttribute("aria-controls"),inside_form:!!actual.closest("form"),class_name:String(actual.getAttribute("class")||"").slice(0,180),parent_tag:actual.parentElement?.tagName||null};
      if(!found.some(x=>JSON.stringify(x)===JSON.stringify(entry)))found.push(entry);
      if(found.length>=20)break;
     }
     return found;
    });
    expansion.controls=controls;
    const eligible=controls.filter(c=>c.safe&&dntExpansionLabel(c.text));
    expansion.eligible=eligible.length;
    if(eligible.length===1&&Date.now()-began<8*60*1000){
     const control=page.locator("main button, main [role=button], body button").nth(eligible[0].index);
     try{
      // Locator recheck prevents clicking a different control if the document changed.
      if(dntExpansionLabel(await control.innerText({timeout:1500}))&&await control.evaluate(e=>e.tagName==="BUTTON"&&!e.closest("form")&&!e.hasAttribute("form")&&!e.hasAttribute("formaction"))){
       await control.click({timeout:2500});
       expansion.clicked=true;
       await page.waitForTimeout(700);
       if(dntDetailUrl(page.url())!==source.url)throw Error("Expansion navigation rejected");
       const after=await readRendered();
       data=mergeDntObservations(data,after);
       expansion.after_rows=data.rows.length;
       expansion.reason=data.rows.length>beforeRows?"additional_rows":"no_additional_rows";
      }
     }catch(error){expansion.reason="expansion_failed";expansion.error=String(error.message).slice(0,200);}
    }else if(eligible.length>1)expansion.reason="ambiguous_controls";
    if(dntDetailUrl(page.url())!==source.url)throw Error("Unexpected detail redirect after render");
    const cal=dntRenderedCalendar(data,source,existing,now);
    const target=dntProgrammeTarget(expansion.label_elements);
    const programme={url:target,rows:0,accepted:0,reason:"no_unique_link"};
    if(target&&cal.candidates.length&&Date.now()-began<8*60*1000){
     diagnostics.programme_attempts++;
     try{
      await page.goto(target,{waitUntil:"domcontentloaded",timeout:15000});
      if(page.url()!==target)throw Error("Unexpected programme redirect");
      await page.waitForFunction(()=>/(?:Ledige billettar|Få billettar|Utselt|Utseld|Ikkje i sal)/i.test(document.body.innerText),{},{timeout:5000}).catch(()=>{});
      // Bind rows to the unique card that contains the exact original detail link
      // and exact title. Never parse dates from the whole programme document.
      const pdata=await page.evaluate(({detail,title,target})=>{
       const clean=s=>String(s||"").replace(/\s+/g," ").trim();
       const norm=s=>clean(s).normalize("NFKC").replace(/[\u00ad\u200b]/g,"").replace(/^[«“"]|[»”"]$/g,"").toLowerCase();
       const vis=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=="hidden";
       const root=document.querySelector("main")||document.body;
       const isDetail=a=>{try{const u=new URL(a.href);return u.origin===location.origin&&/^\/(?:framsyningar|innsikt)\/[a-z0-9-]+\/?$/.test(u.pathname);}catch{return false;}};
       const path=u=>new URL(u).pathname.replace(/\/$/,"");
       const exact=a=>isDetail(a)&&path(a.href)===path(detail);
       const headings=[...root.querySelectorAll("a[href]")].filter(a=>vis(a)&&exact(a)&&norm(a.innerText)===norm(title));
       const pattern=/^(søndag|måndag|tysdag|onsdag|torsdag|fredag|laurdag)\s+\d{1,2}\./i;
       const full=/(søndag|måndag|tysdag|onsdag|torsdag|fredag|laurdag)\s+\d{1,2}\./gi;
       const status=/(?:Ledige billettar|Få billettar|Utselt|Utseld|Utsolgt|Ikkje i sal|Avlyst|Kansellert)(?=\s|$)/i;
       const cards=new Set();
       for(const heading of headings){
        let scope=heading.parentElement;
        for(let i=0;i<9&&scope&&scope!==root;i++,scope=scope.parentElement){
         const links=[...scope.querySelectorAll("a[href]")].filter(isDetail);
         if(links.some(a=>!exact(a)))break;
         if((clean(scope.innerText).match(full)||[]).length&&links.some(exact))cards.add(scope);
        }
       }
       // Choose the largest still-exclusive ancestor for each title link; distinct
       // unrelated or duplicate visual cards are treated as ambiguous.
       const top=[...cards].filter(a=>![...cards].some(b=>b!==a&&b.contains(a)));
       const rows=new Map();
       if(top.length===1){
        const card=top[0];
        for(const e of card.querySelectorAll("li,tr,[role=listitem],time,div,p,span")){
         if(!vis(e))continue;
         let t=clean(e.innerText);
         if(!pattern.test(t)||t.length>240||(t.match(full)||[]).length!==1)continue;
         let node=e;
         for(let i=0;i<4&&node&&node!==card;i++,node=node.parentElement){
          t=clean(node.innerText);
          if(t.length>240||!pattern.test(t)||(t.match(full)||[]).length!==1)break;
          if(!status.test(t))continue;
          if(![...node.querySelectorAll("a[href]")].some(a=>isDetail(a)&&!exact(a)))rows.set(t,{text:t,related:false});
          break;
         }
         if(rows.size>=400)break;
        }
       }
       return {title_confirmed:headings.length>0,card_count:top.length,rows:[...rows.values()],programme_url:target};
      },{detail:source.url,title:source.title,target});
      if(page.url()!==target)throw Error("Programme redirected after rendering");
      const extra=dntProgrammeCalendar(pdata,source,existing,now,cal);
      programme.rows=extra.rows;programme.accepted=extra.candidates.length;programme.card_count=pdata.card_count;programme.samples=pdata.rows.slice(0,12);
      programme.reason=extra.candidates.length?"corroborated_card":"card_not_confirmed";
      diagnostics.programme_rows+=extra.rows;diagnostics.programme_accepted+=extra.candidates.length;
      if(extra.candidates.length){diagnostics.programme_confirmed++;results.push({source_url:source.url,place_id:source.place_id,stage:source.stage,candidates:extra.candidates,issues:extra.issues,outcome:"html_calendar_events_found",programme_url:target});}
     }catch(error){programme.reason="programme_fetch_failed";programme.error=String(error.message).slice(0,200);}
    }
    diagnostics.rows+=cal.rows;diagnostics.accepted+=cal.candidates.length;
    results.push({source_url:source.url,place_id:source.place_id,stage:source.stage,candidates:cal.candidates,issues:cal.issues,outcome:cal.candidates.length?"html_calendar_events_found":"no_html_calendar_events",rendered_diagnostics:{rows:cal.rows,accepted:cal.candidates.length,heading:data.heading.slice(0,200),samples:data.samples,frame_count:data.frame_count,body_date_lines:data.body_date_lines,expansion,programme}});
   }catch(error){diagnostics.failed++;results.push({source_url:source.url,place_id:source.place_id,outcome:"fetch_failed",error:String(error.message).slice(0,500),candidates:[]});}
  }
 }finally{await browser.close();}
 diagnostics.unvisited=details.length-diagnostics.details;
 diagnostics.stop=diagnostics.stop||"observed_links_processed";
 return {results,diagnostics};
}
function verifyDntAdapter(){
 const index={url:dntUrl,place_id:"det_norske_teatret"};
 const detail="https://www.detnorsketeatret.no/framsyningar/juleroser";
 const s={url:detail,place_id:index.place_id,index_url:dntUrl,stage:"Hovudscenen",title:"Juleroser"};
 const now="2026-12-14T07:00:00Z";
 const old={id:"legacy",place_id:s.place_id,title:"Juleroser",start:"2026-12-20T15:00:00+01:00"};
 const page=(rows,heading="Jule&shy;roser Jule&shy;roser")=>"<h1>"+heading+"</h1><ul>"+rows+"</ul>";
 const row=(text="Søndag 20. des. 2026 / 15:00 Ledige billettar Kjøp billett")=>"<li>"+text+"</li>";
 const run=(html=page(row()),source=s,existing=[old])=>dntCalendar(html,source,existing,now);
 const list='<h2>Hovudscenen</h2><h3><a href="/framsyningar/juleroser/">Jule&shy;roser</a></h3><a href="https://evil.example/framsyningar/evil">Bad</a><h2>Scene 2</h2><a href="/framsyningar/gutta">«Gutta»</a><h2>Turné</h2><a href="/framsyningar/outside">Outside</a>';
 const a=run().candidates[0],links=dntLinks(list,index);
 const checks=[
 links.length===2,links[0]?.url===detail,links[0]?.title==="Juleroser",links[1]?.stage==="Scene 2",
 dntLinks(list,{...index,place_id:"operahuset"}).length===0,
 dntLinks(list+'<h2>Scene 3</h2><a href="/framsyningar/juleroser">Juleroser</a>',index).length===1,
 dntDetailUrl("/framsyningar/juleroser?x=1")===null,
 dntDetailUrl("https://www.detnorsketeatret.no.evil.example/framsyningar/juleroser")===null,
 a?.action==="matched",a?.existing_id==="legacy",a?.start===old.start,a?.stage==="Hovudscenen",a?.end==="",
 run(page(row("Søndag 20. des. 2026 / 17:30 Ledige billettar"))).candidates[0]?.action==="html_calendar_review",
 run(page(row("Søndag 20. des. 2026 / 15:00 Avlyst"))).candidates[0]?.action==="cancellation_review",
 run(page(row("Søndag 20. des. 2026 / 15:00 Ikkje i sal"))).candidates[0]?.action==="matched",
 run(page(row("Søndag 20. des. 2026 / 15:00 Utselt"))).candidates[0]?.action==="matched",
 run(page(row("Måndag 20. des. 2026 / 15:00 Ledige billettar"))).candidates.length===0,
 run(page(row("Søndag 13. des. 2026 / 15:00 Ledige billettar"))).candidates.length===0,
 run(page(row("Søndag 20. des. 2026 / 25:00 Ledige billettar"))).candidates.length===0,
 run(page(row("Søndag 20. des. 2026 / 15:00 Ukjent"))).candidates.length===0,
 run(page(row(),"Annan framsyning")).candidates.length===0,
 run(page(row()),{...s,stage:"Turné"}).candidates.length===0,
 run(page(row()),{...s,index_url:"https://evil.example/"}).candidates.length===0,
 run(page(row()+row())).candidates.length===1,
 run(page(row()),s,[old,{...old,id:"other"}]).candidates[0]?.action==="ambiguous_match",
 dntStart("Tysdag 1. jun. 2027 / 19:30 Ledige billettar",now)?.start==="2027-06-01T19:30:00+02:00",
 dntStart("FREDAG 05. mars 2027 / 19:30 Ledige billettar",now)?.start==="2027-03-05T19:30:00+01:00",
 dntStart("TYSDAG 08. juni 2027 / 19:00 Ledige billettar",now)?.start==="2027-06-08T19:00:00+02:00",
 run(page(row("Søndag 20. des. 2026 / 15:00 Utseld"))).candidates[0]?.action==="matched",
 run(page(row()),{...s,url:"https://evil.example/framsyningar/juleroser"}).candidates.length===0,
 run(page(row(),"«Gutta» «Gutta»"),{...s,title:"«Gutta»"},[]).candidates.length===1,
 dntRenderedCalendar({heading:"Juleroser Juleroser",rows:[{text:"Søndag 20. des. 2026 / 15:00 Ledige billettar",related:false}]},s,[old],now).candidates[0]?.existing_id==="legacy",
 dntRenderedCalendar({heading:"Juleroser",rows:[{text:"Søndag 20. des. 2026 / 15:00 Ledige billettar",related:false}]},s,[old],now).candidates[0]?.evidence_kind==="dnt_rendered_detail",
 dntRenderedCalendar({heading:"Juleroser",rows:[{text:"Søndag 20. des. 2026 / 15:00 Ledige billettar",related:true}]},s,[old],now).candidates.length===0,
 dntRenderedCalendar({heading:"Juleroser",rows:[{text:"Søndag 20. des. 2026 / 15:00 Gratis",related:false}]},s,[old],now).candidates.length===0,
 dntRenderedCalendar({heading:"Other",rows:[{text:"Søndag 20. des. 2026 / 15:00 Ledige billettar",related:false}]},s,[old],now).candidates.length===0,
 dntRenderedCalendar({heading:"Juleroser",rows:[{text:"Måndag 20. des. 2026 / 15:00 Ledige billettar",related:false}]},s,[old],now).candidates.length===0,
 dntRenderedCalendar({heading:"Juleroser",rows:[{text:"Søndag 20. des. 2026 / 15:00 Utselt",related:false}]},s,[old],now).candidates[0]?.action==="matched",
 dntRenderedCalendar({heading:"Juleroser",rows:[{text:"Søndag 20. des. 2026 / 15:00 Avlyst",related:false}]},s,[old],now).candidates[0]?.action==="cancellation_review",
 dntRenderedCalendar({heading:"Juleroser",rows:[{text:"Søndag 20. des. 2026 / 15:00",related:false}]},s,[old],now).candidates.length===0,
 dntProgrammeUrl("/framsyningar?id=994460")==="https://www.detnorsketeatret.no/framsyningar?id=994460",
 dntProgrammeUrl("/framsyningar?id=994460&other=1")===null,
 dntProgrammeUrl("https://evil.example/framsyningar?id=994460")===null,
 dntProgrammeUrl("/billetter?id=994460")===null,
 dntProgrammeTarget([{tag:"A",text:"Sjå alle datoar »",href:"/framsyningar?id=994460",inside_form:false}])==="https://www.detnorsketeatret.no/framsyningar?id=994460",
 dntProgrammeTarget([{tag:"A",text:"Sjå alle datoar",href:"/framsyningar?id=994460",inside_form:false},{tag:"A",text:"Sjå alle datoar",href:"/framsyningar?id=1016415",inside_form:false}])===null,
 dntProgrammeCalendar({title_confirmed:true,card_count:1,rows:[{text:"Søndag 20. des. 2026 / 15:00 Ledige billettar",related:false},{text:"Søndag 20. des. 2026 / 17:30 Ledige billettar",related:false}],programme_url:"https://www.detnorsketeatret.no/framsyningar?id=711207"},s,[old],now,run()).candidates.length===2,
 dntProgrammeCalendar({title_confirmed:true,card_count:1,rows:[{text:"Søndag 20. des. 2026 / 17:30 Ledige billettar",related:false}]},s,[old],now,run()).candidates.length===0,
 dntProgrammeCalendar({title_confirmed:true,card_count:2,rows:[{text:"Søndag 20. des. 2026 / 15:00 Ledige billettar",related:false}]},s,[old],now,run()).candidates.length===0,
 dntExpansionLabel("Sjå alle tilgjengelege datoar »"),
 dntExpansionLabel("Vis fleire datoar"),
 !dntExpansionLabel("Kjøp billett"),
 !dntExpansionLabel("Sjå alle datoar og kjøp billett"),
 mergeDntObservations({heading:"Juleroser",rows:[{text:"a"}],samples:["a"]},{heading:"Juleroser",rows:[{text:"a"},{text:"b"}],samples:["b"]}).rows.length===2,
 mergeDntObservations({heading:"Juleroser",rows:[{text:"a"}],samples:["a"]},{heading:"Other",rows:[{text:"b"}],samples:["b"]}).rows[0].text==="a"
 ];
 if(checks.some(x=>!x))throw Error("DNT adapter fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
 return checks.length;
}
const culturalSources={
 kunstnernes_hus:{index:"https://kunstnerneshus.no/program/kino",detail:/^\/program\/kino\/[a-z0-9-]+\/?$/,type:"ScreeningEvent"},
 astrup_fearnley:{index:"https://www.afmuseet.no/arrangementer/",detail:/^\/arrangementer\/[a-z0-9-]+\/$/,type:"Event"}
};
function cultureLink(href,source){
 const cfg=culturalSources[source.place_id];
 if(!cfg||source.url!==cfg.index)return null;
 try{const u=new URL(href,cfg.index);return u.origin===new URL(cfg.index).origin&&!u.username&&!u.password&&!u.search&&!u.hash&&cfg.detail.test(u.pathname)?u.href:null;}catch{return null;}
}
function cultureDate(day,month,year,weekday,now){
 const today=osloDate.format(new Date(now)),y=Number(today.slice(0,4)),hits=[];
 for(const n of year?[year]:[y,y+1]){
  const date=new Date(Date.UTC(n,month-1,day,12));
  if(date.getUTCMonth()!==month-1||date.getUTCDate()!==day||weekday&&weekdays[date.getUTCDay()]!==weekday.toLowerCase())continue;
  const iso=date.toISOString().slice(0,10),delta=(Date.parse(iso)-Date.parse(today))/86400000;
  if(delta>=0&&delta<=(year?550:180))hits.push(iso);
 }
 return hits.length===1?hits[0]:null;
}
function cultureCalendar(html,source,existing,now){
 const candidates=[],issues=[],seen=new Set(),cfg=culturalSources[source.place_id];let cards=0,rows=0;
 if(!cfg||source.url!==cfg.index)return {candidates,issues,cards,rows};
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const months=["jan","feb","mar","apr","mai","jun","jul","aug","sep","okt","nov","des"];
 const norm=s=>s.normalize("NFKC").replace(/[–—]/g,"-").replace(/\s+/g," ").trim().toLowerCase();
 for(const a of body.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'<>\s]+)["'][^>]*>([\s\S]*?)<\/a\s*>/gi)){
  const url=cultureLink(a[1],source),heads=[...a[2].matchAll(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]\s*>/gi)];
  if(!url||heads.length!==1)continue;
  const title=operaText(heads[0][1]),txt=operaText(a[2].slice(heads[0].index+heads[0][0].length));
  if(!title||title.length>200)continue;
  cards++;
  const isCinema=source.place_id==="kunstnernes_hus";
  const pattern=isCinema?/(søndag|mandag|tirsdag|onsdag|torsdag|fredag|lørdag)\s+(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})\s*[-–—]\s*kl\.\s*(\d{2}:\d{2})\s*[-–—]\s*(\d{2}:\d{2})(?!\d)/gi:/\b(\d{1,2})\s+(jan|feb|mar|apr|mai|jun|jul|aug|sep|okt|nov|des)\.?,\s*(\d{2}:\d{2})\s*[-–—]\s*(\d{2}:\d{2})(?!\d)/gi;
  for(const m of txt.matchAll(pattern)){
   rows++;
   const day=isCinema?cultureDate(+m[2],+m[3],m[4].length===2?2000+Number(m[4]):+m[4],m[1],now):cultureDate(+m[1],months.indexOf(m[2].toLowerCase())+1,null,null,now);
   const start=day&&operaStart(day,m[isCinema?5:3]),end=day&&operaStart(day,m[isCinema?6:4]);
   if(!start||!end||Date.parse(end)<=Date.parse(start)){issues.push({reason:"invalid_or_ambiguous_culture_date",title,line:m[0]});continue;}
   const key=JSON.stringify([url,start,end]);if(seen.has(key))continue;seen.add(key);
   const exact=existing.filter(e=>e.place_id===source.place_id&&norm(e.title)===norm(title)&&Date.parse(e.start)===Date.parse(start));
   const action=exact.length>1?"ambiguous_match":exact.length===1?(Date.parse(exact[0].end)===Date.parse(end)?"matched":"end_change_review"):"html_calendar_review";
   candidates.push({action,existing_id:exact.length===1?exact[0].id:null,place_id:source.place_id,title,start,end,source_url:source.url,detail_url:url,event_type:cfg.type,structured_status:"",evidence_kind:isCinema?"cinema_calendar_card":"museum_calendar_card",year_inferred:!isCinema});
  }
 }
 return {candidates,issues,cards,rows};
}
// Follow only observed same-origin public detail URLs. No ticket or form interaction.
const culturalDetails={
 kunstnernes_hus:{index:"https://kunstnerneshus.no/program/kino",path:/^\/program\/kino\/[a-z0-9-]+\/?$/,type:"ScreeningEvent",limit:24},
 litteraturhuset:{index:"https://www.litteraturhuset.no/nb/kalender",path:/^\/(?:nb\/)?arrangement\/[a-z0-9-]+\/?$/,type:"LiteraryEvent",limit:48}
};
function culturalDetailUrl(href,place){
 const cfg=culturalDetails[place];
 if(!cfg)return null;
 try{
  const u=new URL(href,cfg.index);
  if(u.origin!==new URL(cfg.index).origin||u.username||u.password||u.search||u.hash||!cfg.path.test(u.pathname))return null;
  // The public Norwegian index emits /arrangement/ links that redirect (307)
  // to /nb/arrangement/. Normalize only that observed path on this exact host.
  if(place==="litteraturhuset"&&u.pathname.startsWith("/arrangement/"))u.pathname="/nb"+u.pathname;
  if(place==="kunstnernes_hus"&&/\/tidligere\/?$/.test(u.pathname))return null;
  return u.href;
 }catch{return null;}
}
function culturalDetailLinks(html,source){
 const cfg=culturalDetails[source.place_id];
 if(!cfg||source.url!==cfg.index)return [];
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const map=new Map();
 for(const a of body.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"'<>\s]+)["'][^>]*>([\s\S]*?)<\/a\s*>/gi)){
  const url=culturalDetailUrl(a[1],source.place_id);
  if(!url)continue;
  const text=operaText(a[2]);
  if(text&&!map.has(url))map.set(url,{url,place_id:source.place_id,index_text:text.slice(0,1000)});
  else if(text&&map.has(url)){const old=map.get(url);old.index_text=(old.index_text+" "+text).slice(0,1000);}
 }
 return [...map.values()].slice(0,cfg.limit);
}
function culturalDetailCalendar(html,source,existing,now){
 const cfg=culturalDetails[source.place_id],candidates=[],issues=[],seen=new Set();
 let rows=0;
 if(!cfg||source.index_url!==cfg.index||culturalDetailUrl(source.url,source.place_id)!==source.url)return {candidates,issues,rows};
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style|nav|footer)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const headings=[...body.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/gi)];
 const norm=s=>s.normalize("NFKC").replace(/[–—]/g,"-").replace(/\s+/g," ").trim().toLowerCase();
 const title=headings.length?operaText(headings[0][1]):"";
 if(!title||title.length>200||!norm(source.index_text||"").includes(norm(title)))return {candidates,issues:[{reason:"detail_title_unconfirmed",title}],rows};
 const h=headings[0],before=operaText(body.slice(0,h.index)).slice(-800);
 const after=operaText(body.slice(h.index+h[0].length));
 const cinema=source.place_id==="kunstnernes_hus";
 // Cinema rows occur between title and the venue heading. Exclude all related listings.
 // Literature rows occur immediately before the title, with explicit year.
 const where=after.match(/\bHvor\s+Kino\s+Kunstnernes Hus\b/i);
 const room=/\b(?:Vesaas|Wergeland|Kverneland|Hagerup|Nedjma|Amalie Skram)\b/gi;
 const indexRooms=new Set((source.index_text.match(room)||[]).map(norm));
 const detailRooms=new Set((after.slice(0,700).match(room)||[]).map(norm));
 // The real street address is in the footer; use it for venue identity only,
 // never as part of the date extraction window.
 const address=/\bWergelandsveien\s+29\b/i.test(operaText(html));
 const literatureVenue=address&&indexRooms.size===1&&detailRooms.has([...indexRooms][0]);
 if(cinema&&!where||!cinema&&!literatureVenue)return {candidates,issues:[{reason:"detail_venue_unconfirmed",title}],rows};
 const text=cinema?after.slice(0,where.index):before;
 const months=["jan","feb","mar","apr","mai","jun","jul","aug","sep","okt","nov","des"];
 const pattern=cinema?/(søndag|mandag|tirsdag|onsdag|torsdag|fredag|lørdag)\s+(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})\s*(?:[-–—]\s*)?kl\.\s*(\d{2}:\d{2})\s*[-–—]\s*(\d{2}:\d{2})(?!\d)/gi:/(\d{1,2})\.\s*(jan|feb|mar(?:s)?|apr|mai|jun(?:i)?|jul(?:i)?|aug|sep|okt|nov|des)\.?\s+(\d{4})\s+(\d{2}:\d{2})\s*(?:→|[-–—])\s*(\d{2}:\d{2})(?!\d)/gi;
 for(const m of text.matchAll(pattern)){
  rows++;
  const day=cinema?cultureDate(+m[2],+m[3],m[4].length===2?2000+Number(m[4]):+m[4],m[1],now):cultureDate(+m[1],months.indexOf(m[2].toLowerCase().slice(0,3))+1,+m[3],null,now);
  const start=day&&operaStart(day,m[cinema?5:4]),end=day&&operaStart(day,m[cinema?6:5]);
  if(!start||!end||Date.parse(end)<=Date.parse(start)){issues.push({reason:"invalid_detail_date",title,line:m[0]});continue;}
  if(seen.has(start+"|"+end))continue;seen.add(start+"|"+end);
  const exact=existing.filter(e=>e.place_id===source.place_id&&norm(e.title)===norm(title)&&Date.parse(e.start)===Date.parse(start));
  const action=exact.length>1?"ambiguous_match":exact.length===1?(exact[0].end&&Date.parse(exact[0].end)!==Date.parse(end)?"end_change_review":exact[0].end?"matched":"end_change_review"):"html_calendar_review";
  candidates.push({action,existing_id:exact.length===1?exact[0].id:null,place_id:source.place_id,title,start,end,source_url:source.url,index_url:cfg.index,event_type:cfg.type,structured_status:"",evidence_kind:cinema?"cinema_detail_html":"literature_detail_html",year_inferred:false});
 }
 return {candidates,issues,rows};
}
function verifyCulturalDetailAdapter(){
 const now="2026-12-15T08:00:00Z",cin={place_id:"kunstnernes_hus",url:"https://kunstnerneshus.no/program/kino/velkommen-til-familien",index_url:culturalDetails.kunstnernes_hus.index,index_text:"Kino Velkommen til familien av Even Hafnor"},lit={place_id:"litteraturhuset",url:"https://www.litteraturhuset.no/nb/arrangement/3-dager-som-endrer-livet",index_url:culturalDetails.litteraturhuset.index,index_text:"29. jan.–31. jan. 3 dager som endrer livet Vesaas"};
 const ch="<h1>Velkommen til familien</h1><p>Lørdag 19.12.26</p><p>kl. 15:45-17:20</p><a href='https://checkout.ebillett.no/'>Kjøp billett</a><p>Søndag 20.12.26</p><p>kl. 17:00-18:40</p><p>Hvor</p><p>Kino</p><p>Kunstnernes Hus</p><h1>Se også</h1><p>Onsdag 16.12.26 – kl. 17:30-20:15</p>";
 const lh="<p>29. jan. 2027 17:00→20:00</p><p>30. jan. 2027 10:00→18:00</p><h1>3 dager som endrer livet</h1><p>Vesaas</p><p>Wergelandsveien 29</p>";
 const run=(html=ch,src=cin,old=[])=>culturalDetailCalendar(html,src,old,now);
 const result=run(),a=result.candidates[0];
 const checks=[result.candidates.length===2,a?.start==="2026-12-19T15:45:00+01:00",result.candidates[1]?.end==="2026-12-20T18:40:00+01:00",
 run(ch.replace("Lørdag","Mandag")).candidates.length===1,run(ch.replace("Kunstnernes Hus","Annet sted")).candidates.length===0,
 run(ch,{...cin,index_text:"Annen film"}).candidates.length===0,run(ch,{...cin,url:"https://evil.example/program/kino/film"}).candidates.length===0,
 run(ch,cin,[{...a,id:"old"}]).candidates[0]?.action==="matched",run(ch,cin,[{...a,id:"old",end:""}]).candidates[0]?.action==="end_change_review",
 run(lh,lit).candidates.length===2,run(lh,lit).candidates[0]?.start==="2027-01-29T17:00:00+01:00",
 run(lh.replace("Wergelandsveien 29","Annen adresse"),lit).candidates.length===0,
 culturalDetailLinks('<a href="/program/kino/velkommen-til-familien">Velkommen til familien</a><a href="https://checkout.ebillett.no/abc">Kjøp</a>',{url:cin.index_url,place_id:cin.place_id}).length===1,
 culturalDetailUrl("/arrangement/abc",lit.place_id)==="https://www.litteraturhuset.no/nb/arrangement/abc",
 culturalDetailUrl("/nb/arrangement/abc",lit.place_id)==="https://www.litteraturhuset.no/nb/arrangement/abc",
 culturalDetailLinks('<a href="/arrangement/abc">A</a><a href="/nb/arrangement/abc">A</a>',{url:lit.index_url,place_id:lit.place_id}).length===1,
 culturalDetailUrl("/program/kino/tidligere",cin.place_id)===null,
 run(lh.replace("<p>Wergelandsveien 29</p>","<footer>Wergelandsveien 29</footer>"),lit).candidates.length===2,
 run(lh.replace("<p>Vesaas</p>","<p>Hagerup</p>"),lit).candidates.length===0,
 run(lh,{...lit,index_text:"3 dager som endrer livet Vesaas Hagerup"}).candidates.length===0,
 culturalDetailUrl("/nb/arrangement/abc?ticket=1",lit.place_id)===null,culturalDetailUrl("https://www.litteraturhuset.no.evil.example/nb/arrangement/abc",lit.place_id)===null];
 if(checks.some(x=>!x))throw Error("Culture detail fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));return checks.length;
}
function verifyCultureAdapter(){
 const now="2026-12-15T08:00:00Z",cin={place_id:"kunstnernes_hus",url:culturalSources.kunstnernes_hus.index},museum={place_id:"astrup_fearnley",url:culturalSources.astrup_fearnley.index};
 const card=(url,title,rows)=>'<a href="'+url+'"><h2>'+title+'</h2><p>'+rows+'</p></a>';
 const c=card("/program/kino/hope","Hope","Onsdag 16.12.26 – kl. 17:30-20:15");
 const a=card("/arrangementer/omvisning/","Omvisning","7 feb, 14:00 — 15:00");
 const run=(html=c,src=cin,existing=[])=>cultureCalendar(html,src,existing,now);
 const x=run().candidates[0], y=run(a,museum).candidates[0];
 const checks=[
 x?.start==="2026-12-16T17:30:00+01:00",x?.end==="2026-12-16T20:15:00+01:00",x?.action==="html_calendar_review",x?.year_inferred===false,
 y?.start==="2027-02-07T14:00:00+01:00",y?.year_inferred===true,
 run(c,cin,[{...x,id:"old"}]).candidates[0]?.action==="matched",
 run(c,cin,[{...x,id:"old",end:"2026-12-16T20:30:00+01:00"}]).candidates[0]?.action==="end_change_review",
 run(c.replace("Onsdag","Torsdag")).candidates.length===0,
 run(c.replace("20:15","16:15")).candidates.length===0,
 run(c.replace("/program/kino/hope","https://evil.example/program/kino/hope")).candidates.length===0,
 run(c.replace("16.12.26","16.12.25")).candidates.length===0,
 run(c+c).candidates.length===1,
 run(a.replace("7 feb","7 okt"),museum).candidates.length===0,
 run(card("/program/kino/familie","Film","Lørdag 19.12.26 – kl. 15:45-17:20 Søndag 20.12.26 – kl. 17:00-18:40")).candidates.length===2,
 cultureLink("/arrangementer/tidligere/",cin)===null,
 run(c,{...cin,url:"https://evil.example"}).candidates.length===0
 ];
 if(checks.some(x=>!x))throw Error("Culture fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
 return checks.length;
}
// Museum schedules omit the year. Existing reviewed programme dates provide
// the only year anchors. Missing rows are review signals, never cancellations.
function museumProgrammeUrl(url){
 return typeof url==="string"&&/^https:\/\/www\.nasjonalmuseet\.no\/utstillinger-og-arrangementer\/nasjonalmuseet\/arrangementer\/20\d{2}\/[a-z0-9-]+\/[a-z0-9.-]+\/$/.test(url);
}
function museumTitle(s){return s.normalize("NFKC").replace(/[\u0336\u200b\u00ad]/g,"").replace(/[–—]/g,"-").replace(/\s+/g," ").trim().toLowerCase().replace(/\s+-\s+omvisning$/,"");}
function museumProgramme(html,source,existing,now){
 const candidates=[],issues=[],seen=new Set(),observed=new Set();let rows=0;
 const empty=()=>({candidates,issues,rows,matched:0,missing_ids:[]});
 if(source.place_id!=="nasjonalmuseet"||!museumProgrammeUrl(source.url)||typeof source.programme_title!=="string")return empty();
 const anchors=existing.filter(e=>e.place_id===source.place_id&&e.source_url===source.url&&e.category==="omvisning"&&museumTitle(e.title)===museumTitle(source.programme_title)&&/^\d{4}-\d\d-\d\dT/.test(e.start));
 if(!anchors.length){issues.push({reason:"no_reviewed_programme_anchor"});return empty();}
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style|nav|footer)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const heading=[...body.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/gi)];
 if(heading.length!==1||museumTitle(operaText(heading[0][1]))!==museumTitle(source.programme_title)){issues.push({reason:"programme_title_unconfirmed"});return empty();}
 const text=operaText(body.slice(heading[0].index+heading[0][0].length));
 const venue=/^Nasjonalmuseet(?:\s*[-–—]\s*Lyshall(?:en|\s+1)?)?$/i;
 const month=["januar","februar","mars","april","mai","juni","juli","august","september","oktober","november","desember"];
 const pattern=/(\d{1,2})\.\s*(januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember)\s+(\d{2})[.:](\d{2})\s*[-–—]\s*(\d{2})[.:](\d{2})/gi;
 // Locate the schedule list, followed by a museum venue. Do not consume
 // dates in related exhibitions or general page prose.
 const list=[...body.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi)].filter(x=>x.index>heading[0].index);
 const blocks=[];
 for(let i=0;i<list.length;i++){
  const t=operaText(list[i][1]),matches=[...t.matchAll(pattern)];
  if(!matches.length||t.replace(pattern,"").trim())continue;
  if(venue.test(operaText(list[i+1]?.[1]||""))&&/^Nasjonalmuseet\b/i.test(operaText(list[i+1]?.[1]||"")))blocks.push(t);
 }
 if(blocks.length!==1){issues.push({reason:"programme_schedule_block_unconfirmed",blocks:blocks.length,visible_date_rows:[...text.matchAll(pattern)].length});return empty();}
 const dates=anchors.map(e=>e.start.slice(0,10)).sort(),first=dates[0],last=dates.at(-1),years=[...new Set(dates.map(x=>+x.slice(0,4)))],today=osloDate.format(new Date(now));
 for(const m of blocks[0].matchAll(pattern)){
  rows++;
  const mm=month.indexOf(m[2].toLowerCase())+1,dd=+m[1],days=[];
  for(const y of years){const dt=new Date(Date.UTC(y,mm-1,dd,12));if(dt.getUTCMonth()!==mm-1||dt.getUTCDate()!==dd)continue;const day=dt.toISOString().slice(0,10);if(day>=first&&day<=last)days.push(day);}
  if(days.length!==1){issues.push({reason:"year_outside_reviewed_window",row:m[0]});continue;}
  const day=days[0],start=operaStart(day,m[3]+":"+m[4]),end=operaStart(day,m[5]+":"+m[6]);
  if(!start||!end||Date.parse(start)>=Date.parse(end)){issues.push({reason:"invalid_museum_time",row:m[0]});continue;}
  const key=start+"|"+end;if(seen.has(key))continue;seen.add(key);
  const same=anchors.filter(e=>Date.parse(e.start)===Date.parse(start));
  if(same.length===1)observed.add(same[0].id);
  if(day<today)continue;
  const action=same.length>1?"ambiguous_match":same.length===1?(Date.parse(same[0].end)===Date.parse(end)?"matched":"end_change_review"):"html_calendar_review";
  candidates.push({action,existing_id:same.length===1?same[0].id:null,place_id:source.place_id,title:source.programme_title,start,end,source_url:source.url,structured_status:"",event_type:"Event",evidence_kind:"museum_programme_anchor",year_inferred:true});
 }
 return {candidates,issues,rows,matched:candidates.filter(c=>c.action==="matched").length,missing_ids:anchors.filter(e=>e.start.slice(0,10)>=today&&!observed.has(e.id)).map(e=>e.id)};
}
function verifyMuseumProgramme(){
 const url="https://www.nasjonalmuseet.no/utstillinger-og-arrangementer/nasjonalmuseet/arrangementer/2026/110/malerinne/",source={url,place_id:"nasjonalmuseet",programme_title:"Malerinne – omvisning"},now="2026-12-15T08:00:00Z";
 const old=[{id:"a",place_id:source.place_id,title:source.programme_title,source_url:url,category:"omvisning",start:"2026-12-15T14:00:00+01:00",end:"2026-12-15T14:45:00+01:00"},{id:"b",place_id:source.place_id,title:source.programme_title,source_url:url,category:"omvisning",start:"2027-04-04T12:00:00+02:00",end:"2027-04-04T12:45:00+02:00"}];
 const page=(rows="15. desember 14.00–14.45 15. desember 14.00–14.45 4. april 12.00–12.45",venue="Nasjonalmuseet – Lyshallen",title="Maleri̶n̶n̶e̶")=>"<h1>"+title+"</h1><ul><li>"+rows+"</li><li>"+venue+"</li></ul><h2>Les mer</h2><p>5. april 14.00–15.00</p>";
 const run=(html=page(),src=source,entries=old)=>museumProgramme(html,src,entries,now),a=run();
 const checks=[a.rows===3,a.matched===2,a.candidates.length===2,a.missing_ids.length===0,a.candidates[1]?.start==="2027-04-04T12:00:00+02:00",
 run(page("15. desember 14.00–15.00")).candidates[0]?.action==="end_change_review",
 run(page("15. desember 14.00–14.45")).missing_ids.includes("b"),
 run(page("10. januar 14.00–14.45")).candidates[0]?.action==="html_calendar_review",
 run(page("10. juni 14.00–14.45")).candidates.length===0,
 run(page("10. januar 15.00–14.45")).candidates.length===0,
 run(page(undefined,"Nasjonalmuseet – Arkitektur")).candidates.length===0,
 run(page(undefined,undefined,"Annet program")).candidates.length===0,
 run(page(),source,[]).candidates.length===0,
 run(page(),{...source,url:url+"?x=1"}).candidates.length===0];
 if(checks.some(x=>!x))throw Error("Museum programme fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
 return checks.length;
}
// Confirm a calendar candidate against its exact linked museum detail page.
// Never infer the year from the candidate itself. Evidence remains review-only.
function astrupDetailProof(html,c,now){
 const source={place_id:"astrup_fearnley",url:culturalSources.astrup_fearnley.index};
 const norm=x=>typeof x==="string"?x.normalize("NFKC").replace(/[–—]/g,"-").replace(/\s+/g," ").trim().toLowerCase():"";
 const fail=reason=>({status:"held",reason});
 if(c.place_id!==source.place_id||c.source_url!==source.url||c.evidence_kind!=="museum_calendar_card"||!c.detail_url||cultureLink(c.detail_url,source)!==c.detail_url)return fail("unverified_card_link");
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style|nav|footer)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const heads=[...body.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/gi)];
 if(heads.length!==1||norm(operaText(heads[0][1]))!==norm(c.title))return fail("detail_title_unconfirmed");
 const next=body.slice(heads[0].index+heads[0][0].length).split(/<h[1-3]\b/i)[0];
 const text=operaText(next);
 if(/\b(avlyst|utsatt|cancelled|canceled|postponed)\b/i.test(text))return fail("status_requires_review");
 const month=["jan","feb","mar","apr","mai","jun","jul","aug","sep","okt","nov","des"];
 const date=/\b(\d{1,2})\.?\s+(jan(?:uar)?|feb(?:ruar)?|mar(?:s)?|apr(?:il)?|mai|jun(?:i)?|jul(?:i)?|aug(?:ust)?|sep(?:tember)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?)\.?\s+(\d{4})\s*[,–—-]?\s*(?:kl\.\s*)?(\d{2})[.:](\d{2})\s*[-–—]\s*(\d{2})[.:](\d{2})(?!\d)/gi;
 const slots=new Map();
 for(const m of text.matchAll(date)){
  const day=cultureDate(+m[1],month.indexOf(m[2].toLowerCase().slice(0,3))+1,+m[3],null,now);
  const start=day&&operaStart(day,m[4]+":"+m[5]),end=day&&operaStart(day,m[6]+":"+m[7]);
  if(start&&end&&Date.parse(end)>Date.parse(start))slots.set(start+"|"+end,{start,end,evidence:m[0]});
 }
 if(slots.size!==1)return fail("explicit_detail_year_or_single_slot_unconfirmed");
 const row=[...slots.values()][0];
 if(row.start!==c.start||row.end!==c.end)return fail("calendar_detail_time_conflict");
 return {status:"confirmed_review",...row,year_inferred:false,detail_url:c.detail_url};
}
function verifyAstrupDetailProof(){
 const now="2026-12-15T08:00:00Z",url=culturalSources.astrup_fearnley.index;
 const c={place_id:"astrup_fearnley",source_url:url,detail_url:url+"test/",title:"Test | Foredrag",start:"2027-01-20T17:30:00+01:00",end:"2027-01-20T18:30:00+01:00",evidence_kind:"museum_calendar_card"};
 const page=(row="20. januar 2027, kl. 17:30–18:30",title=c.title)=>"<h1>"+title+"</h1><p>"+row+"</p><h2>Andre arrangementer</h2><p>21. januar 2027, 17:30–18:30</p>";
 const run=(html=page(),entry=c)=>astrupDetailProof(html,entry,now);
 const checks=[run().status==="confirmed_review",run().year_inferred===false,run(page("20. jan, 17:30–18:30")).status==="held",run(page("20. januar 2026, 17:30–18:30")).status==="held",run(page("20. januar 2027, 17:30–19:30")).reason==="calendar_detail_time_conflict",run(page(undefined,"Annet")).status==="held",run(page(),{...c,detail_url:"https://evil.example/arrangementer/test/"}).status==="held",run(page(),{...c,detail_url:url+"test/?x=1"}).status==="held",run(page("Avlyst 20. januar 2027, 17:30–18:30")).status==="held",run(page("20. januar 2027, 17:30–18:30 21. januar 2027, 17:30–18:30")).status==="held",run(page("20. jan. 2027, 17.30–18.30")).status==="confirmed_review",run(page("20. januar 2027, 17:30–18:30 20. januar 2027, 17:30–18:30")).status==="confirmed_review"];
 if(checks.some(x=>!x))throw Error("Astrup detail proof fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
 return checks.length;
}
// Voksenfri film club: explicit season/year and film start, never infer end from film length.
const vegaUrl="https://www.vegascene.no/nyheter/voksenfri";
function vegaCalendar(html,source,existing,now){
 const candidates=[],issues=[],seasons=[],seen=new Set();let rows=0;
 const empty=()=>({candidates,issues,seasons,rows,matched:0});
 if(source.place_id!=="vega_scene"||source.url!==vegaUrl)return empty();
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style|nav|footer)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ");
 const headings=[...body.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]\s*>/gi)];
 const title=headings.find(h=>/^<h1\b/i.test(h[0]));
 if(!title||operaText(title[1]).toLowerCase()!=="voksenfri"){issues.push({reason:"vega_heading_unconfirmed"});return empty();}
 const sections=headings.map((h,i)=>({h,i,m:operaText(h[1]).match(/^PROGRAM\s+(VÅREN|HØSTEN)\s+(20\d{2})\s*:?\s*$/iu)})).filter(x=>x.m);
 const intro=operaText(body.slice(title.index,sections[0]?.h.index??title.index));
 if(!/15[.:]00\s+Filmvisning\s+i\s+kinosal/i.test(intro)||!/9\s*[-–]\s*12\s*år/i.test(intro)||!/\bgratis\b/i.test(intro)||!/\bdrop[- ]in\b/i.test(intro)){issues.push({reason:"vega_film_club_context_unconfirmed"});return empty();}
 const norm=v=>v.normalize("NFKC").replace(/[–—]/g,"-").replace(/\s+/g," ").trim().toLowerCase();
 for(const {h,i,m} of sections){
  const season=m[1].toLowerCase(),year=+m[2];seasons.push({season,year});
  const content=body.slice(h.index+h[0].length,headings.slice(i+1).find(x=>/^<h[1-3]\b/i.test(x[0]))?.index??body.length);
  // Preserve line boundaries instead of merging programme rows into prose.
  const lines=content.split(/<\/(?:p|li|div)>|<br\s*\/?>/gi).map(operaText).filter(Boolean);
  for(const line of lines){
   const v=line.match(/^(\d{1,2})\.(\d{1,2})\s*:\s*(.+?)\s*\((\d{4}),\s*(\d{1,3})\s*min\.?\)\s*$/u);
   if(!v)continue;rows++;
   const month=+v[2],film=v[3].trim(),minutes=+v[5];
   if((season==="våren"?month>6:month<7)||minutes<1||minutes>240||!film||film.length>180){issues.push({reason:"invalid_vega_programme_row",line});continue;}
   const day=cultureDate(+v[1],month,year,"tirsdag",now),start=day&&operaStart(day,"15:00");
   if(!start)continue;
   const title="Voksenfri filmklubb: "+film,key=JSON.stringify([start,norm(title)]);
   if(seen.has(key))continue;seen.add(key);
   const exact=existing.filter(e=>e.place_id==="vega_scene"&&e.source_url===vegaUrl&&norm(e.title)===norm(title)&&Date.parse(e.start)===Date.parse(start));
   const sameDay=existing.some(e=>e.place_id==="vega_scene"&&e.source_url===vegaUrl&&e.start.slice(0,10)===day);
   candidates.push({action:exact.length>1?"ambiguous_match":exact.length===1?"matched":sameDay?"title_review":"html_calendar_review",existing_id:exact.length===1?exact[0].id:null,place_id:"vega_scene",title,start,end:"",source_url:vegaUrl,event_type:"ScreeningEvent",structured_status:"",evidence_kind:"vega_film_club_programme",year_inferred:false,film_minutes:minutes});
  }
 }
 // A missing current season is a source coverage issue, not a cancellation.
 const today=osloDate.format(new Date(now));
 const future=existing.filter(e=>e.place_id==="vega_scene"&&e.source_url===vegaUrl&&e.start.slice(0,10)>=today);
 const uncovered=future.filter(e=>!seasons.some(x=>x.year===+e.start.slice(0,4)&&x.season===(+e.start.slice(5,7)<=6?"våren":"høsten")));
 if(uncovered.length)issues.push({reason:"programme_season_not_observed",ids:uncovered.map(e=>e.id)});
 return {candidates,issues,seasons,rows,matched:candidates.filter(c=>c.action==="matched").length};
}
function verifyVegaCalendar(){
 const now="2026-12-16T08:00:00Z",source={place_id:"vega_scene",url:vegaUrl};
 const old={id:"test",place_id:"vega_scene",source_url:vegaUrl,title:"Voksenfri filmklubb: Test",start:"2027-01-12T15:00:00+01:00",end:""};
 const page=(rows="<p>12.01: Test (2020, 90 min)</p><p>19.01: Ny film (2022, 80 min)</p>",heading="PROGRAM VÅREN 2027:",intro="Gratis drop-in for 9–12 år. 15:00 Filmvisning i kinosal")=>"<h1>Voksenfri</h1><p>"+intro+"</p><h2>"+heading+"</h2>"+rows+"<h2>Kontakt</h2><p>26.01: Annet (2020, 90 min)</p>";
 const run=(html=page(),entries=[old],src=source)=>vegaCalendar(html,src,entries,now),a=run();
 const checks=[a.rows===2,a.matched===1,a.candidates.length===2,a.candidates[1]?.action==="html_calendar_review",a.candidates.every(c=>c.end===""&&!c.year_inferred),run(page("<p>12.01: Annen film (2020, 90 min)</p>")).candidates[0]?.action==="title_review",run(page(undefined,"PROGRAM HØSTEN 2026:")).issues.some(x=>x.reason==="programme_season_not_observed"),run(page(undefined,"PROGRAM VÅREN:")).candidates.length===0,run(page(undefined,undefined,"15:00 Teatergruppe")).candidates.length===0,run(page("<p>13.01: Feil ukedag (2020, 90 min)</p>")).candidates.length===0,run(page("<p>12.01: Test (2020, 90 min)</p><p>12.01: Test (2020, 90 min)</p>")).candidates.length===1,run(page("<p>23.02: Vinterferie (Ingen filmvisning)</p>")).candidates.length===0,run(page("<p>06.04: Ny film (2020, 90 min)</p>")).candidates[0]?.start==="2027-04-06T15:00:00+02:00",run(page(),[old],{...source,url:vegaUrl+"?x=1"}).candidates.length===0];
 if(checks.some(x=>!x))throw Error("Vega fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
 return checks.length;
}
const checks=verifyVenueProgrammeAdapter()+verifyVegaCalendar()+verifyAstrupDetailProof()+verifyMuseumProgramme()+verifyCulturalDetailAdapter()+verifyCultureAdapter()+verifyExtractor()+verifyMultiSource()+verifySourcePolicy()+verifyMunchAdapter()+verifyOperaAdapter()+verifyNationalAdapter()+verifyDntAdapter()+verifyConcertAdapter();
console.log("Source discovery fixtures passed:",checks);
if(process.argv.includes("--live")){
 const config=JSON.parse(readFileSync(new URL("../data/events/source-registry.json",import.meta.url),"utf8"));
 const existing=JSON.parse(readFileSync(new URL("../data/runtime/events-all.json",import.meta.url),"utf8"));
 if(config.schema_version!==1||!Array.isArray(config.sources)||config.sources.length>40)throw Error("Invalid source registry");
 const manifest=JSON.parse(readFileSync(new URL("../data/events/events_manifest.json",import.meta.url),"utf8"));
 const places=new Set(manifest.files.map(x=>x.entity_id));
 const results=[], cache=new Map();
 for(const source of config.sources){
  try{
   const url=validatedUrl(source,places);
   if(source.rendered_only===true)continue;
   if(!cache.has(url.href))cache.set(url.href,fetchHtml(url));
   const html=await cache.get(url.href);
   const result=extractCandidates(html,source,existing);
   if(source.url===operaUrl&&source.place_id==="operahuset"){
     const calendar=operaCalendar(html,source,existing,new Date().toISOString());
     result.calendar_diagnostics={days:calendar.days,rows:calendar.rows,accepted:calendar.candidates.length};
     // Structured records retain priority if present; HTML is review-only.
     if(!result.structured){result.candidates=calendar.candidates;result.issues.push(...calendar.issues);if(calendar.candidates.length)result.outcome="html_calendar_events_found";}
   }
   if(source.place_id==="nationaltheatret"&&nationalOffset(source.url)!==null){
     const calendar=nationalCalendar(html,source,existing,new Date().toISOString());
     result.calendar_diagnostics={days:calendar.days,rows:calendar.rows,accepted:calendar.candidates.length,external:calendar.external};
     if(!result.structured){result.candidates=calendar.candidates;result.issues.push(...calendar.issues);if(calendar.candidates.length)result.outcome="html_calendar_events_found";}
   }
   if(culturalSources[source.place_id]?.index===source.url){
     const calendar=cultureCalendar(html,source,existing,new Date().toISOString());
     result.calendar_diagnostics={cards:calendar.cards,rows:calendar.rows,accepted:calendar.candidates.length};
     // HTML records are editorial review only, even if a structured record also exists.
     result.candidates.push(...calendar.candidates);result.issues.push(...calendar.issues);
     if(calendar.candidates.length&&!result.structured)result.outcome="html_calendar_events_found";
   }
   if(source.place_id==="vega_scene"&&source.url===vegaUrl){
     const calendar=vegaCalendar(html,source,existing,new Date().toISOString());
     result.candidates=calendar.candidates;result.issues.push(...calendar.issues);
     result.calendar_diagnostics={rows:calendar.rows,accepted:calendar.candidates.length,matched:calendar.matched,seasons:calendar.seasons};
     result.outcome=calendar.candidates.length?"html_calendar_events_found":"no_html_calendar_events";
   }
   if(source.place_id==="nasjonalmuseet"&&source.programme_title){
     const calendar=museumProgramme(html,source,existing,new Date().toISOString());
     result.candidates=calendar.candidates;result.issues.push(...calendar.issues);
     result.calendar_diagnostics={rows:calendar.rows,accepted:calendar.candidates.length,matched:calendar.matched,missing_ids:calendar.missing_ids};
     result.outcome=calendar.candidates.length?"html_calendar_events_found":"no_html_calendar_events";
   }
   if(culturalDetails[source.place_id]?.index===source.url)result.cultural_links=culturalDetailLinks(html,source);
   if(source.url===dntUrl&&source.place_id==="det_norske_teatret")result.dnt_links=dntLinks(html,source);
   results.push(result);
  }catch(error){results.push({source_url:source.url,place_id:source.place_id,outcome:"fetch_failed",error:String(error.message),candidates:[]});}
 }
 const registered=new Set(config.sources.map(s=>s.url));
 const discovered=[...new Set(results.flatMap(r=>r.detail_links||[]))].filter(u=>!registered.has(u)).slice(0,12);
 for(const url of discovered){
  const source={url,place_id:"munch_museet",aliases:["munch","munchmuseet","munch museum"],discovery_only:true};
  try{
    const target=validatedUrl(source,places);
    if(!munchDetail(target.href))throw Error("Unexpected detail URL");
    if(!cache.has(target.href))cache.set(target.href,fetchHtml(target));
    results.push(extractCandidates(await cache.get(target.href),source,existing));
  }catch(error){results.push({source_url:url,place_id:source.place_id,outcome:"fetch_failed",error:String(error.message),candidates:[]});}
 }
 // Probe only new, calendar-linked Astrup Fearnley rows (maximum 16).
 const astrupDetailReview=[];
 const astrupCards=results.filter(r=>r.place_id==="astrup_fearnley"&&r.source_url===culturalSources.astrup_fearnley.index).flatMap(r=>r.candidates||[]).filter(c=>c.action==="html_calendar_review"&&c.evidence_kind==="museum_calendar_card").slice(0,16);
 for(const c of astrupCards){
  try{
   const source={place_id:c.place_id,url:c.detail_url,aliases:["astrup fearnley museet"],discovery_only:true};
   const url=validatedUrl(source,places);
   if(cultureLink(url.href,{place_id:c.place_id,url:culturalSources.astrup_fearnley.index})!==url.href)throw Error("Unexpected museum detail URL");
   if(!cache.has(url.href))cache.set(url.href,fetchHtml(url));
   const proof=astrupDetailProof(await cache.get(url.href),c,new Date().toISOString());
   astrupDetailReview.push({title:c.title,calendar_start:c.start,calendar_end:c.end,detail_url:c.detail_url,...proof});
  }catch(error){astrupDetailReview.push({title:c.title,calendar_start:c.start,calendar_end:c.end,detail_url:c.detail_url,status:"held",reason:"detail_fetch_failed",error:String(error.message)});}
 }
 const cultureDiscovered=results.flatMap(r=>r.cultural_links||[]);
 for(const detail of cultureDiscovered){
   const cfg=culturalDetails[detail.place_id],source={...detail,index_url:cfg.index,aliases:[detail.place_id==="kunstnernes_hus"?"kunstnernes hus":"litteraturhuset"],discovery_only:true};
   try{
     const url=validatedUrl(source,places);
     if(culturalDetailUrl(url.href,source.place_id)!==url.href)throw Error("Unexpected cultural detail URL");
     if(!cache.has(url.href))cache.set(url.href,fetchHtml(url));
     const cal=culturalDetailCalendar(await cache.get(url.href),source,existing,new Date().toISOString());
     results.push({source_url:source.url,place_id:source.place_id,candidates:cal.candidates,issues:cal.issues,outcome:cal.candidates.length?"html_calendar_events_found":"no_html_calendar_events",calendar_diagnostics:{rows:cal.rows,accepted:cal.candidates.length}});
   }catch(error){results.push({source_url:source.url,place_id:source.place_id,outcome:"fetch_failed",error:String(error.message),candidates:[]});}
 }
 const dntDiscovered=results.flatMap(r=>r.dnt_links||[]).slice(0,24);
 // Use only the exact detail links found under mapped stages in the official index.
 for(const detail of dntDiscovered){
   const source={...detail,index_url:dntUrl,place_id:"det_norske_teatret",aliases:["det norske teatret"],discovery_only:true};
   try{
     const url=validatedUrl(source,places);
     if(dntDetailUrl(url.href)!==url.href)throw Error("Unexpected detail URL");
     if(!cache.has(url.href))cache.set(url.href,fetchHtml(url));
     const html=await cache.get(url.href),calendar=dntCalendar(html,source,existing,new Date().toISOString());
     results.push({source_url:source.url,place_id:source.place_id,candidates:calendar.candidates,issues:calendar.issues,outcome:calendar.candidates.length?"html_calendar_events_found":"no_html_calendar_events",calendar_diagnostics:{rows:calendar.rows,accepted:calendar.candidates.length},stage:source.stage});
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
 let concert={links:0,details:0,accepted:0,failed:0,mode:"not_requested"};
 if(process.argv.includes("--browser-concerts")){
   try{
     const probe=await discoverConcerts(existing,new Date().toISOString());
     concert=probe.diagnostics;results.push(...probe.results);
   }catch(error){concert={...concert,error:String(error.message).slice(0,500)};}
 }
 let dntRendered={details:0,rows:0,accepted:0,failed:0,mode:"not_requested"};
 if(process.argv.includes("--browser-dnt")){
   try{
     const probe=await discoverDntRendered(results.flatMap(r=>r.dnt_links||[]),existing,new Date().toISOString());
     dntRendered=probe.diagnostics;results.push(...probe.results);
   }catch(error){dntRendered={...dntRendered,error:String(error.message).slice(0,500)};}
 }
 let venueProgrammes={mode:"not_requested"};
 if(process.argv.includes("--browser-venues")){
   try{
    const checkedSources=config.sources.filter(source=>source.rendered_only===true).filter(source=>{try{validatedUrl(source,places);return true;}catch{return false;}});
    const probe=await discoverVenueProgrammes(checkedSources,existing,new Date().toISOString());
    venueProgrammes=probe.diagnostics;results.push(...probe.results);
   }catch(error){venueProgrammes={mode:"failed",error:String(error.message).slice(0,500)};}
 }
 const queue=consolidate(results);
 const report={generated_at:new Date().toISOString(),mode:"review_only",fixture_checks:checks,discovered_detail_urls:discovered,cultural_discovered:cultureDiscovered,astrup_detail_review:astrupDetailReview,dnt_discovered:dntDiscovered,dnt_rendered:dntRendered,concert,venue_programmes:venueProgrammes,results,queue};
 writeFileSync("events-source-review.json",JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify({sources:results.length,structured:results.filter(x=>x.outcome==="structured_events_found").length,fetch_failed:results.filter(x=>x.outcome==="fetch_failed").length,candidates:results.reduce((n,x)=>n+x.candidates.length,0),unique_review_items:queue.length,conflicts:queue.filter(x=>x.action==='conflicting_evidence_review').length,unique_urls:cache.size,discovered_detail_urls:discovered.length,opera:results.find(x=>x.place_id==="operahuset")?.calendar_diagnostics||null,nationaltheatret:results.filter(x=>x.place_id==="nationaltheatret").map(x=>({url:x.source_url,...x.calendar_diagnostics})),dnt:{details:dntDiscovered.length,rows:results.filter(x=>x.place_id==="det_norske_teatret").reduce((n,x)=>n+(x.calendar_diagnostics?.rows||0),0),accepted:results.filter(x=>x.place_id==="det_norske_teatret").reduce((n,x)=>n+x.candidates.length,0)},dnt_rendered:dntRendered,concert,venue_programmes:venueProgrammes,actions:Object.fromEntries([...new Set(queue.map(c=>c.action))].map(a=>[a,queue.filter(c=>c.action===a).length]))}));
}
