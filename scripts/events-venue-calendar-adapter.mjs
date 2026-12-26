// Read-only rendered programme adapters for two distinct Oslo venues.
import assert from "node:assert/strict";

export const venueProgrammeSources = [
 {place_id:"blaa",url:"https://www.blaaoslo.no/",aliases:["blå"],discovery_only:true,rendered_only:true},
 ...[1,2,3].map(page=>({place_id:"kulturkirken_jakob_litteratur",url:"https://www.jakob.no/program?page="+page,aliases:["kulturkirken jakob"],discovery_only:true,rendered_only:true}))
];
const jakob="kulturkirken_jakob_litteratur";
const dayFmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Oslo",year:"numeric",month:"2-digit",day:"2-digit"});
const clockFmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Oslo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const months=["januar","februar","mars","april","mai","juni","juli","august","september","oktober","november","desember"];
const weekdays=["søndag","mandag","tirsdag","onsdag","torsdag","fredag","lørdag"];
const clean=s=>typeof s==="string"?s.normalize("NFKC").replace(/\s+/g," ").trim():"";
const norm=s=>clean(s).replace(/[–—]/g,"-").toLowerCase();
const stripStatus=s=>clean(s).replace(/\s*\((?:utsolgt|få billetter igjen|avlyst|kansellert)\)\s*$/i,"").trim();
const sourceAllowed=s=>venueProgrammeSources.some(x=>x.url===s?.url&&x.place_id===s?.place_id)&&s.discovery_only===true&&s.rendered_only===true;
function detailUrl(value,place){
 try{
  const root=place==="blaa"?"https://www.blaaoslo.no/":place===jakob?"https://www.jakob.no/":null;
  if(!root)return null;
  const u=new URL(value,root);
  const pattern=place==="blaa"?/^\/events\/[a-z0-9-]+\/[a-zA-Z0-9_-]{5,40}$/:/^\/program\/[a-z0-9-]+$/;
  return u.origin===new URL(root).origin&&!u.username&&!u.password&&!u.search&&!u.hash&&pattern.test(u.pathname)?u.href:null;
 }catch{return null;}
}
function checkedDay(y,m,d,weekday,now){
 if(!Number.isFinite(Date.parse(now)))return null;
 const dt=new Date(Date.UTC(y,m-1,d,12));
 if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d||weekday&&weekdays[dt.getUTCDay()]!==weekday)return null;
 const day=dt.toISOString().slice(0,10);
 const delta=(Date.parse(day)-Date.parse(dayFmt.format(new Date(now))))/86400000;
 return delta>=0&&delta<=550?day:null;
}
function timedStart(day,clock){
 if(!day||! /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock))return null;
 const hits=["+01:00","+02:00"].map(offset=>day+"T"+clock+":00"+offset).filter(v=>dayFmt.format(new Date(v))===day&&clockFmt.format(new Date(v))===clock);
 return hits.length===1?hits[0]:null;
}
function candidate({place,title,start,url,index,status,type,evidence},existing){
 const dateOnly=/^\d{4}-\d{2}-\d{2}$/.test(start);
 const exact=existing.filter(e=>e.place_id===place&&norm(stripStatus(e.title))===norm(title)&&
   (dateOnly?e.start?.slice(0,10)===start:Date.parse(e.start)===Date.parse(start)));
 const linked=existing.filter(e=>e.place_id===place&&[e.source_url,...(e.additional_source_urls||[])].includes(url));
 const ids=new Set([...exact,...linked].map(e=>e.id));
 let matched=ids.size===1?[...exact,...linked][0]:null;
 let action=ids.size>1?"ambiguous_match":status==="EventCancelled"?"cancellation_review":
   matched&&!exact.length?(matched.start===start||(!dateOnly&&Date.parse(matched.start)===Date.parse(start))?"title_review":"schedule_review"):matched?"matched":"html_calendar_review";
 return {action,existing_id:matched?.id||null,place_id:place,title,start,end:"",source_url:url,index_url:index,
   event_type:type,structured_status:status,evidence_kind:evidence,year_inferred:false};
}
function classifyStatus(title,body){
 return /\b(?:avlyst|kansellert)\b/i.test(title)||body.some(x=>/^(?:avlyst|kansellert)$/i.test(x))?"EventCancelled":"";
}
export function parseVenueProgramme(source,rows,existing,now,{venueConfirmed=false}={}){
 const result={place_id:source?.place_id,source_url:source?.url,candidates:[],issues:[],outcome:"no_html_calendar_events",calendar_diagnostics:{rows:0,accepted:0,himmel:0,excluded:0,unmatched:0}};
 const diag=result.calendar_diagnostics;
 const issue=(reason,row)=>result.issues.push({reason,title:clean(row?.title).slice(0,180),detail_url:detailUrl(row?.url,source?.place_id)});
 if(!sourceAllowed(source)||!venueConfirmed||!Array.isArray(rows)){issue("venue_or_source_unconfirmed");return result;}
 const seen=new Set();
 for(const row of rows.slice(0,100)){
  diag.rows++;
  const url=detailUrl(row.url,source.place_id);
  if(!url){issue("invalid_detail_url",row);continue;}
  let title=stripStatus(row.title),start,status="",type="Event",evidence;
  if(source.place_id==="blaa"){
   const lines=Array.isArray(row.lines)?row.lines.map(clean).filter(Boolean):[];
   const dateRows=lines.map((line,i)=>({m:line.toLowerCase().match(/^(søndag|mandag|tirsdag|onsdag|torsdag|fredag|lørdag)\s+(\d{2})\.(\d{2})\.(\d{2})$/u),i})).filter(x=>x.m);
   if(dateRows.length!==1){issue("missing_or_conflicting_date",row);continue;}
   const {m,i}=dateRows[0];
   const venue=norm(lines[i+1]);
   if(venue==="himmel"){diag.himmel++;continue;}
   if(venue!=="blå"){issue("unmapped_venue",row);continue;}
   start=checkedDay(2000+Number(m[4]),Number(m[3]),Number(m[2]),m[1],now);
   // The first title link may include a separate ticket message. Keep its title only.
   title=stripStatus((row.title||"").split(/\n+/).map(clean).filter(x=>x&&!/^(?:billetter til salgs i døren\.?|utsolgt|få billetter igjen)$/i.test(x)).join(" "));
   const kind=norm(lines[i+2]);
   type=kind==="konsert"?"MusicEvent":"Event";
   status=classifyStatus(row.title||"",lines.slice(0,i));
   evidence="blaa_rendered_programme_card";
  }else{
   // The calendar includes festival passes and a festival held at more than one venue.
   if(/festivalpass|oslo brassfestival/i.test(title)){diag.excluded++;issue("pass_or_multi_venue_review",row);continue;}
   const match=norm(row.date).match(/^(\d{1,2})\.\s+([a-zæøå]+)\s+(\d{4})$/u);
   const month=match?months.indexOf(match[2])+1:0;
   const day=match&&month?checkedDay(Number(match[3]),month,Number(match[1]),null,now):null;
   start=timedStart(day,clean(row.clock));
   if(clean(row.clock)==="00:00"){diag.excluded++;issue("midnight_placeholder_review",row);continue;}
   status=classifyStatus(row.title||"",[]);
   evidence="jakob_rendered_programme_card";
  }
  if(!title||title.length>300||!start){issue("invalid_title_or_date",row);continue;}
  const key=JSON.stringify([url,title,start,status]);
  if(seen.has(key))continue;
  seen.add(key);
  result.candidates.push(candidate({place:source.place_id,title,start,url,index:source.url,status,type,evidence},existing));
 }
 diag.accepted=result.candidates.length;
 diag.unmatched=result.candidates.filter(c=>c.action!=="matched").length;
 if(!rows.length)issue("programme_not_observed");
 result.outcome=result.candidates.length?"html_calendar_events_found":"no_html_calendar_events";
 return result;
}

export function verifyVenueProgrammeAdapter(){
 const [b,j]=venueProgrammeSources,now="2026-12-26T09:00:00Z";
 const bRow={title:"Artist",url:"/events/artist/abc12345",lines:["Artist","SØNDAG 27.12.26","BLÅ","KONSERT"]};
 const jRow={title:"Concert",url:"/program/concert",date:"10. mars 2027",clock:"20:00"};
 const old={id:"a",place_id:"blaa",title:"Artist",start:"2026-12-27",additional_source_urls:["https://www.blaaoslo.no/events/artist/abc12345"]};
 const run=(s,rows,existing=[old],venueConfirmed=true)=>parseVenueProgramme(s,rows,existing,now,{venueConfirmed});
 const br=run(b,[bRow]).candidates[0];
 assert.equal(br.action,"matched");assert.equal(br.existing_id,"a");assert.equal(br.start,"2026-12-27");assert.equal(br.end,"");
 assert.equal(run(b,[{...bRow,lines:["Artist","SØNDAG 27.12.26","Himmel","Konsert"]}]).calendar_diagnostics.himmel,1);
 assert.equal(run(b,[{...bRow,lines:["Artist","MANDAG 27.12.26","Blå","Konsert"]}]).candidates.length,0);
 assert.equal(run(b,[{...bRow,url:"https://example.com/events/artist/abc12345"}]).candidates.length,0);
 assert.equal(run(b,[{...bRow,lines:["Artist","SØNDAG 27.12.26","Other","Konsert"]}]).candidates.length,0);
 assert.equal(run(b,[{...bRow,title:"Artist (utsolgt)"}]).candidates[0].action,"matched");
 assert.equal(run(b,[{...bRow,title:"Artist (avlyst)"}]).candidates[0].action,"cancellation_review");
 assert.equal(run(b,[bRow,bRow]).candidates.length,1);
 assert.equal(run(b,[bRow],[],false).candidates.length,0);
 assert.equal(run(b,[{...bRow,lines:["Artist","SØNDAG 03.01.27","BLÅ","KONSERT"]}]).candidates[0].action,"schedule_review");
 assert.equal(run(b,[{...bRow,title:"New Artist",url:"/events/new/NEW12345"}],[]).candidates[0].action,"html_calendar_review");
 assert.equal(run(j,[jRow]).candidates[0].start,"2027-03-10T20:00:00+01:00");
 assert.equal(run(j,[{...jRow,date:"4. april 2027"}]).candidates[0].start,"2027-04-04T20:00:00+02:00");
 assert.equal(run(j,[{...jRow,date:"30. februar 2027"}]).candidates.length,0);
 assert.equal(run(j,[{...jRow,date:"28. mars 2027",clock:"02:30"}]).candidates.length,0);
 assert.equal(run(j,[{...jRow,date:"27. desember 2026",clock:"00:00"}]).candidates.length,0);
 assert.equal(run(j,[{...jRow,title:"Interpuls Festivalpass"}]).candidates.length,0);
 assert.equal(run(j,[{...jRow,title:"Oslo Brassfestival – fredag"}]).candidates.length,0);
 assert.equal(run(j,[{...jRow,url:"/program?page=2"}]).candidates.length,0);
 assert.equal(run(j,[jRow],[{id:"j",place_id:jakob,title:"Concert",start:"2027-03-10T20:00:00+01:00"}]).candidates[0].action,"matched");
 assert.equal(run(j,[jRow],[],false).candidates.length,0);
 return 24;
}

export async function discoverVenueProgrammes(sources,existing,now){
 const {chromium}=await import("playwright");
 const browser=await chromium.launch({headless:true});
 const results=[];
 try{
  for(const source of sources.filter(sourceAllowed).slice(0,4)){
   const context=await browser.newContext({acceptDownloads:false,locale:"nb-NO",timezoneId:"Europe/Oslo",viewport:{width:1280,height:900}});
   const page=await context.newPage();
   try{
    await context.route("**/*",async route=>{
     const req=route.request();
     if(req.isNavigationRequest()&&req.frame()===page.mainFrame()&&req.url()!==source.url)return route.abort();
     if(["image","media","font"].includes(req.resourceType()))return route.abort();
     return route.continue();
    });
    await page.goto(source.url,{waitUntil:"domcontentloaded",timeout:25000});
    const isBlaa=source.place_id==="blaa";
    const selector=isBlaa?'div.group.relative:has(a[href^="/events/"])':'.card-body:has(h2.card-title):has(.card-meta)';
    await page.waitForSelector(selector,{timeout:20000,state:"attached"});
    if(page.url()!==source.url)throw Error("Unexpected programme redirect");
    const data=await page.evaluate(({selector,isBlaa})=>{
     const text=e=>e?.innerText||"";
     const rows=[...document.querySelectorAll(selector)].slice(0,100).map(el=>{
      if(isBlaa){
       const anchors=[...el.querySelectorAll('a[href^="/events/"]')].filter(a=>a.querySelector(".font-headings"));
       const a=anchors.length===1?anchors[0]:null;
       return {title:text(a),url:a?.getAttribute("href")||"",lines:text(el).split(/\n+/)};
      }
      const meta=el.querySelector(".card-meta");
      const fields=[...meta.querySelectorAll("p")].map(text);
      const links=[...el.querySelectorAll("a[href]")].filter(a=>text(a).trim().toLowerCase()==="les mer");
      return {title:text(el.querySelector("h2.card-title")),url:links.length===1?links[0].getAttribute("href"):"",date:fields.length===2?fields[0]:"",clock:fields.length===2?fields[1]:""};
     });
     const body=document.body.innerText;
     return {rows,venueConfirmed:isBlaa?/Brenneriveien\s*9c/i.test(body):/Hausmanns(?:gt\.?|\s*gate)\s*14/i.test(body)};
    },{selector,isBlaa});
    results.push(parseVenueProgramme(source,data.rows,existing,now,{venueConfirmed:data.venueConfirmed}));
   }catch(error){results.push({source_url:source.url,place_id:source.place_id,outcome:"fetch_failed",error:String(error.message).slice(0,300),candidates:[]});}
   finally{await context.close();}
  }
 }finally{await browser.close();}
 return {results,diagnostics:{sources:results.length,matched:results.flatMap(r=>r.candidates).filter(c=>c.action==="matched").length,review:results.flatMap(r=>r.candidates).filter(c=>c.action!=="matched").length,failed:results.filter(r=>r.outcome==="fetch_failed").length,coverage:"bounded_programme_observation_not_complete"}};
}
