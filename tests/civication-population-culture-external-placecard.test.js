const {test}=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const src=fs.readFileSync(path.join(__dirname,"../js/ui/place-onsite-surface.js"),"utf8");
const boot=()=>{const window={addEventListener(){}};const document={readyState:"loading",addEventListener(){}};vm.runInNewContext(src,{window,document,URL,Intl,Date});return window.HGPlaceOnSiteSurface};
const sha="a".repeat(40),placeId="litteraturhuset";
const row=()=>({id:"paradisavisa:event-a",placeId,title:"<img src=x onerror=alert(1)>",venue:"Litteraturhuset",date:"2026-12-16",timeLabel:"Klokkeslett hos arrangør",priceLabel:"Fra 295 kr",statusLabel:"Billettstatus ikke kontrollert",sourceUrl:"https://example.org/event?a=1&b=2",sourceChecked:"2026-12-15",priceNote:"Avgift ukjent",timeNote:"Start ikke bekreftet",previewOnly:true,appointmentAllowed:false});
const install=(api,rows=[row()],opts={})=>api.setExternalCalendarPreview({enabled:true,sourceCommit:sha,placeId,rows,...opts});
test("existing Events popup remains unchanged without explicit preview opt-in",()=>{
 const api=boot();const canonical=[{title:"Kanonisk arrangement",start:"2026-12-16"}];
 const before=api.renderEventContent(canonical,placeId);assert.ok(before.includes("Kanonisk arrangement"));
 assert.ok(!before.includes("Kulturkalender"));assert.equal(install(api,[row()],{enabled:false}),false);assert.equal(api.renderEventContent(canonical,placeId),before);
});
test("external preview is a separate escaped read-only section of canonical popup",()=>{
 const api=boot(),r=row();assert.equal(install(api,[r]),true);r.title="MUTATED";
 const html=api.renderEventContent([{title:"Kanonisk arrangement"}],placeId);
 for(const label of ["Kanonisk arrangement","Kulturkalender – forhåndsvisning","Fra 295 kr","Klokkeslett hos arrangør","Avgift ukjent","2026-12-15","Program og billetter","&lt;img","&amp;b=2","noopener noreferrer"])assert.ok(html.includes(label),label);
 assert.ok(!html.includes("<img src=x"));assert.ok(!html.includes("MUTATED"));assert.ok(!api.renderEventContent([],"other").includes("Kulturkalender"));
});
test("preview refuses unsafe URLs, unapproved row shape, wrong place and duplicate IDs",()=>{
 const api=boot();for(const rows of [[{...row(),sourceUrl:"javascript:alert(1)"}],[{...row(),sourceUrl:"https://name:pw@example.org"}],[{...row(),placeId:"other"}],[{...row(),appointmentAllowed:true}],[{...row(),previewOnly:false}],[row(),row()]]){
  assert.equal(install(api),true);assert.equal(install(api,rows),false);assert.ok(!api.renderEventContent([],placeId).includes("Kulturkalender"));
 }
 assert.equal(install(api,[row()],{sourceCommit:"main"}),false);
});
test("explicit preview reset removes external rows, not canonical events",()=>{
 const api=boot();assert.equal(install(api),true);assert.equal(api.setExternalCalendarPreview(),false);
 const html=api.renderEventContent([{title:"Kanonisk arrangement"}],placeId);assert.ok(html.includes("Kanonisk arrangement"));assert.ok(!html.includes("Kulturkalender"));
});
