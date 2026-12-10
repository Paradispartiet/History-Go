import fs from "node:fs/promises";
const output=process.env.RUNNER_REPORT_DIR;
if(!output) throw new Error("Missing report directory");
await fs.mkdir(output,{recursive:true});
const sites=[
 {id:"sagene_kirke",names:["Sagene kirke"],address:["Dannevigsveien",17],osmWay:113519280},
 {id:"bjoelsen_skole",names:["Bjølsen skole"],address:["Maridalsveien",172]},
 {id:"grunerbrua",names:["Grünerbrua","Grünerbroa"]},
 {id:"bentsebrua",names:["Bentsebrua","Bentsebroa"]},
 {id:"voiens_bomuldsspinderi",names:["Vøiens Bomuldsspinderi","Vøien Bomuldsspinderi","Graahs Spinderi"],address:["Sagveien",21]},
 {id:"sagene_brannstasjon",names:["Sagene brannstasjon"],address:["Sandakerveien",58,"A"]},
 {id:"sagene_folkebad",names:["Sagene folkebad","Sagene bad"],address:["Sandakerveien",3]},
 {id:"voyenbrua",names:["Vøyenbrua","Vøyenbroa","Vøienbrua"]},
 {id:"brenna_sagveien_8",names:["Brenna","Museumsleiligheten Brenna","Arbeiderleiligheten Brenna"],address:["Sagveien",8]}
];
async function get(url){try{const r=await fetch(url,{signal:AbortSignal.timeout(40000),headers:{"User-Agent":"HistoryGo-coordinate-evidence/1.0"}});if(!r.ok)throw Error("HTTP "+r.status);return {url,data:await r.json()}}catch(e){return {url,error:String(e.message)}}}
const bbox="59.916,10.741,59.954,10.780";
const esc=s=>s.replace(/[.*+?^${}()|\[\]\\]/g,"\\$&");
const names=sites.flatMap(s=>s.names).map(esc).join("|");
const nameQuery='nwr["name"~"^('+names+')$",i]('+bbox+');';
const addressQuery=sites.filter(s=>s.address).map(s=>'way["building"]["addr:street"="'+s.address[0]+'"]["addr:housenumber"~"^'+s.address[1]+(s.address[2]?' *[aA]':'')+'$"]('+bbox+');').join("");
const query="[out:json][timeout:40];("+nameQuery+addressQuery+"way(113519280););out tags geom;";
let osm=await get("https://overpass-api.de/api/interpreter?data="+encodeURIComponent(query));
if(osm.error) osm=await get("https://overpass.kumi.systems/api/interpreter?data="+encodeURIComponent(query));
await fs.writeFile(output+"/nine-sites-osm.json",JSON.stringify(osm,null,2)+"\n");
const church=await get("https://api.openstreetmap.org/api/0.6/way/113519280/full.json");
await fs.writeFile(output+"/sagene-church-raw.json",JSON.stringify(church,null,2)+"\n");
const norm=s=>String(s??"").normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
const summary=[];
for(const s of sites){
 const evidence={id:s.id,role:"research_candidates_not_canonical",ssr:[],address:null,osmCandidates:[]};
 for(const name of s.names.slice(0,2)){
  const r=await get("https://ws.geonorge.no/stedsnavn/v1/navn?"+new URLSearchParams({sok:name,kommunenummer:"0301",treffPerSide:"25"}));
  evidence.ssr.push(r);
 }
 if(s.address){
  const [adressenavn,nummer,bokstav]=s.address;
  evidence.address=await get("https://ws.geonorge.no/adresser/v1/sok?"+new URLSearchParams({adressenavn,nummer:String(nummer),kommunenummer:"0301",treffPerSide:"30",...(bokstav?{bokstav}:{})}));
 }
 for(const e of osm.data?.elements??[]){
  const t=e.tags??{};
  const named=s.names.some(n=>norm(n)===norm(t.name));
  const address=s.address&&norm(t["addr:street"])===norm(s.address[0])&&norm(t["addr:housenumber"]).replace(/ /g,"")===norm(String(s.address[1])+(s.address[2]??"")).replace(/ /g,"");
  if(named||address||e.type==="way"&&e.id===s.osmWay) evidence.osmCandidates.push({id:e.id,type:e.type,tags:t,geometry:e.geometry??null,lat:e.lat??null,lon:e.lon??null,match:named?"exact_name":address?"exact_address":"known_source_id"});
 }
 if(s.osmWay&&church.data){
  const way=church.data.elements.find(x=>x.type==="way"&&x.id===s.osmWay);
  const ns=new Map(church.data.elements.filter(x=>x.type==="node").map(x=>[x.id,x]));
  const ring=way?.nodes.map(n=>[ns.get(n)?.lon,ns.get(n)?.lat]);
  if(way?.tags?.name==="Sagene kirke"&&way.tags.building==="church"&&ring?.length>=4&&ring.every(p=>p.every(Number.isFinite))&&JSON.stringify(ring[0])===JSON.stringify(ring.at(-1))&&ring.every(([lon,lat])=>Math.hypot((lon-10.75307)*55600,(lat-59.93767)*111200)<150)){
   evidence.knownWay={source:church.url,id:way.id,version:way.version,tags:way.tags,geometry:{type:"Polygon",coordinates:[ring]},attribution:"© OpenStreetMap contributors, ODbL"};
   console.log("SAGENE_SOURCE_RING "+JSON.stringify(evidence.knownWay));
  }
 }
 await fs.writeFile(output+"/"+s.id+".json",JSON.stringify(evidence,null,2)+"\n");
 const ssr=evidence.ssr.flatMap(r=>(r.data?.navn??[]).filter(x=>s.names.some(n=>norm(n)===norm(x.skrivemåte??x.skrivemate??x.stedsnavn))).map(x=>({stedsnummer:x.stedsnummer,navn:x.skrivemåte??x.skrivemate??x.stedsnavn,navneobjekttype:x.navneobjekttype,representasjonspunkt:x.representasjonspunkt})));
 const addresses=(evidence.address?.data?.adresser??[]).map(x=>({adressetekst:x.adressetekst,kommunenummer:x.kommunenummer,representasjonspunkt:x.representasjonspunkt}));
 const candidates=evidence.osmCandidates.map(({type,id,tags,match,geometry,lat,lon})=>({type,id,tags,match,vertices:geometry?.length??0,lat,lon}));
 const row={id:s.id,ssr,addresses,candidates,errors:[...evidence.ssr.filter(x=>x.error).map(x=>x.error),...(evidence.address?.error?[evidence.address.error]:[]),...(osm.error?[osm.error]:[])]};
 summary.push(row);console.log("SITE_EVIDENCE "+JSON.stringify(row));
}
await fs.writeFile(output+"/nine-sites-summary.json",JSON.stringify({source:"Kartverket and OpenStreetMap",attribution:"© OpenStreetMap contributors, ODbL",status:"research_only",sites:summary},null,2)+"\n");
console.log("Research attempted for "+summary.length+" sites. No canonical data modified.");
