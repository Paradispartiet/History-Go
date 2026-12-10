import fs from "node:fs/promises";
const id = 113519280;
const source = "https://api.openstreetmap.org/api/0.6/way/113519280/full.json";
const fallback = "https://overpass-api.de/api/interpreter?data=" + encodeURIComponent("[out:json][timeout:25];way(113519280);out geom;");
let raw, way, coordinates, used;
for (const url of [source, fallback]) {
  try {
    const response = await fetch(url, {signal: AbortSignal.timeout(45000), headers: {"User-Agent":"HistoryGo-coordinate-evidence/1.0"}});
    if (!response.ok) throw new Error("HTTP " + response.status);
    const candidate = await response.json();
    const w = candidate.elements?.find(x => x.type === "way" && x.id === id);
    if (!w || w.tags?.name !== "Sagene kirke" || w.tags?.building !== "church") throw new Error("OSM identity mismatch");
    const nodes = new Map(candidate.elements.filter(x => x.type === "node").map(n => [n.id, n]));
    const ring = w.geometry ? w.geometry.map(n => [n.lon,n.lat]) : w.nodes.map(n => [nodes.get(n)?.lon,nodes.get(n)?.lat]);
    if (ring.length < 4 || ring.some(p => !p.every(Number.isFinite)) || ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) throw new Error("Invalid closed ring");
    if (ring.some(([lon,lat]) => Math.hypot((lon-10.75307)*55600,(lat-59.93767)*111200)>150)) throw new Error("Outside verified church locality");
    const area = ring.slice(0,-1).reduce((s,p,i)=>s+p[0]*ring[i+1][1]-ring[i+1][0]*p[1],0);
    if (Math.abs(area)<1e-10) throw new Error("Degenerate geometry");
    raw = candidate; way = w; coordinates = ring; used = url; break;
  } catch (e) { console.error(url, e.message); }
}
if (!raw) throw new Error("No source-verified geometry; no place record created");
const output = "reports/coordinate-branch-runner/sagene-kirke-source-evidence";
await fs.mkdir(output,{recursive:true});
await fs.writeFile(output+"/osm-113519280.raw.json",JSON.stringify(raw,null,2)+"\n");
await fs.writeFile(output+"/sagene_kirke.geometry.json",JSON.stringify({status:"source_geometry_retrieved_pending_editorial_review",proposedPlaceId:"sagene_kirke",sourceObjectId:"osm-way:113519280",sourceUrl:used,attribution:"© OpenStreetMap contributors, ODbL",retrievedAt:new Date().toISOString(),osmVersion:way.version??null,tags:way.tags,referencePoint:{lat:59.93767,lon:10.75307,source:"https://stadnamn.kartverket.no/fakta/266756",role:"official_place_name_point"},geometry:{type:"Polygon",coordinates:[coordinates]},note:"Research evidence only. Not a canonical Place, not an activation, and not a survey."},null,2)+"\n");
console.log("Sagene kirke: verified source ring vertices", coordinates.length);
