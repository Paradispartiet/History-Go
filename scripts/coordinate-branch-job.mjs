import fs from "node:fs/promises";
const out=process.env.RUNNER_REPORT_DIR;if(!out)throw Error("Missing artifact directory");await fs.mkdir(out,{recursive:true});
const sites=[
{id:"brenna_sagveien_8",address:"Sagveien 8",points:[[10.754673982590512,59.92989910928295]],bbox:"59.92935,10.75365,59.93035,10.75565",sources:["https://www.oslomuseum.no/besok-oss/museumsleiligheten-brenna/","https://oslobyleksikon.no/side/Sagveien"]},
{id:"voiens_bomuldsspinderi",address:"Sagveien 21",points:[[10.756611045650178,59.93042298522755],[10.756658804483891,59.930513959908076],[10.756189351311315,59.93053637935956],[10.756191863323979,59.930685438094905],[10.75614522349336,59.930784855242436],[10.756683426696855,59.93064116861851],[10.756708903469864,59.93078453256455],[10.756884455006448,59.93051724080738],[10.756862664654818,59.930409753608096]],bbox:"59.9300,10.7556,59.93115,10.75735",sources:["https://oslobyleksikon.no/side/V%C3%B8iens_Bomuldsspinderi","https://lokalhistoriewiki.no/wiki/Knud_Graaah_%26_Co"]}
];
async function get(url){try{const r=await fetch(url,{signal:AbortSignal.timeout(45000),headers:{"User-Agent":"HistoryGo-coordinate-evidence/1.0"}});if(!r.ok)throw Error("HTTP "+r.status);return {url,data:await r.json()}}catch(e){return {url,error:String(e.message)}}}
const norm=s=>String(s??"").normalize("NFKC").toLowerCase();
function inside(p,r){let b=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const [x,y]=r[i],[u,v]=r[j];if((y>p[1])!==(v>p[1])&&p[0]<(u-x)*(p[1]-y)/(v-y)+x)b=!b}return b}
function dist(p,a,b){const x=(a[0]-p[0])*55600,y=(a[1]-p[1])*111200,u=(b[0]-a[0])*55600,v=(b[1]-a[1])*111200,t=Math.max(0,Math.min(1,-(x*u+y*v)/(u*u+v*v||1)));return Math.hypot(x+t*u,y+t*v)}
for(const s of sites){
const q="[out:json][timeout:35];(way[\"building\"]("+s.bbox+");node[\"addr:street\"=\"Sagveien\"]("+s.bbox+");nwr[\"historic\"]("+s.bbox+"););out tags geom;";
let raw=await get("https://overpass-api.de/api/interpreter?data="+encodeURIComponent(q));if(raw.error)raw=await get("https://overpass.kumi.systems/api/interpreter?data="+encodeURIComponent(q));
const rows=[];for(const e of raw.data?.elements??[]){if(e.type!=="way"||!e.tags?.building||!e.geometry)continue;const ring=e.geometry.map(p=>[p.lon,p.lat]);if(ring.length<4||JSON.stringify(ring[0])!==JSON.stringify(ring.at(-1)))continue;const d=s.points.map(p=>inside(p,ring)?0:Math.min(...ring.slice(1).map((b,i)=>dist(p,ring[i],b))));if(Math.min(...d)>45)continue;rows.push({sourceObjectId:"osm-way:"+e.id,tags:e.tags,geometry:{type:"Polygon",coordinates:[ring]},addressPointDistancesMeters:d.map(x=>Math.round(x*10)/10),insideCount:d.filter(x=>x===0).length,vertices:ring.length})}
rows.sort((a,b)=>b.insideCount-a.insideCount||Math.min(...a.addressPointDistancesMeters)-Math.min(...b.addressPointDistancesMeters));
await fs.writeFile(out+"/"+s.id+"-raw.json",JSON.stringify(raw,null,2)+"\n");await fs.writeFile(out+"/"+s.id+"-candidate-review.json",JSON.stringify({status:"research_only_not_canonical",sourceAttribution:"© OpenStreetMap contributors, ODbL; Kartverket",site:s,candidates:rows,warning:"Address proximity ranks candidates, does not establish the historical building or authorize activation. Review map and historic sources."},null,2)+"\n");
console.log("HISTORIC_BUILDING_CANDIDATES "+JSON.stringify({id:s.id,error:raw.error??null,candidates:rows.map(({geometry,...x})=>x)}));
}
