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
const MAX_CONCERT_LINKS=240;
const MAX_INDEX_ROUNDS=20;
const MAX_DETAIL_MILLISECONDS=8*60*1000;
export function concertLinks(links){
 const ids=new Set(),out=[];
 for(const link of links){
  const url=concertDetailUrl(link);
  if(!url)continue;
  const id=url.split("/").pop();
  if(ids.has(id))continue;
  ids.add(id);out.push(url);
 }
 return out.slice(0,MAX_CONCERT_LINKS);
}
function addConcertLinks(previous,next){
 return concertLinks([...previous,...next]);
}
function detailOrder(links,existing){
 // Prefer unseen organizer IDs; still revisit existing detail pages in the same bounded run.
 const known=new Set(existing.flatMap(e=>[e.source_url,...(Array.isArray(e.additional_source_urls)?e.additional_source_urls:[])])
   .map(concertDetailUrl).filter(Boolean).map(u=>u.split("/").pop()));
 return [...links.filter(u=>!known.has(u.split("/").pop())),...links.filter(u=>known.has(u.split("/").pop()))];
}
function indexStop(round,stable,links){
 return links.length>=MAX_CONCERT_LINKS?"link_cap":stable>=3?"stable_index":round>=MAX_INDEX_ROUNDS?"round_cap":null;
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
// Require corroboration between a page-specific title and visible content near the date panel.
// Never reconstruct a title from a URL slug; support artists and tour subtitles are separate.
const titleNorm=s=>norm(s).replace(/[–—]/g,"-").replace(/\s*-\s*/g," - ");
const genericTitle=s=>/^(?:rockefeller(?: - john dee - sentrum scene)?|john dee|sentrum scene|program|arrangementer|konserter|billetter|auditorium as|nyhetsbrev|innstillinger for informasjonskapsler|dato|scene|pris|dører|aldersgrense|utsolgt|avlyst|kansellert|samarbeidspartnere)$/i.test(clean(s));
function metadataTitle(value){
 return clean(value).replace(/^(?:Rockefeller|Auditorium AS)\s*[:|]\s*/i,"").replace(/\s*(?:\||–|—| - )\s*(?:Rockefeller(?:\s*-\s*John Dee\s*-\s*Sentrum Scene)?|John Dee|Sentrum Scene|Auditorium AS)\s*$/i,"").trim();
}
function chooseTitle({headings,lines,pageTitles=[],mainHeadings=[]}){
 const dateIndex=lines.indexOf("Dato");
 const before=dateIndex<0?[]:lines.slice(0,dateIndex);
 const valid=s=>s&&s.length<=200&&!/[<>]/.test(s)&&!genericTitle(s);
 const distinct=values=>[...new Map(values.filter(valid).map(s=>[titleNorm(s),s])).values()];
 const primary=distinct(pageTitles.map(metadataTitle));
 const scoped=distinct(mainHeadings.map(clean));
 const all=distinct(headings.map(clean));
 const visible=distinct(before);
 // Site metadata may be generic or absent; conflicting page-specific titles never silently win.
 const corroborated=primary.filter(s=>visible.some(v=>titleNorm(v)===titleNorm(s))&&(scoped.length===0||scoped.some(v=>titleNorm(v)===titleNorm(s))||all.some(v=>titleNorm(v)===titleNorm(s))||pageTitles.map(metadataTitle).filter(v=>titleNorm(v)===titleNorm(s)).length>=2));
 if(primary.length>1)return {title:null,reason:"conflicting_page_titles"};
 if(primary.length===1&&corroborated.length===1)return {title:visible.find(v=>titleNorm(v)===titleNorm(corroborated[0])),method:"page_metadata_and_visible"};
 if(primary.length===1)return {title:null,reason:"unconfirmed_page_title"};
 const candidates=scoped.length?scoped:all;
 const nearby=candidates.filter(s=>visible.some(v=>titleNorm(v)===titleNorm(s)));
 if(candidates.length===1&&nearby.length===1)return {title:nearby[0],method:"visible_heading"};
 // Some pages use a plain heading without metadata. Keep the old single-heading behavior
 // only for a unique title actually present among the rendered lines.
 if(candidates.length===1&&lines.some(v=>titleNorm(v)===titleNorm(candidates[0])))return {title:candidates[0],method:"single_visible_heading"};
 return {title:null,reason:"ambiguous_detail_title"};
}
export function parseConcertDetail({url,headings,lines,pageTitles=[],mainHeadings=[]},existing,now){
 const issues=[],candidates=[];
 const result={source_url:url,place_id:null,issues,candidates,outcome:"no_html_calendar_events"};
 const fail=reason=>{issues.push({reason});return result;};
 if(url!==concertDetailUrl(url)||!Array.isArray(headings)||!Array.isArray(lines))return fail("invalid_detail");
 const rows=lines.map(clean).filter(Boolean);
 const selection=chooseTitle({headings,lines:rows,pageTitles,mainHeadings});
 result.title_diagnostics={headings:headings.map(clean).filter(Boolean).slice(0,8).map(s=>s.slice(0,200)),main_headings:mainHeadings.map(clean).filter(Boolean).slice(0,8).map(s=>s.slice(0,200)),page_titles:pageTitles.map(clean).filter(Boolean).slice(0,4).map(s=>s.slice(0,200)),before_date:rows.slice(Math.max(0,rows.indexOf("Dato")-8),Math.max(0,rows.indexOf("Dato"))).map(s=>s.slice(0,200)),page_start:rows.slice(0,25).map(s=>s.slice(0,160)),date_panel:rows.slice(Math.max(0,rows.indexOf("Dato")),Math.max(0,rows.indexOf("Dato"))+16).map(s=>s.slice(0,100)),method:selection.method||null};
 if(!selection.title)return fail(selection.reason);
 const title=selection.title, metadata=[];
 // Require adjacent labeled date and venue. Repeated mobile/desktop panels must agree.
 for(let i=0;i<rows.length-3;i++)if(rows[i]==="Dato"&&rows[i+2]==="Scene")metadata.push({date:rows[i+1],scene:rows[i+3]});
 if(!metadata.length)return fail("missing_date_scene");
 const pairs=metadata.map(m=>({date:concertDate(m.date,now),place:Object.hasOwn(places,m.scene)?places[m.scene]:null}));
 if(pairs.some(p=>!p.date||!p.place)||new Set(pairs.map(p=>JSON.stringify(p))).size!==1)return fail("conflicting_or_invalid_date_scene");
 const {date:start,place:place_id}=pairs[0];result.place_id=place_id;
 const exact=existing.filter(e=>e.place_id===place_id&&titleNorm(e.title)===titleNorm(title)&&typeof e.start==="string"&&(/^\d{4}-\d{2}-\d{2}$/.test(e.start)?e.start:Number.isFinite(Date.parse(e.start))?dayFmt.format(new Date(e.start)):"")===start);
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
 concertLinks(Array.from({length:100},(_,i)=>"/events/event/abc"+String(i).padStart(4,"0"))).length===100,
 run({...base,lines:[old.title,"Dato","Lørdag 9. januar 2027","Scene","Rockefeller","Dører","18:00","Avlyst"]}).candidates[0]?.action==="matched",
 run(changed("Onsdag 6. januar 2027","Rockefeller"),[]).candidates[0]?.start==="2027-01-06",
 run({...base,headings:["Rockefeller",old.title,"+ support: Utlaav"],pageTitles:[old.title+" | Rockefeller"],lines:[old.title,"+ support: Utlaav",...base.lines.slice(1)]}).candidates[0]?.title===old.title,
 run({...base,headings:[],pageTitles:[old.title+" – Rockefeller"]}).candidates[0]?.title===old.title,
 run({...base,headings:["Rockefeller","Nyhetsbrev"],mainHeadings:[old.title]}).candidates[0]?.title===old.title,
 run({...base,headings:["Rockefeller",old.title,"Other"],pageTitles:[old.title,"Other"]}).issues[0]?.reason==="conflicting_page_titles",
 run({...base,pageTitles:["Not the same event"]}).candidates.length===0,
 run({...base,headings:["Rockefeller","Nyhetsbrev"],pageTitles:["Rockefeller"]}).candidates.length===0,
 run({...base,headings:[],pageTitles:[old.title,"Rockefeller"]}).candidates[0]?.title===old.title,
 run({...base,headings:["Rockefeller",old.title,"Other"],mainHeadings:[old.title]}).candidates[0]?.title===old.title,
 run({...base,headings:[old.title,"Other"],pageTitles:[old.title]}).candidates[0]?.title===old.title,
 run({...base,headings:[],pageTitles:[old.title+" | Rockefeller"],lines:["Dato","Lørdag 9. januar 2027","Scene","Rockefeller"]}).candidates.length===0,
 run({...base,headings:["Rockefeller","Other"],lines:[old.title,...base.lines.slice(1)]}).candidates.length===0,
 run({...base,headings:["Rockefeller","Staxrud Allstars"],pageTitles:[old.title+" | Rockefeller"]}).title_diagnostics.method==="page_metadata_and_visible",
 run({...base,headings:[old.title],pageTitles:[old.title+" | Rockefeller"],lines:[old.title,...base.lines.slice(1),"Dato","Lørdag 9. januar 2027","Scene","John Dee"]}).candidates.length===0,
 run({...base,headings:[old.title],pageTitles:[old.title+" | Rockefeller"],lines:[old.title,...base.lines.slice(1)]},[{...old,title:"Staxrud – Allstars"}]).candidates[0]?.action==="html_calendar_review"
 ];
 const longBody=Array.from({length:24},(_,i)=>"Programtekst "+i);
 const longPage={...base,headings:[],mainHeadings:["Innstillinger for informasjonskapsler"],pageTitles:[old.title,old.title],lines:[old.title,...longBody,"Dato","Lørdag 9. januar 2027","Scene","Rockefeller","Dører","18:00"]};
 checks.push(run(longPage).candidates[0]?.title===old.title,
 run({...longPage,lines:longPage.lines.slice(1)}).candidates.length===0,
 run({...longPage,pageTitles:[old.title,"Other"]}).candidates.length===0,
 run({...longPage,mainHeadings:["Other"]}).candidates[0]?.title===old.title,
 run({...longPage,mainHeadings:["Other"],pageTitles:[old.title]}).candidates.length===0,
 run(longPage).title_diagnostics.date_panel[0]==="Dato");
 const many=Array.from({length:300},(_,i)=>"/events/event/abc"+String(i).padStart(4,"0"));
 const oldUrl=root+"events/old/OldId123",newUrl=root+"events/new/NewId123";
 checks.push(concertLinks(many).length===240,
 addConcertLinks(concertLinks(many.slice(0,60)),many.slice(50,160)).length===160,
 addConcertLinks([oldUrl],[newUrl,oldUrl]).length===2,
 detailOrder([oldUrl,newUrl],[{source_url:oldUrl}])[0]===newUrl,
 detailOrder([oldUrl,newUrl],[{additional_source_urls:[oldUrl]}])[1]===oldUrl,
 detailOrder([oldUrl,newUrl],[{source_url:root+"events/other-slug/OldId123"}])[0]===newUrl,
 detailOrder([oldUrl,newUrl],[{source_url:"https://evil.example/events/old/OldId123"}])[0]===oldUrl,
 indexStop(1,0,[])===null,indexStop(3,3,[newUrl])==="stable_index",
 indexStop(20,0,[])==="round_cap",indexStop(1,0,concertLinks(many))==="link_cap",
 addConcertLinks([oldUrl],["https://evil.example/events/new/NewId123"]).length===1);
 if(checks.some(x=>!x))throw Error("Concert fixture failure "+checks.map((x,i)=>!x?i+1:null).filter(Boolean));
 return checks.length;
}
export async function discoverConcerts(existing,now){
 const {chromium}=await import("playwright");
 const browser=await chromium.launch({headless:true});
 const results=[],diagnostics={links:0,details:0,accepted:0,failed:0,rejections:{},title_methods:{},index_counts:[],index_rounds:0,index_stop:null,detail_stop:null,unvisited:0};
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
  let links=[],stable=0,stop=null;
  // Collect IDs across successive rendered views, including lazy/virtualized lists.
  // Do not claim that a stable DOM proves the organizer's full programme is exhausted.
  for(let round=1;round<=MAX_INDEX_ROUNDS;round++){
   const next=await page.locator('a[href*="/events/"]').evaluateAll(a=>a.map(x=>x.getAttribute("href")));
   const previous=links.length;
   links=addConcertLinks(links,next);
   stable=links.length===previous?stable+1:0;
   diagnostics.index_rounds=round;
   diagnostics.index_counts.push(links.length);
   stop=indexStop(round,stable,links);if(stop)break;
   await page.evaluate(()=>{
    const root=document.scrollingElement;
    root?.scrollTo(0,root.scrollHeight);
    for(const e of document.querySelectorAll("main,main *,[role=main]")){
     const style=getComputedStyle(e);
     if(e.clientHeight>100&&e.scrollHeight>e.clientHeight+20&&/auto|scroll/.test(style.overflowY))e.scrollTop=e.scrollHeight;
    }
   });
   await page.waitForTimeout(1000);
  }
  diagnostics.links=links.length;
  diagnostics.index_stop=stop;
  diagnostics.link_cap=MAX_CONCERT_LINKS;
  diagnostics.detail_budget_ms=MAX_DETAIL_MILLISECONDS;
  diagnostics.coverage="bounded_observation_not_complete";
  const started=Date.now();
  for(const url of detailOrder(links,existing)){
   if(Date.now()-started>=MAX_DETAIL_MILLISECONDS){diagnostics.detail_stop="time_budget";break;}
   diagnostics.details++;
   try{
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:15000});
    await page.waitForFunction(()=>document.body.innerText.includes("Dato")&&document.body.innerText.includes("Scene"),{},{timeout:10000});
    const actual=concertDetailUrl(page.url());
    if(!actual||actual.split("/").pop()!==url.split("/").pop())throw Error("Unexpected detail redirect");
    const data=await page.evaluate(()=>{
     const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=="hidden";
     const headings=selector=>[...document.querySelectorAll(selector)].filter(visible).map(e=>e.innerText);
     const pageTitles=[document.querySelector('meta[property="og:title"]')?.content,document.querySelector('meta[name="twitter:title"]')?.content,document.title].filter(Boolean);
     return {headings:headings("h1"),mainHeadings:headings("main h1, main h2, article h1, article h2"),pageTitles,lines:document.body.innerText.split(/\n+/)};
    });
    const result=parseConcertDetail({url:actual,...data},existing,now);
    results.push(result);diagnostics.accepted+=result.candidates.length;
    for(const issue of result.issues)diagnostics.rejections[issue.reason]=(diagnostics.rejections[issue.reason]||0)+1;
    if(result.title_diagnostics?.method){const method=result.title_diagnostics.method;diagnostics.title_methods[method]=(diagnostics.title_methods[method]||0)+1;}
   }catch(error){diagnostics.failed++;results.push({source_url:url,place_id:null,outcome:"fetch_failed",error:String(error.message).slice(0,500),candidates:[]});}
  }
  diagnostics.unvisited=links.length-diagnostics.details;
  if(!diagnostics.detail_stop)diagnostics.detail_stop="observed_links_processed";
 }catch(error){diagnostics.error=String(error.message).slice(0,500);}
 finally{await browser.close();}
 return {results,diagnostics};
}
