// Review-only browser adapter for Auditorium AS. No guessed event times.
const root="https://www.rockefeller.no/";
const places={"Rockefeller":"rockefeller","John Dee":"john_dee","Sentrum Scene":"sentrum_scene"};
const months=["januar","februar","mars","april","mai","juni","juli","august","september","oktober","november","desember"];
const weekdays=["søndag","mandag","tirsdag","onsdag","torsdag","fredag","lørdag"];
const dayFmt=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Oslo",year:"numeric",month:"2-digit",day:"2-digit"});
const clean=s=>typeof s==="string"?s.normalize("NFKC").replace(/\s+/g," ").trim():"";
const norm=s=>clean(s).toLowerCase();
export function concertDetailUrl(s){
 if(typeof s!=="string")return null;
 const m=s.match(/^(?:https:\/\/www\.rockefeller\.no)?\/events\/([a-z0-9-]+)\/([A-Za-z0-9]{5,64})\/?$/);
 return m?root+"events/"+m[1]+"/"+m[2]:null;
}
export function concertLinks(links){
 const ids=new Set(),out=[];
 for(const link of links){
  const url=concertDetailUrl(link);
  if(!url)continue;
  const id=url.split("/").pop();
  if(ids.has(id))continue;
  ids.add(id);out.push(url);
 }
 return out.slice(0,60);
}
function concertDate(value,now){
 const m=norm(value).match(/^(søndag|mandag|tirsdag|onsdag|torsdag|fredag|lørdag)\s+(\d{1,2})\.\s+([a-zæøå]+)\s+(\d{4})$/u);
 if(!m||!Number.isFinite(Date.parse(now)))return null;
 const month=months.indexOf(m[3]),year=Number(m[4]),day=Number(m[2]);
 if(month<0||year<2000||year>2100)return null;
 const d=new Date(Date.UTC(year,month,day,12));
 if(d.getUTCMonth()!==month||d.getUTCDate()!==day||weekdays[d.getUTCDay()]!==m[1])return null;
 const date=d.toISOString().slice(0,10),today=dayFmt.format(new Date(now));
 const delta=(Date.parse(date)-Date.parse(today))/86400000;
 return delta>=0&&delta<=550?date:null;
}
export function parseConcertDetail({url,headings,lines},existing,now){
 const issues=[],candidates=[];
 const result={source_url:url,place_id:null,issues,candidates,outcome:"no_html_calendar_events"};
 const fail=reason=>{issues.push({reason});return result;};
 if(url!==concertDetailUrl(url)||!Array.isArray(headings)||!Array.isArray(lines))return fail("invalid_detail");
 const rows=lines.map(clean).filter(Boolean), titles=[...new Set(headings.map(clean).filter(Boolean))];
 if(titles.length!==1||titles[0].length>200||/[<>]/.test(titles[0]))return fail("ambiguous_detail_title");
 const title=titles[0], metadata=[];
 // Require adjacent labeled date and venue. Repeated mobile/desktop panels must agree.
 for(let i=0;i<rows.length-3;i++)if(rows[i]==="Dato"&&rows[i+2]==="Scene")metadata.push({date:rows[i+1],scene:rows[i+3]});
 if(!metadata.length)return fail("missing_date_scene");
 const pairs=metadata.map(m=>({date:concertDate(m.date,now),place:Object.hasOwn(places,m.scene)?places[m.scene]:null}));
 if(pairs.some(p=>!p.date||!p.place)||new Set(pairs.map(p=>JSON.stringify(p))).size!==1)return fail("conflicting_or_invalid_date_scene");
 const {date:start,place:place_id}=pairs[0];result.place_id=place_id;
 const exact=existing.filter(e=>e.place_id===place_id&&norm(e.title)===norm(title)&&typeof e.start==="string"&&(/^\d{4}-\d{2}-\d{2}$/.test(e.start)?e.start:Number.isFinite(Date.parse(e.start))?dayFmt.format(new Date(e.start)):"")===start);
 // Only exact standalone status labels before the first metadata panel count.
 const prefix=rows.slice(0,rows.indexOf("Dato"));
 const cancelled=prefix.some(s=>/^(avlyst|kansellert)$/i.test(s));
 const action=exact.length>1?"ambiguous_match":cancelled?"cancellation_review":exact.length===1?"matched":"html_calendar_review";
 candidates.push({action,existing_id:exact.length===1?exact[0].id:null,place_id,title,start,end:"",source_url:url,index_url:root,event_type:"Event",structured_status:cancelled?"EventCancelled":"",evidence_kind:"auditorium_detail_html"});
 result.outcome="html_calendar_events_found";
 return result;
}
export function verifyConcertAdapter(){
 const now="2026-12-14T09:00:00Z",url=root+"events/staxrud-allstars/oMPizb9xVC";
 const old={id:"legacy",place_id:"rockefeller",title:"Staxrud Allstars",start:"2027-01-09"};
 const base={url,headings:[old.title],lines:[old.title,"Utsolgt","Dato","Lørdag 9. januar 2027","Scene","Rockefeller","Dører","18:00"]};
 const run=(d=base,e=[old])=>parseConcertDetail(d,e,now);
 const c=run().candidates[0], changed=(date,scene,status="Billetter")=>({...base,lines:[old.title,status,"Dato",date,"Scene",scene,"Dører","18:00"]});
 const checks=[
 c?.action==="matched",c?.existing_id==="legacy",c?.start===old.start,c?.end==="",c?.event_type==="Event",
 run(changed("Lørdag 9. januar 2027","John Dee")).candidates[0]?.place_id==="john_dee",
 run(changed("Lørdag 9. januar 2027","Sentrum Scene")).candidates[0]?.place_id==="sentrum_scene",
 run(changed("Lørdag 9. januar 2027","Annen scene")).candidates.length===0,
 run(changed("Søndag 9. januar 2027","Rockefeller")).candidates.length===0,
 run(changed("Søndag 13. desember 2026","Rockefeller")).candidates.length===0,
 run(changed("Lørdag 9. januar 2027","Rockefeller","Avlyst")).candidates[0]?.action==="cancellation_review",
 run(changed("Lørdag 9. januar 2027","Rockefeller","Utsolgt")).candidates[0]?.action==="matched",
 run(base,[]).candidates[0]?.action==="html_calendar_review",
 run(base,[old,{...old,id:"other"}]).candidates[0]?.action==="ambiguous_match",
 run(base,[{...old,start:"2027-01-09T23:00:00+01:00"}]).candidates[0]?.action==="matched",
 run({...base,lines:[...base.lines,...base.lines]}).candidates.length===1,
 run({...base,lines:[...base.lines,"Dato","Lørdag 9. januar 2027","Scene","John Dee"]}).candidates.length===0,
 run({...base,headings:[old.title,"Other"]}).candidates.length===0,
 run({...base,headings:[old.title,old.title]}).candidates.length===1,
 run({...base,url:"https://evil.example/events/test/Abcdef"}).candidates.length===0,
 concertLinks([url,"/events/event/oMPizb9xVC","https://evil.example/events/foo/123456","/events/event/G1mXA32bBE"]).length===2,
 concertLinks(Array.from({length:100},(_,i)=>"/events/event/abc"+String(i).padStart(4,"0"))).length===60,
 run({...base,lines:["Dato","Lørdag 9. januar 2027","Scene","Rockefeller","Dører","18:00","Avlyst"]}).candidates[0]?.action==="matched",
 run(changed("Onsdag 6. januar 2027","Rockefeller"),[]).candidates[0]?.start==="2027-01-06"
 ];
 if(checks.some(x=>!x))throw Error("Concert fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
 return checks.length;
}
export async function discoverConcerts(existing,now){
 const {chromium}=await import("playwright");
 const browser=await chromium.launch({headless:true});
 const results=[],diagnostics={links:0,details:0,accepted:0,failed:0};
 try{
  const context=await browser.newContext({acceptDownloads:false,locale:"nb-NO",timezoneId:"Europe/Oslo"});
  const page=await context.newPage();
  // Only top-level navigation to the official host; deny media/font/image fetches.
  await context.route("**/*",async route=>{
   const req=route.request();
   if(req.isNavigationRequest()&&req.frame()===page.mainFrame()&&!/^https:\/\/www\.rockefeller\.no\//.test(req.url()))return route.abort();
   if(["image","media","font"].includes(req.resourceType()))return route.abort();
   return route.continue();
  });
  await page.goto(root,{waitUntil:"domcontentloaded",timeout:25000});
  await page.waitForSelector('a[href*="/events/"]',{timeout:20000});
  const links=concertLinks(await page.locator('a[href*="/events/"]').evaluateAll(a=>a.map(x=>x.getAttribute("href"))));
  diagnostics.links=links.length;
  for(const url of links){
   diagnostics.details++;
   try{
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:15000});
    await page.waitForFunction(()=>document.body.innerText.includes("Dato")&&document.body.innerText.includes("Scene"),{},{timeout:10000});
    const actual=concertDetailUrl(page.url());
    if(!actual||actual.split("/").pop()!==url.split("/").pop())throw Error("Unexpected detail redirect");
    const data=await page.evaluate(()=>({headings:[...document.querySelectorAll("h1")].filter(e=>e.getClientRects().length).map(e=>e.innerText),lines:document.body.innerText.split(/\n+/)}));
    const result=parseConcertDetail({url:actual,...data},existing,now);
    results.push(result);diagnostics.accepted+=result.candidates.length;
   }catch(error){diagnostics.failed++;results.push({source_url:url,place_id:null,outcome:"fetch_failed",error:String(error.message).slice(0,500),candidates:[]});}
  }
 }catch(error){diagnostics.error=String(error.message).slice(0,500);}
 finally{await browser.close();}
 return {results,diagnostics};
}
