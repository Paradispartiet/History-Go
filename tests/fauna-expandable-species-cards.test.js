const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = p=>fs.readFileSync(p,"utf8");
const js=read("js/ui/nature-explorer.js");
const css=read("css/nature-explorer.css");
const html=read("finn-fauna.html");
test("species card script parses",()=>assert.doesNotThrow(()=>new vm.Script(js)));
test("fauna has accessible expansion and close controls",()=>{
 assert.match(html,/id="natureExpand"[^>]*aria-pressed="false"/);
 assert.match(html,/id="natureClose"[^>]*aria-label="Lukk art"/);
 assert.match(js,/classList\.toggle\("ne-expanded",expanded\)/);
 assert.match(js,/setAttribute\("aria-pressed",String\(expanded\)\)/);
 assert.match(js,/dialog\.addEventListener\("close"/);
});
test("viewport expansion is responsive and does not crop species",()=>{
 assert.match(css,/\.ne-expanded\{[^}]*height:100dvh/);
 assert.match(css,/\.ne-expanded \.ne-dialog-image\{[^}]*object-fit:contain/);
 assert.match(css,/\.ne-expanded \.ne-fact-grid\{[^}]*grid-template-columns/);
 assert.match(css,/env\(safe-area-inset-bottom\)/);
});
test("existing collection remains read-only and flora has no expansion control",()=>{
 assert.doesNotMatch(js,/localStorage\.setItem\(/);
 assert.doesNotMatch(read("finn-flora.html"),/id="natureExpand"/);
 assert.match(js,/if\(!expandButton\)return/);
 assert.match(js,/link\.href="index\.html#\/map"/);
});

test("interactive species dialog expands, answers and closes without writing collection",async()=>{
 let document;
 class Element {
  constructor(tag="div"){
   this.tagName=tag.toUpperCase();this.children=[];this.attrs={};this.events={};this.value="";this.hidden=false;this.isConnected=true;this.classes=new Set();
   this.classList={add:x=>this.classes.add(x),contains:x=>this.classes.has(x),toggle:(x,on)=>{const flag=on===undefined?!this.classes.has(x):on;if(flag)this.classes.add(x);else this.classes.delete(x);return flag;}};
  }
  appendChild(x){this.children.push(x);return x;}
  replaceChildren(...x){this.children=x;}
  get firstChild(){return this.children[0];}
  setAttribute(k,v){this.attrs[k]=String(v);}
  getAttribute(k){return this.attrs[k];}
  removeAttribute(k){delete this.attrs[k];}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
  emit(k){for(const fn of this.events[k]||[])fn({target:this});}
  focus(){document.activeElement=this;}
  showModal(){this.open=true;}
  close(){this.open=false;this.emit("close");}
 }
 const ids=["natureGrid","natureStats","natureCount","natureSearch","natureMessage","natureMore","natureDialog","natureDetails","natureExpand","natureClose","natureMenuToggle","natureMenu"];
 const elements=Object.fromEntries(ids.map(x=>[x,new Element()]));
 document={body:{dataset:{natureKind:"fauna"}},activeElement:null,getElementById:k=>elements[k]||null,createElement:t=>new Element(t),createDocumentFragment:()=>new Element(),querySelectorAll:()=>[],addEventListener(){}};
 const fish=[{id:"emne_fauna_horngjel",title:"Horngjel (artsprofil)",latin:"Belone belone",taxonomy:{familie:"Belonidae"}},{id:"emne_fauna_rosa_aalebrosme",title:"Rosa ålebrosme",latin:"Lycodes luetkenii",taxonomy:{familie:"Zoarcidae"}},{id:"emne_fauna_arktisk_aalebrosme",title:"Arktisk ålebrosme",latin:"Lycodes frigidus",taxonomy:{familie:"Zoarcidae"}},{id:"emne_fauna_ansjos",title:"Ansjos (artsprofil)",latin:"Engraulis encrasicolus",taxonomy:{familie:"Engraulidae"}},{id:"emne_fauna_skolest",title:"Skolest",latin:"Coryphaenoides rupestris",taxonomy:{familie:"Macrouridae"}},{id:"emne_fauna_krystallkutling",title:"Krystallkutling",latin:"Crystallogobius linearis",taxonomy:{familie:"Gobiidae"}},{id:"emne_fauna_storskate",title:"Storskate",latin:"Dipturus intermedius",taxonomy:{familie:"Rajidae"}},{id:"emne_fauna_gulringskate",title:"Gulringskate",latin:"Dipturus batis",taxonomy:{familie:"Rajidae"}},{id:"emne_fauna_kveite",title:"Kveite",latin:"Hippoglossus hippoglossus",taxonomy:{familie:"Pleuronectidae"}},{id:"emne_fauna_polartorsk",title:"Polartorsk",latin:"Boreogadus saida",taxonomy:{familie:"Gadidae"}},{id:"emne_fauna_regnbueorret",title:"Regnbueørret",latin:"Oncorhynchus mykiss",taxonomy:{familie:"Salmonidae"}},{id:"emne_fauna_pukkellaks",title:"Pukkellaks",latin:"Oncorhynchus gorbuscha",taxonomy:{familie:"Salmonidae"}},{id:"emne_fauna_kanadaroye",title:"Kanadarøye",latin:"Salvelinus namaycush",taxonomy:{familie:"Salmonidae"}},{id:"emne_fauna_suter",title:"Suter",latin:"Tinca tinca",taxonomy:{familie:"Tincidae"}},{id:"emne_fauna_havsil",title:"Havsil",latin:"Ammodytes marinus",taxonomy:{familie:"Ammodytidae"}},{id:"emne_fauna_lake",title:"Lake",latin:"Lota lota",taxonomy:{familie:"Lotidae"}},{id:"emne_fauna_al",title:"Ål",latin:"Anguilla anguilla",taxonomy:{familie:"Anguillidae"}},{id:"emne_fauna_roye",title:"Røye",latin:"Salvelinus alpinus",taxonomy:{familie:"Salmonidae"}},{id:"emne_fauna_laks",title:"Laks",latin:"Salmo salar",taxonomy:{familie:"Salmonidae"}},{id:"emne_fauna_orret",title:"Ørret",latin:"Salmo trutta",taxonomy:{familie:"Salmonidae"}},{id:"anchovy",title:"Ansjos",latin:"Engraulis encrasicolus",taxonomy:{familie:"Engraulidae"},habitat:{biotop:["saltvann"]}},{id:"garfish",title:"Horngjel",taxonomy:{familie:"Belonidae"}},{id:"cod",title:"Torsk",taxonomy:{familie:"Gadidae"}}];
 const storage={getItem:()=>JSON.stringify({collected:{fauna:["anchovy"]}}),setItem:()=>{throw Error("collection write");}};
 const ctx={document,window:{addEventListener(){}},localStorage:storage,Element,HTMLElement:Element,console,fetch:async p=>({ok:true,json:async()=>p==="data/runtime/nature-all.json"?{groups:{fauna:["data/runtime/nature-all/test.json"]}}:fish})};
 vm.runInNewContext(js,ctx);
 await new Promise(resolve=>setImmediate(resolve));
 const find=(n,p)=>p(n)?n:n.children.map(c=>find(c,p)).find(Boolean);
 const card=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Ansjos, samlet");
 assert.ok(card);card.focus();card.emit("click");
 assert.equal(elements.natureDialog.open,true);
 elements.natureExpand.emit("click");
 assert.equal(elements.natureExpand.getAttribute("aria-pressed"),"true");
 assert.ok(elements.natureDialog.classList.contains("ne-expanded"));
 const quiz=find(elements.natureDetails,x=>x.className==="ne-detail-section ne-practice");
 assert.ok(quiz);
 const correct=find(quiz,x=>x.tagName==="BUTTON"&&x.textContent==="Engraulidae");
 const wrong=find(quiz,x=>x.tagName==="BUTTON"&&x.textContent!=="Engraulidae");
 const feedback=find(quiz,x=>x.className==="ne-practice-feedback");
 assert.ok(correct&&wrong&&feedback);
 wrong.emit("click");assert.match(feedback.textContent,/Ikke riktig/);
 correct.emit("click");assert.match(feedback.textContent,/Riktig!/);
 assert.equal(correct.getAttribute("aria-pressed"),"true");
 assert.equal(wrong.getAttribute("aria-pressed"),"false");
 elements.natureExpand.emit("click");assert.equal(elements.natureExpand.getAttribute("aria-pressed"),"false");
 elements.natureExpand.emit("click");elements.natureClose.emit("click");
 assert.equal(elements.natureDialog.open,false);
 assert.equal(elements.natureExpand.getAttribute("aria-pressed"),"false");
 assert.equal(document.activeElement,card);
 card.emit("click");assert.equal(elements.natureExpand.getAttribute("aria-pressed"),"false");
 assert.equal(find(elements.natureDetails,x=>x.className==="ne-detail-section ne-redlist"),undefined);
 elements.natureClose.emit("click");
 const salmon=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Laks, ikke samlet");
 assert.ok(salmon);salmon.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="NT"));
 assert.ok(find(elements.natureDetails,x=>x.textContent==="2–8 år"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/rodlisteforarter/2021/8149"));
 elements.natureClose.emit("click");
 const trout=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Ørret, ikke samlet");
 assert.ok(trout);trout.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="LC"));
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Vanligvis rundt 5 år; kan bli over 30 år"));
 elements.natureClose.emit("click");
 const eel=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Ål, ikke samlet");
 assert.ok(eel);eel.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="EN"));
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Norge · Norsk rødliste 2021"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/rodlisteforarter/2021/1381"));
 elements.natureClose.emit("click");
 const charr=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Røye, ikke samlet");
 assert.ok(charr);charr.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="LC"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/rodlisteforarter/2021/10064"));
 assert.ok(find(elements.natureDetails,x=>x.className==="ne-detail-section ne-species-summary"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://snl.no/r%C3%B8ye"));
 elements.natureClose.emit("click");
 const tench=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Suter, ikke samlet");
 assert.ok(tench);tench.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Opptil 70 cm / 7,5 kg"));
 assert.ok(find(elements.natureDetails,x=>x.textContent?.includes("innført i Norge")));
 assert.ok(find(elements.natureDetails,x=>x.textContent==="NA"));
 assert.ok(find(elements.natureDetails,x=>x.textContent==="HI – Høy risiko"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/rodlisteforarter/2021/3952"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/fremmedartslista/2023/2197"));
 elements.natureClose.emit("click");
 const sandeel=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Havsil, ikke samlet");
 assert.ok(sandeel);sandeel.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Opptil 10 år; sjelden over 2 år"));
 elements.natureClose.emit("click");
 const burbot=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Lake, ikke samlet");
 assert.ok(burbot);burbot.emit("click");
 const burbotMetrics=find(elements.natureDetails,x=>x.className==="ne-detail-section ne-species-summary");
 assert.ok(burbotMetrics,"Lake now has a documented size field");
 assert.ok(find(burbotMetrics,x=>x.textContent==="I Norge 6 kg eller mer"));
 assert.ok(find(burbotMetrics,x=>x.textContent==="Maksimalt rapportert alder: 20 år (internasjonale data)."));
 assert.ok(find(burbotMetrics,x=>x.href==="https://www.fishbase.se/summary/Lota_lota.html"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://snl.no/lake_-_fiskeart"));
 elements.natureClose.emit("click");
 const pink=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Pukkellaks, ikke samlet");
 assert.ok(pink);pink.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="SE – Svært høy risiko"));
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Fastlands-Norge med havområder · Fremmedartslista 2023"));
 assert.equal(find(elements.natureDetails,x=>x.className==="ne-detail-section ne-redlist"),undefined);
 elements.natureClose.emit("click");
 const lakeTrout=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Kanadarøye, ikke samlet");
 assert.ok(lakeTrout);lakeTrout.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="HI – Høy risiko"));
 elements.natureClose.emit("click");
 const halibut=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Kveite, ikke samlet");
 assert.ok(halibut);halibut.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Dokumentert opptil ca. 38 år; anslått maksimum ca. 50 år. Hunner lever lenger enn hanner."));
 elements.natureClose.emit("click");
 const polarCod=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Polartorsk, ikke samlet");
 assert.ok(polarCod);polarCod.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="EN"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/rodlisteforarter/2021/6475"));
 elements.natureClose.emit("click");
 const rainbow=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Regnbueørret, ikke samlet");
 assert.ok(rainbow);rainbow.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="HI – Høy risiko"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/fremmedartslista/2023/1762"));
 elements.natureClose.emit("click");
 const flapper=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Storskate, ikke samlet");
 assert.ok(flapper);flapper.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="CR"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/rodlisteforarter/2021/28490"));
 elements.natureClose.emit("click");
 const blue=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Gulringskate, ikke samlet");
 assert.ok(blue);blue.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="NA"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/rodlisteforarter/2021/34844"));
 assert.ok(find(elements.natureDetails,x=>x.className==="ne-detail-section ne-species-summary"));

 elements.natureClose.emit("click");
 const anchovyProfile=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Ansjos (artsprofil), ikke samlet");
 assert.ok(anchovyProfile);anchovyProfile.emit("click");
 const regional=find(elements.natureDetails,x=>x.className==="ne-detail-section ne-local-evidence");
 assert.ok(regional);
 assert.ok(find(regional,x=>x.textContent?.includes("desember 2024")));
 assert.ok(find(regional,x=>x.textContent?.includes("8–276 tonn")));
 assert.ok(find(regional,x=>x.href==="https://www.hi.no/hi/nettrapporter/toktrapport-2025-5"));
 elements.natureClose.emit("click");
 const grenadier=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Skolest, ikke samlet");
 assert.ok(grenadier);grenadier.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Opptil 70 år i Skagerrak"));
 elements.natureClose.emit("click");
 const crystal=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Krystallkutling, ikke samlet");
 assert.ok(crystal);crystal.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Litt over ett år; dør etter én reproduksjonsrunde"));
 elements.natureClose.emit("click");
 const garfishProfile=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Horngjel (artsprofil), ikke samlet");
 assert.ok(garfishProfile);garfishProfile.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Opptil 90 cm / 1,2 kg"));
 assert.ok(find(elements.natureDetails,x=>x.href==="https://lister.artsdatabanken.no/rodlisteforarter/2021/20823"));
 elements.natureClose.emit("click");
 const rose=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Rosa ålebrosme, ikke samlet");
 assert.ok(rose);rose.emit("click");
 assert.ok(find(elements.natureDetails,x=>x.textContent==="Maksimalt rapportert i studien: 52,7 cm standardlengde (uten halefinne)"));
 const roseMetrics=find(elements.natureDetails,x=>x.className==="ne-detail-section ne-species-summary");
 assert.equal(find(roseMetrics,x=>x.textContent==="Levealder"),undefined,"Unresolved lifespan must remain omitted");
 assert.ok(find(elements.natureDetails,x=>x.className==="ne-detail-section ne-reproduction"));
 elements.natureClose.emit("click");
 const arctic=find(elements.natureGrid,x=>x.getAttribute("aria-label")==="Arktisk ålebrosme, ikke samlet");
 assert.ok(arctic);arctic.emit("click");
 const arcticMetrics=find(elements.natureDetails,x=>x.className==="ne-detail-section ne-species-summary");
 assert.ok(arcticMetrics);
 assert.ok(find(arcticMetrics,x=>x.textContent==="Opptil 70 cm"));
 assert.ok(find(arcticMetrics,x=>x.textContent?.includes("33 år")));
 assert.ok(find(elements.natureDetails,x=>x.className==="ne-detail-section ne-reproduction"));







});

test("freshwater review displays documented metrics without inventing missing values",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 const expected=[["mort","size","Sjelden over 25–30 cm; enkelte over 50 cm og 1 kg"],["mort","diet","Insektlarver, dyreplankton og alger; også snegler og muslinger."],["lake","size","I Norge 6 kg eller mer"],["gullbust","size","Rapportert opptil 40 cm"],["gullbust","diet","Hovedsakelig vanninsekter og krepsdyr."],["vederbuk","size","Vanligvis 30–40 cm i Norge; opptil 1 m / 8 kg"],["karpe","lifespan","Kan bli over 50 år"]];
 for(const [id,field,value] of expected){const row=p["emne_fauna_"+id];assert.equal(row[field],value,id+" "+field);assert.match(row.biologySource,/^https:\/\/snl\.no\//);}
 assert.match(p.emne_fauna_lake.lifespan,/20 år/);
 assert.match(p.emne_fauna_lake.lifespanSource,/^https:\/\/www\.fishbase\.se\//);
 assert.match(p.emne_fauna_roye.size,/Stor variasjon/);
 assert.equal(p.emne_fauna_roye.sizeSource,"https://snl.no/r%C3%B8ye");
});

test("marine fact review preserves life-stage and geographic qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.match(p.emne_fauna_torsk.diet,/Ungfisk.*større torsk/);
 assert.equal(p.emne_fauna_oyepal.lifespan,"Sjelden eldre enn 5 år");
 assert.match(p.emne_fauna_rodspette.distribution,/Portugal til Barentshavet/);
 assert.match(p.emne_fauna_rodspette.distribution,/middel[h]avsangivelser er trolig feilbestemmelser/);
 assert.equal(p.emne_fauna_rodspette.distributionSource,"https://snl.no/r%C3%B8dspette");
});

 test("marine pulse five preserves sourced size, diet and range",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.match(p.emne_fauna_sei.diet,/dyreplankton.*større individer.*fisk/);
 assert.equal(p.emne_fauna_slettvar.size,"Sjelden over 60 cm / 5 kg; opptil 75 cm / 8 kg");
 assert.match(p.emne_fauna_bergnebb.distribution,/Svartehavet.*sjelden lenger nord/);
 assert.equal(p.emne_fauna_sei.biologySource,"https://snl.no/sei");
 assert.equal(p.emne_fauna_slettvar.biologySource,"https://snl.no/slettvar");
 assert.equal(p.emne_fauna_bergnebb.distributionSource,"https://snl.no/bergnebb");
 });

 test("source review pulse six preserves geographic and feeding qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.match(p.emne_fauna_kolmule.distribution,/Atlanterhav og Middelhavet/);
 assert.match(p.emne_fauna_kolmule.diet,/større individer.*mindre kolmuler/);
 assert.match(p.emne_fauna_krokle.distribution,/Vegårvassdraget.*ferskvann og sjø/);
 assert.equal(p.emne_fauna_kolmule.distributionSource,"https://snl.no/kolmule");
 assert.equal(p.emne_fauna_krokle.distributionSource,"https://snl.no/kr%C3%B8kle");
 });

 test("marine pulse seven preserves geographic and depth qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.match(p.emne_fauna_breiflabb.distribution,/Island og Finnmark til Middelhavet.*2000 m/);
 assert.match(p.emne_fauna_hornkvabbe.distribution,/tareområder på 10–400 m/);
 assert.equal(p.emne_fauna_breiflabb.distributionSource,"https://snl.no/breiflabb");
 assert.equal(p.emne_fauna_hornkvabbe.distributionSource,"https://snl.no/hornkvabbe");
 assert.equal(p.emne_fauna_glattsil.diet,"Plankton.");
 assert.match(p.emne_fauna_glattsil.dietSource,/Gymnammodytes-semisquamatus/);
 });

 test("marine pulse eight preserves documented range and biological fields",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_sandkutling.distribution,"Kysten nord til Troms, Atlanterhavet til Færøyene, Østersjøen, Middelhavet og Svartehavet; grunt vann og brakkvann, også ned til 200 m.");
 assert.equal(p.emne_fauna_smorflyndre.size,"Vanligvis høyst 50 cm; opptil 62 cm / 2,5 kg");
 assert.equal(p.emne_fauna_smorflyndre.distribution,"Begge sider av Nord-Atlanteren, i Europa fra Portugal til Murmansk; bløtbunn på 50–1400 m, i Norge særlig 100–300 m.");
 assert.equal(p.emne_fauna_storsil.distribution,"Nordlige Atlanterhav; vanligvis i kystsonen ned til 30 m.");
 assert.equal(p.emne_fauna_tangsnelle.size,"Opptil 35 cm; hunnene blir størst");
 assert.equal(p.emne_fauna_tangsnelle.distribution,"Østlige Atlanterhav fra Nord-Afrika til Nord-Norge, også Østersjøen, Middelhavet og Svartehavet; i strandsonen med ålegress og tang.");
 assert.equal(p.emne_fauna_tangsprell.distribution,"Begge sider av nordlige Atlanterhav; hele norskekysten, ofte blant tang og tare. Trekker gjerne dypere om vinteren.");
 assert.equal(p.emne_fauna_storsil.lifespan,"Opptil 5 år");
 assert.equal(p.emne_fauna_storsil.diet,"Dyreplankton og fiskelarver.");
 });

 test("pulse nine preserves documented distribution and depth",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_ulkekutling.distribution,"Fra Den engelske kanal til Island og Vest-Norge; trolig vanlig nord til Lofoten. Lever på 30–375 m dyp; utbredelsen er ufullstendig kjent.");
 assert.equal(p.emne_fauna_vanlig_floyfisk.distribution,"Fra Lofoten til Marokko og Azorene, også Middelhavet og Svartehavet; fra strandsonen til 400 m dyp, særlig 20–100 m.");
 assert.equal(p.emne_fauna_flekket_floyfisk.distribution,"Fra Middelhavet til Trøndelag og Island; sand- og mudderbunn på 70–300 m.");
 assert.equal(p.emne_fauna_gressgylte.distribution,"Europeisk kyst fra Portugal til Norge, sparsomt nord til rundt 64° N; også påvist ved Grønland.");
 assert.equal(p.emne_fauna_orekyt.distribution,"Europa og Nord-Asia; naturlig blant annet på Østlandet og i deler av Trøndelag og Nord-Norge. Menneskeskapt spredning har ført arten til alle norske fylker.");
 });

 test("pulse ten preserves sourced habitat and diet qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_kanadaroye.distribution,"Naturlig i Nord-Amerika; innført i enkelte norske vassdrag. Foretrekker store, kalde innsjøer og oppholder seg ofte dypt.");
 assert.equal(p.emne_fauna_pukkellaks.diet,"I havet blant annet tanglopper, krill og småfisk. Slutter å spise under gytevandringen i elva.");
 assert.equal(p.emne_fauna_blaakveite.diet,"Fisk, blekksprut og reker; større individer spiser mer torsk og hyse, samt fiskeavfall.");
 assert.equal(p.emne_fauna_blaalange.distribution,"Fra Marokko til Island, Nordsjøen, Skagerrak og sørvestlige Barentshavet; også Middelhavet og vestlige Nord-Atlanteren. Vanligst på 350–500 m dyp.");
 assert.equal(p.emne_fauna_habrann.distribution,"Nord-Atlanteren og Middelhavet; langs norskekysten til sørøstlige Barentshavet. Jakter ofte nær overflaten, men kan trekke dypere om vinteren.");
 assert.equal(p.emne_fauna_haagjel.distribution,"Sør- og Vestlandet, sjeldnere nordover; også sørvestlige europeiske farvann og Middelhavet. Finnes særlig ved kontinentalskråningen på 180–700 m dyp.");
 assert.equal(p.emne_fauna_hakjerring.distribution,"Nord-Atlanteren og Arktis; langs store deler av norskekysten. Forekommer fra overflaten til 1200 m dyp.");
 assert.equal(p.emne_fauna_knurr.distribution,"Middelhavet til Finnmark og Island; særlig vanlig i Nordsjøen. Finnes på 10–150 m dyp, ofte på mudder- og skjellbunn.");
 assert.equal(p.emne_fauna_blaalange.latin,"Molva dypterygia");
 assert.equal(p.emne_fauna_pukkellaks.alien.code,"SE");
 assert.equal(p.emne_fauna_kanadaroye.alien.code,"HI");
 });

 test("pulse eleven preserves documented biological qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_kveite.lifespan,"Dokumentert opptil ca. 38 år; anslått maksimum ca. 50 år. Hunner lever lenger enn hanner.");
 assert.equal(p.emne_fauna_lodde.distribution,"Bestander ved Newfoundland, Grønland, Island, Beringhavet og Barentshavet; i Norge også enkelte fjorder sør til Trøndelag.");
 assert.equal(p.emne_fauna_lomre.distribution,"Fra Kvitsjøen og Island til Biscaya, men ikke Østersjøen; særlig hardbunn i taresonen.");
 assert.equal(p.emne_fauna_lysing.diet,"Fisk som sei, sild og kolmule, samt reker og krill. Spiser også artsfrender, i varierende grad.");
 assert.equal(p.emne_fauna_makrellstorje.size,"Omkring 4,5 m; rapportert vekt opptil 680 kg");
 assert.equal(p.emne_fauna_makrellstorje.distribution,"Atlanterhavet; gyteområder blant annet i Middelhavet og Mexicogolfen. Langs norskekysten særlig juli–september, enkelte år til Finnmark.");
 assert.equal(p.emne_fauna_piggha.diet,"Unge individer spiser mye dyreplankton, også geléplankton; voksne tar blant annet sild, torskefisk, blekksprut og krepsdyr.");
 assert.equal(p.emne_fauna_polartorsk.distribution,"Rundt Polhavet, blant annet Barentshavet og Porsangerfjorden. Mest på 0–400 m i kaldt vann, ofte nær iskanten.");
 assert.equal(p.emne_fauna_grasteinbit.distribution,"Barentshavet, norskekysten og Nordsjøen; mer kystnær og stasjonær enn de andre steinbitartene.");
 assert.equal(p.emne_fauna_flekksteinbit.distribution,"Barentshavet og spredte forekomster sørover til Nordsjøen; lever dypere og vandrer mellom gyte-, beite- og overvintringsområder.");
 assert.equal(p.emne_fauna_blaasteinbit.distribution,"Barentshavet og spredt i Norskehavet; mer pelagisk enn de andre steinbitartene, med lange vandringer mellom sesongområder.");
 assert.equal(p.emne_fauna_polartorsk.redlist.code,"EN");
 assert.match(p.emne_fauna_polartorsk.diet,/dyreplankton.*hoppekreps/);
 assert.equal(p.emne_fauna_polartorsk.dietSource,"https://www.hi.no/hi/temasider/arter/polartorsk");
 assert.equal(p.emne_fauna_piggha.redlist.code,"VU");
 });

 test("pulse twelve preserves sourced ecological qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_svartha.distribution,"Øst-Atlanteren fra Senegal til Island og Nord-Norge, også deler av Middelhavet; norske fjorder og bløtbunn på 150–2500 m. Trekker gjerne dypere om sommeren.");
 assert.equal(p.emne_fauna_snabeluer.distribution,"Barentshavet, Svalbard og kontinentalskråningen mot Norskehavet på 400–600 m; pelagiske næringsvandringer i Norskehavet på 300–450 m.");
 assert.equal(p.emne_fauna_harr.distribution,"Europa øst til Ural; naturlig i blant annet Trysil- og Glommavassdraget, samt vassdrag i Trøndelag, Nordland og Finnmark.");
 assert.equal(p.emne_fauna_lagesild.distribution,"Nord- og Mellom-Europa samt Asia; i Norge særlig sørøstlige vassdrag. Spredt til Pasvik fra utsatt bestand i Finland. Beiter gjerne nær overflaten om natten og trekker dypere om dagen om sommeren.");
 assert.equal(p.emne_fauna_gjors.diet,"Dyreplankton som yngel; senere særlig små, slanke fisk som krøkle, lagesild og laue.");
 assert.equal(p.emne_fauna_hork.distribution,"Europa og Sibir; i Norge særlig vassdrag på Østlandet, også brakkvann. Lever hovedsakelig på bløtbunn.");
 assert.equal(p.emne_fauna_steinsmett.distribution,"Eurasia; i Norge blant annet Glomma med sidevassdrag samt Signaldals- og Reisavassdraget. Søker skjul under steiner i rennende vann og langs bredden.");
 assert.equal(p.emne_fauna_nipigget_stingsild.distribution,"Trolig vanlig i store deler av Norge; ferskvann, brakkvann og sjø, særlig vegetasjonsrike småvann med få andre fiskearter. Mer knyttet til ferskvann enn trepigget stingsild.");
 assert.equal(p.emne_fauna_regnbueorret.diet,"Generalist med bredt fødevalg; kan konkurrere om næring med stedegne laksefisk.");
 assert.equal(p.emne_fauna_sik.latin,"Coregonus lavaretus");
 assert.match(p.emne_fauna_sik.size,/73 cm.*variasjon/);
 assert.match(p.emne_fauna_sik.sizeSource,/Coregonus.*lavaretus/);
 assert.equal(p.emne_fauna_regnbueorret.alien.code,"HI");
 });

 test("pulse thirteen preserves sourced skate and sculpin facts",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_piggskate.size,"Hanner opptil 90 cm; hunner opptil 120 cm");
 assert.equal(p.emne_fauna_kloskate.size,"Opptil 100 cm / 17 kg; hunnene blir størst");
 assert.equal(p.emne_fauna_kloskate.distribution,"Nordlige Atlanterhav; vanlig langs norskekysten på sand- og mudderbunn på 20–400 m. Kan også finnes i brakkvann.");
 assert.equal(p.emne_fauna_rundskate.size,"Opptil 60 cm");
 assert.equal(p.emne_fauna_spisskate.size,"Opptil 1,5 m; hunnene blir størst");
 assert.equal(p.emne_fauna_spisskate.distribution,"Fra Middelhavet og Nord-Afrika til Færøyene og Finnmark; på bløtbunn, vanligvis dypere enn 200 m.");
 assert.equal(p.emne_fauna_svartskate.size,"Opptil 2 m; hunnene blir størst");
 assert.equal(p.emne_fauna_svartskate.distribution,"Dypt vann i nordlige Atlanterhav; kjent fra blant annet Trondheimsfjorden. Utbredelsen er dårlig kartlagt; rapporter fra Middelhavet er usikre.");
 assert.equal(p.emne_fauna_storskate.distribution,"Nordøstlige Atlanterhav; svært sjelden i norske farvann. Forekommer på bløtbunn omkring 100–200 m dyp.");
 assert.equal(p.emne_fauna_vanlig_ulke.distribution,"Nordlige Atlanterhav fra Biscaya til Svalbard og Karahavet; langs norskekysten ofte 0–25 m, i nord ned til 250 m. Forekommer på ulike bunntyper.");
 assert.equal(p.emne_fauna_dvergulke.distribution,"Fra Biscaya til Murmansk og lokalt i Middelhavet; langs hele norskekysten fra fjæra til 30 m dyp.");
 assert.equal(p.emne_fauna_hornulke.diet,"Hovedsakelig krepsdyr og fisk.");
 assert.equal(p.emne_fauna_gulringskate.latin,"Dipturus batis");
 assert.equal(p.emne_fauna_storskate.latin,"Dipturus intermedius");
 assert.equal(p.emne_fauna_gulringskate.redlist.code,"NA");
 assert.match(p.emne_fauna_gulringskate.size,/143 cm.*oppdelingen/);
 assert.match(p.emne_fauna_gulringskate.sizeSource,/fisheriesireland\.ie/);
 assert.equal(p.emne_fauna_storskate.redlist.code,"CR");
 });

 test("pulse fourteen preserves sourced fish and lamprey qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_rognkjeks.lifespan,"Vanligvis 7–8 år");
 assert.equal(p.emne_fauna_rognkjeks.diet,"Plankton, inkludert maneter; ungfisk oppholder seg i tarebeltet det første året.");
 assert.equal(p.emne_fauna_slimaal.size,"Vanligvis ca. 35 cm; opptil 80 cm");
 assert.equal(p.emne_fauna_havnioye.size,"Opptil 1 m / ca. 2,5 kg");
 assert.equal(p.emne_fauna_havnioye.diet,"Larver filtrerer alger, bakterier og organisk materiale; voksne lever av blod og vev fra andre fisk.");
 assert.equal(p.emne_fauna_elvenioye.diet,"Larver filtrerer bakterier og organiske partikler; voksne suger blod og kroppsvæske fra fisk.");
 assert.equal(p.emne_fauna_bekkenioye.distribution,"Store deler av Europa; i Norge på Østlandet, Sørlandet og Sørvestlandet. Hele livssyklusen i bekker og øvre elvepartier.");
 assert.equal(p.emne_fauna_arktisk_nioye.distribution,"Nordlige områder; i Norge dokumentert fra Pasvikelva. Nyere, upubliserte larveobservasjoner fra andre elver i Finnmark er omtalt i SNL; også registrert i Barentshavet.");
 assert.equal(p.emne_fauna_nebbskate.size,"Opptil 1,2 m");
 for(const term of ["Madeira","Marokko","Murmanskkysten","30–550 m","2021","svært sjelden","Trondheimsfjorden","200 m"]) assert.ok(p.emne_fauna_nebbskate.distribution.includes(term),term);
 assert.equal(p.emne_fauna_nebbskate.distributionSource,p.emne_fauna_nebbskate.redlist.source);
 assert.equal(p.emne_fauna_nebbskate.distributionSource2,"https://snl.no/nebbskate");
 assert.equal(p.emne_fauna_flekkskate.size,"Opptil 100 cm");
 assert.equal(p.emne_fauna_flekkskate.distribution,"Nordøst-Atlanteren, vanlig utbredelse nord til Shetland; sjelden i norske farvann. Kystnært, ned til ca. 500 m. Ikke egnet for norsk rødlistevurdering i 2021.");
 assert.match(p.emne_fauna_glattulke.diet,/tanglopper og børstemark/);
 assert.match(p.emne_fauna_glattulke.dietSource,/Gymnocanthus_tricuspis/);
 assert.equal(p.emne_fauna_isskate.size,"Under 1 m");
 assert.equal(p.emne_fauna_arktisk_nioye.redlist.code,"VU");
 assert.equal(p.emne_fauna_flekkskate.redlist.code,"NA");
 });

 test("pulse fifteen preserves goby and deep-water ecology",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_svartkutling.distribution,"Kysten av det østlige Atlanterhavet fra Nord-Afrika til minst Trondheimsfjorden, også Middelhavet, Svartehavet og Østersjøen. På grunt vann over sand, mudder eller stein med alger.");
 assert.equal(p.emne_fauna_mudderkutling.distribution,"Øst-Atlanteren fra De britiske øyer til Troms, med enkelte funn i nordlige Middelhavet. Lever typisk på 30–300 m dyp, på mudder, grov sand eller skjellsand.");
 assert.equal(p.emne_fauna_tangkutling.distribution,"Kystfarvann fra Portugal til Troms, unntatt Nordsjøen, samt Østersjøen til Åland. Stimer i vannsøylen ved tare og ålegress ned til 20 m; trekker dypere om vinteren.");
 assert.equal(p.emne_fauna_leirkutling.size,"Opptil 9 cm");
 assert.equal(p.emne_fauna_glasskutling.lifespan,"Omtrent ett år; dør etter gyteperioden");
 assert.equal(p.emne_fauna_spisshalet_kutling.distribution,"Skagerrak, Kattegat, vest for De britiske øyer til Spania og Middelhavet; graver ganger i mudder på 10 til over 100 m dyp.");
 assert.equal(p.emne_fauna_krystallkutling.lifespan,"Litt over ett år; dør etter én reproduksjonsrunde");
 assert.equal(p.emne_fauna_skolest.distribution,"Begge sider av Nord-Atlanteren; i Norge særlig Norskerenna, dype fjorder og sokkelområder sør for Vestfjorden. Hovedsakelig nær bunnen, men kan finnes opptil 300 m over den.");
 assert.equal(p.emne_fauna_vassild.distribution,"Pelagisk på dypt vann langs hele norskekysten og inne i fjordene.");
 assert.equal(p.emne_fauna_tangkutling.latin,"Pomatoschistus flavescens");
 assert.equal(p.emne_fauna_isgalt.size,"Opptil 110 cm");
 });

 test("pulse sixteen preserves sourced biological qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_al.distribution,"Fra nordvestlige Afrika og Kanariøyene til Murmansk, i ferskvann og sjø; gyter i Sargassohavet.");
 assert.equal(p.emne_fauna_al.lifespan,"5–30 år, avhengig av kjønn og levevilkår");
 assert.equal(p.emne_fauna_roye.diet,"Varierer mellom bestander og former: dyreplankton, bunndyr eller fisk; enkelte former er kannibaler.");
 assert.equal(p.emne_fauna_brisling.distribution,"Fra Svartehavet og Middelhavet til norske kystfarvann og Østersjøen; sjelden nord for Helgeland. Pelagisk stimfisk, sjelden dypere enn 150 m.");
 assert.equal(p.emne_fauna_brosme.distribution,"Nord-Atlanteren, fra Irland til Island, Skagerrak, Kattegat og vestlige Barentshavet, også Nordvest-Atlanteren; på sokkel, skråninger og i fjorder.");
 assert.equal(p.emne_fauna_brosme.diet,"Fisk og krepsdyr, blant annet sjøkreps, trollhummer og reker.");
 assert.equal(p.emne_fauna_havmus.distribution,"Nordøstlige og østlige Atlanterhav samt vestlige Middelhavet; vanligvis 200–500 m, ned til 1000 m dyp.");
 assert.equal(p.emne_fauna_trepigget_stingsild.redlist.code,"LC");
 assert.equal(p.emne_fauna_havmus.lifespan,"Maksimumsalderen er minst 30 år.");
 assert.equal(p.emne_fauna_havmus.lifespanSource,"https://snl.no/havmus");
 });

 test("pulse seventeen preserves sourced habitat and distribution qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_sypike.distribution,"Østlige Atlanterhav fra Den iberiske halvøy til Nord-Norge; oftest på middels dypt vann ned til 150 m. Middelhavets tilsvarende art er Trisopterus capelanus.");
 assert.equal(p.emne_fauna_berggylt.distribution,"Nord-Afrika og Middelhavet til Trøndelag; særlig vanlig sør og vest i Norge ved utsatte bergskrenter og skjær, ned til 50 m.");
 assert.equal(p.emne_fauna_bergkutling.distribution,"Fra Kanariøyene til Nordland, også Middelhavet og Kattegat. Oftest nær bunnen, men svømmer også i de frie vannmassene.");
 assert.equal(p.emne_fauna_bekkeroye.distribution,"Naturlig øst i Nord-Amerika; innført i Norge fra 1883. Trives i kalde, klare bekker. En kartlegging i 2018 rapporterte over 200 levedyktige norske bestander.");
 assert.equal(p.emne_fauna_sandkryper.distribution,"Naturlig i europeiske vassdrag nord til Sør-Sverige; ikke naturlig hjemmehørende i Norge. Registrert i Numedalslågen på 1980-tallet og Nesheimsvatnet på Lista tidlig på 2000-tallet.");
 assert.equal(p.emne_fauna_hvitfinnet_steinulke.distribution,"Opprinnelig kjent i Norge fra Store Le og nedre Haldenvassdraget. Senere funnet i Lierne og Tunnsjøen; innført i Tanavassdraget. Lever ved steinbunn i elver, bekker og innsjøer.");
 assert.equal(p.emne_fauna_laksesild.distribution,"Fra ekvator og Middelhavet til Norskehavet; også lokale gytebestander i dype norske fjorder. Oppholder seg dypt om dagen, ned til 1500 m, og trekker oppover om natten.");
 assert.equal(p.emne_fauna_sypike.latin,"Trisopterus minutus");
 });

 test("pulse eighteen preserves sourced deep-sea and coastal facts",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_nordlig_lysprikkfisk.distribution,"Mesopelagisk i Nord-Atlanteren, inkludert norske fjorder og åpent hav, samt Middelhavet. Genetiske forskjeller mellom fjordbestandene kan henge sammen med fjordtersklenes dybde.");
 assert.equal(p.emne_fauna_nordlig_lysprikkfisk.size,"Opptil 10,3 cm standardlengde (FishBase)");
 assert.equal(p.emne_fauna_nordlig_lysprikkfisk.sizeSource,"https://www.fishbase.se/summary/Benthosema-glaciale.html");
 assert.equal(p.emne_fauna_solvkveite.size,"Opptil 3 m");
 assert.equal(p.emne_fauna_svart_ringbuk.distribution,"Norskehavet dypere enn 600 m og kalde arktiske farvann; både ved bunnen og i dype frie vannmasser.");
 assert.equal(p.emne_fauna_svart_ringbuk.distributionSource,"https://snl.no/svart_ringbuk");
 assert.equal(p.emne_fauna_vanlig_ringbuk.distribution,"Langs hele norskekysten og Europas kyster; blant tang og tare og ned til 300 m.");
 assert.equal(p.emne_fauna_vanlig_ringbuk.distributionSource,"https://snl.no/vanlig_ringbuk");
 assert.equal(p.emne_fauna_vanlig_aalebrosme.size,"Vanligvis 25–30 cm; opptil 52 cm");
 assert.equal(p.emne_fauna_ansjos.distribution,"Fra De britiske øyer til Sør-Afrika, også Middelhavet og Svartehavet. Registrert i Suezkanalen og mot Rødehavet.");
 assert.equal(p.emne_fauna_lusuer.size,"Opptil omkring 35 cm");
 assert.equal(p.emne_fauna_lusuer.distribution,"Nordøst-Atlanteren fra Kattegat til Finnmark, rundt Færøyene og Island; vanlig langs norskekysten ned til 450 m.");
 assert.equal(p.emne_fauna_lusuer.distributionSource,"https://www.fishbase.se/summary/Sebastes_viviparus.html");
 assert.equal(p.emne_fauna_ansjos.localEvidence.source,"https://www.hi.no/hi/nettrapporter/toktrapport-2025-5");
 assert.equal(p.emne_fauna_lusuer.redlist.code,"LC");
 });

 test("pulse nineteen preserves sourced biological qualifications",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_mulle.distribution,"Middelhavet og farvann fra Kanariøyene til Nordsjøen; jevnlig registrert fra svenskegrensen til Vestland. Bunnlevende stimfisk på sand- og leirbunn.");
 assert.equal(p.emne_fauna_skjellbrosme.distribution,"Middelhavet og langs atlanterhavskysten til Færøyene, Island og Norge; bunnlevende på 100–1000 m. Relativt fåtallig i norske farvann.");
 assert.equal(p.emne_fauna_krokulke.distribution,"På begge sider av nordlige Atlanterhav, langs hele norskekysten på bløtbunn på 35–900 m dyp.");
 assert.equal(p.emne_fauna_krokulke.distributionSource,"https://snl.no/krokulke");
 assert.equal(p.emne_fauna_langhalet_langebarn.distribution,"Store deler av Nord-Atlanteren, også hele norskekysten; vanligvis 50–200 m dyp. Oppholder seg ofte nedgravd i sedimentet.");
 assert.equal(p.emne_fauna_arktisk_aalebrosme.size,"Opptil 70 cm");
 assert.equal(p.emne_fauna_ulvefisk.distribution,"Varangerfjorden og sørover mot Troms på 100–400 m dyp; også Norskehavet, Island, Sør-Grønland og Newfoundland.");
 assert.equal(p.emne_fauna_halvnaken_aalebrosme.distribution,"Arktiske farvann fra Alaska og Canada via Grønland og Island til Norskehavet, Barentshavet og Karahavet; hovedsakelig mudderbunn på 350–1400 m.");
 for(const term of ["Arktis","Nordøst-Atlanteren","Nunavut","Grønland","Spitsbergen","mudderbunn","112–1463 m","2021","bekrefter reproduksjon","dårlig kjent"]) assert.ok(p.emne_fauna_rosa_aalebrosme.distribution.includes(term),term);
 assert.equal(p.emne_fauna_rosa_aalebrosme.distributionSource,"https://www.fishbase.se/summary/Lycodes-luetkenii.html");
 assert.equal(p.emne_fauna_vortekjeks.distribution,"Barentshavet, Norskehavet og havområdene mellom Grønland og Canada; nær bunnen på 60–400 m dyp.");
 assert.equal(p.emne_fauna_vortekjeks.distributionSource,"https://snl.no/vortekjeks");
 assert.equal(Object.keys(p).length,159);
 assert.equal(p.emne_fauna_liten_laksetobis.redlist.code,"LC");
 assert.equal(p.emne_fauna_rosa_aalebrosme.redlist.code,"LC");
 assert.equal(p.emne_fauna_fireflekket_var.latin,"Lepidorhombus boscii");
 });

 test("redlist extension one preserves official Norwegian assessments",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_roye.latin,"Salvelinus alpinus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_roye.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/10064"});
 assert.equal(p.emne_fauna_glassvar.latin,"Lepidorhombus whiffiagonis");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_glassvar.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/22077"});
 assert.equal(p.emne_fauna_sandflyndre.latin,"Limanda limanda");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_sandflyndre.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/1602"});
 assert.equal(p.emne_fauna_skrubbe.latin,"Platichthys flesus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_skrubbe.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/16040"});
 assert.equal(p.emne_fauna_lange.latin,"Molva molva");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_lange.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/284"});
 assert.equal(p.emne_fauna_brisling.latin,"Sprattus sprattus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_brisling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/878"});
 assert.equal(p.emne_fauna_brosme.latin,"Brosme brosme");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_brosme.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/15247"});
 assert.equal(p.emne_fauna_sild.latin,"Clupea harengus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_sild.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/21289"});
 assert.equal(p.emne_fauna_havmus.latin,"Chimaera monstrosa");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_havmus.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/20772"});
 assert.equal(p.emne_fauna_hvitting.latin,"Merlangius merlangus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_hvitting.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/1346"});
 assert.equal(p.emne_fauna_makrell.latin,"Scomber scombrus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_makrell.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/1978"});
 assert.equal(p.emne_fauna_hestmakrell.latin,"Trachurus trachurus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_hestmakrell.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/19548"});
 });

 test("redlist extension two preserves official Norwegian assessments",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_brungylte.latin,"Acantholabrus palloni");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_brungylte.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/12305"});
 assert.equal(p.emne_fauna_blaastaal.latin,"Labrus mixtus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_blaastaal.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/9054"});
 assert.equal(p.emne_fauna_abbor.latin,"Perca fluviatilis");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_abbor.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/20542"});
 assert.equal(p.emne_fauna_gjedde.latin,"Esox lucius");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_gjedde.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/27354"});
 assert.equal(p.emne_fauna_mort.latin,"Rutilus rutilus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_mort.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/31989"});
 assert.equal(p.emne_fauna_suter.latin,"Tinca tinca");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_suter.redlist)),{"code":"NA","label":"Ikke egnet","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/3952"});
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_suter.alien)),{"code":"HI","label":"Høy risiko","year":2023,"area":"Fastlands-Norge med havområder","source":"https://lister.artsdatabanken.no/fremmedartslista/2023/2197"});
 assert.equal(p.emne_fauna_sorv.latin,"Scardinius erythrophthalmus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_sorv.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/7852"});
 assert.equal(p.emne_fauna_torsk.latin,"Gadus morhua");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_torsk.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/29760"});
 assert.equal(p.emne_fauna_hyse.latin,"Melanogrammus aeglefinus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_hyse.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/11867"});
 assert.equal(p.emne_fauna_sypike.latin,"Trisopterus minutus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_sypike.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/26842"});
 assert.equal(p.emne_fauna_oyepal.latin,"Trisopterus esmarkii");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_oyepal.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/10423"});
 assert.equal(p.emne_fauna_gapeflyndre.latin,"Hippoglossoides platessoides");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_gapeflyndre.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/22381"});
 });

 test("redlist extension three preserves official Norwegian assessments",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_rodspette.latin,"Pleuronectes platessa");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_rodspette.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/10436"});
 assert.equal(p.emne_fauna_sei.latin,"Pollachius virens");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_sei.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/29106"});
 assert.equal(p.emne_fauna_bergnebb.latin,"Ctenolabrus rupestris");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_bergnebb.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/14070"});
 assert.equal(p.emne_fauna_gronngylt.latin,"Symphodus melops");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_gronngylt.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/6180"});
 assert.equal(p.emne_fauna_slettvar.latin,"Scophthalmus rhombus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_slettvar.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/20657"});
 assert.equal(p.emne_fauna_berggylt.latin,"Labrus bergylta");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_berggylt.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/29377"});
 assert.equal(p.emne_fauna_karuss.latin,"Carassius carassius");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_karuss.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/9374"});
 assert.equal(p.emne_fauna_krokle.latin,"Osmerus eperlanus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_krokle.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/9165"});
 assert.equal(p.emne_fauna_lake.latin,"Lota lota");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_lake.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/27864"});
 assert.equal(p.emne_fauna_bergkutling.latin,"Pomatoschistus pictus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_bergkutling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/19646"});
 assert.equal(p.emne_fauna_breiflabb.latin,"Lophius piscatorius");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_breiflabb.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/13842"});
 assert.equal(p.emne_fauna_glattsil.latin,"Gymnammodytes semisquamatus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_glattsil.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/5697"});
 });

 test("redlist extension four preserves official Norwegian assessments",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_havsil.latin,"Ammodytes marinus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_havsil.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/18191"});
 assert.equal(p.emne_fauna_hornkvabbe.latin,"Chirolophis ascanii");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_hornkvabbe.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/17624"});
 assert.equal(p.emne_fauna_panserulke.latin,"Agonus cataphractus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_panserulke.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/10645"});
 assert.equal(p.emne_fauna_piggvar.latin,"Scophthalmus maximus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_piggvar.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/21425"});
 assert.equal(p.emne_fauna_smaavar.latin,"Phrynorhombus norvegicus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_smaavar.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/11200"});
 assert.equal(p.emne_fauna_smorflyndre.latin,"Glyptocephalus cynoglossus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_smorflyndre.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/1304"});
 assert.equal(p.emne_fauna_stor_havnaal.latin,"Entelurus aequoreus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_stor_havnaal.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/1952"});
 assert.equal(p.emne_fauna_storsil.latin,"Hyperoplus lanceolatus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_storsil.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/6975"});
 assert.equal(p.emne_fauna_stromsild.latin,"Argentina sphyraena");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_stromsild.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/10344"});
 assert.equal(p.emne_fauna_tangsnelle.latin,"Syngnathus typhle");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_tangsnelle.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/29063"});
 assert.equal(p.emne_fauna_tangsprell.latin,"Pholis gunnellus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_tangsprell.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/9141"});
 assert.equal(p.emne_fauna_tretradet_tangbrosme.latin,"Gaidropsarus vulgaris");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_tretradet_tangbrosme.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/14344"});
 assert.equal(p.emne_fauna_uflekket_storsil.latin,"Hyperoplus immaculatus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_uflekket_storsil.redlist)),{"code":"NA","label":"Ikke egnet","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/24023"});
 });

 test("redlist extension five preserves official Norwegian assessments",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_ulkekutling.latin,"Lebetus scorpioides");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_ulkekutling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/10419"});
 assert.equal(p.emne_fauna_vanlig_floyfisk.latin,"Callionymus lyra");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_vanlig_floyfisk.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/24181"});
 assert.equal(p.emne_fauna_firetradet_tangbrosme.latin,"Enchelyopus cimbrius");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_firetradet_tangbrosme.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/17473"});
 assert.equal(p.emne_fauna_flekket_floyfisk.latin,"Callionymus maculatus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_flekket_floyfisk.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/29969"});
 assert.equal(p.emne_fauna_glasstunge.latin,"Buglossidium luteum");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_glasstunge.redlist)),{"code":"NA","label":"Ikke egnet","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/11836"});
 assert.equal(p.emne_fauna_gressgylte.latin,"Centrolabrus exoletus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_gressgylte.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/5888"});
 assert.equal(p.emne_fauna_orekyt.latin,"Phoxinus phoxinus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_orekyt.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/18721"});
 assert.equal(p.emne_fauna_blaakveite.latin,"Reinhardtius hippoglossoides");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_blaakveite.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/21334"});
 assert.equal(p.emne_fauna_blaalange.latin,"Molva dypterygia");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_blaalange.redlist)),{"code":"EN","label":"Sterkt truet","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/10651"});
 assert.equal(p.emne_fauna_habrann.latin,"Lamna nasus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_habrann.redlist)),{"code":"VU","label":"Sårbar","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/8463"});
 assert.equal(p.emne_fauna_haagjel.latin,"Galeus melastomus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_haagjel.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/19812"});
 assert.equal(p.emne_fauna_hakjerring.latin,"Somniosus microcephalus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_hakjerring.redlist)),{"code":"NT","label":"Nær truet","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/31034"});
 });

 test("redlist extension six preserves official Norwegian assessments",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_knurr.latin,"Eutrigla gurnardus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_knurr.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/5509"});
 assert.equal(p.emne_fauna_kolmule.latin,"Micromesistius poutassou");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_kolmule.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/14595"});
 assert.equal(p.emne_fauna_kveite.latin,"Hippoglossus hippoglossus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_kveite.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/17199"});
 assert.equal(p.emne_fauna_lodde.latin,"Mallotus villosus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_lodde.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/12860"});
 assert.equal(p.emne_fauna_lomre.latin,"Microstomus kitt");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_lomre.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/19753"});
 assert.equal(p.emne_fauna_lyr.latin,"Pollachius pollachius");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_lyr.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/3865"});
 assert.equal(p.emne_fauna_lysing.latin,"Merluccius merluccius");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_lysing.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/2589"});
 assert.equal(p.emne_fauna_makrellstorje.latin,"Thunnus thynnus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_makrellstorje.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/5039"});
 assert.equal(p.emne_fauna_sik.latin,"Coregonus lavaretus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_sik.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/22944"});
 assert.equal(p.emne_fauna_harr.latin,"Thymallus thymallus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_harr.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/20114"});
 assert.equal(p.emne_fauna_lagesild.latin,"Coregonus albula");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_lagesild.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/8326"});
 assert.equal(p.emne_fauna_gjors.latin,"Sander lucioperca");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_gjors.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/12165"});
 });

 test("redlist extension seven preserves official Norwegian assessments",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_hork.latin,"Gymnocephalus cernuus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_hork.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/10460"});
 assert.equal(p.emne_fauna_steinsmett.latin,"Cottus poecilopus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_steinsmett.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/12334"});
 assert.equal(p.emne_fauna_nipigget_stingsild.latin,"Pungitius pungitius");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_nipigget_stingsild.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/12920"});
 assert.equal(p.emne_fauna_bekkeroye.latin,"Salvelinus fontinalis");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_bekkeroye.redlist)),{"code":"NA","label":"Ikke egnet","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/1559"});
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_bekkeroye.alien)),{"code":"HI","label":"Høy risiko","year":2023,"area":"Fastlands-Norge med havområder","source":"https://lister.artsdatabanken.no/fremmedartslista/2023/2100"});
 assert.equal(p.emne_fauna_sandkryper.latin,"Gobio gobio");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_sandkryper.redlist)),{"code":"NA","label":"Ikke egnet","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/29476"});
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_sandkryper.alien)),{"code":"SE","label":"Svært høy risiko","year":2023,"area":"Fastlands-Norge med havområder","source":"https://lister.artsdatabanken.no/fremmedartslista/2023/1606"});
 assert.equal(p.emne_fauna_vederbuk.latin,"Leuciscus idus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_vederbuk.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/9316"});
 assert.equal(p.emne_fauna_hvitfinnet_steinulke.latin,"Cottus gobio");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_hvitfinnet_steinulke.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/24524"});
 assert.equal(p.emne_fauna_karpe.latin,"Cyprinus carpio");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_karpe.redlist)),{"code":"NA","label":"Ikke egnet","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/13020"});
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_karpe.alien)),{"code":"SE","label":"Svært høy risiko","year":2023,"area":"Fastlands-Norge med havområder","source":"https://lister.artsdatabanken.no/fremmedartslista/2023/1423"});
 assert.equal(p.emne_fauna_piggskate.latin,"Raja clavata");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_piggskate.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/1196"});
 assert.equal(p.emne_fauna_kloskate.latin,"Amblyraja radiata");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_kloskate.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/19957"});
 assert.equal(p.emne_fauna_rundskate.latin,"Rajella fyllae");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_rundskate.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/1883"});
 assert.equal(p.emne_fauna_svartskate.latin,"Dipturus nidarosiensis");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_svartskate.redlist)),{"code":"VU","label":"Sårbar","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/8661"});
 });

 test("redlist extension eight preserves official Norwegian assessments",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_vanlig_ulke.latin,"Myoxocephalus scorpius");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_vanlig_ulke.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/13492"});
 assert.equal(p.emne_fauna_dvergulke.latin,"Taurulus bubalis");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_dvergulke.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/7937"});
 assert.equal(p.emne_fauna_hornulke.latin,"Myoxocephalus quadricornis");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_hornulke.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/28848"});
 assert.equal(p.emne_fauna_glattulke.latin,"Gymnocanthus tricuspis");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_glattulke.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/29290"});
 assert.equal(p.emne_fauna_slimaal.latin,"Myxine glutinosa");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_slimaal.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/801"});
 assert.equal(p.emne_fauna_havnioye.latin,"Petromyzon marinus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_havnioye.redlist)),{"code":"NT","label":"Nær truet","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/9067"});
 assert.equal(p.emne_fauna_bekkenioye.latin,"Lampetra planeri");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_bekkenioye.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/7494"});
 assert.equal(p.emne_fauna_isskate.latin,"Amblyraja hyperborea");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_isskate.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/30506"});
 });

 test("redlist extension nine preserves official Norwegian assessments",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 assert.ok(start>=0&&end>start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(p.emne_fauna_svartkutling.latin,"Gobius niger");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_svartkutling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/17714"});
 assert.equal(p.emne_fauna_mudderkutling.latin,"Pomatoschistus norvegicus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_mudderkutling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/13562"});
 assert.equal(p.emne_fauna_tangkutling.latin,"Pomatoschistus flavescens");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_tangkutling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/18498"});
 assert.equal(p.emne_fauna_leirkutling.latin,"Pomatoschistus microps");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_leirkutling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/8456"});
 assert.equal(p.emne_fauna_glasskutling.latin,"Aphia minuta");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_glasskutling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/18562"});
 assert.equal(p.emne_fauna_spisshalet_kutling.latin,"Lesueurigobius friesii");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_spisshalet_kutling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/4724"});
 assert.equal(p.emne_fauna_krystallkutling.latin,"Crystallogobius linearis");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_krystallkutling.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/11826"});
 assert.equal(p.emne_fauna_skolest.latin,"Coryphaenoides rupestris");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_skolest.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/29880"});
 assert.equal(p.emne_fauna_isgalt.latin,"Macrourus berglax");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_isgalt.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/27796"});
 assert.equal(p.emne_fauna_vassild.latin,"Argentina silus");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_vassild.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/9052"});
 assert.equal(p.emne_fauna_laksesild.latin,"Maurolicus muelleri");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_laksesild.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/1640"});
 assert.equal(p.emne_fauna_nordlig_lysprikkfisk.latin,"Benthosema glaciale");
 assert.deepEqual(JSON.parse(JSON.stringify(p.emne_fauna_nordlig_lysprikkfisk.redlist)),{"code":"LC","label":"Livskraftig","year":2021,"area":"Norge","source":"https://lister.artsdatabanken.no/rodlisteforarter/2021/4748"});
 });

 test("complete fish facts retain source links and explicit unresolved lifespan gaps",()=>{
 const start=js.indexOf("const faunaFactProfiles="),end=js.indexOf("\nfunction factLink",start);
 const p=vm.runInNewContext(js.slice(start,end)+"\nfaunaFactProfiles;");
 assert.equal(Object.keys(p).length,159);
 const gaps=["brungylte","hornkvabbe","smaavar","uflekket_storsil","nebbskate","svart_ringbuk","hvitskate","rosa_aalebrosme"].map(x=>"emne_fauna_"+x).sort();
 assert.deepEqual(Object.keys(p).filter(id=>!p[id].lifespan).sort(),gaps);
 for(const [id,row] of Object.entries(p)){
  for(const field of ["latin","size","diet","distribution","reproduction"])assert.ok(typeof row[field]==="string"&&row[field].trim(),id+" "+field);
  assert.ok(row.redlist||row.alien,id+" status");
  assert.match(row.biologySource,/^https:\/\//,id);
  assert.match(row.reproductionSource,/^https:\/\//,id);
 }
 assert.match(p.emne_fauna_brungylte.reproduction,/ikke tilstrekkelig belegg/);
 });
