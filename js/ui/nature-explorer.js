// Read-only explorer for both canonical flora/fauna shards.
// Never writes to hg_nature_unlocks_v2. Quiz progression remains authoritative.
(() => {
"use strict";
const kind = document.body.dataset.natureKind;
if (!["fauna","flora"].includes(kind)) return;
const icon = kind === "fauna" ? "🐾" : "🌿";
const drawings = window.HG_NATURE_ILLUSTRATIONS;
// Documented source photos are for research only: never load them into the public atlas.
// Only individually verified illustrations are eligible for public flora artwork.
const approvedFloraIllustrations = kind === "flora" ? window.HG_NATURE_FLORA_APPROVED : null;
const approvedFaunaIllustrations = kind === "fauna" ? window.HG_NATURE_FAUNA_APPROVED : null;
const grid=document.getElementById("natureGrid"),stats=document.getElementById("natureStats"),count=document.getElementById("natureCount"),
 search=/** @type {HTMLInputElement} */ (document.getElementById("natureSearch")),message=document.getElementById("natureMessage"),more=document.getElementById("natureMore"),
 dialog=/** @type {HTMLDialogElement} */ (document.getElementById("natureDialog")),details=document.getElementById("natureDetails");
let all=[],activeFilter="all",limit=36;
const expandButton=document.getElementById("natureExpand");
let detailTarget=details;
let returnFocus=null;
function setExpanded(expanded){
 if(!expandButton)return;
 dialog.classList.toggle("ne-expanded",expanded);
 expandButton.setAttribute("aria-pressed",String(expanded));
 expandButton.textContent=expanded?"⤡ Mindre visning":"⤢ Fullskjerm";
 expandButton.setAttribute("aria-label",expanded?"Gå tilbake til kompakt artskort":"Utvid artskort til fullskjerm");
 if(expanded)dialog.scrollTop=0;
}
expandButton?.addEventListener("click",()=>setExpanded(!dialog.classList.contains("ne-expanded")));
dialog.addEventListener("close",()=>{
 setExpanded(false);
 if(returnFocus?.isConnected)returnFocus.focus();
 returnFocus=null;
});
const node=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!=null)x.textContent=String(txt);return x;};
const list=(v)=>Array.isArray(v)?v.filter(Boolean).map(String):v?[String(v)]:[];
const name=(a)=>String(a.taxonomy?.norsk_navn || a.title || a.name || a.id || "Ukjent art");
const latin=(a)=>String(a.latin || a.taxonomy?.latin_navn || "");
function collected(){
 try{const db=JSON.parse(localStorage.getItem("hg_nature_unlocks_v2")||"{}");return new Set(list(db?.collected?.[kind]));}
 catch{return new Set();}
}
function media(a){
 const id=String(a.id);
 if(kind==="flora"){
  const art=approvedFloraIllustrations?.get(id)?.src;
  return art ? {src:art,type:"illustration"} : null;
 }
 const verified=approvedFaunaIllustrations?.get(id)?.src;
 if(verified)return {src:verified,type:"illustration",approved:true,exampleLabel:approvedFaunaIllustrations?.get(id)?.exampleLabel};
 const art=drawings?.resolve(id);
 if(art)return {src:art,type:"illustration"};
 const src=a.image || a.imageCard || a.img;
 if(typeof src==="string" && /^(https:\/\/|\.?\.?\/|bilder\/|assets\/)/.test(src))return {src,type:"catalog"};
 return null;
}
function illustrated(a){
 if(kind==="flora")return Boolean(approvedFloraIllustrations?.has(String(a.id)));
 const src=a.image || a.imageCard || a.img;
 return Boolean(approvedFaunaIllustrations?.has(String(a.id))||drawings?.has(String(a.id))||(typeof src==="string"&&/^(https:\/\/|\.?\.?\/|bilder\/|assets\/)/.test(src)));
}
function fallback(parent,source){parent.replaceChildren(node("span","ne-image-fallback",kind==="flora"||source?.approved?"Illustrasjon utilgjengelig":icon));}
function appendImage(parent,source,alt){
 const img=node("img");img.alt=source.exampleLabel?alt+" – "+source.exampleLabel:alt;img.loading="lazy";
 if((kind==="flora"&&source.type==="illustration")||source.approved){
  img.classList.add("ne-transparent-art");
  parent.classList.add("ne-art-transparent-stage");
 }
 img.addEventListener("error",()=>fallback(parent,source));
 parent.appendChild(img);img.src=source.src;
}
function section(title,values){
 const vals=list(values);
 if(!vals.length)return;
 const s=node("section","ne-detail-section");s.appendChild(node("h3","",title));
 if(vals.length===1)s.appendChild(node("p","",vals[0]));
 else{const ul=node("ul");vals.forEach(v=>ul.appendChild(node("li","",v)));s.appendChild(ul);}
 detailTarget.appendChild(s);
}
// Sourced enrichment by canonical ID and scientific name. Missing facts are omitted.
const faunaFactProfiles={
 emne_fauna_laks:{
  latin:"Salmo salar",
  size:"Opptil 150 cm og 40 kg (hann)",
  lifespan:"2–8 år",
  distribution:"Nord-Atlanteren, elver på begge sider av Atlanteren og Østersjøen.",
  diet:"Insekter i ferskvann; plankton, fiskeyngel og etter hvert pelagisk fisk i havet.",
  redlist:{code:"NT",label:"Nær truet",year:2021,area:"Norge",source:"https://lister.artsdatabanken.no/rodlisteforarter/2021/8149"},
  biologySource:"https://www.hi.no/hi/temasider/arter/laks",
  distributionSource:"https://www.hi.no/hi/temasider/arter/laks",
  "reproduction": "Sjøvandrende bestander vender tilbake til ferskvann for å gyte om høsten. Eggene utvikles i grus på elvebunnen.",
  "reproductionSource": "https://snl.no/laks",
  "reproductionSourceLabel": "Store norske leksikon",
  "reproductionSource2": "https://snl.no/fisk"
 },
 emne_fauna_orret:{
  latin:"Salmo trutta",
  size:"Maksimal vekt ca. 12–14 kg",
  lifespan:"Vanligvis rundt 5 år; kan bli over 30 år",
  distribution:"Vid naturlig utbredelse i Norge, fra lavland til fjell. Sjøørret vandrer også ut i kystvann.",
  diet:"Insektlarver i ferskvann; blant annet sild og brisling i sjøen.",
  redlist:{code:"LC",label:"Livskraftig",year:2021,area:"Norge",source:"https://lister.artsdatabanken.no/rodlisteforarter/2021/15990"},
  biologySource:"https://www.hi.no/hi/temasider/arter/orret-aure",
  distributionSource:"https://www.hi.no/hi/temasider/arter/orret-aure",
  "reproduction": "Gyter normalt om høsten. Hunnen graver gytegrop i grus; de fleste bestander gyter i rennende vann, men noen gyter i innsjøer.",
  "reproductionSource": "https://snl.no/%C3%B8rret",
  "reproductionSourceLabel": "Store norske leksikon"
 },

  "emne_fauna_al": {
    "latin": "Anguilla anguilla",
    "size": "Opptil 133 cm / 6,6 kg",
    "lifespan": "5–30 år, avhengig av kjønn og levevilkår",
    "distribution": "Fra nordvestlige Afrika og Kanariøyene til Murmansk, i ferskvann og sjø; gyter i Sargassohavet.",
    "diet": "Animalsk føde; bredt kosthold.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/al",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/al",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "EN",
      "label": "Sterkt truet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1381"
    },
    "reproduction": "Europeisk ål vandrer til Sargassohavet for å formere seg. Norske åler tilhører den samme europeiske bestanden.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/al",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_roye": {
    "latin": "Salvelinus alpinus",
    "distribution": "Hele Norge, inkludert Svalbard og Bjørnøya. Sjøvandrende former finnes fra Nordland og nordover.",
    "diet": "Varierer mellom bestander og former: dyreplankton, bunndyr eller fisk; enkelte former er kannibaler.",
    "biologySource": "https://snl.no/r%C3%B8ye",
    "distributionSource": "https://snl.no/r%C3%B8ye",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/10064"
    },
    "size": "Stor variasjon; normalrøye i tette bestander sjelden over 30 cm, dvergformer ofte mindre. Enkelte storvokste former kan veie omkring 10 kg.",
    "sizeSource": "https://snl.no/r%C3%B8ye",
    "lifespan": "Maksimalt rapportert alder: 40 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Salvelinus-alpinus",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter vanligvis om høsten, ofte i innsjøer. Hunnen legger egg i grus på bunnen.",
    "reproductionSource": "https://lille.snl.no/r%C3%B8ye",
    "reproductionSourceLabel": "Lille norske leksikon"
  },
  "emne_fauna_trepigget_stingsild": {
    "latin": "Gasterosteus aculeatus",
    "distribution": "Vanlig i kystvassdrag og sjø langs norskekysten; naturlig utbredelse i innlandet følger i stor grad marin grense.",
    "biologySource": "https://lister.artsdatabanken.no/rodlisteforarter/2021/300",
    "distributionSource": "https://lister.artsdatabanken.no/rodlisteforarter/2021/300",
    "sourceLabel": "Artsdatabanken",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/300"
    },
    "size": "Opptil 11 cm i sjøen; ofte mindre.",
    "sizeSource": "https://snl.no/stingsild",
    "diet": "Små krepsdyr, insektlarver, leddormer og fiskeegg.",
    "dietSource": "https://www.atlanterhavsparken.no/arter/trepigget-stingsild",
    "dietSourceLabel": "Atlanterhavsparken",
    "lifespan": "Maksimalt rapportert alder: 8 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Gasterosteus-aculeatus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Hannen bygger reir av plantemateriale. Hunnen kan legge egg i flere omganger i løpet av gytesesongen.",
    "reproductionSource": "https://snl.no/stingsild",
    "reproductionSourceLabel": "Store norske leksikon",
    "reproductionSource2": "https://snl.no/gyting"
  },
  "emne_fauna_glassvar": {
    "latin": "Lepidorhombus whiffiagonis",
    "size": "Opptil 60 cm",
    "distribution": "Sjelden langs norskekysten nord til Lofoten; vanligere ved De britiske øyer og mot Nord-Afrika.",
    "biologySource": "https://snl.no/glassvar",
    "distributionSource": "https://snl.no/glassvar",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/22077"
    },
    "diet": "Små bunnlevende fisker, blekksprut og krepsdyr.",
    "dietSource": "https://fishbase.se/summary/Lepidorhombus_whiffiagonis.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 16 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/FieldGuide/FieldGuideSummary.php?c_code=620&genusname=Lepidorhombus&speciesname=whiffiagonis",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyting er rapportert på dypt vann utenfor Island og vest for De britiske øyer.",
    "reproductionSource": "https://www.fishbase.se/Country/CountrySpeciesSummary.php?c_code=250&id=28",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_sandflyndre": {
    "latin": "Limanda limanda",
    "size": "Opptil 40 cm / ca. 1 kg; sjelden over 30 cm",
    "distribution": "Fra Biscaya til Kvitsjøen, særlig grunne områder med sand- eller bløtbunn.",
    "biologySource": "https://snl.no/sandflyndre",
    "distributionSource": "https://snl.no/sandflyndre",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1602"
    },
    "diet": "Blant annet krepsdyr og småfisk.",
    "dietSource": "https://www.fishbase.se/summary/Limanda_limanda.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 12 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=724&genusname=Limanda&speciesname=limanda",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Porsjonsgyter: hunnen frigjør egg i flere omganger i løpet av gyteperioden.",
    "reproductionSource": "https://fishbase.se/country/CountrySpeciesSummary.php?c_code=250&genusname=Limanda&speciesname=limanda",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_skrubbe": {
    "latin": "Platichthys flesus",
    "size": "Opptil 60 cm / 4 kg; sjelden over 30 cm",
    "distribution": "Østlige atlantiske farvann fra Svartehavet til Kvitsjøen. Unge fisk kan oppholde seg i elver.",
    "biologySource": "https://snl.no/skrubbe",
    "distributionSource": "https://snl.no/skrubbe",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/16040"
    },
    "diet": "Første leveår plankton og insektlarver; eldre ungfisk og voksne spiser bunndyr, blant annet virvelløse dyr og småfisk.",
    "dietSource": "https://www.fishbase.se/summary/platichthys-flesus.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 15 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Platichthys-flesus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Voksne fisk trekker ut på dypere vann om vinteren og gyter om våren. FishBase rapporterer 400 000–2 millioner egg per hunn.",
    "reproductionSource": "https://www.fishbase.se/Country/CountrySpeciesSummary.php?c_code=191&genusname=Platichthys&speciesname=flesus",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_lange": {
    "latin": "Molva molva",
    "size": "Opptil 2 m / 40 kg",
    "lifespan": "Trolig opptil 30 år",
    "distribution": "Sokkel og fjorder fra Biscaya til Island, Skagerrak, Kattegat og sørvestlige Barentshavet.",
    "diet": "Andre fisk.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/lange",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/lange",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/284"
    },
    "reproduction": "I norske farvann skjer gytingen i april–juni på 100–300 meters dyp. Voksne fisk antas å vandre til gyteområder på sokkelen og bankene.",
    "reproductionSource": "https://www.hi.no/hi/nettrapporter/rapport-fra-havforskningen-2021-41",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_brisling": {
    "latin": "Sprattus sprattus",
    "size": "Opptil 19,5 cm / 54 g",
    "lifespan": "Sjelden over 4–5 år",
    "distribution": "Fra Svartehavet og Middelhavet til norske kystfarvann og Østersjøen; sjelden nord for Helgeland. Pelagisk stimfisk, sjelden dypere enn 150 m.",
    "diet": "Dyreplankton, særlig hoppekreps.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/brisling",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/brisling",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/878"
    },
    "reproduction": "Gyter pelagisk i Nordsjøen, Skagerrak–Kattegat og norske fjorder. Egg og larver føres med strømmen til oppvekstområder.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/brisling",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://www.hi.no/hi/temasider/arter/brisling/brisling-i-nordsjoen"
  },
  "emne_fauna_brosme": {
    "latin": "Brosme brosme",
    "size": "Ca. 1,1 m / 15 kg",
    "lifespan": "Trolig over 20 år",
    "distribution": "Nord-Atlanteren, fra Irland til Island, Skagerrak, Kattegat og vestlige Barentshavet, også Nordvest-Atlanteren; på sokkel, skråninger og i fjorder.",
    "diet": "Fisk og krepsdyr, blant annet sjøkreps, trollhummer og reker.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/brosme",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/brosme",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/15247"
    },
    "reproduction": "Gyter fra april til august, senere i nord. Langs Sør- og Midt-Norge og ved Færøyene og Island er gyting på 100–400 meters dyp beskrevet.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/brosme",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://www.hi.no/hi/nettrapporter/rapport-fra-havforskningen-2021-41"
  },
  "emne_fauna_sild": {
    "latin": "Clupea harengus",
    "size": "Opptil 40 cm / 500 g (NVG-bestanden)",
    "lifespan": "Opptil 25 år (NVG-bestanden)",
    "distribution": "Norsk vårgytende sild beiter i Norskehavet, gyter langs norskekysten og vokser blant annet opp i Barentshavet.",
    "diet": "Plankton, særlig raudåte hos norsk vårgytende sild.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/norsk-vargytende-sild",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/norsk-vargytende-sild",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/21289"
    },
    "reproduction": "Gyteperioden varierer mellom bestander; høstgyting dominerer i Nordsjøen, mens norsk vårgytende sild gyter om våren. Eggene fester seg til bunnsubstrat som stein og grus.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/nordsjosild",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://snl.no/fisk"
  },
  "emne_fauna_havmus": {
    "latin": "Chimaera monstrosa",
    "size": "Opptil 1,5 m med hale / 3 kg",
    "distribution": "Nordøstlige og østlige Atlanterhav samt vestlige Middelhavet; vanligvis 200–500 m, ned til 1000 m dyp.",
    "diet": "Krepsdyr, muslinger, slangestjerner og fisk.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/havmus",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/havmus",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/20772"
    },
    "lifespan": "Maksimumsalderen er minst 30 år.",
    "lifespanSource": "https://snl.no/havmus",
    "lifespanSourceLabel": "Store norske leksikon",
    "reproduction": "Indre befruktning. Hunnen legger egg i karakteristiske kapsler på grunt vann om våren.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/havmus",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_hvitting": {
    "latin": "Merlangius merlangus",
    "size": "Opptil 55 cm / 1,5 kg",
    "lifespan": "12 år (oppgitt av HI)",
    "distribution": "Blant annet Nordsjøen, hvor arten også gyter.",
    "diet": "Fisk.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/hvitting",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/hvitting",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1346"
    },
    "reproduction": "Gyteperioden strekker seg over flere måneder. Eggene frigjøres i flere porsjoner i løpet av sesongen.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/hvitting",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://fishbase.se/summary/Merlangius-merlangus"
  },
  "emne_fauna_makrell": {
    "latin": "Scomber scombrus",
    "size": "Opptil 65 cm / 3,5 kg (HI)",
    "lifespan": "Sjelden over 25 år",
    "distribution": "Nordøst-Atlanteren; beitevandring til Norskehavet og nordlige farvann.",
    "diet": "Dyreplankton, krill og fiskelarver samt småfisk.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/makrell",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/makrell",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1978"
    },
    "reproduction": "I Nordsjøen og Norskehavet gyter makrellen fra omtrent midten av mai til slutten av juli, med størst gyteaktivitet omkring midten av juni.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/makrell",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_hestmakrell": {
    "latin": "Trachurus trachurus",
    "size": "Opptil 40 cm / 1,6 kg",
    "lifespan": "Opptil 40 år",
    "distribution": "Bestander i Nordsjøen, vest for De britiske øyer og langs den iberiske kysten.",
    "diet": "Bunndyr om vinteren; plankton, småfisk og blekksprut om sommeren.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/hestmakrell",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/hestmakrell",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/19548"
    },
    "reproduction": "Tre europeiske bestander har ulike gyteområder: utenfor Spania og Portugal, fra Biscaya til farvann vest for De britiske øyer, og i sørlige Nordsjøen. Arten er porsjonsgyter.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/hestmakrell",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://www.fishbase.se/country/CountrySpeciesSummary.php?c_code=620&genusname=Trachurus&speciesname=trachurus"
  },
  "emne_fauna_brungylte": {
    "latin": "Acantholabrus palloni",
    "size": "Omtrent 25 cm",
    "distribution": "Middelhavet og det østlige Atlanterhavet fra Gabon til Midt-Norge, også Madeira, Azorene og Kanariøyene. Gjentatte fangster i svensk Skagerrak tyder på etablert forekomst; utbredelsen i norske farvann er fortsatt dårlig kartlagt.",
    "biologySource": "https://snl.no/brungylt",
    "distributionSource": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6225840/",
    "distributionSourceLabel": "Näslund og Lundgren (2018), PeerJ",
    "distributionSource2": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109590",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/12305"
    },
    "diet": "Virvelløse bunndyr.",
    "dietSource": "https://www.fishbase.se/summary/7633",
    "dietSourceLabel": "FishBase",
    "reproduction": "Reproduksjonen er lite kartlagt. En studie fra 2018 fant ikke tilstrekkelig belegg for å fastslå om bestanden i svensk Skagerrak reproduserer lokalt. Ungfisk er registrert, men kan ha kommet med havstrømmer. Gyteperiode ikke fastslått av studien.",
    "reproductionSource": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6225840/",
    "reproductionSourceLabel": "PeerJ (2018)",
    "reproductionSource2": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109590"
  },
  "emne_fauna_blaastaal": {
    "latin": "Labrus mixtus",
    "size": "Hann opptil 40 cm; hunn sjelden over 30 cm",
    "distribution": "Fra Træna til Vest-Afrika, også Middelhavet.",
    "diet": "Rur, snegler og muslinger.",
    "biologySource": "https://snl.no/bl%C3%A5st%C3%A5l",
    "distributionSource": "https://snl.no/bl%C3%A5st%C3%A5l",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/9054"
    },
    "lifespan": "Maksimalt rapportert alder: 20 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Labrus-mixtus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Noen hunner (rødnebb) skifter kjønn til sekundære hanner (blåstål) fra omkring sju års alder. Hannene utøver yngelpleie.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/leppefisk/blastal-og-rodnebb",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://www.hi.no/hi/nettrapporter/rapport-fra-havforskningen-2023-59"
  },
  "emne_fauna_smaaflekket_rodhai": {
    "latin": "Scyliorhinus canicula",
    "size": "Opptil 1 m / 2 kg",
    "lifespan": "Opptil 12 år",
    "distribution": "Nordøst-Atlanteren fra Vest-Afrika til Nord-Norge samt Middelhavet; særlig sand- og grusbunn.",
    "diet": "Bløtdyr, krepsdyr og småfisk.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/smaflekket-rodhai",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/smaflekket-rodhai",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/27423"
    },
    "reproduction": "Eggleggende art. Eggene legges parvis og kapslene festes til blant annet makroalger, sjøgress og fastsittende virvelløse dyr.",
    "reproductionSource": "https://fishbase.se/country/CountrySpeciesSummary.php?c_code=826&genusname=Scyliorhinus&lang=English&speciesname=canicula",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_vanlig_uer": {
    "latin": "Sebastes norvegicus",
    "size": "Opptil 1 m / over 15 kg",
    "lifespan": "Over 60 år",
    "distribution": "Nordsjøen til Barentshavet og norske fjorder, ofte 100–500 m dyp.",
    "diet": "Dyreplankton som ung; senere større plankton og fisk.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/uer/vanleg-uer",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/uer/vanleg-uer",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "EN",
      "label": "Sterkt truet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/21421"
    },
    "reproduction": "Føder levende larver på omkring 4–6 mm i april–mai ifølge Havforskningsinstituttets artsomtale.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/uer/vanleg-uer",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  }
,

  "emne_fauna_abbor": {
    "latin": "Perca fluviatilis",
    "size": "Sjelden over 50 cm og 4 kg",
    "distribution": "Vanlig på Sørlandet og Østlandet; også spredt til nye vassdrag av mennesker.",
    "diet": "Småfisk og fiskeyngel hos større individer.",
    "biologySource": "https://snl.no/abbor",
    "distributionSource": "https://snl.no/abbor",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/20542"
    },
    "lifespan": "Maksimalt rapportert alder: 22 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Perca-fluviatilis.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter tidlig om våren etter isgang på grunt vann. Eggene ligger i geléaktige strenger som festes til vannplanter og kvister.",
    "reproductionSource": "https://snl.no/abbor",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_gjedde": {
    "latin": "Esox lucius",
    "size": "Opptil 20 kg",
    "distribution": "Naturlig i sørlige og nordlige deler av Norge; flyttet til andre vassdrag.",
    "diet": "Primært fisk, også artsfrender.",
    "biologySource": "https://snl.no/gjedde",
    "distributionSource": "https://snl.no/gjedde",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/27354"
    },
    "lifespan": "Maksimalt rapportert alder: 30 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Esox-lucius",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter om våren. Store gyteklare hunner kan inneholde flere hundre tusen egg.",
    "reproductionSource": "https://snl.no/gjedde",
    "reproductionSourceLabel": "Store norske leksikon",
    "reproductionSource2": "https://snl.no/gyting"
  },
  "emne_fauna_mort": {
    "latin": "Rutilus rutilus",
    "size": "Sjelden over 25–30 cm; enkelte over 50 cm og 1 kg",
    "diet": "Insektlarver, dyreplankton og alger; også snegler og muslinger.",
    "distribution": "Innsjøer og langsomt rennende elver; blant annet på Østlandet.",
    "biologySource": "https://snl.no/mort",
    "distributionSource": "https://snl.no/mort",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/31989"
    },
    "lifespan": "Maksimalt rapportert alder: 14 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Rutilus_rutilus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gytingen foregår om våren på grunne områder eller i bekker og elver.",
    "reproductionSource": "https://snl.no/mort",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_suter": {
    "latin": "Tinca tinca",
    "size": "Opptil 70 cm / 7,5 kg",
    "distribution": "Naturlig i Sør- og Mellom-Europa; innført i Norge, blant annet langs Skagerrak.",
    "diet": "Bunndyr i sedimentene.",
    "biologySource": "https://snl.no/suter",
    "distributionSource": "https://snl.no/suter",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/3952"
    },
    "alien": {
      "code": "HI",
      "label": "Høy risiko",
      "year": 2023,
      "area": "Fastlands-Norge med havområder",
      "source": "https://lister.artsdatabanken.no/fremmedartslista/2023/2197"
    },
    "lifespan": "Opptil 18 år registrert i en undersøkelse av bestanden i Jorkjenn i Sør-Norge; ikke en absolutt artsgrense.",
    "lifespanSource": "https://www.ntnu.no/ojs/index.php/fauna_norvegica/article/view/6110",
    "lifespanSourceLabel": "Fauna norvegica",
    "reproduction": "Gyter i stillestående vann med tett vegetasjon, som også gir skjul for larver og ungfisk.",
    "reproductionSource": "https://www.fishbase.se/summary/269",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_sorv": {
    "latin": "Scardinius erythrophthalmus",
    "size": "Opptil 45 cm / 2 kg",
    "distribution": "Naturlig i lavlandet på Østlandet; spredt av mennesker til flere norske vassdrag.",
    "diet": "Bunndyr, dyreplankton, alger og plantemateriale.",
    "biologySource": "https://snl.no/s%C3%B8rv",
    "distributionSource": "https://snl.no/s%C3%B8rv",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/7852"
    },
    "lifespan": "Maksimalt rapportert alder: 19 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Scardinius-erythrophthalmus",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Varmekjær art som trenger forholdsvis høy vanntemperatur for å gyte.",
    "reproductionSource": "https://snl.no/s%C3%B8rv",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_torsk": {
    "latin": "Gadus morhua",
    "size": "Opptil 180 cm / 55 kg; betydelig bestandsvariasjon",
    "distribution": "Nord-Atlanteren på begge sider, fra Biscaya til arktiske farvann.",
    "diet": "Ungfisk tar særlig bunndyr; større torsk spiser mer fisk, blant annet sild og lodde.",
    "biologySource": "https://snl.no/torsk",
    "distributionSource": "https://snl.no/torsk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/29760"
    },
    "lifespan": "Kysttorsk nord for 62° N kan bli 20 år, men sjelden over 15 år. Levealderen varierer mellom bestander.",
    "lifespanSource": "https://www.hi.no/hi/temasider/arter/kysttorsk-nord-for-62n",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "reproduction": "Nordøstarktisk torsk gyter i de frie vannmassene i mars–april, særlig ved Lofoten og Vesterålen. Egg og larver føres med havstrømmer mot Barentshavet.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/torsk-nordaustarktisk-skrei",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_hyse": {
    "latin": "Melanogrammus aeglefinus",
    "size": "Vanligvis rundt 70 cm; opptil 110 cm",
    "lifespan": "Opptil 20 år",
    "distribution": "Begge sider av Nord-Atlanteren; i øst fra Portugal til Barentshavet.",
    "diet": "Bunndyr; større fisk tar også småfisk.",
    "biologySource": "https://snl.no/hyse",
    "distributionSource": "https://snl.no/hyse",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11867"
    },
    "reproduction": "Nordøstarktisk hyse gyter om våren. Gyteperioden som beskrives her gjelder denne bestanden.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/hyse/nordostarktisk-hyse",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_sypike": {
    "latin": "Trisopterus minutus",
    "size": "Opptil 40 cm; sjelden over 25 cm i Norge",
    "distribution": "Østlige Atlanterhav fra Den iberiske halvøy til Nord-Norge; oftest på middels dypt vann ned til 150 m. Middelhavets tilsvarende art er Trisopterus capelanus.",
    "biologySource": "https://snl.no/sypike",
    "distributionSource": "https://snl.no/sypike",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/26842"
    },
    "diet": "Krepsdyr, småfisk og børstemark.",
    "dietSource": "https://www.fishbase.se/country/CountrySpeciesSummary.php?c_code=826&id=481",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 5 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Trisopterus-minutus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "En undersøkelse fra det sentrale Egeerhavet rapporterte gyting fra desember til april, med topp i januar. Perioden gjelder den undersøkte bestanden og kan avvike fra norske farvann.",
    "reproductionSource": "https://journals.tubitak.gov.tr/zoology/vol32/iss1/6/",
    "reproductionSourceLabel": "Turkish Journal of Zoology (2008)"
  },
  "emne_fauna_oyepal": {
    "latin": "Trisopterus esmarkii",
    "size": "Sjelden over 20 cm / 100 g",
    "lifespan": "Sjelden eldre enn 5 år",
    "distribution": "Fra Den engelske kanal til Island og Bjørnøya; langs norskekysten til Barentshavet.",
    "diet": "Pelagiske krepsdyr, blant annet krill og hoppekreps.",
    "biologySource": "https://snl.no/%C3%B8yep%C3%A5l",
    "distributionSource": "https://snl.no/%C3%B8yep%C3%A5l",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/10423"
    },
    "reproduction": "Gyter mellom Shetland og Norge i perioden januar–mai.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/oyepal",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_gapeflyndre": {
    "latin": "Hippoglossoides platessoides",
    "size": "Opptil 52 cm",
    "distribution": "Nordlige Atlanterhav; langs norskekysten, gjerne på bløtbunn på 10–500 m.",
    "biologySource": "https://snl.no/gapeflyndre",
    "distributionSource": "https://snl.no/gapeflyndre",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/22381"
    },
    "diet": "Virvelløse dyr og småfisk.",
    "dietSource": "https://www.fishbase.se/summary/Hippoglossoides-platessoides",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 30 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Hippoglossoides-platessoides",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Porsjonsgyter; eggene frigjøres i flere omganger i løpet av gytesesongen.",
    "reproductionSource": "https://www.fishbase.se/summary/Hippoglossoides-platessoides",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_rodspette": {
    "latin": "Pleuronectes platessa",
    "size": "Vanligvis 40–50 cm; sjeldent opptil 100 cm / 7 kg",
    "distribution": "Nordøst-Atlanteren, fra Portugal til Barentshavet, særlig Nordsjøen; også sørlige Østersjøen, Island og Færøyene. Eldre middelhavsangivelser er trolig feilbestemmelser.",
    "biologySource": "https://snl.no/r%C3%B8dspette",
    "distributionSource": "https://snl.no/r%C3%B8dspette",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/10436"
    },
    "diet": "Ungfisk spiser blant annet små muslinger, børstemark og krepsdyr den første sommeren.",
    "dietSource": "https://snl.no/r%C3%B8dspette",
    "dietSourceLabel": "Store norske leksikon",
    "lifespan": "Kan leve i over 20 år.",
    "lifespanSource": "https://www.hi.no/hi/temasider/arter/rodspette",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "reproduction": "I Nordsjøen vandrer voksne fisk årlig til gyteområder i sentrale og sørlige deler av havområdet. Larvene driver med strømmen og ungfisken etablerer seg på grunne sandbunner.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/rodspette",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_sei": {
    "latin": "Pollachius virens",
    "size": "Opptil 130 cm / 20 kg",
    "distribution": "Nord-Atlanteren på begge sider, også langs norskekysten og i Barentshavet.",
    "diet": "Ung sei lever av dyreplankton som krill og raudåte; større individer tar stadig mer fisk, blant annet sild og øyepål.",
    "biologySource": "https://snl.no/sei",
    "distributionSource": "https://snl.no/sei",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/29106"
    },
    "lifespan": "Opptil 30 år i nordøstarktiske bestander; opptil 20 år i Nordsjøen.",
    "lifespanSource": "https://www.hi.no/hi/temasider/arter/nordaustarktisk-sei",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "lifespanSource2": "https://www.hi.no/hi/temasider/arter/sei-i-nordsjoen",
    "reproduction": "Nordsjøbestanden gyter fra januar til mars, på 150–300 meters dyp langs sokkelkanten fra Shetland til Vikingbanken. Egg og larver hos nordøstarktisk sei spres med havstrømmene.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/sei-i-nordsjoen",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://www.hi.no/hi/temasider/arter/nordaustarktisk-sei"
  },
  "emne_fauna_bergnebb": {
    "latin": "Ctenolabrus rupestris",
    "size": "Opptil 18 cm",
    "distribution": "Fra Svartehavet og Middelhavet via Marokko til Norge; vanlig nord til Trøndelag, sjelden lenger nord.",
    "diet": "Muslinger og krepsdyr.",
    "biologySource": "https://snl.no/bergnebb",
    "distributionSource": "https://snl.no/bergnebb",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/14070"
    },
    "lifespan": "Kan bli opptil 25 år.",
    "lifespanSource": "https://www.hi.no/hi/nettrapporter/fisken-og-havet-2020-6",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "reproduction": "Eggene flyter fritt i vannmassene, i motsetning til de øvrige norske leppefiskartene ifølge Havforskningsinstituttet.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/leppefisk/bergnebb",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_gronngylt": {
    "latin": "Symphodus melops",
    "size": "Opptil 25 cm",
    "distribution": "Middelhavet og Azorene til Norge; vanlig langs sør- og vestkysten til Trondheimsfjorden.",
    "diet": "Små organismer i strandsonen.",
    "biologySource": "https://snl.no/gr%C3%B8nngylt",
    "distributionSource": "https://snl.no/gr%C3%B8nngylt",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/6180"
    },
    "lifespan": "Opptil 10 år, vanligvis ikke over 7–8 år; betydelig kortere levealder på Sørlandet.",
    "lifespanSource": "https://www.hi.no/hi/nettrapporter/fisken-og-havet-2020-6",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "lifespanSource2": "https://www.hi.no/en/hi/nettrapporter/rapport-fra-havforskningen-2024-31",
    "reproduction": "Hannene utøver yngelpleie. Størrelsesselektivt uttak av større hanner kan derfor påvirke reproduksjonen.",
    "reproductionSource": "https://www.hi.no/hi/nettrapporter/rapport-fra-havforskningen-2023-59",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_slettvar": {
    "latin": "Scophthalmus rhombus",
    "size": "Sjelden over 60 cm / 5 kg; opptil 75 cm / 8 kg",
    "distribution": "Fra Middelhavet til Nordland, ofte på sand eller blandet bunn på 5–75 m.",
    "biologySource": "https://snl.no/slettvar",
    "distributionSource": "https://snl.no/slettvar",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/20657"
    },
    "diet": "Bunnlevende fisk og større krepsdyr.",
    "dietSource": "https://fishbase.se/summary/Scophthalmus-rhombus",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 6 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/Country/CountrySpeciesSummary.php?c_code=724&id=529",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Porsjonsgyter med modning og frigjøring av egg over en lengre periode. En studie fra Irlands vestkyst estimerte klekking fra februar til mai ved otolittanalyse.",
    "reproductionSource": "https://onlinelibrary.wiley.com/doi/full/10.1111/eva.13139",
    "reproductionSourceLabel": "Evolutionary Applications",
    "reproductionSource2": "https://pubmed.ncbi.nlm.nih.gov/24383806/"
  },
  "emne_fauna_berggylt": {
    "latin": "Labrus bergylta",
    "size": "Opptil 60 cm",
    "lifespan": "Nærmere 20 år",
    "distribution": "Nord-Afrika og Middelhavet til Trøndelag; særlig vanlig sør og vest i Norge ved utsatte bergskrenter og skjær, ned til 50 m.",
    "diet": "Børstemark, bløtdyr og krepsdyr.",
    "biologySource": "https://snl.no/berggylt",
    "distributionSource": "https://snl.no/berggylt",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/29377"
    },
    "reproduction": "Individene utvikles først som hunner; noen skifter senere kjønn til hann. Kjønnsmodning som hunn er rapportert rundt 22 cm og kjønnsskifte ved 34–40 cm. Hannene utøver yngelpleie.",
    "reproductionSource": "https://www.hi.no/hi/nettrapporter/rapport-fra-havforskningen-2023-59",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://www.hi.no/hi/temasider/arter/leppefisk"
  },
  "emne_fauna_karuss": {
    "latin": "Carassius carassius",
    "size": "Ca. 45 cm / 3,5 kg under gode vekstforhold",
    "distribution": "Spredt i norske dammer og tjern, også på Vestlandet og nord til Tromsø; naturlig innvandring er omdiskutert.",
    "biologySource": "https://snl.no/karuss",
    "distributionSource": "https://snl.no/karuss",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/9374"
    },
    "diet": "Plankton, virvelløse bunndyr, plantemateriale og dødt organisk materiale (detritus).",
    "dietSource": "https://www.fishbase.se/summary/Carassius-carassius.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 10 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Carassius-carassius.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Hunnen kan gyte flere ganger i løpet av sesongen. Eggene festes til vannplanter på grunne, vegetasjonsrike områder; gyting i mai–juni er rapportert fra europeiske bestander.",
    "reproductionSource": "https://www.fishbase.se/summary/Carassius-carassius.html",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_krokle": {
    "latin": "Osmerus eperlanus",
    "size": "Vandrende former opptil 35 cm; ferskvannsformer sjelden over 20 cm",
    "distribution": "I Norge innsjøer og større elver på Østlandet, sørover til Vegårvassdraget; enkelte bestander vandrer mellom ferskvann og sjø.",
    "biologySource": "https://snl.no/kr%C3%B8kle",
    "distributionSource": "https://snl.no/kr%C3%B8kle",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/9165"
    },
    "diet": "Små krepsdyr og reker; større individer tar også småfisk.",
    "dietSource": "https://www.fishbase.se/summary/Osmerus_eperlanus.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 10 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Osmerus_eperlanus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "FishBase oppgir 8000–50000 egg per hunn. Eggene er små og klebrige og fester seg til bunnsubstratet.",
    "reproductionSource": "https://www.fishbase.org/summary/1334",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_lake": {
    "latin": "Lota lota",
    "size": "I Norge 6 kg eller mer",
    "distribution": "Nordlige Eurasia og Nord-Amerika; i Norge østafjells og deler av Trøndelag og Nord-Norge.",
    "diet": "Bunnlevende krepsdyr og småfisk.",
    "biologySource": "https://snl.no/lake_-_fiskeart",
    "distributionSource": "https://snl.no/lake_-_fiskeart",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/27864"
    },
    "lifespan": "Maksimalt rapportert alder: 20 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Lota_lota.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Hunnen produserer svært mange egg, fra omkring 30 000 til fem millioner ifølge Store norske leksikon.",
    "reproductionSource": "https://snl.no/lake_-_fiskeart",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_bergkutling": {
    "latin": "Pomatoschistus pictus",
    "size": "Sjelden over 6 cm",
    "distribution": "Fra Kanariøyene til Nordland, også Middelhavet og Kattegat. Oftest nær bunnen, men svømmer også i de frie vannmassene.",
    "biologySource": "https://artsdatabanken.no/Widgets/237673/Bergkutling",
    "distributionSource": "https://artsdatabanken.no/Widgets/237673/Bergkutling",
    "sourceLabel": "Artsdatabanken",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/19646"
    },
    "diet": "Små krepsdyr, særlig hoppekreps og tanglopper.",
    "dietSource": "https://artsdatabanken.no/Widgets/237673/Bergkutling",
    "dietSourceLabel": "Artsdatabanken",
    "lifespan": "Blir vanligvis litt over ett år gammel.",
    "lifespanSource": "https://artsdatabanken.no/Widgets/237673/Bergkutling",
    "lifespanSourceLabel": "Artsdatabanken",
    "reproduction": "Hannen lager reir under muslingskall og bruker både bevegelse og lyd i kurtisen. Hunnen fester egg til reirtaket; hannen beskytter dem til klekking etter omkring to uker.",
    "reproductionSource": "https://artsdatabanken.no/Widgets/237673/Bergkutling",
    "reproductionSourceLabel": "Artsdatabanken"
  },
  "emne_fauna_breiflabb": {
    "latin": "Lophius piscatorius",
    "size": "Vanligvis rundt 1 m; opptil 2 m",
    "lifespan": "Opptil 25 år",
    "distribution": "Fra Island og Finnmark til Middelhavet; vanlig i norske fjorder og på kontinentalsokkelen, fra grunt vann til over 2000 m dyp.",
    "diet": "Mest fisk; også krepsdyr og blekksprut.",
    "biologySource": "https://snl.no/breiflabb",
    "distributionSource": "https://snl.no/breiflabb",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/13842"
    },
    "reproduction": "Eggene frigjøres i lange, geléaktige bånd som driver i vannmassene. Gyting er dokumentert i norske farvann, men omfanget er ikke godt kartlagt.",
    "reproductionSource": "https://www.hi.no/hi/nyheter/2025/mars/sei-fra-om-du-ser-dette",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_glattsil": {
    "latin": "Gymnammodytes semisquamatus",
    "size": "Vanligvis ca. 15 cm; opptil 30 cm",
    "distribution": "Fra Portugal til Shetland og Vest-Norge.",
    "biologySource": "https://snl.no/glattsil",
    "distributionSource": "https://snl.no/glattsil",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/5697"
    },
    "diet": "Plankton.",
    "dietSource": "https://www.fishbase.se/summary/Gymnammodytes-semisquamatus.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "En forskningsartikkel fra 2025 omtaler eldre undersøkelser med individer på opptil fire år og enkelte på fem år. Eldre undersøkelser skilte ikke alltid tydelig mellom glattsil og Gymnammodytes cicerelus; artsmaksimum er derfor usikkert.",
    "lifespanSource": "https://www.sciencedirect.com/science/article/abs/pii/S0165783625003078",
    "lifespanSourceLabel": "Fisheries Research (2025)",
    "reproduction": "FishBase rapporterer gyting fra april til juli; perioden er ikke nødvendigvis representativ for alle bestander.",
    "reproductionSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=833&genusname=Gymnammodytes&speciesname=semisquamatus",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_havsil": {
    "latin": "Ammodytes marinus",
    "size": "Opptil 25 cm",
    "lifespan": "Opptil 10 år; sjelden over 2 år",
    "distribution": "Kystfarvann i nordlige Atlanterhav og Østersjøen; 10–40 m dyp.",
    "biologySource": "https://snl.no/havsil",
    "distributionSource": "https://snl.no/havsil",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/18191"
    },
    "diet": "Små planktoniske krepsdyr, blant annet raudåte, samt fiskeegg og yngel. Havsilen er hovedarten omtalt på kilden om tobis.",
    "dietSource": "https://www.hi.no/hi/temasider/arter/tobis",
    "dietSourceLabel": "Havforskningsinstituttet",
    "reproduction": "I Nordsjøen graver voksne individer seg ned etter beitesesongen og blir i stor grad i sanden frem til gytingen i desember–januar.",
    "reproductionSource": "https://www.hi.no/en/hi/nettrapporter/rapport-fra-havforskningen-2021-33",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_hornkvabbe": {
    "latin": "Chirolophis ascanii",
    "size": "Opptil 25 cm",
    "distribution": "Nordøst-Atlanteren; langs norskekysten til Barentshavet, særlig på hardbunn og i tareområder på 10–400 m dyp.",
    "diet": "Små virvelløse bunndyr, blant annet bløtdyr, børstemark, hydroider og svamper. Algeføde er også rapportert.",
    "dietSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109438",
    "dietSourceLabel": "Naturalis",
    "biologySource": "https://snl.no/hornkvabbe",
    "distributionSource": "https://snl.no/hornkvabbe",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/17624"
    },
    "reproduction": "Gyter vanligvis i oktober–november. Eggene legges i flate klaser på steiner, med eggdiameter på 2,3–2,8 mm.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109438",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_panserulke": {
    "latin": "Agonus cataphractus",
    "size": "Opptil 20 cm",
    "distribution": "Fra Den engelske kanal til Kvitsjøen; bunnfisk ned til 300 m.",
    "biologySource": "https://snl.no/panserulke",
    "distributionSource": "https://snl.no/panserulke",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/10645"
    },
    "diet": "Bunnlevende krepsdyr og børstemark.",
    "dietSource": "https://www.fishbase.se/summary/Agonus_cataphractus.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 3 år (FishBase).",
    "lifespanSource": "https://fishbase.se/summary/Agonus_cataphractus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "I Nordsjøen er gyting rapportert fra februar til mai. Kjønnsmodning ved 3–4 år; eggene legges i klaser blant festestrukturene til tare og andre brunalger.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109934",
    "reproductionSourceLabel": "Naturalis"
  }
,

  "emne_fauna_piggvar": {
    "latin": "Scophthalmus maximus",
    "size": "Opptil 1 m / 25 kg",
    "distribution": "Fra Svartehavet og Middelhavet til Helgeland.",
    "biologySource": "https://snl.no/piggvar",
    "distributionSource": "https://snl.no/piggvar",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/21425"
    },
    "diet": "Hovedsakelig bunnlevende fisk som sil og kutlinger; i mindre grad større krepsdyr og muslinger.",
    "dietSource": "https://www.fishbase.se/summary/scophthalmus-maximus.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Kan leve i over 25 år.",
    "lifespanSource": "https://www.hi.no/hi/temasider/arter/piggvar",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "reproduction": "Gyteklare individer fra omkring fire–fem års alder oppholder seg som regel dypere enn ungfisken, ned mot 80 meter.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/piggvar",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_sandkutling": {
    "latin": "Pomatoschistus minutus",
    "size": "Opptil 11 cm",
    "lifespan": "Opptil 3 år",
    "distribution": "Kysten nord til Troms, Atlanterhavet til Færøyene, Østersjøen, Middelhavet og Svartehavet; grunt vann og brakkvann, også ned til 200 m.",
    "diet": "Små bunndyr.",
    "biologySource": "https://snl.no/sandkutling",
    "distributionSource": "https://snl.no/sandkutling",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11627"
    },
    "reproduction": "Hunnen fester egg under tomme muslingskall. Hannen vokter eggene; flere hunner kan legge egg i samme reir. Gytingen gjentas i løpet av sesongen.",
    "reproductionSource": "https://www.marlin.ac.uk/species/detail/1204",
    "reproductionSourceLabel": "MarLIN"
  },
  "emne_fauna_smaavar": {
    "latin": "Phrynorhombus norvegicus",
    "size": "Opptil 12 cm",
    "distribution": "Fra Irland og Island til Murmansk; langs hele norskekysten.",
    "biologySource": "https://snl.no/sm%C3%A5var",
    "distributionSource": "https://snl.no/sm%C3%A5var",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11200"
    },
    "diet": "Småfisk og små virvelløse dyr.",
    "dietSource": "https://nrm-fishbaselinux01.nrm.se/summary/2360",
    "dietSourceLabel": "FishBase",
    "reproduction": "Gyting fra april til august ifølge Barentshavets fiskeatlas. Egg og larver er pelagiske.",
    "reproductionSource": "https://www.academia.edu/50139143/Atlas_of_the_Barents_Sea_Fishes",
    "reproductionSourceLabel": "IMR/PINRO, Barentshavets fiskeatlas, s. 243"
  },
  "emne_fauna_smorflyndre": {
    "latin": "Glyptocephalus cynoglossus",
    "size": "Vanligvis høyst 50 cm; opptil 62 cm / 2,5 kg",
    "distribution": "Begge sider av Nord-Atlanteren, i Europa fra Portugal til Murmansk; bløtbunn på 50–1400 m, i Norge særlig 100–300 m.",
    "biologySource": "https://snl.no/sm%C3%B8rflyndre",
    "distributionSource": "https://snl.no/sm%C3%B8rflyndre",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1304"
    },
    "diet": "Ulike typer bunndyr.",
    "dietSource": "https://snl.no/sm%C3%B8rflyndre",
    "dietSourceLabel": "Store norske leksikon",
    "lifespan": "Maksimalt rapportert alder: 25 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Glyptocephalus-cynoglossus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "NOAA beskriver gyting i kaldt vann fra mars til november, med størst aktivitet om sommeren, i nordvestatlantisk sammenheng. Norske bestander kan ha en annen gyteperiode.",
    "reproductionSource": "https://www.fisheries.noaa.gov/species/witch-flounder/resources",
    "reproductionSourceLabel": "NOAA Fisheries"
  },
  "emne_fauna_stor_havnaal": {
    "latin": "Entelurus aequoreus",
    "size": "Over 60 cm",
    "distribution": "Fra Azorene til Island og Norge, blant marin vegetasjon.",
    "biologySource": "https://snl.no/stor_havn%C3%A5l",
    "distributionSource": "https://snl.no/stor_havn%C3%A5l",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1952"
    },
    "diet": "Små krepsdyr og fiskeyngel.",
    "dietSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=752&genusname=Entelurus&speciesname=aequoreus",
    "dietSourceLabel": "FishBase",
    "lifespan": "Levealder oppgitt til 2–3 år av Macduff Aquarium; ikke en fastslått maksimalalder.",
    "lifespanSource": "https://www.macduff-aquarium.org.uk/explore/fish-finder/snake-pipefish",
    "lifespanSourceLabel": "Macduff Aquarium",
    "reproduction": "Hunnen overfører egg til hannens bukside, der de festes direkte til huden i små fordypninger. Arten mangler lukket rugepose.",
    "reproductionSource": "https://pmc.ncbi.nlm.nih.gov/articles/PMC4864203/",
    "reproductionSourceLabel": "Ecology and Evolution (2016)"
  },
  "emne_fauna_storsil": {
    "latin": "Hyperoplus lanceolatus",
    "size": "Vanligvis rundt 20 cm; opptil 40 cm",
    "lifespan": "Opptil 5 år",
    "diet": "Dyreplankton og fiskelarver.",
    "distribution": "Nordlige Atlanterhav; vanligvis i kystsonen ned til 30 m.",
    "biologySource": "https://snl.no/storsil",
    "distributionSource": "https://snl.no/storsil",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/6975"
    },
    "reproduction": "FishBase rapporterer gyting fra april til august, muligens også september.",
    "reproductionSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=833&genusname=Hyperoplus&speciesname=lanceolatus",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_stromsild": {
    "latin": "Argentina sphyraena",
    "size": "Opptil 35 cm",
    "distribution": "Dypere kystvann til Nordland; østlige Atlanterhav sør til Gibraltar og Middelhavet.",
    "biologySource": "https://snl.no/str%C3%B8msild",
    "distributionSource": "https://snl.no/str%C3%B8msild",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/10344"
    },
    "diet": "Børstemark, bløtdyr og krepsdyr ved bunnen; også pelagiske virvelløse dyr og fisk.",
    "dietSource": "https://www.fishbase.se/summary/Argentina-sphyraena.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 16 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Argentina-sphyraena.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Egg og larver lever i vannmassene. Gyting er rapportert vinter og vår i Middelhavet og mars–juli ved De britiske øyer.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109015",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_tangsnelle": {
    "latin": "Syngnathus typhle",
    "size": "Opptil 35 cm; hunnene blir størst",
    "distribution": "Østlige Atlanterhav fra Nord-Afrika til Nord-Norge, også Østersjøen, Middelhavet og Svartehavet; i strandsonen med ålegress og tang.",
    "diet": "Små krepsdyr og fiskeyngel.",
    "biologySource": "https://snl.no/tangsnelle",
    "distributionSource": "https://snl.no/tangsnelle",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/29063"
    },
    "lifespan": "To år eller mer ifølge en fagfellevurdert studie fra 2012; maksimalalder ikke angitt.",
    "lifespanSource": "https://pmc.ncbi.nlm.nih.gov/articles/PMC3267741/",
    "lifespanSourceLabel": "PLOS ONE (2012)",
    "reproduction": "Hunnen overfører egg til hannens lukkede rugepose på halen. Hannen bærer embryoene frem til de frigis som selvstendige unger.",
    "reproductionSource": "https://pmc.ncbi.nlm.nih.gov/articles/PMC4864203/",
    "reproductionSourceLabel": "Ecology and Evolution (2016)",
    "reproductionSource2": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6776002/"
  },
  "emne_fauna_tangsprell": {
    "latin": "Pholis gunnellus",
    "size": "Opptil 25 cm",
    "distribution": "Begge sider av nordlige Atlanterhav; hele norskekysten, ofte blant tang og tare. Trekker gjerne dypere om vinteren.",
    "biologySource": "https://snl.no/tangsprell",
    "distributionSource": "https://snl.no/tangsprell",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/9141"
    },
    "diet": "Små krepsdyr, børstemark, bløtdyr og fiskeegg.",
    "dietSource": "https://www.fishbase.se/country/CountrySpeciesSummary.php?c_code=233&genusname=Pholis&speciesname=gunnellus",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 5 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Pholis-gunnellus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Eggene legges i en samlet klump på bunnen og voktes til klekking. Både hannen og hunnen er rapportert å kveile kroppen rundt eggmassen.",
    "reproductionSource": "https://www.fishbase.se/Country/CountrySpeciesSummary.php?c_code=578&id=3804&lang=English",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_tretradet_tangbrosme": {
    "latin": "Gaidropsarus vulgaris",
    "size": "Opptil 60 cm",
    "distribution": "Fra Gibraltar til Norge og i Middelhavet; vanligvis 10–150 m dyp.",
    "biologySource": "https://snl.no/tangbrosmer",
    "distributionSource": "https://snl.no/tangbrosmer",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/14344"
    },
    "diet": "Reker, krabber, isopoder, småfisk, bløtdyr og børstemark.",
    "dietSource": "https://www.fishbase.se/summary/Gaidropsarus_vulgaris.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Seks år rapportert for Nordøst-Atlanteren i FishBases populasjonsregister.",
    "lifespanSource": "https://www.fishbase.se/popdyn/PopCharList.php?GenusName=Gaidropsarus&ID=1876&SpeciesName=vulgaris&fc=778",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Vår- og sommergyting er rapportert i Middelhavet. Norsk gyteperiode er ikke fastslått av denne opplysningen.",
    "reproductionSource": "https://fishbase.se/summary/Gaidropsarus_vulgaris.html",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_uflekket_storsil": {
    "latin": "Hyperoplus immaculatus",
    "size": "Opptil 35 cm",
    "distribution": "Hovedsakelig sør og vest for De britiske øyer.",
    "diet": "Dyreplankton og småfisk.",
    "biologySource": "https://snl.no/uflekket_storsil",
    "distributionSource": "https://snl.no/uflekket_storsil",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/24023"
    },
    "reproduction": "Havforskningsinstituttets kysttobistokt i slutten av mars 2024 dokumenterte gytende individer nordvest for Godøya og i Giskesundet. Dette er en lokal observasjon, ikke en fullstendig gytesesong.",
    "reproductionSource": "https://www.hi.no/hi/nettrapporter/toktrapport-2026-14",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_ulkekutling": {
    "latin": "Lebetus scorpioides",
    "size": "Sjelden over 4 cm",
    "distribution": "Fra Den engelske kanal til Island og Vest-Norge; trolig vanlig nord til Lofoten. Lever på 30–375 m dyp; utbredelsen er ufullstendig kjent.",
    "biologySource": "https://snl.no/ulkekutling",
    "distributionSource": "https://snl.no/ulkekutling",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/10419"
    },
    "diet": "Små krepsdyr, blant annet tanglopper og tifotkreps, samt børstemark og muslinger.",
    "dietSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?cat=TAB_DESCRIPTION&id=109391",
    "dietSourceLabel": "Naturalis",
    "lifespan": "Minst to år ifølge Naturalis; FishBase oppgir to år som rapportert maksimalalder.",
    "lifespanSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?cat=TAB_DESCRIPTION&id=109391",
    "lifespanSourceLabel": "Naturalis",
    "lifespanSource2": "https://www.fishbase.org/summary/456",
    "reproduction": "Kjønnsmodning ved ett eller to år. Gyting er rapportert februar–oktober i vestlige Engelske kanal og mars–august ved Isle of Man.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109391",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_vanlig_floyfisk": {
    "latin": "Callionymus lyra",
    "size": "Hann opptil 30 cm; hunn mindre",
    "distribution": "Fra Lofoten til Marokko og Azorene, også Middelhavet og Svartehavet; fra strandsonen til 400 m dyp, særlig 20–100 m.",
    "biologySource": "https://snl.no/vanlig_fl%C3%B8yfisk",
    "distributionSource": "https://snl.no/vanlig_fl%C3%B8yfisk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/24181"
    },
    "diet": "Små virvelløse dyr, særlig mark og krepsdyr.",
    "dietSource": "https://fishbase.se/summary/SpeciesSummary.php?id=23&lang=English",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 7 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/callionymus-lyra",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gytingen innledes med kurtise og pardannelse. Paret stiger opp i vannmassene og frigjør egg og melke.",
    "reproductionSource": "https://www.fishbase.se/Reproduction/23",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_firetradet_tangbrosme": {
    "latin": "Enchelyopus cimbrius",
    "size": "Opptil 40 cm",
    "distribution": "Nordlige Atlanterhav og Østersjøen, på 50–550 m dyp.",
    "biologySource": "https://snl.no/tangbrosmer",
    "distributionSource": "https://snl.no/tangbrosmer",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/17473"
    },
    "diet": "Flatfisk og krepsdyr, blant annet tanglopper, hoppekreps, mysider og reker.",
    "dietSource": "https://fishbase.se/summary/Enchelyopus-cimbrius.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 9 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Enchelyopus-cimbrius.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyting er rapportert fra januar til oktober, vanligst mai–august, i Naturalis' artsomtale under synonymet Rhinonemus cimbrius.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109173",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_flekket_floyfisk": {
    "latin": "Callionymus maculatus",
    "size": "Hann rundt 15 cm; hunn opptil 11 cm",
    "distribution": "Fra Middelhavet til Trøndelag og Island; sand- og mudderbunn på 70–300 m.",
    "diet": "Virvelløse bunndyr.",
    "biologySource": "https://snl.no/flekket_fl%C3%B8yfisk",
    "distributionSource": "https://snl.no/flekket_fl%C3%B8yfisk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/29969"
    },
    "lifespan": "En skotsk studie (1979) anslo minst tre år for hanner og minst fem år for hunner. Otolitter og radiale knokler viste seg uegnet til aldersbestemmelse, så estimatene bygger på indirekte data.",
    "lifespanSource": "https://www.researchgate.net/publication/230182818_Aspects_of_the_biology_of_the_Spotted_Dragnet_Callionymus_maculatus_Rafinesque_Schmaltz_from_the_West_Coast_of_Scotland",
    "lifespanSourceLabel": "Gibson og Ezzi (1979), Journal of Fish Biology",
    "reproduction": "Egg og larver er pelagiske. Gyting fra april til august er rapportert i Nordsjøen, og januar–august i Middelhavet.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109349",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_glasstunge": {
    "latin": "Buglossidium luteum",
    "size": "Opptil 13 cm",
    "distribution": "Kystfarvann fra Angola til Kattegat og Middelhavet; sjelden i Norge.",
    "biologySource": "https://snl.no/glasstunge",
    "distributionSource": "https://snl.no/glasstunge",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11836"
    },
    "diet": "Bunndyr, særlig små krepsdyr, muslinger og børstemark.",
    "dietSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=724&genusname=Buglossidium&speciesname=luteum",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 13 år (FishBase).",
    "lifespanSource": "https://fishbase.se/summary/Buglossidium-luteum",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyting er rapportert i februar i Middelhavet, om våren i Biscayabukta og i juli–august i Nordsjøen, vestlige Engelske kanal og vest for Irland.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?epi=141&id=109770",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_gressgylte": {
    "latin": "Centrolabrus exoletus",
    "size": "Opptil 18 cm",
    "lifespan": "Opptil 8 år",
    "distribution": "Europeisk kyst fra Portugal til Norge, sparsomt nord til rundt 64° N; også påvist ved Grønland.",
    "biologySource": "https://snl.no/gressgylt",
    "distributionSource": "https://snl.no/gressgylt",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/5888"
    },
    "diet": "Små virvelløse dyr.",
    "dietSource": "https://fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=250&genusname=Centrolabrus&speciesname=exoletus",
    "dietSourceLabel": "FishBase",
    "reproduction": "Gyting fra mai til juli er oppgitt i Naturalis' artsomtale.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109592",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_orekyt": {
    "latin": "Phoxinus phoxinus",
    "size": "Vanligvis 8–10 cm; opptil 12 cm",
    "distribution": "Europa og Nord-Asia; naturlig blant annet på Østlandet og i deler av Trøndelag og Nord-Norge. Menneskeskapt spredning har ført arten til alle norske fylker.",
    "diet": "Insektlarver og krepsdyr.",
    "biologySource": "https://snl.no/%C3%B8rekyt",
    "distributionSource": "https://snl.no/%C3%B8rekyt",
    "sourceLabel": "Store norske leksikon",
    "sizeSource": "https://lille.snl.no/%C3%B8rekyt",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/18721"
    },
    "lifespan": "FishBase oppgir maksimalt rapportert alder på 11 år, men påpeker at flere arter er blitt sammenblandet under dette artsnavnet. Verdien må tolkes med dette forbeholdet.",
    "lifespanSource": "https://www.fishbase.se/summary/phoxinus-phoxinus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Sommergyting. Hannene utvikler en fargerik gytedrakt med metallisk grønnfarge og rødlige partier. Artsavgrensningen innen slekten Phoxinus har vært revidert.",
    "reproductionSource": "https://lille.snl.no/%C3%B8rekyt",
    "reproductionSourceLabel": "Lille norske leksikon"
  },
  "emne_fauna_brasme": {
    "latin": "Abramis brama",
    "size": "Vanligvis under 1,5 kg i Norge; opptil 5 kg",
    "distribution": "Store deler av Mellom-Europa og Sverige; i Norge særlig sørøstlige lavlandsvassdrag.",
    "diet": "Dyreplankton som yngel; senere insektlarver, muslinger og snegler.",
    "biologySource": "https://snl.no/brasme",
    "distributionSource": "https://snl.no/brasme",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/13695"
    },
    "lifespan": "Maksimalt rapportert alder: 23 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/FieldGuide/FieldGuideSummary.php?c_code=795&genusname=Abramis&speciesname=brama",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter om våren når vannet har nådd omtrent 14 °C.",
    "reproductionSource": "https://snl.no/brasme",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_gullbust": {
    "latin": "Leuciscus leuciscus",
    "size": "Rapportert opptil 40 cm",
    "diet": "Hovedsakelig vanninsekter og krepsdyr.",
    "distribution": "Europa og Asia; i Norge særlig vassdragene rundt Oslofjorden.",
    "biologySource": "https://snl.no/gullbust",
    "distributionSource": "https://snl.no/gullbust",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/6885"
    },
    "lifespan": "Maksimalt rapportert alder: 16 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/FieldGuide/FieldGuideSummary.php?GenusName=Leuciscus&SpeciesName=leuciscus&print=&sps=",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter i rennende vann om våren, ved en vanntemperatur på omkring 15 °C ifølge Store norske leksikon.",
    "reproductionSource": "https://snl.no/gullbust",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_kanadaroye": {
    "latin": "Salvelinus namaycush",
    "size": "Kan overstige 45 kg",
    "distribution": "Naturlig i Nord-Amerika; innført i enkelte norske vassdrag. Foretrekker store, kalde innsjøer og oppholder seg ofte dypt.",
    "diet": "Plankton og vanninsekter som ung; senere fisk.",
    "biologySource": "https://snl.no/kanadar%C3%B8ye",
    "distributionSource": "https://snl.no/kanadar%C3%B8ye",
    "sourceLabel": "Store norske leksikon",
    "alien": {
      "code": "HI",
      "label": "Høy risiko",
      "year": 2023,
      "area": "Fastlands-Norge med havområder",
      "source": "https://lister.artsdatabanken.no/fremmedartslista/2023/2003"
    },
    "lifespan": "Maksimalt rapportert alder: 50 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Salvelinus-namaycush.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter vanligvis om høsten over steinete innsjøbunn. Eggene synker ned mellom steiner og utvikles gjennom vinteren; kanadiske kilder oppgir inkubasjonstid på fire–fem måneder.",
    "reproductionSource": "https://www.dfo-mpo.gc.ca/species-especes/profiles-profils/lake-trout-touladi-eng.html",
    "reproductionSourceLabel": "Fisheries and Oceans Canada"
  },
  "emne_fauna_pukkellaks": {
    "latin": "Oncorhynchus gorbuscha",
    "size": "Typisk rundt 1,5 kg",
    "lifespan": "2 år; dør etter gyting",
    "distribution": "Naturlig i nordlige Stillehavet; introdusert i Russland mot Atlanterhavet og spredt til Norge.",
    "diet": "I havet blant annet tanglopper, krill og småfisk. Slutter å spise under gytevandringen i elva.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/pukkellaks",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/pukkellaks",
    "sourceLabel": "Havforskningsinstituttet",
    "alien": {
      "code": "SE",
      "label": "Svært høy risiko",
      "year": 2023,
      "area": "Fastlands-Norge med havområder",
      "source": "https://lister.artsdatabanken.no/fremmedartslista/2023/1909"
    },
    "reproduction": "Gyter i elver og bekker fra sensommer til høst. Eggene klekkes tidlig neste vår. Alle voksne individer dør etter gyting.",
    "reproductionSource": "https://snl.no/pukkellaks",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_blaakveite": {
    "latin": "Reinhardtius hippoglossoides",
    "size": "Opptil 120 cm / 20 kg",
    "lifespan": "Trolig over 30 år",
    "distribution": "Nordøstarktisk bestand: eggakanten til Frans Josefs land og dypere deler av Barentshavet.",
    "diet": "Fisk, blekksprut og reker; større individer spiser mer torsk og hyse, samt fiskeavfall.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/nordostarktisk-blakveite",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/nordostarktisk-blakveite",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/21334"
    },
    "reproduction": "Nordøstarktisk blåkveite gyter hovedsakelig om høsten og vinteren langs eggakanten mellom 70 og 75 grader nord, på omtrent 500–800 meters dyp.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/nordostarktisk-blakveite",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_blaalange": {
    "latin": "Molva dypterygia",
    "size": "Opptil 1,5 m / 15 kg",
    "lifespan": "Minst 30 år",
    "distribution": "Fra Marokko til Island, Nordsjøen, Skagerrak og sørvestlige Barentshavet; også Middelhavet og vestlige Nord-Atlanteren. Vanligst på 350–500 m dyp.",
    "diet": "Fisk.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/blalange",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/blalange",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "EN",
      "label": "Sterkt truet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/10651"
    },
    "reproduction": "Danner konsentrerte gyteansamlinger. Langs Storegga foregår gytingen i mai–juni på 350–700 meters dyp; sesong og dyp varierer mellom gyteområder.",
    "reproductionSource": "https://www.hi.no/hi/nettrapporter/rapport-fra-havforskningen-2021-41",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://www.hi.no/hi/temasider/arter/blalange"
  },
  "emne_fauna_habrann": {
    "latin": "Lamna nasus",
    "size": "Over 3 m / 150–200 kg",
    "lifespan": "Antatt rundt 30 år",
    "distribution": "Nord-Atlanteren og Middelhavet; langs norskekysten til sørøstlige Barentshavet. Jakter ofte nær overflaten, men kan trekke dypere om vinteren.",
    "diet": "Stimfisk, andre fisker og blekksprut.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/habrann",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/habrann",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "VU",
      "label": "Sårbar",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/8463"
    },
    "reproduction": "Føder levende unger uten morkake. Fostrene får næring fra ubefruktede egg som moren produserer (oofagi). Kull på 1–5 unger, oftest fire, er rapportert.",
    "reproductionSource": "https://www.fishbase.org/Summary/Lamna-nasus",
    "reproductionSourceLabel": "FishBase",
    "reproductionSource2": "https://www.cms.int/species/lamna-nasus"
  }
,

  "emne_fauna_haagjel": {
    "latin": "Galeus melastomus",
    "size": "Opptil 90 cm",
    "distribution": "Sør- og Vestlandet, sjeldnere nordover; også sørvestlige europeiske farvann og Middelhavet. Finnes særlig ved kontinentalskråningen på 180–700 m dyp.",
    "diet": "Småfisk og bunndyr.",
    "biologySource": "https://snl.no/h%C3%A5gjel",
    "distributionSource": "https://snl.no/h%C3%A5gjel",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/19812"
    },
    "lifespan": "Levealderen er ukjent; Havforskningsinstituttet anslår 10–15 år.",
    "lifespanSource": "https://www.hi.no/en/hi/temasider/species/blackmouth-catshark",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "reproduction": "Indre befruktning og egglegging. Eggkapslene er omkring 5–6 cm lange og mangler slyngtråder i hjørnene.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/hagjel",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_hakjerring": {
    "latin": "Somniosus microcephalus",
    "size": "Opptil 7 m; gjennomsnitt rundt 3,5 m og 300 kg",
    "lifespan": "Godt over 100 år, muligens flere hundre",
    "distribution": "Nord-Atlanteren og Arktis; langs store deler av norskekysten. Forekommer fra overflaten til 1200 m dyp.",
    "diet": "Fisk og andre dyr, også åtsler.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/hakjerring",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/hakjerring",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "NT",
      "label": "Nær truet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/31034"
    },
    "reproduction": "Føder levende unger. En studie fra 2020 estimerte lengden ved 50 % kjønnsmodning til 2,84 m for hanner og 4,19 m for hunner. Kullstørrelse og drektighet er fortsatt usikre; beregninger av antall unger er ikke bekreftet ved fødselsobservasjoner.",
    "reproductionSource": "https://pubmed.ncbi.nlm.nih.gov/33027263/",
    "reproductionSourceLabel": "Nielsen mfl. (2020), PLOS ONE",
    "reproductionSource2": "https://pubmed.ncbi.nlm.nih.gov/32792058/"
  },
  "emne_fauna_knurr": {
    "latin": "Eutrigla gurnardus",
    "size": "Opptil 45 cm; sjelden over 30 cm i våre farvann",
    "distribution": "Middelhavet til Finnmark og Island; særlig vanlig i Nordsjøen. Finnes på 10–150 m dyp, ofte på mudder- og skjellbunn.",
    "diet": "Bunnlevende næringsdyr.",
    "biologySource": "https://snl.no/knurr",
    "distributionSource": "https://snl.no/knurr",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/5509"
    },
    "lifespan": "Maksimal alder er estimert til 15–16 år i franske atlanterhavsområder; lavere aldersestimater er rapportert fra Middelhavet.",
    "lifespanSource": "https://cris.unibo.it/handle/11585/597996",
    "lifespanSourceLabel": "Vallisneri mfl. (2017)",
    "reproduction": "Gyting fra februar til juni og forekomst av egg fra mars til august er rapportert i FishBases artsoversikt. Sesongen kan variere geografisk.",
    "reproductionSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=833&genusname=Eutrigla&speciesname=gurnardus",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_kolmule": {
    "latin": "Micromesistius poutassou",
    "size": "Sjelden over 50 cm eller 800 g",
    "distribution": "Nordlige Atlanterhav og Middelhavet; vanlig i norske fjorder, særlig på 100–600 m dyp.",
    "diet": "Krill, amfipoder og småfisk; større individer spiser mer fisk, også mindre kolmuler.",
    "biologySource": "https://snl.no/kolmule",
    "distributionSource": "https://snl.no/kolmule",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/14595"
    },
    "lifespan": "Opptil 20 år, men sjelden mer enn 10 år.",
    "lifespanSource": "https://www.hi.no/hi/temasider/arter/kolmule",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "reproduction": "Voksne fisk vandrer om vinteren til gyteområder vest for De britiske øyer. Larvene kan transporteres både nordover mot Norskehavet og sørover til Biscayabukta.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/kolmule",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_kveite": {
    "latin": "Hippoglossus hippoglossus",
    "size": "Hunner opptil 3 m / 300 kg; hanner over 1,5 m / 50 kg",
    "lifespan": "Dokumentert opptil ca. 38 år; anslått maksimum ca. 50 år. Hunner lever lenger enn hanner.",
    "distribution": "Begge sider av Nord-Atlanteren, fra nordamerikanske farvann til Arktis og Biscaya.",
    "diet": "Bunnfisk, stimfisk og blekksprut.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/atlantisk-kveite",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/atlantisk-kveite",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/17199"
    },
    "reproduction": "Store hunner kan produsere flere millioner egg; eggdiameteren er omkring 3,0–3,5 mm.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/atlantisk-kveite",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_lodde": {
    "latin": "Mallotus villosus",
    "size": "Sjelden over 20 cm / 50 g",
    "lifespan": "Sjelden over 5 år; dør normalt etter gyting",
    "distribution": "Bestander ved Newfoundland, Grønland, Island, Beringhavet og Barentshavet; i Norge også enkelte fjorder sør til Trøndelag.",
    "diet": "Dyreplankton, blant annet krill og raudåte.",
    "biologySource": "https://snl.no/lodde",
    "distributionSource": "https://snl.no/lodde",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/12860"
    },
    "reproduction": "I Barentshavsområdet gyter lodda på sand-, singel- og grusbunn langs kysten av Troms, Finnmark og Kola, vanligvis på 20–90 meters dyp. De fleste individene dør etter gyting.",
    "reproductionSource": "https://www.hi.no/en/hi/nettrapporter/rapport-fra-havforskningen-2021-26",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_lomre": {
    "latin": "Microstomus kitt",
    "size": "Opptil 65 cm / 3 kg",
    "distribution": "Fra Kvitsjøen og Island til Biscaya, men ikke Østersjøen; særlig hardbunn i taresonen.",
    "diet": "Reker, mark og muslinger.",
    "biologySource": "https://snl.no/lomre",
    "distributionSource": "https://snl.no/lomre",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/19753"
    },
    "lifespan": "Maksimalt rapportert alder: 23 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/Microstomus-kitt",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyteområdene ligger på omkring 40–100 meters dyp. Gytingen starter tidligere i sørlige områder.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/lomre",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_lyr": {
    "latin": "Pollachius pollachius",
    "size": "Vanligvis opptil 80 cm; maksimum 130 cm",
    "distribution": "Østlige Nord-Atlanterhav fra vestlige Middelhavet til Finnmark; sjelden nord for Helgeland.",
    "diet": "Stimfisk og krepsdyr.",
    "biologySource": "https://snl.no/lyr",
    "distributionSource": "https://snl.no/lyr",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/3865"
    },
    "lifespan": "Levetid opptil 13 år ifølge Havforskningsinstituttet.",
    "lifespanSource": "https://www.hi.no/hi/temasider/arter/lyr",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "reproduction": "I norske farvann og Nordsjøen foregår gytingen i mars–april.",
    "reproductionSource": "https://www.hi.no/hi/nettrapporter/rapport-fra-havforskningen-2020-20",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_lysing": {
    "latin": "Merluccius merluccius",
    "size": "Opptil 140 cm",
    "lifespan": "12 år (oppgitt av HI; aldersbestemmelse er vanskelig)",
    "distribution": "Mauritania til Island og Nord-Norge, også Nordsjøen og Middelhavet; 30–600 m dyp.",
    "diet": "Fisk som sei, sild og kolmule, samt reker og krill. Spiser også artsfrender, i varierende grad.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/lysing",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/lysing",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/2589"
    },
    "reproduction": "Gyteområder finnes langs sokkelen vest for De britiske øyer og Frankrike, i nordlige Nordsjøen og i fjorder langs Sør- og Vestlandet.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/lysing",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_makrellstorje": {
    "latin": "Thunnus thynnus",
    "size": "Omkring 4,5 m; rapportert vekt opptil 680 kg",
    "lifespan": "Registrert opptil 40 år",
    "distribution": "Atlanterhavet; gyteområder blant annet i Middelhavet og Mexicogolfen. Langs norskekysten særlig juli–september, enkelte år til Finnmark.",
    "diet": "Stimfisk, blekksprut og krepsdyr.",
    "biologySource": "https://snl.no/makrellst%C3%B8rje",
    "distributionSource": "https://snl.no/makrellst%C3%B8rje",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/5039"
    },
    "reproduction": "Den østlige bestanden gyter i mai–juni hovedsakelig i Middelhavet. Den vestlige bestanden har gyteområder blant annet i Mexicogolfen.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/makrellstorje",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_piggha": {
    "latin": "Squalus acanthias",
    "size": "Opptil 123 cm",
    "lifespan": "25 år (oppgitt av HI)",
    "distribution": "Tempererte havområder; i Nordøst-Atlanteren fra Biscaya til Barentshavet.",
    "diet": "Unge individer spiser mye dyreplankton, også geléplankton; voksne tar blant annet sild, torskefisk, blekksprut og krepsdyr.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/piggha",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/piggha",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "VU",
      "label": "Sårbar",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/12133"
    },
    "reproduction": "Føder levende unger etter en drektighet på omkring to år. Havforskningsinstituttet oppgir kull på 7–20 unger.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/piggha",
    "reproductionSourceLabel": "Havforskningsinstituttet",
    "reproductionSource2": "https://www.hi.no/hi/nyheter/2024/oktober/gravide-haier-er-mer-aktive-om-vinteren"
  },
  "emne_fauna_polartorsk": {
    "latin": "Boreogadus saida",
    "size": "Vanligvis ca. 25 cm; sjelden over 40 cm",
    "lifespan": "Sjelden over 7 år",
    "distribution": "Rundt Polhavet, blant annet Barentshavet og Porsangerfjorden. Mest på 0–400 m i kaldt vann, ofte nær iskanten.",
    "biologySource": "https://snl.no/polartorsk",
    "distributionSource": "https://snl.no/polartorsk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "EN",
      "label": "Sterkt truet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/6475"
    },
    "diet": "Hovedsakelig større dyreplankton; unge individer spiser blant annet hoppekreps.",
    "dietSource": "https://www.hi.no/hi/temasider/arter/polartorsk",
    "dietSourceLabel": "Havforskningsinstituttet",
    "reproduction": "Gyter om vinteren under havisen, særlig i sørøstlige Barentshavet; gyting øst for Svalbard antas også å forekomme.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/polartorsk",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_grasteinbit": {
    "latin": "Anarhichas lupus",
    "size": "Opptil 125 cm / 20 kg",
    "lifespan": "20–25 år",
    "distribution": "Barentshavet, norskekysten og Nordsjøen; mer kystnær og stasjonær enn de andre steinbitartene.",
    "diet": "Bunndyr med harde skall, blant annet kråkeboller og krabber.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/steinbit",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/steinbit",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/16389"
    },
    "reproduction": "Gyteområdene ligger kystnært, blant annet i fjorder på 50–150 meters dyp. Eggene samles i en sammenhengende masse på steinbunnen.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/steinbit",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_flekksteinbit": {
    "latin": "Anarhichas minor",
    "size": "Opptil 180 cm / 26 kg",
    "lifespan": "40 år",
    "distribution": "Barentshavet og spredte forekomster sørover til Nordsjøen; lever dypere og vandrer mellom gyte-, beite- og overvintringsområder.",
    "diet": "Pigghuder og bløtdyr; mer fisk med økende alder.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/steinbit",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/steinbit",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11259"
    },
    "reproduction": "Viktige antatte gyteområder ligger i sørvestlige Barentshavet på 300–400 meters dyp. Eggene utvikles i en samlet eggmasse på bunnen.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/steinbit",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_blaasteinbit": {
    "latin": "Anarhichas denticulatus",
    "size": "Opptil 138 cm / 32 kg",
    "lifespan": "16 år (oppgitt av HI)",
    "distribution": "Barentshavet og spredt i Norskehavet; mer pelagisk enn de andre steinbitartene, med lange vandringer mellom sesongområder.",
    "diet": "Pigghuder, muslinger og fisk.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/steinbit",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/steinbit",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/23328"
    },
    "reproduction": "Gyter langs kontinentalskråningen på dyp over 400 meter. Reproduksjonssyklusen antas å strekke seg over to år, og enkelte individer hopper over gyting.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/steinbit",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_svartha": {
    "latin": "Etmopterus spinax",
    "size": "Sjelden over 50 cm",
    "distribution": "Øst-Atlanteren fra Senegal til Island og Nord-Norge, også deler av Middelhavet; norske fjorder og bløtbunn på 150–2500 m. Trekker gjerne dypere om sommeren.",
    "biologySource": "https://snl.no/svarth%C3%A5",
    "distributionSource": "https://snl.no/svarth%C3%A5",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/23384"
    },
    "diet": "Krill, særlig storkrill, samt fisk, blekksprut og andre krepsdyr. Fødesammensetningen endres med alder og størrelse.",
    "dietSource": "https://www.sciencedirect.com/science/article/pii/S0967063722000218",
    "dietSourceLabel": "Deep-Sea Research Part I",
    "lifespan": "Maksimal alder er estimert til 20 år i portugisiske farvann; i Tyrrenhavet er det rapportert estimater på 9 år for hunner og 7 år for hanner.",
    "lifespanSource": "https://www.nature.scot/doc/sharks-and-skates-scotland-report-velvet-belly-lanternshark-etmopterus-spinax",
    "lifespanSourceLabel": "NatureScot",
    "lifespanSource2": "https://pmc.ncbi.nlm.nih.gov/articles/PMC10936796/",
    "reproduction": "Føder levende unger. NatureScot sammenfatter rapporterte kull på 1–21 unger og drektighet omkring tolv måneder, etterfulgt av en omtrent like lang hvileperiode.",
    "reproductionSource": "https://www.nature.scot/doc/sharks-and-skates-scotland-report-velvet-belly-lanternshark-etmopterus-spinax",
    "reproductionSourceLabel": "NatureScot"
  },
  "emne_fauna_snabeluer": {
    "latin": "Sebastes mentella",
    "size": "Opptil 47 cm / 1,3 kg (HI: nordøstarktisk bestand)",
    "lifespan": "Over 70 år (HI)",
    "distribution": "Barentshavet, Svalbard og kontinentalskråningen mot Norskehavet på 400–600 m; pelagiske næringsvandringer i Norskehavet på 300–450 m.",
    "diet": "Smått plankton som ung; større plankton og fisk senere.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/uer/snabeluer",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/uer/snabeluer",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/5049"
    },
    "reproduction": "I Barentshavet og Norskehavet føder arten levende larver på omkring 4–6 mm i mars–april. Yngleområdet ligger langs eggakanten fra Shetland til Tromsøflaket.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/uer/snabeluer",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_sik": {
    "latin": "Coregonus lavaretus",
    "distribution": "Norske innsjøer og elver med svært ulike lokale bestander; enkelte former vandrer ut i brakkvann.",
    "diet": "Plankton eller bunndyr, avhengig av bestand.",
    "biologySource": "https://snl.no/sik",
    "distributionSource": "https://snl.no/sik",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/22944"
    },
    "size": "Opptil 73 cm totallengde rapportert internasjonalt; betydelig variasjon mellom bestander.",
    "sizeSource": "https://www.fishbase.se/FieldGuide/FieldGuideSummary.php?c_code=246&genusname=Coregonus&speciesname=lavaretus",
    "lifespan": "I lite beskattede bestander kan siken bli over 30 år.",
    "lifespanSource": "https://snl.no/sik",
    "lifespanSourceLabel": "Store norske leksikon",
    "reproduction": "Gyter vanligvis i oktober–november, men enkelte bestander gyter om vinteren eller våren. Gyting skjer både i rennende vann og på gytegrunner i innsjøer.",
    "reproductionSource": "https://snl.no/sik",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_harr": {
    "latin": "Thymallus thymallus",
    "size": "Kjønnsmodne individer ofte 300–400 g; sjelden over 1,5 kg",
    "distribution": "Europa øst til Ural; naturlig i blant annet Trysil- og Glommavassdraget, samt vassdrag i Trøndelag, Nordland og Finnmark.",
    "diet": "Insekter, bløtdyr og krepsdyr; små yngel spiser dyreplankton.",
    "biologySource": "https://snl.no/harr",
    "distributionSource": "https://snl.no/harr",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/20114"
    },
    "lifespan": "Maksimalt rapportert alder: 14 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/FieldGuide/FieldGuideSummary.php?c_code=208&genusname=Thymallus&speciesname=thymallus",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Hunnen velger et egnet gytested, og gytingen foregår parvis. Arten kan vandre betydelige avstander i elver for å gyte; opptil 125 km er registrert i Glomma.",
    "reproductionSource": "https://snl.no/harr",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_lagesild": {
    "latin": "Coregonus albula",
    "size": "Vanligvis 20–25 cm ved kjønnsmodning",
    "distribution": "Nord- og Mellom-Europa samt Asia; i Norge særlig sørøstlige vassdrag. Spredt til Pasvik fra utsatt bestand i Finland. Beiter gjerne nær overflaten om natten og trekker dypere om dagen om sommeren.",
    "diet": "Dyreplankton.",
    "biologySource": "https://snl.no/lagesild",
    "distributionSource": "https://snl.no/lagesild",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/8326"
    },
    "lifespan": "Maksimalt rapportert alder: 10 år (internasjonale data).",
    "lifespanSource": "https://fishbase.se/summary/231",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "I Mjøsa vandrer lagesilda om høsten til nedre Gudbrandsdalslågen for å gyte. Dette beskriver den lokale bestanden, ikke alle bestander.",
    "reproductionSource": "https://snl.no/lagesild",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_gjors": {
    "latin": "Sander lucioperca",
    "size": "Opptil 100 cm / 20 kg; i Norge mer vanlig opptil 50 cm / 3–4 kg",
    "distribution": "Øst-Europa; naturlig i Haldenvassdraget, Glomma til Øyeren og Vansjø-Hobølvassdraget. Også utsatt i andre vann.",
    "diet": "Dyreplankton som yngel; senere særlig små, slanke fisk som krøkle, lagesild og laue.",
    "biologySource": "https://snl.no/gj%C3%B8rs",
    "distributionSource": "https://snl.no/gj%C3%B8rs",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/12165"
    },
    "lifespan": "Maksimalt rapportert alder: 17 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=276&genusname=Sander&speciesname=lucioperca",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Hannen lager en gytegrop der hunnen legger eggene.",
    "reproductionSource": "https://snl.no/gj%C3%B8rs",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_hork": {
    "latin": "Gymnocephalus cernuus",
    "size": "Sjelden over 15 cm i Norge; opptil 25 cm andre steder",
    "distribution": "Europa og Sibir; i Norge særlig vassdrag på Østlandet, også brakkvann. Lever hovedsakelig på bløtbunn.",
    "diet": "Virvelløse bunndyr.",
    "biologySource": "https://snl.no/hork",
    "distributionSource": "https://snl.no/hork",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/10460"
    },
    "lifespan": "Maksimalt rapportert alder: 10 år. FishBase bruker artsnavnet Gymnocephalus cernua.",
    "lifespanSource": "https://www.fishbase.se/summary/Gymnocephalus-cernuus",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gytingen foregår om våren og tidlig på sommeren.",
    "reproductionSource": "https://snl.no/hork",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_steinsmett": {
    "latin": "Cottus poecilopus",
    "size": "Opptil 11 cm",
    "distribution": "Eurasia; i Norge blant annet Glomma med sidevassdrag samt Signaldals- og Reisavassdraget. Søker skjul under steiner i rennende vann og langs bredden.",
    "diet": "Bunndyr, også egg og yngel av fisk.",
    "biologySource": "https://snl.no/steinsmett",
    "distributionSource": "https://snl.no/steinsmett",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/12334"
    },
    "lifespan": "Maksimalt rapportert alder: 8 år. FishBase bruker slektsnavnet Alpinocottus for arten og skiller ut enkelte tidligere sammenblandede asiatiske bestander.",
    "lifespanSource": "https://www.fishbase.se/summary/Cottus-poecilopus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Hannen vokter eggene frem til klekking og kan passe egg fra flere hunner. FishBase fører arten under navnet Alpinocottus poecilopus.",
    "reproductionSource": "https://www.fishbase.se/summary/Cottus-poecilopus.html",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_nipigget_stingsild": {
    "latin": "Pungitius pungitius",
    "size": "Oftest opptil 5 cm; sjelden 7–8 cm",
    "distribution": "Trolig vanlig i store deler av Norge; ferskvann, brakkvann og sjø, særlig vegetasjonsrike småvann med få andre fiskearter. Mer knyttet til ferskvann enn trepigget stingsild.",
    "diet": "Små krepsdyr og vanninsekter.",
    "biologySource": "https://snl.no/nipigget_stingsild",
    "distributionSource": "https://snl.no/nipigget_stingsild",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/12920"
    },
    "lifespan": "I en studie av 16 fennoskandiske bestander varierte høyeste registrerte alder mellom 3 og 7 år. Fisk i dammer var i gjennomsnitt eldre enn fisk i innsjøer og marine miljøer.",
    "lifespanSource": "https://doi.org/10.1371/journal.pone.0102660",
    "lifespanSourceLabel": "DeFaveri, Shikano og Merilä (2014), PLOS ONE",
    "reproduction": "Hannen bygger reir, og hunnen legger egg i reiret etter kurtise. Hunner kan legge egg i flere forskjellige reir gjennom sesongen.",
    "reproductionSource": "https://snl.no/nipigget_stingsild",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_regnbueorret": {
    "latin": "Oncorhynchus mykiss",
    "size": "Sjelden over 2 kg i norske ferskvann",
    "distribution": "Naturlig vest i Nord-Amerika; innført i Norge med få selvreproduserende bestander.",
    "diet": "Generalist med bredt fødevalg; kan konkurrere om næring med stedegne laksefisk.",
    "biologySource": "https://lister.artsdatabanken.no/fremmedartslista/2023/1762",
    "distributionSource": "https://lister.artsdatabanken.no/fremmedartslista/2023/1762",
    "sourceLabel": "Artsdatabanken",
    "alien": {
      "code": "HI",
      "label": "Høy risiko",
      "year": 2023,
      "area": "Fastlands-Norge med havområder",
      "source": "https://lister.artsdatabanken.no/fremmedartslista/2023/1762"
    },
    "lifespan": "Maksimalt rapportert alder: 11 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/country/CountrySpeciesSummary.php?c_code=056&genusname=Oncorhynchus&lang=English&speciesname=mykiss",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter vanligvis om våren, i motsetning til vanlig ørret som normalt gyter om høsten. Eggene er mindre enn hos laks og ørret.",
    "reproductionSource": "https://snl.no/regnbue%C3%B8rret",
    "reproductionSourceLabel": "Store norske leksikon"
  }
,

  "emne_fauna_bekkeroye": {
    "latin": "Salvelinus fontinalis",
    "size": "Vanligvis under 1 kg; unntaksvis 4 kg eller mer",
    "distribution": "Naturlig øst i Nord-Amerika; innført i Norge fra 1883. Trives i kalde, klare bekker. En kartlegging i 2018 rapporterte over 200 levedyktige norske bestander.",
    "biologySource": "https://snl.no/bekker%C3%B8ye",
    "distributionSource": "https://snl.no/bekker%C3%B8ye",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1559"
    },
    "alien": {
      "code": "HI",
      "label": "Høy risiko",
      "year": 2023,
      "area": "Fastlands-Norge med havområder",
      "source": "https://lister.artsdatabanken.no/fremmedartslista/2023/2100"
    },
    "diet": "Variert animalsk føde, blant annet insekter, mark, krepsdyr, bløtdyr og fisk.",
    "dietSource": "https://www.fishbase.org/summary/Salvelinus_fontinalis.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 24 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/summary/salvelinus-fontinalis.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter sensommer eller høst, avhengig av breddegrad og temperatur. I bekker brukes grus med tilførsel av oksygenrikt vann; arten kan gyte i flere år.",
    "reproductionSource": "https://animaldiversity.org/accounts/Salvelinus_fontinalis/",
    "reproductionSourceLabel": "Animal Diversity Web",
    "reproductionSource2": "https://www.dnr.state.mn.us/minnaqua/speciesprofile/brooktrout.html"
  },
  "emne_fauna_sandkryper": {
    "latin": "Gobio gobio",
    "size": "Sjelden over 13–15 cm",
    "distribution": "Naturlig i europeiske vassdrag nord til Sør-Sverige; ikke naturlig hjemmehørende i Norge. Registrert i Numedalslågen på 1980-tallet og Nesheimsvatnet på Lista tidlig på 2000-tallet.",
    "biologySource": "https://snl.no/sandkryper",
    "distributionSource": "https://snl.no/sandkryper",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/29476"
    },
    "alien": {
      "code": "SE",
      "label": "Svært høy risiko",
      "year": 2023,
      "area": "Fastlands-Norge med havområder",
      "source": "https://lister.artsdatabanken.no/fremmedartslista/2023/1606"
    },
    "diet": "Insektlarver, bløtdyr og krepsdyr.",
    "dietSource": "https://www.fishbase.org/Ecology/Gobio_gobio",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 8 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=620&genusname=Gobio&speciesname=gobio",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "I lite produktive vassdrag er én gyting per år rapportert, mens individer i mer produktive miljøer kan gyte flere ganger i samme sesong.",
    "reproductionSource": "https://fishbase.se/Reproduction/FishReproSummary.php?GenusName=Gobio&ID=4478&SpeciesName=gobio&stockcode=4676",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_vederbuk": {
    "latin": "Leuciscus idus",
    "size": "Vanligvis 30–40 cm i Norge; opptil 1 m / 8 kg",
    "distribution": "Eurasia; naturlig i sørøstlige norske vassdrag, også utsatt andre steder.",
    "diet": "Insekter, krepsdyr, bløtdyr, fiskeyngel og planter.",
    "biologySource": "https://snl.no/vederbuk",
    "distributionSource": "https://snl.no/vederbuk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/9316"
    },
    "lifespan": "Maksimalt rapportert alder: 29 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/Summary/Leuciscus-idus",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter i april–mai i rennende vann over stein- eller sandbunn.",
    "reproductionSource": "https://snl.no/vederbuk",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_hvitfinnet_steinulke": {
    "latin": "Cottus gobio",
    "size": "Vanligvis ca. 10 cm; opptil 17 cm",
    "distribution": "Opprinnelig kjent i Norge fra Store Le og nedre Haldenvassdraget. Senere funnet i Lierne og Tunnsjøen; innført i Tanavassdraget. Lever ved steinbunn i elver, bekker og innsjøer.",
    "biologySource": "https://snl.no/hvitfinnet_steinulke",
    "distributionSource": "https://snl.no/hvitfinnet_steinulke",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/24524"
    },
    "diet": "Små virvelløse bunndyr, særlig insekter og krepsdyr; også fiskeegg og fiskelarver.",
    "dietSource": "https://www.fishbase.se/Ecology/Cottus_gobio",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 10 år (internasjonale data).",
    "lifespanSource": "https://www.fishbase.se/FieldGuide/FieldGuideSummary.php?c_code=752&genusname=Cottus&speciesname=gobio",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Eggene legges under steiner. Hannen kan vokte flere eggkull samtidig i omkring tre uker.",
    "reproductionSource": "https://fishbase.se/Reproduction/2439",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_karpe": {
    "latin": "Cyprinus carpio",
    "size": "Over 1 m og opptil omkring 40 kg; vanligvis ca. 30 cm",
    "lifespan": "Kan bli over 50 år",
    "distribution": "Forekommer som innført ferskvannsfisk i Norge.",
    "biologySource": "https://snl.no/karpe_-_fisk",
    "distributionSource": "https://snl.no/karpe_-_fisk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/13020"
    },
    "alien": {
      "code": "SE",
      "label": "Svært høy risiko",
      "year": 2023,
      "area": "Fastlands-Norge med havområder",
      "source": "https://lister.artsdatabanken.no/fremmedartslista/2023/1423"
    },
    "diet": "Bunnsøkende alteter; blant annet insekter, krepsdyr, leddormer, bløtdyr, fiskeegg og plantemateriale.",
    "dietSource": "https://animaldiversity.org/accounts/Cyprinus_carpio/",
    "dietSourceLabel": "Animal Diversity Web",
    "reproduction": "Gyter om våren og sommeren når vanntemperaturen når omkring 17–18 °C eller mer. Temperaturkravet kan begrense etablering av selvrekrutterende bestander i Norge.",
    "reproductionSource": "https://snl.no/karpe_-_fisk",
    "reproductionSourceLabel": "Store norske leksikon",
    "reproductionSource2": "https://lille.snl.no/karpe"
  },
  "emne_fauna_piggskate": {
    "latin": "Raja clavata",
    "distribution": "Fra Svartehavet og Middelhavet til Island og Kvitsjøen; norskekysten, på bløtbunn 20–300 m.",
    "size": "Hanner opptil 90 cm; hunner opptil 120 cm",
    "biologySource": "https://snl.no/piggskate",
    "distributionSource": "https://snl.no/piggskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1196"
    },
    "diet": "Bunndyr, særlig krepsdyr, samt fisk.",
    "dietSource": "https://www.fishbase.se/summary/raja-clavata.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 15 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/raja-clavata.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Eggleggende art. Avlange eggkapsler med stive, spisse hjørneutvekster inneholder ett foster hver.",
    "reproductionSource": "https://www.fishbase.se/summary/Raja-clavata",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_kloskate": {
    "latin": "Amblyraja radiata",
    "size": "Opptil 100 cm / 17 kg; hunnene blir størst",
    "distribution": "Nordlige Atlanterhav; vanlig langs norskekysten på sand- og mudderbunn på 20–400 m. Kan også finnes i brakkvann.",
    "diet": "Fisk og krepsdyr.",
    "biologySource": "https://snl.no/kloskate",
    "distributionSource": "https://snl.no/kloskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/19957"
    },
    "lifespan": "Maksimalt rapportert alder: 28 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/2565",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Eggleggende art. Eggkapslenes lengde er rapportert til 3,4–8,9 cm og bredde til 2,3–6,8 cm.",
    "reproductionSource": "https://fishbase.se/summary/SpeciesSummary.php?id=2565&lang=English",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_rundskate": {
    "latin": "Rajella fyllae",
    "distribution": "Kontinentalskråningen i Nord-Atlanteren fra Nova Scotia via Grønland til Barentshavet og sørover til Skagerrak.",
    "size": "Opptil 60 cm",
    "biologySource": "https://snl.no/rundskate",
    "distributionSource": "https://snl.no/rundskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1883"
    },
    "diet": "Bunndyr, særlig virvelløse dyr som hoppekreps, tanglopper og mysider.",
    "dietSource": "https://www.fishbase.se/country/CountrySpeciesSummary.php?c_code=826B&genusname=Rajella&speciesname=fyllae",
    "dietSourceLabel": "FishBase",
    "lifespan": "IUCNs vurdering fra 2020 opplyser at artsbestemte aldersdata manglet. Beregnet generasjonslengde på 11,5 år bygger på en annen skateart og er ikke et mål på maksimal levealder.",
    "lifespanSource": "https://www.researchgate.net/publication/353523440_Rajella_fyllae-Round_Skate_The_IUCN_Red_List_of_Threatened_Species_2020",
    "lifespanSourceLabel": "IUCN (2020)",
    "reproduction": "Eggleggende art. Rapporterte eggkapsler er 3,8–4,2 cm lange og 2,4–2,6 cm brede.",
    "reproductionSource": "https://www.fishbase.se/country/CountrySpeciesSummary.php?c_code=826B&genusname=Rajella&speciesname=fyllae",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_spisskate": {
    "latin": "Dipturus oxyrinchus",
    "size": "Opptil 1,5 m; hunnene blir størst",
    "distribution": "Fra Middelhavet og Nord-Afrika til Færøyene og Finnmark; på bløtbunn, vanligvis dypere enn 200 m.",
    "biologySource": "https://snl.no/spisskate",
    "distributionSource": "https://snl.no/spisskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1505"
    },
    "diet": "Bunndyr, særlig blekksprut og krepsdyr.",
    "dietSource": "https://www.fishbase.se/summary/Dipturus_oxyrinchus.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "I en studie fra Gabèsbukta var eldste aldersbestemte hunn 25 år og hann 22 år; beregnet potensiell levealder var henholdsvis omkring 39 og 26 år.",
    "lifespanSource": "https://www.cambridge.org/core/journals/journal-of-the-marine-biological-association-of-the-united-kingdom/article/abs/age-growth-longevity-mortality-and-reproductive-biology-of-dipturus-oxyrinchus-chondrichthyes-rajidae-off-the-gulf-of-gabes-southern-tunisia-central-mediterranean/31EBBB098ECA94366ADBC90EE8A28403",
    "lifespanSourceLabel": "Journal of the Marine Biological Association of the United Kingdom",
    "reproduction": "Eggleggende art. Egglegging fra februar til mai er rapportert, men i Middelhavet kan reproduksjonsaktivitet forekomme gjennom hele året. Eggkapslene er omkring 10–15 cm lange.",
    "reproductionSource": "https://www.nature.scot/doc/sharks-and-skates-scotland-report-longnosed-skate-dipturus-oxyrinchus",
    "reproductionSourceLabel": "NatureScot"
  },
  "emne_fauna_svartskate": {
    "latin": "Dipturus nidarosiensis",
    "size": "Opptil 2 m; hunnene blir størst",
    "distribution": "Dypt vann i nordlige Atlanterhav; kjent fra blant annet Trondheimsfjorden. Utbredelsen er dårlig kartlagt; rapporter fra Middelhavet er usikre.",
    "biologySource": "https://snl.no/svartskate",
    "distributionSource": "https://snl.no/svartskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "VU",
      "label": "Sårbar",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/8661"
    },
    "diet": "Bunndyr, særlig virvelløse dyr og småfisk.",
    "dietSource": "https://www.fishbase.se/summary/Dipturus_nidarosiensis.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Eldste aldersbestemte hunn og hann i en undersøkelse fra det sentrale og vestlige Middelhavet ble begge estimert til 12 år. Foreløpige aldersdata, ikke en absolutt artsgrense.",
    "lifespanSource": "https://www.mdpi.com/2075-1729/11/9/871",
    "lifespanSourceLabel": "Life (2021)",
    "reproduction": "Eggleggende art. Rapporterte eggkapsler er 18,2–26 cm lange og 9,2–11,3 cm brede.",
    "reproductionSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=752&genusname=Dipturus&speciesname=nidarosiensis",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_gulringskate": {
    "latin": "Dipturus batis",
    "distribution": "Nordøst-Atlantisk art; norsk forekomst var ikke dokumentert i rødlistevurderingen fra 2021.",
    "biologySource": "https://lister.artsdatabanken.no/rodlisteforarter/2021/34844",
    "distributionSource": "https://lister.artsdatabanken.no/rodlisteforarter/2021/34844",
    "sourceLabel": "Artsdatabanken",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/34844"
    },
    "size": "Minst 143 cm totallengde dokumentert for arten etter oppdelingen av det tidligere artskomplekset.",
    "sizeSource": "https://www.fisheriesireland.ie/fish-species/common-skate-species-complex",
    "diet": "I en studie fra Keltiske hav dominerte reker hos små umodne individer, krabber hos mellomstore og fisk hos store kjønnsmodne individer. Studien brukte navnet Dipturus cf. flossada.",
    "dietSource": "https://pubmed.ncbi.nlm.nih.gov/32447756/",
    "dietSourceLabel": "Journal of Fish Biology",
    "lifespan": "Langlivet og saktevoksende. Sikker artsbestemt maksimalalder ikke fastslått i den konsulterte NatureScot-omtalen; historiske data kan omfatte storskate (Dipturus intermedius).",
    "lifespanSource": "https://www.nature.scot/doc/sharks-and-skates-scotland-report-common-blue-skate-dipturus-batis",
    "lifespanSourceLabel": "NatureScot",
    "reproduction": "NatureScot oppgir kjønnsmodning ved omkring 115 cm hos hanner og 123 cm hos hunner, og eggkapsler på omkring 20–25 cm. Historiske data for det tidligere skatekomplekset må tolkes med taksonomisk forbehold.",
    "reproductionSource": "https://www.nature.scot/doc/sharks-and-skates-scotland-report-common-blue-skate-dipturus-batis",
    "reproductionSourceLabel": "NatureScot"
  },
  "emne_fauna_storskate": {
    "latin": "Dipturus intermedius",
    "size": "Opptil 2,4 m / 100 kg",
    "distribution": "Nordøstlige Atlanterhav; svært sjelden i norske farvann. Forekommer på bløtbunn omkring 100–200 m dyp.",
    "diet": "Hovedsakelig fisk, også andre skater.",
    "biologySource": "https://snl.no/storskate",
    "distributionSource": "https://snl.no/storskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "CR",
      "label": "Kritisk truet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/28490"
    },
    "lifespan": "Aldersestimater over 40 år for de største individene i en studie av arten; basert på vekstmodellering, ikke en fastslått maksimal levealder.",
    "lifespanSource": "https://pure.uhi.ac.uk/en/publications/age-and-growth-of-the-critically-endangered-flapper-skateidipturu/",
    "lifespanSourceLabel": "University of the Highlands and Islands",
    "reproduction": "Kjønnsmodning omkring 15–20 år er estimert i forskning sammenstilt av NatureScot. Eggleggingen er særlig konsentrert om vinteren, og utvikling i kapslene kan ta opptil 18 måneder.",
    "reproductionSource": "https://www.nature.scot/doc/sharks-and-skates-scotland-report-flapper-skate-dipturus-intermedius",
    "reproductionSourceLabel": "NatureScot"
  },
  "emne_fauna_vanlig_ulke": {
    "latin": "Myoxocephalus scorpius",
    "distribution": "Nordlige Atlanterhav fra Biscaya til Svalbard og Karahavet; langs norskekysten ofte 0–25 m, i nord ned til 250 m. Forekommer på ulike bunntyper.",
    "diet": "Småfisk, krepsdyr og børstemark.",
    "biologySource": "https://snl.no/vanlig_ulke",
    "distributionSource": "https://snl.no/vanlig_ulke",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/13492"
    },
    "size": "Opptil 90 cm.",
    "sizeSource": "https://snl.no/vanlig_ulke",
    "lifespan": "Maksimalt rapportert alder: 18 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/1329",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyting fra desember til mars ifølge Naturalis. Eggene legges i klaser mellom steiner og voktes av hannen; larvene lever pelagisk.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?epi=141&id=109947",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_dvergulke": {
    "latin": "Taurulus bubalis",
    "size": "Opptil 17 cm",
    "distribution": "Fra Biscaya til Murmansk og lokalt i Middelhavet; langs hele norskekysten fra fjæra til 30 m dyp.",
    "biologySource": "https://snl.no/dvergulke",
    "distributionSource": "https://snl.no/dvergulke",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/7937"
    },
    "diet": "Hovedsakelig krepsdyr, men også bløtdyr, fisk og børstemark.",
    "dietSource": "https://pmc.ncbi.nlm.nih.gov/articles/PMC9587380/",
    "dietSourceLabel": "Wellcome Open Research",
    "lifespan": "Levealder oppgitt til fire år i Sussex IFCAs artsveileder fra 2021 (s. 49); ikke angitt som absolutt artsmaksimum.",
    "lifespanSource": "https://secure.toolkitfiles.co.uk/clients/34087/sitedata/files/Conservation-Research/SFS-ID-Guide.pdf#page=49",
    "lifespanSourceLabel": "Sussex IFCA",
    "reproduction": "Gyting fra februar til april ifølge Naturalis. Egg legges i små klaser på beskyttede steder, for eksempel i steinsprekker eller blant alger.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109948",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_hornulke": {
    "latin": "Myoxocephalus quadricornis",
    "size": "Opptil 10 cm i Mjøsa, 35 cm i Østersjøen og 60 cm ved Alaska",
    "distribution": "Arktiske kyststrøk, nordlige Østersjøen og enkelte innsjøer; i Norge Mjøsa og Store Le.",
    "diet": "Hovedsakelig krepsdyr og fisk.",
    "biologySource": "https://snl.no/hornulke",
    "distributionSource": "https://snl.no/hornulke",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/28848"
    },
    "lifespan": "Maksimalt rapportert alder: 14 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/Summary/Myoxocephalus-quadricornis",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyting på grunt vann. Hannen graver en fordypning i grusen, der eggene legges. Han vokter og ventilerer eggene frem til klekking.",
    "reproductionSource": "https://fishbase.se/summary/SpeciesSummary.php?id=4122&lang=English",
    "reproductionSourceLabel": "FishBase",
    "reproductionSource2": "https://fishbase.se/Reproduction/FishReproSummary.php?GenusName=Myoxocephalus&ID=4122&SpeciesName=quadricornis&StockCode=4318&fc=277"
  },
  "emne_fauna_glattulke": {
    "latin": "Gymnocanthus tricuspis",
    "size": "Opptil 21 cm i Norge; 30 cm ved Grønland",
    "distribution": "Sirkumpolar arktisk art; fåtallig ved Finnmark, vanlig ved Svalbard, 10–240 m dyp.",
    "biologySource": "https://snl.no/glattulke",
    "distributionSource": "https://snl.no/glattulke",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/29290"
    },
    "diet": "Små bunnlevende tanglopper og børstemark.",
    "dietSource": "https://fishbase.se/Ecology/Gymnocanthus_tricuspis",
    "dietSourceLabel": "FishBase",
    "lifespan": "Alder opptil 9 år rapportert fra Tsjuktsjerhavet i litteraturen sammenstilt av Forster mfl. (2020). I Karahavet ble individer på 1+ til 7+ år undersøkt.",
    "lifespanSource": "https://www.sciencedirect.com/science/article/pii/S0967064519302668",
    "lifespanSourceLabel": "Forster mfl. (2020), Deep-Sea Research Part II",
    "lifespanSource2": "https://rio.ksc.ru/zhurnaly/trudy-ksc/seriya-estestvennye-i-gumanitarnye-nauki/?ELEMENT_ID=21547",
    "reproduction": "Gyter fra senhøsten til vinteren. Eggene utvikles ved bunnen; larvene lever i de frie vannmassene.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109942",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_rognkjeks": {
    "latin": "Cyclopterus lumpus",
    "size": "Hunner opptil 60 cm / 10 kg; hanner opptil 30 cm",
    "distribution": "Begge sider av Nord-Atlanteren og Østersjøen; langs hele norskekysten.",
    "lifespan": "Vanligvis 7–8 år",
    "diet": "Plankton, inkludert maneter; ungfisk oppholder seg i tarebeltet det første året.",
    "biologySource": "https://snl.no/rognkjeks",
    "distributionSource": "https://snl.no/rognkjeks",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/2374"
    },
    "reproduction": "Vandrer fra beiteområder i havet til gyteområder langs kysten. Hannen vokter gyteplassen og eggene frem til klekking.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/rognkjeks-rognkall",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_slimaal": {
    "latin": "Myxine glutinosa",
    "distribution": "Nordlige Atlanterhav; vanlig langs norskekysten på mudderbunn fra ca. 30 til 1200 m.",
    "diet": "Blant annet døde og svekkede fisk.",
    "size": "Vanligvis ca. 35 cm; opptil 80 cm",
    "biologySource": "https://snl.no/slim%C3%A5l",
    "distributionSource": "https://snl.no/slim%C3%A5l",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/801"
    },
    "lifespan": "Ukjent maksimal levealder. En kanadisk fiskerifaglig rapport fra 2018 opplyser at total levealder ikke var fastslått.",
    "lifespanSource": "https://publications.gc.ca/collections/collection_2019/mpo-dfo/fs70-7/Fs70-7-2018-048-eng.pdf",
    "lifespanSourceLabel": "Fisheries and Oceans Canada (2018)",
    "reproduction": "Produserer få, store egg. Naturalis oppgir 19–30 egg på 20–25 mm, med grupper av festeutvekster i begge ender av eggskallet.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?epi=141&id=108692",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_havnioye": {
    "latin": "Petromyzon marinus",
    "distribution": "Større norske elver, særlig fra svenskegrensen til Midt-Norge; vandrer mellom ferskvann og hav.",
    "size": "Opptil 1 m / ca. 2,5 kg",
    "diet": "Larver filtrerer alger, bakterier og organisk materiale; voksne lever av blod og vev fra andre fisk.",
    "biologySource": "https://snl.no/havni%C3%B8ye",
    "distributionSource": "https://snl.no/havni%C3%B8ye",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NT",
      "label": "Nær truet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/9067"
    },
    "lifespan": "Larvestadiet varer 4–5 år ifølge Store norske leksikon. Svenske kilder angir 5–8 år som larve og 1–3 år i havet før gyting. Dør etter gyting.",
    "lifespanSource": "https://snl.no/havni%C3%B8ye",
    "lifespanSourceLabel": "Store norske leksikon",
    "lifespanSource2": "https://www.havochvatten.se/arter-och-livsmiljoer/arter-och-naturtyper/havsnejonoga.html",
    "reproduction": "Etter opphold i havet vandrer voksne individer tilbake til vassdrag for å gyte.",
    "reproductionSource": "https://snl.no/havni%C3%B8ye",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_elvenioye": {
    "latin": "Lampetra fluviatilis",
    "size": "Voksne 20–50 cm",
    "sizeSource": "https://lister.artsdatabanken.no/rodlisteforarter/2021/7071",
    "distribution": "Sørøstlige Norge vest til Bergenstraktene; bekker, elver, innsjøer og kystområder.",
    "diet": "Larver filtrerer bakterier og organiske partikler; voksne suger blod og kroppsvæske fra fisk.",
    "biologySource": "https://snl.no/elveni%C3%B8ye",
    "distributionSource": "https://snl.no/elveni%C3%B8ye",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/7071"
    },
    "lifespan": "Larvestadium på 3–5 år, etterfulgt av omkring 1–3 år som voksen. Dør etter gyting.",
    "lifespanSource": "https://snl.no/elveni%C3%B8ye",
    "lifespanSourceLabel": "Store norske leksikon",
    "reproduction": "Etter larvestadiet vandrer individer ut i større vassdrag eller innsjøer og vender tilbake til gyteområder. Voksne individer dør etter gyting.",
    "reproductionSource": "https://snl.no/elveni%C3%B8ye",
    "reproductionSourceLabel": "Store norske leksikon",
    "reproductionSource2": "https://snl.no/ni%C3%B8yer"
  },
  "emne_fauna_bekkenioye": {
    "latin": "Lampetra planeri",
    "size": "Vanligvis 10–20 cm",
    "distribution": "Store deler av Europa; i Norge på Østlandet, Sørlandet og Sørvestlandet. Hele livssyklusen i bekker og øvre elvepartier.",
    "diet": "Larver filtrerer mikroorganismer og organisk materiale; voksne tar ikke til seg næring.",
    "biologySource": "https://snl.no/bekkeni%C3%B8ye",
    "distributionSource": "https://snl.no/bekkeni%C3%B8ye",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/7494"
    },
    "lifespan": "Larvestadiet varer omkring 3–7 år; voksne former gyter og dør deretter.",
    "lifespanSource": "https://www.woodlandtrust.org.uk/trees-woods-and-wildlife/animals/fish/brook-lamprey/",
    "lifespanSourceLabel": "Woodland Trust",
    "lifespanSource2": "https://www.fishbase.se/summary/Lampetra-planeri.html",
    "reproduction": "Etter larvestadiet i bekkesedimentet omdannes individene til kjønnsmodne fisk og vandrer til gyteplassen. Arten blir kjønnsmoden direkte etter omdanningen.",
    "reproductionSource": "https://snl.no/bekkeni%C3%B8ye",
    "reproductionSourceLabel": "Store norske leksikon",
    "reproductionSource2": "https://snl.no/ni%C3%B8yer"
  },
  "emne_fauna_arktisk_nioye": {
    "latin": "Lethenteron camtschaticum",
    "size": "Opptil 63 cm og 200 g (oppgitt i rødlistevurderingen)",
    "sizeSource": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11973",
    "distribution": "Nordlige områder; i Norge dokumentert fra Pasvikelva. Nyere, upubliserte larveobservasjoner fra andre elver i Finnmark er omtalt i SNL; også registrert i Barentshavet.",
    "diet": "Havvandrende individer lever parasittisk på fisk.",
    "biologySource": "https://snl.no/arktisk_ni%C3%B8ye",
    "distributionSource": "https://snl.no/arktisk_ni%C3%B8ye",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "VU",
      "label": "Sårbar (nedgradert)",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11973"
    },
    "lifespan": "Maksimalt rapportert alder: 7 år (FishBase). Anadrome former kan ha omtrent fem år som larve og to år i havet før gyting og død.",
    "lifespanSource": "https://www.fishbase.se/Fieldguide/FieldGuideSummary.php?c_code=578&genusname=Lethenteron&speciesname=camtschaticum",
    "lifespanSourceLabel": "FishBase",
    "lifespanSource2": "https://academic.oup.com/beheco/article/35/6/arae073/7763040",
    "reproduction": "Sjøvandrende former vender tilbake til elver om våren for å gyte og dør deretter. Det finnes også ikke-parasittiske livshistorieformer.",
    "reproductionSource": "https://academic.oup.com/beheco/article/35/6/arae073/7763040",
    "reproductionSourceLabel": "Behavioral Ecology (2024)"
  },
  "emne_fauna_nebbskate": {
    "latin": "Leucoraja fullonica",
    "distribution": "Historisk i Nordøst-Atlanteren fra Madeira og Marokko til Murmanskkysten, på 30–550 m dyp ifølge den norske rødlistevurderingen fra 2021. Nå svært sjelden i Norge, trolig ikke nord for Trondheimsfjorden; oftest dypere enn 200 m ifølge SNL.",
    "size": "Opptil 1,2 m",
    "biologySource": "https://snl.no/nebbskate",
    "distributionSource": "https://lister.artsdatabanken.no/rodlisteforarter/2021/22391",
    "distributionSource2": "https://snl.no/nebbskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "CR",
      "label": "Kritisk truet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/22391"
    },
    "diet": "Ulike bunndyr; trolig med preferanse for fisk.",
    "dietSource": "https://fishbase.se/FieldGuide/FieldGuideSummary.php?GenusName=Leucoraja&SpeciesName=fullonica&print=&sps=",
    "dietSourceLabel": "FishBase",
    "reproduction": "Eggleggende art med rektangulære eggkapsler og spisse hjørneutvekster. Kapslene avsettes på sand- eller mudderbunn.",
    "reproductionSource": "https://ciesm.org/marine/programs/skatesandrays/leucoraja-fullonica/",
    "reproductionSourceLabel": "CIESM"
  },
  "emne_fauna_isskate": {
    "latin": "Amblyraja hyperborea",
    "size": "Under 1 m",
    "distribution": "Kaldt, dypt vann i blant annet Norskehavet og Barentshavet; i Norskehavet 300–2000 m.",
    "biologySource": "https://snl.no/isskate",
    "distributionSource": "https://snl.no/isskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/30506"
    },
    "diet": "Fødesammensetningen er ikke fullt kartlagt. Arten antas å spise ulike bunnlevende organismer.",
    "dietSource": "https://www.dfo-mpo.gc.ca/species-especes/profiles-profils/arcticskate-raieboreale-eng.html",
    "dietSourceLabel": "Fisheries and Oceans Canada",
    "lifespan": "Maksimal levealder er ukjent ifølge den australske fiskerifaglige artsrapporten. Ingen tallfestet maksimalalder registrert.",
    "lifespanSource": "https://www.fish.gov.au/docs/SharkReport/2023_FRDC_Amblyraja_hyperborea_Final.pdf#page=2",
    "lifespanSourceLabel": "Fisheries Research and Development Corporation",
    "reproduction": "Eggleggende art. Egg kan utvikles i polare vannmasser ved temperaturer ned mot 0 °C. En studie fra 2026 identifiserte områder ved Island med gjentatt forekomst av eggkapsler, ungfisk og reproduktivt aktive hunner.",
    "reproductionSource": "https://www.dfo-mpo.gc.ca/species-especes/profiles-profils/arcticskate-raieboreale-eng.html",
    "reproductionSourceLabel": "Fisheries and Oceans Canada",
    "reproductionSource2": "https://link.springer.com/article/10.1007/s00300-026-03545-3"
  },
  "emne_fauna_flekkskate": {
    "latin": "Raja montagui",
    "distribution": "Nordøst-Atlanteren, vanlig utbredelse nord til Shetland; sjelden i norske farvann. Kystnært, ned til ca. 500 m. Ikke egnet for norsk rødlistevurdering i 2021.",
    "diet": "Krepsdyr.",
    "size": "Opptil 100 cm",
    "biologySource": "https://snl.no/flekkskate",
    "distributionSource": "https://snl.no/flekkskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/26070"
    },
    "lifespan": "Maksimalt rapportert alder: 18 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Raja_montagui.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Eggleggende art. Naturalis beskriver egglegging om sommeren og fosterutvikling i kapslene på fem–seks måneder.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=108813",
    "reproductionSourceLabel": "Naturalis"
  }
,

  "emne_fauna_svartkutling": {
    "latin": "Gobius niger",
    "lifespan": "4–5 år",
    "distribution": "Kysten av det østlige Atlanterhavet fra Nord-Afrika til minst Trondheimsfjorden, også Middelhavet, Svartehavet og Østersjøen. På grunt vann over sand, mudder eller stein med alger.",
    "diet": "Krepsdyr, bløtdyr, børstemark og av og til småfisk.",
    "biologySource": "https://artsdatabanken.no/arter/takson/26593/beskrivelse",
    "distributionSource": "https://artsdatabanken.no/arter/takson/26593/beskrivelse",
    "sourceLabel": "Artsdatabanken",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/17714"
    },
    "size": "Opptil 18 cm.",
    "sizeSource": "https://artsdatabanken.no/arter/takson/26593/beskrivelse",
    "reproduction": "Reirhanner gyter i forbindelse med hunnens egglegging. Andre hanner kan forsøke å befrukte eggene ved å snike seg til reiret under paringen.",
    "reproductionSource": "https://artsdatabanken.no/arter/takson/26593/beskrivelse",
    "reproductionSourceLabel": "Artsdatabanken"
  },
  "emne_fauna_mudderkutling": {
    "latin": "Pomatoschistus norvegicus",
    "size": "Ca. 6 cm; opptil 8 cm",
    "distribution": "Øst-Atlanteren fra De britiske øyer til Troms, med enkelte funn i nordlige Middelhavet. Lever typisk på 30–300 m dyp, på mudder, grov sand eller skjellsand.",
    "diet": "Små krepsdyr, blant annet tanglopper og reker.",
    "biologySource": "https://artsdatabanken.no/arter/takson/26587/beskrivelse",
    "distributionSource": "https://artsdatabanken.no/arter/takson/26587/beskrivelse",
    "sourceLabel": "Artsdatabanken",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/13562"
    },
    "lifespan": "En skotsk studie (1981) dokumenterte individer som overlevde til sin tredje sommer. Maksimal levealder ikke angitt i sammendraget.",
    "lifespanSource": "https://onlinelibrary.wiley.com/doi/10.1111/j.1095-8649.1981.tb03836.x",
    "lifespanSourceLabel": "Gibson og Ezzi (1981), Journal of Fish Biology",
    "reproduction": "En hunn kan produsere omkring 1000–4000 egg per kull; større hunner bærer flere egg.",
    "reproductionSource": "https://artsdatabanken.no/arter/takson/26587/beskrivelse",
    "reproductionSourceLabel": "Artsdatabanken"
  },
  "emne_fauna_tangkutling": {
    "latin": "Pomatoschistus flavescens",
    "size": "Opptil 6 cm",
    "lifespan": "Vanligvis ca. 1 år; opptil 2 år lengst nord",
    "distribution": "Kystfarvann fra Portugal til Troms, unntatt Nordsjøen, samt Østersjøen til Åland. Stimer i vannsøylen ved tare og ålegress ned til 20 m; trekker dypere om vinteren.",
    "diet": "Dyreplankton, særlig hoppekreps.",
    "biologySource": "https://artsdatabanken.no/arter/takson/161542/beskrivelse",
    "distributionSource": "https://artsdatabanken.no/arter/takson/161542/beskrivelse",
    "sourceLabel": "Artsdatabanken",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/18498"
    },
    "reproduction": "Hos eggbærende hunner får buken oransje farge i gytesesongen.",
    "reproductionSource": "https://artsdatabanken.no/arter/takson/161542/beskrivelse",
    "reproductionSourceLabel": "Artsdatabanken"
  },
  "emne_fauna_leirkutling": {
    "latin": "Pomatoschistus microps",
    "distribution": "Fra Middelhavet til Sørvestlandet, også Østersjøen; ofte i fjæra og i brakkvann.",
    "diet": "Små krepsdyr.",
    "size": "Opptil 9 cm",
    "biologySource": "https://snl.no/leirkutling",
    "distributionSource": "https://snl.no/leirkutling",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/8456"
    },
    "lifespan": "Maksimalt rapportert alder: 2,6 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Pomatoschistus-microps.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Klebrige egg festes til underlag som skjell, stein eller vannplanter. Hannen vokter eggene frem til klekking og sørger for vanngjennomstrømning.",
    "reproductionSource": "https://www.fishbase.se/Summary/SpeciesSummary.php?NameID=23736",
    "reproductionSourceLabel": "FishBase",
    "reproductionSource2": "https://www.marlin.ac.uk/species/detail/1202"
  },
  "emne_fauna_glasskutling": {
    "latin": "Aphia minuta",
    "distribution": "Fra Marokko til Troms, samt Middelhavet og Svartehavet; nær kysten ned til omkring 80 m.",
    "diet": "Dyreplankton, særlig hoppekreps, mysider og virvelløse larver.",
    "lifespan": "Omtrent ett år; dør etter gyteperioden",
    "biologySource": "https://artsdatabanken.no/arter/takson/26584/beskrivelse",
    "distributionSource": "https://artsdatabanken.no/arter/takson/26584/beskrivelse",
    "sourceLabel": "Artsdatabanken",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/18562"
    },
    "size": "Omtrent 5 cm.",
    "sizeSource": "https://artsdatabanken.no/arter/takson/26584/beskrivelse",
    "reproduction": "Gyter i Norge fra juni til august. Hunnen produserer omkring 3000 egg, som festes til hardt underlag, eksempelvis muslingskall.",
    "reproductionSource": "https://artsdatabanken.no/arter/takson/26584/beskrivelse",
    "reproductionSourceLabel": "Artsdatabanken"
  },
  "emne_fauna_spisshalet_kutling": {
    "latin": "Lesueurigobius friesii",
    "size": "Omtrent 10 cm",
    "lifespan": "Opptil 11 år",
    "distribution": "Skagerrak, Kattegat, vest for De britiske øyer til Spania og Middelhavet; graver ganger i mudder på 10 til over 100 m dyp.",
    "diet": "Børstemark og andre virvelløse bunndyr.",
    "biologySource": "https://artsdatabanken.no/arter/takson/26599/beskrivelse",
    "distributionSource": "https://artsdatabanken.no/arter/takson/26599/beskrivelse",
    "sourceLabel": "Artsdatabanken",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/4724"
    },
    "reproduction": "Gyter fra mai til august og kan gyte flere ganger. Hunnen produserer 3000–11000 egg, som legges i en gang i mudderet og voktes av hannen. Kjønnsmodning ved omkring to år.",
    "reproductionSource": "https://artsdatabanken.no/arter/takson/26599/beskrivelse",
    "reproductionSourceLabel": "Artsdatabanken"
  },
  "emne_fauna_krystallkutling": {
    "latin": "Crystallogobius linearis",
    "size": "Hanner ca. 5 cm; hunner ca. 4 cm",
    "lifespan": "Litt over ett år; dør etter én reproduksjonsrunde",
    "distribution": "Nordøstlige Atlanterhav fra Gibraltar til Lofoten samt nordlige Middelhavet; i frie vannmasser ned til 400 m.",
    "diet": "Dyreplankton.",
    "biologySource": "https://artsdatabanken.no/arter/takson/26582/beskrivelse",
    "distributionSource": "https://artsdatabanken.no/arter/takson/26582/beskrivelse",
    "sourceLabel": "Artsdatabanken",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11826"
    },
    "reproduction": "Gyter fra mai til august på grunnere vann. Hunnen kan legge rundt 700 egg i tomme børstemarkrør; hannen vokter dem frem til klekking. Begge kjønn dør etter sin eneste reproduksjon.",
    "reproductionSource": "https://artsdatabanken.no/arter/takson/26582/beskrivelse",
    "reproductionSourceLabel": "Artsdatabanken"
  },
  "emne_fauna_skolest": {
    "latin": "Coryphaenoides rupestris",
    "lifespan": "Opptil 70 år i Skagerrak",
    "distribution": "Begge sider av Nord-Atlanteren; i Norge særlig Norskerenna, dype fjorder og sokkelområder sør for Vestfjorden. Hovedsakelig nær bunnen, men kan finnes opptil 300 m over den.",
    "biologySource": "https://www.hi.no/hi/temasider/arter/skolest",
    "distributionSource": "https://www.hi.no/hi/temasider/arter/skolest",
    "sourceLabel": "Havforskningsinstituttet",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/29880"
    },
    "size": "Opptil 110 cm totallengde.",
    "sizeSource": "https://www.hi.no/hi/temasider/arter/skolest",
    "diet": "Krepsdyr, særlig reker.",
    "dietSource": "https://www.hi.no/hi/temasider/arter/skolest",
    "dietSourceLabel": "Havforskningsinstituttet",
    "reproduction": "En undersøkelse av bestanden i Norskerenna i Skagerrak fant hovedgyting sent om høsten, trolig med fortsettelse inn i tidlig vinter.",
    "reproductionSource": "https://eurekamag.com/research/017/861/017861082.php",
    "reproductionSourceLabel": "Marine Biology (1990), artikkelsammendrag"
  },
  "emne_fauna_isgalt": {
    "latin": "Macrourus berglax",
    "size": "Opptil 110 cm",
    "distribution": "Kaldt vann på begge sider av Nord-Atlanteren; fra Svalbard og Barentshavet til Bergen, gjerne 100–1000 m dyp.",
    "diet": "Hovedsakelig reker.",
    "biologySource": "https://snl.no/isgalt",
    "distributionSource": "https://snl.no/isgalt",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/27796"
    },
    "lifespan": "FishBase oppgir 25 år som maksimal rapportert alder. En studie fra 2021 har aldersestimater opptil 40 år; estimatene avhenger av aldersbestemmelsesmetoden.",
    "lifespanSource": "https://www.fishbase.org/summary/Macrourus-berglax.html",
    "lifespanSourceLabel": "FishBase",
    "lifespanSource2": "https://onlinelibrary.wiley.com/doi/full/10.1111/jfb.14801",
    "reproduction": "En undersøkelse fra kontinentalskråningen utenfor Nord-Norge rapporterte 2000–71000 egg per eggstokk, avhengig av hunnens vekt. Arten er porsjonsgyter.",
    "reproductionSource": "https://www.researchgate.net/publication/233236644_Reproductive_biology_of_the_roughhead_grenadier_Macrourus_berglaxLacepede_Pisces_Gadiformes_from_the_continental_slope_of_northern_Norway",
    "reproductionSourceLabel": "Eliassen og Falk-Petersen (1985)",
    "reproductionSource2": "https://www.canada.ca/en/environment-climate-change/services/species-risk-public-registry/cosewic-assessments-status-reports/roughhead-grenadier-2018.html"
  },
  "emne_fauna_vassild": {
    "latin": "Argentina silus",
    "size": "Opptil ca. 60 cm",
    "distribution": "Pelagisk på dypt vann langs hele norskekysten og inne i fjordene.",
    "biologySource": "https://snl.no/vassild",
    "distributionSource": "https://snl.no/vassild",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/9052"
    },
    "diet": "Krepsdyr, pilormer, ribbemaneter, blekksprut og småfisk.",
    "dietSource": "https://www.fishbase.se/Ecology/Argentina_silus",
    "dietSourceLabel": "FishBase",
    "lifespan": "Kan bli over 40 år gammel.",
    "lifespanSource": "https://www.hi.no/hi/temasider/arter/vassild",
    "lifespanSourceLabel": "Havforskningsinstituttet",
    "reproduction": "Gytingen skjer i dypere deler av utbredelsesområdet, hovedsakelig om våren, men er registrert over en lengre periode.",
    "reproductionSource": "https://www.hi.no/hi/temasider/arter/vassild",
    "reproductionSourceLabel": "Havforskningsinstituttet"
  },
  "emne_fauna_laksesild": {
    "latin": "Maurolicus muelleri",
    "size": "Vanligvis opptil 7 cm",
    "distribution": "Fra ekvator og Middelhavet til Norskehavet; også lokale gytebestander i dype norske fjorder. Oppholder seg dypt om dagen, ned til 1500 m, og trekker oppover om natten.",
    "biologySource": "https://snl.no/laksesild",
    "distributionSource": "https://snl.no/laksesild",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/1640"
    },
    "diet": "Nesten utelukkende plankton.",
    "dietSource": "https://www.fishbase.se/Ecology/Maurolicus_muelleri",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 3 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Maurolicus-muelleri",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyter vår og sommer nord for 40° N ifølge Naturalis. Omkring 200–500 egg per eggstokkpar er rapportert. Eggene stiger mot overflatelagene.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?id=109126",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_nordlig_lysprikkfisk": {
    "latin": "Benthosema glaciale",
    "size": "Opptil 10,3 cm standardlengde (FishBase)",
    "distribution": "Mesopelagisk i Nord-Atlanteren, inkludert norske fjorder og åpent hav, samt Middelhavet. Genetiske forskjeller mellom fjordbestandene kan henge sammen med fjordtersklenes dybde.",
    "biologySource": "https://www.hi.no/hi/nyheter/2026/juni/undersjoiske-dorstokker-pavirker-genmiksen-hos-tussmorkets-herskarer",
    "distributionSource": "https://www.hi.no/hi/nyheter/2026/juni/undersjoiske-dorstokker-pavirker-genmiksen-hos-tussmorkets-herskarer",
    "sourceLabel": "Havforskningsinstituttet",
    "sizeSource": "https://www.fishbase.se/summary/Benthosema-glaciale.html",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/4748"
    },
    "diet": "Særlig calanoide hoppekreps, også krill og annet dyreplankton; fødesammensetningen varierer mellom havbassenger.",
    "dietSource": "https://www.frontiersin.org/journals/marine-science/articles/10.3389/fmars.2023.1086607/full",
    "dietSourceLabel": "Frontiers in Marine Science",
    "lifespan": "Maksimalt rapportert alder: 8 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Benthosema-glaciale.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "FishBase rapporterer 160–2000 egg per hunn, avhengig av kroppsstørrelse.",
    "reproductionSource": "https://www.fishbase.se/summary/21",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_solvkveite": {
    "latin": "Trachipterus arcticus",
    "distribution": "Østlige Nord-Atlanteren; sjelden, men funnet langs hele norskekysten.",
    "size": "Opptil 3 m",
    "biologySource": "https://snl.no/s%C3%B8lvkveite",
    "distributionSource": "https://snl.no/s%C3%B8lvkveite",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/7348"
    },
    "diet": "Småfisk og blekksprut.",
    "dietSource": "https://www.fishbase.org/summary/3265",
    "dietSourceLabel": "FishBase",
    "lifespan": "Kjønnsmodning ved omkring 14 år er rapportert i FishBase. Dette er alder ved kjønnsmodning, ikke maksimal levealder.",
    "lifespanSource": "https://www.fishbase.se/summary/Trachipterus-arcticus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Reproduksjonen er lite kartlagt. Naturalis oppgir at egg, larver og ungfisk lever pelagisk.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?epi=141&id=109260",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_svart_ringbuk": {
    "latin": "Paraliparis bathybius",
    "size": "Opptil 25 cm",
    "distribution": "Norskehavet dypere enn 600 m og kalde arktiske farvann; både ved bunnen og i dype frie vannmasser.",
    "biologySource": "https://snl.no/svart_ringbuk",
    "distributionSource": "https://snl.no/svart_ringbuk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/5223"
    },
    "diet": "Pelagiske tanglopper, bunnlevende snegler og mysider.",
    "dietSource": "https://fishbase.se/Ecology/Paraliparis_bathybius",
    "dietSourceLabel": "FishBase",
    "reproduction": "Gyting fra juni til september er rapportert; hunner kan produsere opptil 435 egg med diameter omkring 4 mm.",
    "reproductionSource": "https://www.academia.edu/50139143/Atlas_of_the_Barents_Sea_Fishes",
    "reproductionSourceLabel": "IMR/PINRO, Barentshavets fiskeatlas, s. 180"
  },
  "emne_fauna_vanlig_ringbuk": {
    "latin": "Liparis liparis",
    "size": "Opptil 15 cm",
    "distribution": "Langs hele norskekysten og Europas kyster; blant tang og tare og ned til 300 m.",
    "diet": "Alger, bunndyr og fiskeyngel.",
    "biologySource": "https://snl.no/vanlig_ringbuk",
    "distributionSource": "https://snl.no/vanlig_ringbuk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11423"
    },
    "lifespan": "Maksimal levealder oppgitt til 2–3 år i HELCOMs artsomtale, med henvisning til Stein (2010).",
    "lifespanSource": "https://helcom.fi/wp-content/uploads/2025/12/HELCOM-Red-List-Liparis-liparis_II.pdf",
    "lifespanSourceLabel": "HELCOM",
    "reproduction": "Eggene utvikles ved bunnen; larvene er pelagiske. Gyting er rapportert fra desember til mars i sørlige deler av utbredelsen og om våren i nord. Naturalis påpeker taksonomisk usikkerhet i eldre materiale.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?epi=141&id=109962",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_aalekvabbe": {
    "latin": "Zoarces viviparus",
    "size": "Opptil 50 cm; sjelden over 30 cm",
    "distribution": "Fra Den engelske kanal rundt Skandinavia til Kvitsjøen, også Østersjøen; særlig blant tang og ålegress ned til 40 m.",
    "biologySource": "https://snl.no/%C3%A5lekvabbe",
    "distributionSource": "https://snl.no/%C3%A5lekvabbe",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/29213"
    },
    "diet": "Snegler, fjærmygglarver, krepsdyr, fiskeegg og yngel.",
    "dietSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109471",
    "dietSourceLabel": "Naturalis",
    "lifespan": "Maksimalt rapportert alder: 10 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Zoarces-viviparus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Føder levende unger i stedet for å legge egg, en uvanlig reproduksjonsstrategi blant strålefinnefisk.",
    "reproductionSource": "https://snl.no/%C3%A5lekvabbe",
    "reproductionSourceLabel": "Store norske leksikon"
  },
  "emne_fauna_vanlig_aalebrosme": {
    "latin": "Lycodes gracilis",
    "distribution": "Nordlige Atlanterhav, særlig omkring Grønland og Canada, på omtrent 65–1200 m dyp.",
    "diet": "Krepsdyr, blant annet reker og krill.",
    "size": "Vanligvis 25–30 cm; opptil 52 cm",
    "biologySource": "https://snl.no/vanlig_%C3%A5lebrosme",
    "distributionSource": "https://snl.no/vanlig_%C3%A5lebrosme",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/9397"
    },
    "lifespan": "Opptil 7 år ifølge Atlas of the Barents Sea Fishes based on the winter survey.",
    "lifespanSource": "https://www.academia.edu/50139134/Atlas_of_the_Barents_Sea_Fishes_based_on_the_winter_survey",
    "lifespanSourceLabel": "Barentshavets fiskeatlas (s. 156)",
    "reproduction": "Gyter på sensommeren og tidlig om høsten; 50–120 egg med diameter omkring 4,5 mm er rapportert.",
    "reproductionSource": "https://www.academia.edu/50139143/Atlas_of_the_Barents_Sea_Fishes",
    "reproductionSourceLabel": "IMR/PINRO, Barentshavets fiskeatlas, s. 198"
  },
  "emne_fauna_blaakjeft": {
    "latin": "Helicolenus dactylopterus",
    "distribution": "Fra Vest-Afrika til Nord-Norge, særlig på 200–800 m dyp. Lokal reproduksjon i norske farvann er ikke endelig avklart.",
    "biologySource": "https://snl.no/bl%C3%A5kjeft",
    "distributionSource": "https://snl.no/bl%C3%A5kjeft",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/7935"
    },
    "size": "Opptil 50 cm totallengde rapportert; vanlig lengde omkring 25 cm i FishBase.",
    "sizeSource": "https://www.fishbase.se/Country/CountrySpeciesSummary.php?c_code=620B&id=76",
    "diet": "Bunnlevende og pelagiske organismer, blant annet krepsdyr, fisk, blekksprut og pigghuder.",
    "dietSource": "https://www.fishbase.se/Country/CountrySpeciesSummary.php?c_code=300&id=76",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 43 år (FishBase).",
    "lifespanSource": "https://fishbase.se/summary/Helicolenus-dactylopterus",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Embryoene utvikles først i hunnen og frigjøres i flere porsjoner omgitt av en gelémasse. Denne reproduksjonsformen kalles zygopari.",
    "reproductionSource": "https://pubmed.ncbi.nlm.nih.gov/21155792/",
    "reproductionSourceLabel": "Muñoz mfl. (2010), Journal of Fish Biology"
  },
  "emne_fauna_ansjos": {
    "latin": "Engraulis encrasicolus",
    "size": "Opptil 20 cm",
    "distribution": "Fra De britiske øyer til Sør-Afrika, også Middelhavet og Svartehavet. Registrert i Suezkanalen og mot Rødehavet.",
    "biologySource": "https://snl.no/ansjos",
    "distributionSource": "https://snl.no/ansjos",
    "sourceLabel": "Store norske leksikon",
    "localEvidence": {
      "text": "Tokt i desember 2024: anslått biomasse 129 tonn i Oslofjorden (90 % konfidensintervall: 8–276 tonn). Funn i de indre delene av fjorden. Dette er et historisk toktestimat, ikke dagens bestand eller en bestemt besøkslokalitet.",
      "source": "https://www.hi.no/hi/nettrapporter/toktrapport-2025-5"
    },
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/16645"
    },
    "diet": "Dyreplankton, blant annet hoppekreps og tifotkrepslarver. Fødesammensetningen varierer med størrelse og område; fiskeegg og krill er også dokumentert i Adriaterhavet.",
    "dietSource": "https://acta.izor.hr/ojs/index.php/acta/article/view/570",
    "dietSourceLabel": "Acta Adriatica",
    "lifespan": "Maksimalt rapportert alder: 5 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/country/CountrySpeciesSummary.php?c_code=246&genusname=Engraulis&lang=English&speciesname=encrasicolus",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyteaktiviteten er vanligvis størst i de varmere månedene om våren og sommeren.",
    "reproductionSource": "https://www.fishbase.se/Country/CountrySpeciesSummary.php?c_code=191&id=66",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_sardin": {
    "latin": "Sardina pilchardus",
    "size": "Rundt 25 cm",
    "distribution": "Østlige Atlanterhav og Middelhavet, som vist i artens utbredelseskart; lever pelagisk i stimer.",
    "diet": "Dyreplankton.",
    "biologySource": "https://snl.no/sardin",
    "distributionSource": "https://snl.no/sardin",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/23243"
    },
    "lifespan": "Maksimalt rapportert alder: 15 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/country/CountrySpeciesSummary.php?c_code=760&id=1350",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Porsjonsgyter. En studie av bestanden langs Portugal fant gytesesonger på fem–sju måneder med størst aktivitet mellom desember og februar; perioden varierer geografisk og mellom år.",
    "reproductionSource": "https://academic.oup.com/mcf/article/3/1/127/7827976",
    "reproductionSourceLabel": "Marine and Coastal Fisheries (2011)",
    "reproductionSource2": "https://link.springer.com/article/10.1186/s13002-017-0181-8"
  },
  "emne_fauna_lusuer": {
    "latin": "Sebastes viviparus",
    "distribution": "Nordøst-Atlanteren fra Kattegat til Finnmark, rundt Færøyene og Island; vanlig langs norskekysten ned til 450 m.",
    "size": "Opptil omkring 35 cm",
    "biologySource": "https://snl.no/lusuer",
    "distributionSource": "https://www.fishbase.se/summary/Sebastes_viviparus.html",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/20155"
    },
    "diet": "Små krepsdyr og fiskeyngel.",
    "dietSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?id=109920",
    "dietSourceLabel": "Naturalis",
    "lifespan": "Maksimalt rapportert alder: 40 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Sebastes_viviparus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Føder levende larver. Naturalis oppgir larvefrigjøring fra mai til august; tidspunkt for befruktning er ikke angitt.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?id=109920",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_mulle": {
    "latin": "Mullus surmuletus",
    "size": "Opptil 40 cm / ca. 1 kg",
    "distribution": "Middelhavet og farvann fra Kanariøyene til Nordsjøen; jevnlig registrert fra svenskegrensen til Vestland. Bunnlevende stimfisk på sand- og leirbunn.",
    "biologySource": "https://snl.no/mulle",
    "distributionSource": "https://snl.no/mulle",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/25578"
    },
    "diet": "Bunndyr som reker, tanglopper, børstemark og bløtdyr, samt bunnlevende fisk.",
    "dietSource": "https://www.fishbase.se/Ecology/Mullus_surmuletus",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 11 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Mullus_surmuletus.html",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Gyting fra mai til juli er rapportert i FishBase. Egg og larver lever i de frie vannmassene.",
    "reproductionSource": "https://www.fishbase.se/FieldGuide/FieldGuideSummary.php?c_code=792&genusname=Mullus&speciesname=surmuletus",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_sorlig_aalebrosme": {
    "latin": "Lycenchelys sarsii",
    "size": "Opptil 20 cm",
    "distribution": "Kystområder fra Skagerrak til Kolahalvøya samt ved Newfoundland; særlig bløtbunn.",
    "diet": "Børstemark, krepsdyr og muslinger.",
    "biologySource": "https://snl.no/s%C3%B8rlig_%C3%A5lebrosme",
    "distributionSource": "https://snl.no/s%C3%B8rlig_%C3%A5lebrosme",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/27760"
    },
    "lifespan": "Eldste undersøkte individer i Oslofjorden var 6+ år; kjønnsmodning ved 3–5 år. Resultater fra prøver i 1981, publisert i 2005 under navnet Lycenchelys sarsi.",
    "lifespanSource": "https://doi.org/10.1080/17451000510018926",
    "lifespanSourceLabel": "Nash og Geffen (2005), Marine Biology Research",
    "reproduction": "Undersøkelser i Oslofjorden i 1981 tyder på gyting fra april og muligens frem til august. Kjønnsmodning ved ca. 11 cm totallengde og 3–5 år; 20–40 egg per hunn, med plommerike oocytter opptil 5,4 mm. Resultatene gjelder den undersøkte bestanden.",
    "reproductionSource": "https://doi.org/10.1080/17451000510018926",
    "reproductionSourceLabel": "Nash og Geffen (2005)",
    "reproductionSource2": "https://www.researchgate.net/publication/233388973_Aspects_of_the_general_biology_of_Sars%27_eelpoutLycenchelys_sarsiCollett_1871_Pisces_Zoarcidae_in_Oslofjorden_Norway"
  },
  "emne_fauna_skjellbrosme": {
    "latin": "Phycis blennoides",
    "size": "Opptil 110 cm",
    "distribution": "Middelhavet og langs atlanterhavskysten til Færøyene, Island og Norge; bunnlevende på 100–1000 m. Relativt fåtallig i norske farvann.",
    "biologySource": "https://snl.no/skjellbrosme",
    "distributionSource": "https://snl.no/skjellbrosme",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/6342"
    },
    "diet": "Hovedsakelig krepsdyr og fisk.",
    "dietSource": "https://fishbase.se/country/CountrySpeciesSummary.php?c_code=620&id=1340",
    "dietSourceLabel": "FishBase",
    "lifespan": "Maksimalt rapportert alder: 20 år (FishBase).",
    "lifespanSource": "https://www.fishbase.se/summary/Phycis-blennoides",
    "lifespanSourceLabel": "FishBase",
    "reproduction": "Naturalis oppgir gyting om våren og tidlig på sommeren, i Middelhavet fra januar til mai.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109169",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_hvitskate": {
    "latin": "Rajella lintea",
    "size": "Opptil 120 cm",
    "distribution": "Fra Island og Sør-Norge til Middelhavet; bløtbunn på 150–640 m, særlig Norskerenna.",
    "biologySource": "https://snl.no/hvitskate",
    "distributionSource": "https://snl.no/hvitskate",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/21507"
    },
    "diet": "Bunnlevende virvelløse dyr og fisk.",
    "dietSource": "https://fishbase.se/summary/Rajella-lintea",
    "dietSourceLabel": "FishBase",
    "reproduction": "Eggleggende art. Eggkapslene har avlange hjørneutvekster og legges på sand- eller mudderbunn. Hannene blir kjønnsmodne ved omtrent 90 cm totallengde ifølge FishBase.",
    "reproductionSource": "https://www.fishbase.org/summary/SpeciesSummary.php?id=6422&lang=English",
    "reproductionSourceLabel": "FishBase"
  }
,

  "emne_fauna_liten_laksetobis": {
    "latin": "Arctozenus risso",
    "size": "6–33 cm registrert i Barentshavet",
    "sizeSource": "https://lister.artsdatabanken.no/rodlisteforarter/2021/3852",
    "distribution": "Tempererte og tropiske hav; fra overflaten til 700 m. Yngel kan føres nordover til Lofoten og Vesterålen.",
    "biologySource": "https://snl.no/laksetobiser",
    "distributionSource": "https://snl.no/laksetobiser",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/3852"
    },
    "diet": "Fisk, reker, krill, fiskelarver og krepsdyrlarver er dokumentert i internasjonale undersøkelser.",
    "dietSource": "https://fishbase.se/TrophicEco/FoodItemsList.php?genus=Arctozenus&species=risso&vstockcode=7297",
    "dietSourceLabel": "FishBase",
    "lifespan": "Aldersdata mangler ifølge det arktiske fiskeatlaset; maksimal levealder er ikke angitt.",
    "lifespanSource": "https://oaarchive.arctic-council.org/bitstreams/a6c8df1b-73a8-4df8-834f-1d0d70422eea/download#page=108",
    "lifespanSourceLabel": "Arktisk fiskeatlas, s. 98",
    "reproduction": "En studie av to voksne individer fanget ved Flemish Cap i 2016 påviste både modnende eggstokker og testikler hos begge individene, som bekrefter samtidig hermafroditisme.",
    "reproductionSource": "https://pubmed.ncbi.nlm.nih.gov/32985683/",
    "reproductionSourceLabel": "Devine og Van Guelpen (2021), Journal of Fish Biology"
  },
  "emne_fauna_krokulke": {
    "latin": "Artediellus atlanticus",
    "size": "Opptil 15 cm",
    "sizeSource": "https://www.fishbase.se/summary/Artediellus-atlanticus.html",
    "distribution": "På begge sider av nordlige Atlanterhav, langs hele norskekysten på bløtbunn på 35–900 m dyp.",
    "biologySource": "https://snl.no/krokulke",
    "distributionSource": "https://snl.no/krokulke",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/27537"
    },
    "diet": "Børstemark og små bløtdyr; små krepsdyr bare sjelden.",
    "dietSource": "https://www.fishbase.se/summary/Artediellus-atlanticus.html",
    "dietSourceLabel": "FishBase",
    "lifespan": "Barentshavets fiskeatlas omtaler individer på 13 cm med alder 17 år og individer på 9,5 cm med alder åtte år. Ikke en absolutt artsgrense.",
    "lifespanSource": "https://www.academia.edu/50139134/Atlas_of_the_Barents_Sea_Fishes_based_on_the_winter_survey",
    "lifespanSourceLabel": "IMR/PINRO, Atlas of the Barents Sea Fishes based on the winter survey, s. 105",
    "reproduction": "Gyting i august–september er rapportert fra Barentshavet. Omkring 50–150 bunnlevende egg med diameter på 4 mm.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109937",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_villsvinfisk": {
    "latin": "Capros aper",
    "size": "Opptil 30 cm",
    "distribution": "Atlanterhavet og Middelhavet. Enkeltindivider forekommer jevnlig i norske farvann.",
    "biologySource": "https://snl.no/villsvinfisk",
    "distributionSource": "https://snl.no/villsvinfisk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/20416"
    },
    "diet": "Krepsdyr som hoppekreps og mysider; i Middelhavet også mark og bløtdyr.",
    "dietSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=110013",
    "dietSourceLabel": "Naturalis",
    "lifespan": "En studie fra Nordøst-Atlanteren rapporterte en hunn estimert til 30 år. Aldersestimater kan variere med metode og område.",
    "lifespanSource": "https://academic.oup.com/icesjms/article/69/10/1729/623663",
    "lifespanSourceLabel": "ICES Journal of Marine Science",
    "lifespanSource2": "https://pmc.ncbi.nlm.nih.gov/articles/PMC11365939/",
    "reproduction": "Porsjonsgyter med egg som modnes i ulike omganger. Nye egg kan modnes gjennom gytesesongen, slik at årlig eggproduksjon ikke er bestemt på forhånd.",
    "reproductionSource": "https://researchportal.ulisboa.pt/en/publications/fecundity-and-sex-steroid-profile-in-boarfish-capros-aper/",
    "reproductionSourceLabel": "Fecundity and sex steroid profile in boarfish (2021)",
    "reproductionSource2": "https://academic.oup.com/icesjms/article/69/4/498/635181?searchresult=1"
  },
  "emne_fauna_horngjel": {
    "latin": "Belone belone",
    "size": "Opptil 90 cm / 1,2 kg",
    "distribution": "Middelhavet til Trøndelag; sjeldnere lenger nord.",
    "diet": "Plankton og småfisk.",
    "biologySource": "https://snl.no/horngjel",
    "distributionSource": "https://snl.no/horngjel",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/20823"
    },
    "lifespan": "I en studie av 3393 individer fra østlige Adriaterhavet ble alder bestemt ved otolitter til 1+–8+ år. Ikke en absolutt artsgrense.",
    "lifespanSource": "https://www.cambridge.org/core/journals/journal-of-the-marine-biological-association-of-the-united-kingdom/article/abs/age-growth-and-mortality-of-the-garfish-belone-belone-l-1761-in-the-adriatic-sea/A2BC41D786B5FAAF4C7C4A15C58B3F5C",
    "lifespanSourceLabel": "Journal of the Marine Biological Association of the United Kingdom",
    "reproduction": "Eggene har trådlignende utvekster som kan feste dem til gjenstander i vannet.",
    "reproductionSource": "https://www.fishbase.se/Summary/Belone-belone",
    "reproductionSourceLabel": "FishBase"
  },
  "emne_fauna_langhalet_langebarn": {
    "latin": "Lumpenus lampretaeformis",
    "size": "Opptil 50 cm",
    "distribution": "Store deler av Nord-Atlanteren, også hele norskekysten; vanligvis 50–200 m dyp. Oppholder seg ofte nedgravd i sedimentet.",
    "biologySource": "https://snl.no/langebarn",
    "distributionSource": "https://snl.no/langebarn",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/17621"
    },
    "diet": "Små krepsdyr, bløtdyr, slangestjerner og mark. En undersøkelse fra Vest-Skottland fant særlig børstemark, harpacticoide hoppekreps, muslingkreps og rundormer.",
    "dietSource": "https://www.fishbase.se/summary/Lumpenus_lampretaeformis",
    "dietSourceLabel": "FishBase",
    "dietSource2": "https://www.cambridge.org/core/journals/journal-of-the-marine-biological-association-of-the-united-kingdom/article/abs/some-notes-on-the-biology-of-the-snake-blenny-lumpenus-lampretaeformis-on-the-west-coast-of-scotland/3B3DC051CC8B63739CCA9C4B213AF79F",
    "lifespan": "Opptil 9 år i en studie fra Skottlands vestkyst.",
    "lifespanSource": "https://www.cambridge.org/core/journals/journal-of-the-marine-biological-association-of-the-united-kingdom/article/abs/some-notes-on-the-biology-of-the-snake-blenny-lumpenus-lampretaeformis-on-the-west-coast-of-scotland/3B3DC051CC8B63739CCA9C4B213AF79F",
    "lifespanSourceLabel": "Gordon og Duncan, Journal of the Marine Biological Association",
    "reproduction": "Gyting i desember–januar er rapportert i danske farvann. Eggproduksjon på 600–1100 egg; larvene lever først i vannmassene og går over til bunnliv ved 3–4 cm.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?cat=TAB_DESCRIPTION&id=109434",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_fireflekket_var": {
    "latin": "Lepidorhombus boscii",
    "size": "Opptil 50 cm",
    "distribution": "Langs norskekysten til nord for polarsirkelen; oftest bløtbunn på 200–650 m dyp, registrert ned til 1000 m.",
    "biologySource": "https://snl.no/fireflekket_var",
    "distributionSource": "https://snl.no/fireflekket_var",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "NA",
      "label": "Ikke egnet",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/26373"
    },
    "diet": "Krepsdyr, fisk og blekksprut; dokumentert blant annet i Adriaterhavet.",
    "dietSource": "https://www.mdpi.com/2410-3888/10/5/211",
    "dietSourceLabel": "Fishes",
    "lifespan": "I en studie fra Egeerhavet ble individer aldersbestemt til opptil 14 år; dette er en regional observasjon, ikke en absolutt artsgrense.",
    "lifespanSource": "https://www.egejfas.org/en/pub/article/1248586",
    "lifespanSourceLabel": "Ege Journal of Fisheries and Aquatic Sciences",
    "reproduction": "En studie fra det østlige Adriaterhavet fant en lang gytesesong med hovedaktivitet fra november til mars. Eggstokkene inneholder egg på ulike utviklingsstadier. Resultatet gjelder den undersøkte bestanden.",
    "reproductionSource": "https://pmc.ncbi.nlm.nih.gov/articles/PMC9855830/",
    "reproductionSourceLabel": "Biology (2023)"
  },
  "emne_fauna_tverrhalet_langebarn": {
    "latin": "Leptoclinus maculatus",
    "size": "Opptil 20 cm",
    "distribution": "Nord-Atlanteren og nordlige Stillehavet, inkludert norskekysten; fra strandsonen til 600 m.",
    "biologySource": "https://snl.no/langebarn",
    "distributionSource": "https://snl.no/langebarn",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/28147"
    },
    "diet": "Børstemark og krepsdyr. Ved Svalbard lever postlarvene særlig av hoppekreps i slekten Calanus og lagrer fett i en egen fettsekk. De går vanligvis over til bunnliv etter 2–3 år; studien fant overgang ved omtrent 8 cm og 3 års alder.",
    "dietSource": "https://nrm-fishbaselinux01.nrm.se/summary/3788",
    "dietSourceLabel": "FishBase",
    "dietSource2": "https://link.springer.com/article/10.1007/s12526-010-0079-3",
    "lifespan": "Nelson mfl. (2024) fant opptil 6 år hos begge kjønn i Mainebukta. Artikkelen viser til en Svalbard-studie fra 2014 med opptil 10 år hos hunner og 12 år hos hanner. Dette er regionale aldersestimater, ikke en absolutt artsgrense.",
    "lifespanSource": "https://journal.nafo.int/Volumes/Articles/ID/689/Aspects-of-the-Population-Dynamics-and-Biology-of-the-Daubed-Shanny-emLeptoclinus-maculatusem-from-the-Gulf-of-Maine",
    "lifespanSourceLabel": "Journal of Northwest Atlantic Fishery Science",
    "lifespanSource2": "https://link.springer.com/article/10.1007/s12526-010-0079-3",
    "reproduction": "Naturalis omtaler antatt gytevandring til grunt vann i oktober–desember. En studie av tidlige livsstadier ved Svalbard påpeker at nøyaktig gyte- og klekketid fortsatt var ukjent. Gyteperioden er derfor ikke sikkert fastslått.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109432",
    "reproductionSourceLabel": "Naturalis",
    "reproductionSource2": "https://link.springer.com/article/10.1007/s12526-010-0079-3"
  },
  "emne_fauna_arktisk_aalebrosme": {
    "latin": "Lycodes frigidus",
    "distribution": "Det sentrale polhavet og kalde, dype deler av Norskehavet; 500–3000 m ved omkring −1 til −2 °C.",
    "diet": "Krepsdyr, slangestjerner og andre bunndyr.",
    "size": "Opptil 70 cm",
    "biologySource": "https://snl.no/arktisk_%C3%A5lebrosme",
    "distributionSource": "https://snl.no/arktisk_%C3%A5lebrosme",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/11027"
    },
    "lifespan": "En studie fra 2011 av fisk vest for Svalbard anslo maksimalalderen til 33 år ved analyse av vekstsoner i otolitter.",
    "lifespanSource": "https://doi.org/10.1007/s00300-011-1011-4",
    "lifespanSourceLabel": "Hildebrandt, Bergmann og Knust (2011), Polar Biology",
    "reproduction": "En studie fra 2025 dokumenterte et individ som voktet egg i en hule på dyphavsbunnen. Egg funnet i mars og tidligere antakelser om høst- eller vintergyting tyder på flere måneders utviklingstid.",
    "reproductionSource": "https://www.frontiersin.org/journals/marine-science/articles/10.3389/fmars.2025.1666456/full",
    "reproductionSourceLabel": "Frontiers in Marine Science (2025)"
  },
  "emne_fauna_ulvefisk": {
    "latin": "Lycodes esmarkii",
    "size": "Opptil 75 cm",
    "distribution": "Varangerfjorden og sørover mot Troms på 100–400 m dyp; også Norskehavet, Island, Sør-Grønland og Newfoundland.",
    "biologySource": "https://snl.no/ulvefisk",
    "distributionSource": "https://snl.no/ulvefisk",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/22215"
    },
    "diet": "Hos undersøkte ungfisk ved Island dominerte slangestjerner, med mindre innslag av krepsdyr og muslinger. Dette er en lokal undersøkelse av ungfisk.",
    "dietSource": "https://fishbase.se/TrophicEco/DietCompoSummary.php?dietcode=2092&genusname=Lycodes&speciesname=esmarkii",
    "dietSourceLabel": "FishBase",
    "lifespan": "Opptil 12 år ifølge Atlas of the Barents Sea Fishes based on the winter survey.",
    "lifespanSource": "https://www.academia.edu/50139134/Atlas_of_the_Barents_Sea_Fishes_based_on_the_winter_survey",
    "lifespanSourceLabel": "Barentshavets fiskeatlas (s. 152)",
    "reproduction": "En studie fra 2024 fant over 700 artsbestemte larver i magen på en flekksteinbit. Forskerne tolker funnet som indirekte støtte for at egg legges i et reir der larvene oppholder seg kort etter klekking. Reiret ble ikke observert direkte.",
    "reproductionSource": "https://pubmed.ncbi.nlm.nih.gov/38193598/",
    "reproductionSourceLabel": "Kennedy mfl. (2024), Journal of Fish Biology",
    "reproductionSource2": "https://www.hafogvatn.is/en/about/news-announcements/spotted-wolffish-reveals-nesting-behaviour-in-greater-eelpout"
  },
  "emne_fauna_halvnaken_aalebrosme": {
    "latin": "Lycodes seminudus",
    "size": "Opptil 52 cm",
    "distribution": "Arktiske farvann fra Alaska og Canada via Grønland og Island til Norskehavet, Barentshavet og Karahavet; hovedsakelig mudderbunn på 350–1400 m.",
    "diet": "Krepsdyr og muslinger.",
    "biologySource": "https://snl.no/halvnaken_%C3%A5lebrosme",
    "distributionSource": "https://snl.no/halvnaken_%C3%A5lebrosme",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/14950"
    },
    "lifespan": "I en undersøkelse fra 2020 ble individer i Beaufort-havet aldersbestemt til opptil 24 år. Regionalt aldersestimat.",
    "lifespanSource": "https://www.sciencedirect.com/science/article/pii/S0967064519302668",
    "lifespanSourceLabel": "Forster mfl. (2020), Deep-Sea Research Part II",
    "reproduction": "Gytemodne hunner er registrert i juni og september–oktober. Opptil 380 bunnlevende egg med diameter 5–6 mm er rapportert.",
    "reproductionSource": "https://www.academia.edu/50139143/Atlas_of_the_Barents_Sea_Fishes",
    "reproductionSourceLabel": "IMR/PINRO, Barentshavets fiskeatlas, s. 212"
  },
  "emne_fauna_rosa_aalebrosme": {
    "latin": "Lycodes luetkenii",
    "size": "Maksimalt rapportert i studien: 52,7 cm standardlengde (uten halefinne)",
    "sizeSource": "https://sfi-cybium.fr/en/new-data-rare-eelpout-lycodes-luetkeni-zoarcidae-greenlandic-and-icelandic-waters",
    "distribution": "Arktis og Nordøst-Atlanteren, fra Nunavut og Grønland til Spitsbergen; bunnlevende, blant annet over mudderbunn, på 112–1463 m. Norsk rødlistevurdering fra 2021 bekrefter reproduksjon, men beskriver bestandsutviklingen som dårlig kjent.",
    "diet": "Virvelløse dyr og fisk.",
    "biologySource": "https://www.fishbase.se/summary/Lycodes-luetkenii.html",
    "distributionSource": "https://www.fishbase.se/summary/Lycodes-luetkenii.html",
    "sourceLabel": "FishBase",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/21224"
    },
    "reproduction": "Møller og Petersen (1997) beskrev en hunn fra Vest-Grønland med omkring 1 000 egg på omtrent 5 mm. Eggstørrelsen tydet på gyting sent om høsten; gyteperioden er en tolkning, ikke direkte observert gyting.",
    "reproductionSource": "https://www.academia.edu/55730007/New_data_on_the_rare_eelpout_Lycodes_luetkeni_Zoarcidae_from_Greenlandic_and_Icelandic_waters",
    "reproductionSourceLabel": "Møller og Petersen (1997), Cybium 21(3), s. 289–296"
  },
  "emne_fauna_blek_aalebrosme": {
    "latin": "Lycodes pallidus",
    "size": "Opptil 26 cm totallengde",
    "distribution": "Arktiske hav, på mudderbunn ned til 1500 m.",
    "diet": "Små muslinger, børstemark, slangestjerner, tanglopper og andre bunndyr.",
    "dietSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/nsr_taxon.php?cat=TAB_DESCRIPTION&id=109458",
    "dietSourceLabel": "Naturalis",
    "biologySource": "https://snl.no/blek_%C3%A5lebrosme",
    "distributionSource": "https://snl.no/blek_%C3%A5lebrosme",
    "sourceLabel": "Store norske leksikon",
    "sizeSource": "https://www.fishbase.se/summary/lycodes-pallidus.html",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/26324"
    },
    "lifespan": "I en undersøkelse av fisk fra Barentshavet i september 2008 ble to individer aldersbestemt til henholdsvis ett og tre år. Maksimal levealder er ikke fastslått av denne undersøkelsen.",
    "lifespanSource": "https://www.ksc.ru/docs/vestnik/vestnik-4-2013.pdf#page=94",
    "lifespanSourceLabel": "Vestnik Kola Science Centre (2013), tabell over morfometri og alder",
    "reproduction": "Gytemodne hunner er registrert i Karahavet i september. Arten produserer få, store bunnlevende egg; omkring 35 egg med diameter 6,1 mm er rapportert.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109458",
    "reproductionSourceLabel": "Naturalis"
  },
  "emne_fauna_skjellaalebrosme": {
    "latin": "Lycodes squamiventer",
    "size": "Opptil 26 cm",
    "distribution": "Norskehavet, Karahavet og Alaska, på 350–1800 m og omkring −1 til 0 °C.",
    "biologySource": "https://snl.no/skjell%C3%A5lebrosme",
    "distributionSource": "https://snl.no/skjell%C3%A5lebrosme",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/14381"
    },
    "diet": "Foreløpige mageinnholdsanalyser vest for Svalbard dokumenterer krepsdyr og børstemark. Fødegrunnlaget er ikke fullstendig kartlagt.",
    "dietSource": "https://epic.awi.de/id/eprint/13088/1/Trophic%20ecol%20black.pdf",
    "dietSourceLabel": "Alfred Wegener Institute (foreløpige forskningsresultater)",
    "lifespan": "En studie fra 2011 vest for Svalbard og ved Håkon Mosby-muddervulkanen anslo maksimalalderen til 21 år ved otolittanalyse. Vekst og alder varierte mellom lokalitetene.",
    "lifespanSource": "https://doi.org/10.1007/s00300-011-1011-4",
    "lifespanSourceLabel": "Hildebrandt, Bergmann og Knust (2011), Polar Biology",
    "reproduction": "Høstgyting med 50–60 bunnlevende egg er rapportert; gytemodne hunner er også funnet i juni.",
    "reproductionSource": "https://www.academia.edu/50139143/Atlas_of_the_Barents_Sea_Fishes",
    "reproductionSourceLabel": "IMR/PINRO, Barentshavets fiskeatlas, s. 214"
  },
  "emne_fauna_vortekjeks": {
    "latin": "Eumicrotremus spinosus",
    "size": "Opptil 13 cm",
    "distribution": "Barentshavet, Norskehavet og havområdene mellom Grønland og Canada; nær bunnen på 60–400 m dyp.",
    "biologySource": "https://snl.no/vortekjeks",
    "distributionSource": "https://snl.no/vortekjeks",
    "sourceLabel": "Store norske leksikon",
    "redlist": {
      "code": "LC",
      "label": "Livskraftig",
      "year": 2021,
      "area": "Norge",
      "source": "https://lister.artsdatabanken.no/rodlisteforarter/2021/26301"
    },
    "diet": "Føden er dårlig kjent; tanglopper er dokumentert.",
    "dietSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109957",
    "dietSourceLabel": "Naturalis",
    "lifespan": "Barentshavets fiskeatlas (2013) oppgir opptil tre år ved kroppslengde 11–13 cm.",
    "lifespanSource": "https://www.hi.no/resources/publikasjoner/imrpinro/2013/imr-pinro_2-2013_winteratlas.pdf#page=132",
    "lifespanSourceLabel": "IMR/PINRO (2013), s. 132",
    "reproduction": "Antatt gyting tidlig om høsten på hard bunn på 20–30 meters dyp. Modne egg er rapportert med diameter 3,2–4,5 mm.",
    "reproductionSource": "https://fishes-fnam.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?id=109957",
    "reproductionSourceLabel": "Naturalis"
  }

};
function factLink(parent,label,url){
 if(typeof url!=="string"||!url.startsWith("https://"))return;
 const link=node("a","ne-fact-source",label);
 link.href=url;link.target="_blank";link.rel="noopener noreferrer";parent.appendChild(link);
}
function speciesFacts(a){
 const p=faunaFactProfiles[String(a.id)];
 if(!p||p.latin!==latin(a))return;
 const sourceLabel=p.sourceLabel||"Havforskningsinstituttet";
 if(p.size||p.lifespan){
 const summary=node("section","ne-detail-section ne-species-summary");
 summary.appendChild(node("h3","","Størrelse og levealder"));
 const metrics=node("div","ne-metrics");
 [["Størrelse",p.size],["Levealder",p.lifespan]].forEach(([label,value])=>{
  if(!value)return;
  const item=node("div","ne-metric");item.appendChild(node("span","ne-metric-label",label));item.appendChild(node("strong","",value));metrics.appendChild(item);
 });
 summary.appendChild(metrics);
 factLink(summary,"Kilde: "+sourceLabel,p.biologySource);if(p.sizeSource&&p.sizeSource!==p.biologySource)factLink(summary,"Størrelseskilde",p.sizeSource);if(p.lifespanSource&&p.lifespanSource!==p.biologySource)factLink(summary,"Levealderskilde: "+(p.lifespanSourceLabel||"fagkilde"),p.lifespanSource);if(p.lifespanSource2&&p.lifespanSource2!==p.lifespanSource)factLink(summary,"Supplerende levealderskilde",p.lifespanSource2);detailTarget.appendChild(summary);
 }
 if(p.redlist){
  const s=node("section","ne-detail-section ne-redlist");
  s.appendChild(node("h3","","Rødlistestatus"));
  s.appendChild(node("span","ne-redlist-code ne-redlist-"+p.redlist.code.toLowerCase(),p.redlist.code));
  s.appendChild(node("strong","",p.redlist.label));
  s.appendChild(node("p","",p.redlist.area+" · Norsk rødliste "+p.redlist.year));
  factLink(s,"Se vurderingen hos Artsdatabanken",p.redlist.source);detailTarget.appendChild(s);
 }
 if(p.alien){
  const s=node("section","ne-detail-section ne-alien");
  s.appendChild(node("h3","","Fremmedartstatus"));
  s.appendChild(node("strong","",p.alien.code+" – "+p.alien.label));
  s.appendChild(node("p","",p.alien.area+" · Fremmedartslista "+p.alien.year));
  factLink(s,"Se risikovurderingen hos Artsdatabanken",p.alien.source);detailTarget.appendChild(s);
 }
 if(p.distribution){
  const s=node("section","ne-detail-section");
  s.appendChild(node("h3","","Utbredelse"));s.appendChild(node("p","",p.distribution));
  factLink(s,"Utbredelse: "+(p.distributionSourceLabel||(p.distributionSource?.includes("artsdatabanken.no")?"Artsdatabanken":p.distributionSource?.includes("fishbase.")?"FishBase":sourceLabel)),p.distributionSource);if(p.distributionSource2&&p.distributionSource2!==p.distributionSource)factLink(s,"Supplerende utbredelseskilde",p.distributionSource2);detailTarget.appendChild(s);
 }
 if(p.localEvidence){
  const s=node("section","ne-detail-section ne-local-evidence");
  s.appendChild(node("h3","","Dokumentert regional forekomst"));
  s.appendChild(node("p","",p.localEvidence.text));
  factLink(s,"Kilde: Havforskningsinstituttet",p.localEvidence.source);detailTarget.appendChild(s);
 }
 if(p.diet){
  const s=node("section","ne-detail-section");s.appendChild(node("h3","","Føde"));s.appendChild(node("p","",p.diet));
  factLink(s,"Kilde: "+(p.dietSourceLabel||sourceLabel),p.dietSource||p.biologySource);if(p.dietSource2&&p.dietSource2!==p.dietSource)factLink(s,"Supplerende fødekilde",p.dietSource2);detailTarget.appendChild(s);
 }
 if(p.reproduction){
  const s=node("section","ne-detail-section ne-reproduction");s.appendChild(node("h3","","Reproduksjon"));s.appendChild(node("p","",p.reproduction));
  factLink(s,"Kilde: "+(p.reproductionSourceLabel||sourceLabel),p.reproductionSource);if(p.reproductionSource2&&p.reproductionSource2!==p.reproductionSource)factLink(s,"Supplerende reproduksjonskilde",p.reproductionSource2);detailTarget.appendChild(s);
 }
}
function practiceQuiz(a){
 const answer=String(a.taxonomy?.familie||"").trim();
 if(!answer)return;
 const families=Array.from(new Set(all.map(x=>String(x.taxonomy?.familie||"").trim()).filter(x=>x&&x!==answer))).sort((a,b)=>a.localeCompare(b,"nb"));
 if(families.length<2)return;
 // Stable placement per species; no writes to collection or quiz progression.
 const seed=Array.from(String(a.id)).reduce((n,c)=>n+c.charCodeAt(0),0);
 const choices=[families[seed%families.length],families[(seed+1)%families.length]];
 choices.splice(seed%3,0,answer);
 const s=node("section","ne-detail-section ne-practice");
 s.appendChild(node("h3","","Øvingsquiz"));
 s.appendChild(node("p","","Hvilken familie tilhører "+name(a)+"?"));
 const group=node("div","ne-practice-options");
 const feedback=node("p","ne-practice-feedback","Velg ett svar. Øving gir ikke samlingsmerke.");
 feedback.setAttribute("role","status");
 const buttons=choices.map(choice=>{
  const button=node("button","ne-practice-option",choice);
  button.type="button";button.setAttribute("aria-pressed","false");
  button.addEventListener("click",()=>{
   buttons.forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
   feedback.textContent=choice===answer?"Riktig! "+name(a)+" tilhører "+answer+".":"Ikke riktig. Prøv igjen.";
   feedback.classList.toggle("ne-practice-correct",choice===answer);
  });
  group.appendChild(button);return button;
 });
 s.appendChild(group);s.appendChild(feedback);detailTarget.appendChild(s);
}
function openArt(a,trigger){
 details.replaceChildren();
 detailTarget=details;
 returnFocus=trigger instanceof HTMLElement?trigger:document.activeElement instanceof HTMLElement?document.activeElement:null;
 setExpanded(false);
 details.appendChild(node("div","ne-detail-kicker",kind==="fauna"?"FINN FAUNA · ARTSKORT":icon));
 const h=node("h2","",name(a));h.id="natureDetailTitle";details.appendChild(h);
 if(latin(a))details.appendChild(node("p","ne-detail-latin",latin(a)));
 details.appendChild(node("p","ne-detail-status",collected().has(String(a.id))?"✓ Samlet gjennom quiz":"Ikke samlet ennå"));
 const imageInfo=media(a);
 if(imageInfo){
  const wrap=node("div","ne-detail-artwork");
  appendImage(wrap,imageInfo,name(a));
  if(wrap.firstChild?.tagName==="IMG")wrap.firstChild.classList.add("ne-dialog-image");
  if(imageInfo.type==="illustration"){
   wrap.appendChild(node("p","ne-image-credit",kind==="flora"?"Individuelt kvalitetsgodkjent botanisk illustrasjon":imageInfo.approved?"Individuelt kvalitetsgodkjent faunaillustrasjon":"Forenklet originalillustrasjon · ikke et artsbestemmelsesfoto"));
  }
  details.appendChild(wrap);
  if(imageInfo.exampleLabel)details.appendChild(node("p","ne-image-credit",imageInfo.exampleLabel));
 }else if(kind==="flora"||expandButton){
  details.appendChild(node("p","ne-no-photo","Illustrasjon under arbeid. Artsinformasjonen er tilgjengelig."));
 }
 if(expandButton){
  detailTarget=node("div","ne-fact-grid");
  details.appendChild(detailTarget);
  speciesFacts(a);
  section("Klassifikasjon",[
   a.taxonomy?.klasse?"Klasse: "+a.taxonomy.klasse:"",
   a.taxonomy?.familie?"Familie: "+a.taxonomy.familie:"",
   latin(a)?"Art: "+latin(a):""
  ].filter(Boolean));
 }
 section("Kjennetegn",a.kjennetegn);
 section("Leveområder",a.habitat?.biotop||a.bykontekst?.typiske_steder);
 section("Observasjonstips",a.observasjonstips);
 section("Når kan du se arten?",(kind==="fauna" ? [a.fenologi?.flytid,a.fenologi?.aktiv,a.fenologi?.blomstring,a.fenologi?.sesong] : [a.fenologi?.blomstring,a.fenologi?.sesong]).find(v=>list(v).length));
 section("Økologisk rolle",a.økologi?.rolle);
 if(expandButton){
  section("Typiske steder og miljøer",a.bykontekst?.typiske_steder);
  section("Regional merknad",a.bykontekst?.oslo_observert_typisk);
 }else{
  section("I Oslo",a.bykontekst?.typiske_steder);
  section("Familie",a.taxonomy?.familie);
 }
 const source=list(a.source_urls).find(v=>v.startsWith("https://"));
 if(source){const s=node("section","ne-detail-section");s.appendChild(node("h3","","Kilde"));
  const aLink=node("a","","Se artskilde ↗");aLink.href=source;aLink.target="_blank";aLink.rel="noopener noreferrer";s.appendChild(aLink);detailTarget.appendChild(s);}
 if(expandButton){
  practiceQuiz(a);
  const s=node("section","ne-detail-section");
  s.appendChild(node("h3","","Samle arten"));
  s.appendChild(node("p","","Finn arten på et sted i History Go og gjennomfør den tilknyttede quizen for å samle den."));
  const link=node("a","","Utforsk kartet");
  link.href="index.html#/map";s.appendChild(link);detailTarget.appendChild(s);
 }
 if(typeof dialog.showModal==="function")dialog.showModal();
 else dialog.setAttribute("open","");
}
function card(a,have){
 const b=node("button","ne-card");b.type="button";b.setAttribute("aria-label",name(a)+(have?", samlet":", ikke samlet"));
 const image=node("div","ne-photo",kind==="flora"?"":icon);
 const imageInfo=media(a);
 if(imageInfo){image.textContent="";appendImage(image,imageInfo,name(a));}
 else if(kind==="flora") image.appendChild(node("span","ne-image-fallback","Illustrasjon under arbeid"));
 if(imageInfo?.type==="illustration")
  image.appendChild(node("span","ne-image-label","Illustrasjon"));
 b.appendChild(image);
 const body=node("div","ne-card-body");body.appendChild(node("span","ne-card-title",name(a)));
 if(latin(a))body.appendChild(node("span","ne-latin",latin(a)));
 if(imageInfo?.exampleLabel)body.appendChild(node("span","ne-latin",imageInfo.exampleLabel));
 body.appendChild(node("span","ne-status"+(have?" collected":""),have?"✓ Samlet":"Ikke samlet"));
 if(expandButton)body.appendChild(node("span","ne-card-open","Åpne artskort ↗"));
 b.appendChild(body);b.addEventListener("click",()=>openArt(a,b));return b;
}
function render(){
 const unlocked=collected();
 const term=search.value.trim().toLocaleLowerCase("nb");
 const matches=all.filter(a=>{
  if(activeFilter==="collected"&&!unlocked.has(String(a.id)))return false;
  if(activeFilter==="illustrated"&&!illustrated(a))return false;
  return !term||[name(a),latin(a),approvedFaunaIllustrations?.get(String(a.id))?.exampleLabel,...list(a.aliases),a.taxonomy?.familie,...list(a.kjennetegn),...list(a.habitat?.biotop),...list(a.observasjonstips),...list(a.bykontekst?.typiske_steder)].join(" ").toLocaleLowerCase("nb").includes(term);
 });
 const held=all.filter(a=>unlocked.has(String(a.id))).length;
 stats.textContent=all.length+" oppføringer · "+held+" samlet · "+all.filter(illustrated).length+" med illustrasjon";
 count.textContent=matches.length+" treff";
 const fragment=document.createDocumentFragment();
 matches.slice(0,limit).forEach(a=>fragment.appendChild(card(a,unlocked.has(String(a.id)))));
 grid.replaceChildren(fragment);
 message.hidden=matches.length>0;
 if(!matches.length)message.textContent=activeFilter==="collected"&&!term
  ?"Ingen arter samlet ennå. Utforsk steder og ta quiz i History Go.":activeFilter==="illustrated"&&!term ? "Ingen arter med godkjente illustrasjoner ennå.":"Ingen arter passer søket.";
 more.hidden=matches.length<=limit;
}
async function load(){
 try{
  const res=await fetch("data/runtime/nature-all.json");
  if(!res.ok)throw new Error("Kunne ikke laste artsmanifestet");
  const manifest=await res.json();
  const files=manifest?.groups?.[kind];
  if(!Array.isArray(files)||!files.length)throw new Error("Manglende artsgruppe");
  const chunks=await Promise.all(files.map(async path=>{
   if(typeof path!=="string"||!path.startsWith("data/runtime/nature-all/"))throw new Error("Uventet artsfil");
   const r=await fetch(path);if(!r.ok)throw new Error("Kunne ikke laste artsfil");
   const data=await r.json();if(!Array.isArray(data))throw new Error("Ugyldige artsdata");
   return data;
  }));
  const byId=new Map();
  chunks.flat().forEach(x=>{
   const items=x?.kind==="emne_pack"&&Array.isArray(x.items)?x.items:[x];
   items.forEach(a=>{if(a&&typeof a==="object"&&a.id)byId.set(String(a.id),a);});
  });
  all=Array.from(byId.values()).sort((a,b)=>name(a).localeCompare(name(b),"nb"));
  render();
 }catch(error){
  console.warn("[NatureExplorer]",error);
  stats.textContent="Artsoversikten er utilgjengelig";
  count.textContent="";message.hidden=false;
  message.textContent="Kunne ikke laste arter. Oppdater siden og prøv igjen.";
  more.hidden=true;
 }
}
search.addEventListener("input",()=>{limit=36;render();});
document.querySelectorAll("[data-filter]").forEach(btn=>btn.addEventListener("click",()=>{
 activeFilter=btn.dataset.filter;limit=36;
 document.querySelectorAll("[data-filter]").forEach(x=>{const on=x===btn;x.classList.toggle("active",on);x.setAttribute("aria-pressed",String(on));});
 render();
}));
more.addEventListener("click",()=>{limit+=36;render();});
const closeDialog=()=>{if(typeof dialog.close==="function")dialog.close();else{dialog.removeAttribute("open");setExpanded(false);if(returnFocus?.isConnected)returnFocus.focus();returnFocus=null;}};
document.getElementById("natureClose").addEventListener("click",closeDialog);
dialog.addEventListener("click",e=>{if(e.target===dialog)closeDialog();});
const toggle=document.getElementById("natureMenuToggle"),nav=document.getElementById("natureMenu");
const closeMenu=()=>{nav.hidden=true;toggle.setAttribute("aria-expanded","false");};
toggle.addEventListener("click",()=>{nav.hidden=!nav.hidden;toggle.setAttribute("aria-expanded",String(!nav.hidden));});
document.addEventListener("click",e=>{if (!(e.target instanceof Element) || !e.target.closest(".ne-menu-wrap")) closeMenu();});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu();});
// Back navigation is owned by the shared header module on nature pages.
window.addEventListener("pageshow",()=>{if(all.length)render();});
load();
})();
