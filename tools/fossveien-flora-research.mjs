// Candidate research only. No canonical data writes.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const place=read('data/places/natur/oslo/places_oslo_natur_akerselvarute/fossveien_elvestrekning.json');
const scope=place.segmentScope;
const pts=[scope.southBoundary,...scope.internalCrossings,scope.northBoundary].map(p=>[p.lon,p.lat]);
assert.equal(scope.riverWayId,80915045);
assert.equal(pts.length,4);
assert.ok(Math.abs(place.lon-10.75336)<0.001);
const rad=Math.PI/180, lat0=place.lat, R=6378137;
const pad=45, dx=pad/(R*rad*Math.cos(lat0*rad)),dy=pad/(R*rad);
const west=Math.min(...pts.map(p=>p[0]))-dx,east=Math.max(...pts.map(p=>p[0]))+dx;
const south=Math.min(...pts.map(p=>p[1]))-dy,north=Math.max(...pts.map(p=>p[1]))+dy;
const corners=[[west,south],[east,south],[east,north],[west,north],[west,south]];
const merc=([lon,lat])=>[R*lon*rad,R*Math.log(Math.tan(Math.PI/4+lat*rad/2))];
const wkt=points=>'POLYGON(('+points.map(p=>p.join(' ')).join(',')+'))';
const normalize=s=>String(s??'').trim().toLowerCase();
function floraEntries(value){
 if(Array.isArray(value))return value.flatMap(floraEntries);
 if(!value||typeof value!=='object')return [];
 if(Array.isArray(value.items))return floraEntries(value.items);
 return value.id&&(value.latin||value.taxonomy?.latin_navn)?[value]:[];
}
const flora=read('data/natur/flora/manifest.json').files.flatMap(f=>floraEntries(read(path.join('data/natur/flora',f))));
const index=new Map();
for(const f of flora){const key=normalize(f.latin||f.taxonomy?.latin_navn);if(!key)continue;const items=index.get(key)||[];if(!items.some(x=>x.id===f.id))items.push(f);index.set(key,items);}
assert.ok(index.size>150,'Unexpected flora catalog size');
function number(v){return v==null||String(v).trim()===''?NaN:Number(String(v).replace(',','.'));}
function binomial(o){
 const values=[o.ScientificName,o.scientificName,o.ValidScientificName,o.species,o.species?.scientificName,o.species?.ScientificName];
 for(const v of values){if(typeof v!=='string')continue;const n=normalize(v);if(index.has(n))return n;const bin=n.split(/\s+/).slice(0,2).join(' ');if(index.has(bin))return bin;}
 return '';
}
function corridorDistance(lon,lat){
 const project=([x,y])=>[(x-place.lon)*R*rad*Math.cos(lat0*rad),(y-lat0)*R*rad];
 const p=project([lon,lat]); let best=Infinity;
 for(let i=1;i<pts.length;i++){const a=project(pts[i-1]),b=project(pts[i]);const vx=b[0]-a[0],vy=b[1]-a[1];const t=Math.max(0,Math.min(1,((p[0]-a[0])*vx+(p[1]-a[1])*vy)/(vx*vx+vy*vy)));best=Math.min(best,Math.hypot(p[0]-a[0]-t*vx,p[1]-a[1]-t*vy));}
 return best;
}

// The first pass used an approximate polyline through four crossings.
// This pass verifies the actual OSM river way, clips it at the recorded
// endpoints, and only accepts uncertainty disks wholly inside the search corridor.
const xy=([lon,lat])=>[(lon-place.lon)*R*rad*Math.cos(lat0*rad),(lat-lat0)*R*rad];
function projectToLine(point,line){
 const q=xy(point);let along=0,best={distance:Infinity,along:0};
 for(let i=1;i<line.length;i++){
  const a=xy(line[i-1]),b=xy(line[i]),vx=b[0]-a[0],vy=b[1]-a[1],len=Math.hypot(vx,vy);
  if(len===0)continue;
  const t=Math.max(0,Math.min(1,((q[0]-a[0])*vx+(q[1]-a[1])*vy)/(len*len)));
  const distance=Math.hypot(q[0]-a[0]-t*vx,q[1]-a[1]-t*vy);
  if(distance<best.distance)best={distance,along:along+t*len};
  along+=len;
 }
 return best;
}
let verifiedGeometry=null,geometryStatus={status:'not_checked'};
async function verifyGeometry(){
 let url='https://api.openstreetmap.org/api/0.6/way/'+scope.riverWayId+'/full.json';
 let json, primaryError=null;
 try{json=await get(url);}
 catch(error){
  primaryError=String(error.message);
  // One bounded read from the public Overpass service. No retry storm,
  // no weakened geometry checks, and no fabricated crossing geometry.
  url='https://overpass-api.de/api/interpreter?data='+encodeURIComponent('[out:json][timeout:20];way('+scope.riverWayId+');out meta geom;');
  json=await get(url);
 }
 const way=json.elements?.find(e=>e.type==='way'&&e.id===scope.riverWayId);
 if(!way||way.tags?.waterway!=='river')throw Error('River way identity not verified');
 const nodes=new Map(json.elements.filter(e=>e.type==='node').map(e=>[e.id,[e.lon,e.lat]]));
 const line=Array.isArray(way.geometry)?way.geometry.map(p=>[p.lon,p.lat]):(way.nodes||[]).map(id=>nodes.get(id));
 if(line.length<2||line.some(p=>!p||!p.every(Number.isFinite)))throw Error('Missing river geometry nodes');
 const projections=pts.map(p=>projectToLine(p,line));
 const first=projections[0],last=projections.at(-1),direction=Math.sign(last.along-first.along),length=Math.abs(last.along-first.along);
 if(projections.some(p=>p.distance>18)||Math.abs(length-scope.clippedLengthM)>50||!direction||projections.some((p,i)=>i>0&&direction*(p.along-projections[i-1].along)<=0))throw Error('Current OSM way differs from recorded crossings: '+JSON.stringify({length,distances:projections.map(p=>Math.round(p.distance))}));
 verifiedGeometry={line,start:first.along,direction,length};
 geometryStatus={status:'verified_for_research',url,primary_error:primaryError,way_version:way.version,clipped_length_m:Math.round(length*10)/10,reference_length_m:scope.clippedLengthM,crossing_projection_distances_m:projections.map(p=>Math.round(p.distance*10)/10),attribution:'© OpenStreetMap contributors, ODbL'};
}
function exactEvidence(lon,lat,precision){
 if(!verifiedGeometry)return {status:'geometry_unverified'};
 const g=verifiedGeometry,p=projectToLine([lon,lat],g.line),along=(p.along-g.start)*g.direction;
 const qualified=along>=precision&&along<=g.length-precision&&p.distance+precision<=45;
 return {status:qualified?'inside_verified_corridor_with_uncertainty':'not_wholly_inside_verified_corridor',distance_m:Math.round(p.distance),along_m:Math.round(along)};
}

function evaluate(o,source){
 const lon=number(o.decimalLongitude??o.Longitude??o.longitude),lat=number(o.decimalLatitude??o.Latitude??o.latitude);
 const raw=o.coordinateUncertaintyInMeters??o.Precision??o.precision??o.CoordinateUncertaintyInMeters;
 const precision=number(raw);
 const year=number(o.year??String(o.CollectedDate??o.EventDate??o.eventDate??'').match(/(?:19|20)\d{2}/)?.[0]);
 const name=binomial(o);
 const matches=index.get(name)||[];
 const reject=reason=>({reason,candidate:null});
 if(!Number.isFinite(lon)||!Number.isFinite(lat))return reject('missing_coordinates');
 if(lon<west||lon>east||lat<south||lat>north)return reject('outside_envelope');
 if(!Number.isFinite(precision)||precision<=0)return reject('missing_precision');
 if(precision>35)return reject('precision_over_35m');
 if(!Number.isFinite(year)||year<2000||year>new Date().getUTCFullYear())return reject('invalid_or_old_year');
 if(o.occurrenceStatus&&o.occurrenceStatus!=='PRESENT')return reject('not_present');
 if(o.hasGeospatialIssues===true||o.informationWithheld||o.dataGeneralizations||o.sensitive===true||o.Sensitive===true)return reject('restricted_or_geospatial_issue');
 const distance=corridorDistance(lon,lat);
 if(distance>45+precision)return reject('outside_approx_corridor');
 if(matches.length===0)return reject('no_canonical_flora_match');
 if(matches.length!==1)return reject('ambiguous_canonical_match');
 const f=matches[0];
 // No precise coordinates or observer names are included in research output.
 return {reason:'candidate',candidate:{source,canonical_id:f.id,scientific_name:f.latin||f.taxonomy?.latin_navn,year,precision_m:precision,approx_corridor_distance_m:Math.round(distance),dataset:source==='GBIF'?String(o.datasetKey||''):String(o.DatasetName||o.Institution||''),source_record:source==='GBIF'&&o.key?'https://www.gbif.org/occurrence/'+o.key:typeof o.ObsUrl==='string'&&/^https:\/\/[^\s]+$/i.test(o.ObsUrl)?o.ObsUrl:null,status:'candidate_only',exact_geometry:exactEvidence(lon,lat,precision),locality_review:String(o.Locality??o.locality??'').replace(/[\r\n]+/g,' ').slice(0,160),basis_of_record:String(o.BasisOfRecord??o.basisOfRecord??'').slice(0,80)}};
}
function eligible(o,source){return evaluate(o,source).candidate;}

function rows(payload,depth=0){
 if(Array.isArray(payload))return payload;
 if(!payload||typeof payload!=='object'||depth>4)return null;
 for(const k of ['Results','results','Items','items','Observations','observations','Data','data','Rows','rows','Records','records','Result','result']){const found=rows(payload[k],depth+1);if(found!==null)return found;}
 return null;
}
async function get(url){const res=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(25000)});if(!res.ok)throw Error('HTTP '+res.status);return res.json();}
async function query(source){
 const result={source,pages:0,raw_count:0,unique_count:0,complete:false,candidates:[],rejections:{},error:null};
 const seen=new Set(),pageHashes=new Set();
 try {
  for(let i=0;i<60;i++){
   const u=new URL(source==='GBIF'?'https://api.gbif.org/v1/occurrence/search':'https://artskart2.artsdatabanken.no/publicapi/api/observations/list/');
   const size=200;
   if(source==='GBIF'){u.searchParams.set('geometry',wkt(corners));u.searchParams.set('kingdomKey','6');u.searchParams.set('hasCoordinate','true');u.searchParams.set('limit',String(size));u.searchParams.set('offset',String(i*size));}
   else{u.searchParams.set('gmWktPolygon',wkt(corners.map(merc)));u.searchParams.set('PageIndex',String(i));u.searchParams.set('PageSize',String(size));}
   const p=await get(u);const a=rows(p);
   if(a===null)throw Error('Unknown response schema');
   const keyOf=o=>String(o.key??o.Id??o.id??o.CatalogNumber??createHash('sha256').update(JSON.stringify(o)).digest('hex'));
   const hash=createHash('sha256').update(JSON.stringify(a.map(keyOf))).digest('hex');
   if(a.length&&pageHashes.has(hash))throw Error('Repeated result page: pagination incomplete');
   pageHashes.add(hash);
   result.pages++;result.raw_count+=a.length;
   for(const o of a){
    const key=keyOf(o);if(seen.has(key))continue;seen.add(key);result.unique_count++;
    const row=evaluate(o,source);if(row.candidate)result.candidates.push(row.candidate);
    else result.rejections[row.reason]=(result.rejections[row.reason]||0)+1;
   }
   if(p.endOfRecords===true||a.length<size){result.complete=true;break;}
  }
 }catch(e){result.error=String(e.message).slice(0,250);}
 return result;
}
if(process.argv.includes('--self-test')){
 assert.equal(corridorDistance(...pts[0]),0);
 assert.equal(eligible({decimalLongitude:10.7391,decimalLatitude:59.9218,year:2024,coordinateUncertaintyInMeters:7,species:'Picea abies'},'GBIF'),null);
 assert.equal(eligible({decimalLongitude:place.lon,decimalLatitude:place.lat,year:2024,species:'Picea abies'},'GBIF'),null);
 assert.equal(eligible({decimalLongitude:pts[0][0],decimalLatitude:pts[0][1],year:2024,coordinateUncertaintyInMeters:7,species:'Picea abies',occurrenceStatus:'ABSENT'},'GBIF'),null);
 assert.equal(rows({Results:[{id:1}]}).length,1);
 assert.ok(floraEntries([{id:'pack',items:[{id:'x',latin:'Taxus baccata'}]}]).some(x=>x.id==='x'));
 const [name,matches]=[...index].find(([n,v])=>v.length===1);
 const valid={decimalLongitude:pts[0][0],decimalLatitude:pts[0][1],year:2024,coordinateUncertaintyInMeters:7,ScientificName:name,species:{scientificName:name}};
 assert.equal(eligible(valid,'Artskart')?.canonical_id,matches[0].id);
 assert.equal(evaluate({...valid,coordinateUncertaintyInMeters:null},'Artskart').reason,'missing_precision');
 assert.equal(evaluate({...valid,coordinateUncertaintyInMeters:50},'Artskart').reason,'precision_over_35m');
 assert.equal(evaluate({...valid,sensitive:true},'Artskart').reason,'restricted_or_geospatial_issue');
 console.log('Ten candidate-filter checks passed; canonical scientific names:',index.size);
}else{
 try{await verifyGeometry();}catch(e){geometryStatus={status:'unverified',error:String(e.message).slice(0,350)};}
 const sources=await Promise.all(['Artskart','GBIF'].map(query));
 // Cross-provider duplicate observations are possible; do not sum counts as independent evidence.
 const report={schema:'history_go_fossveien_flora_candidate_query_v1',place_id:place.id,generated_at:new Date().toISOString(),status:'candidate_only',scope:{query_bbox:[west,south,east,north],method:'45 m padded crossing envelope; approximate distance to crossing polyline, not exact river geometry',max_precision_m:35,min_year:2000},geometry:geometryStatus,sources,note:'No candidate is approved. Check exact river geometry, observation locality and habitat, identity, duplicates, sensitive data and image rights before mapping. API error or zero matches is not absence of flora.'};
 fs.mkdirSync('artifacts/fossveien-flora-research',{recursive:true});
 fs.writeFileSync('artifacts/fossveien-flora-research/candidates.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(sources.map(s=>({source:s.source,pages:s.pages,raw_count:s.raw_count,unique_count:s.unique_count,candidate_count:s.candidates.length,rejections:s.rejections,complete:s.complete,error:s.error})),null,2));
 console.log('Geometry verification:',JSON.stringify(geometryStatus));
 const priority=new Set(['emne_ved_svartor','emne_ved_spisslonn','emne_flora_parkslirekne','emne_flora_legepestrot','emne_ved_graor']);
 const shortlist=sources.flatMap(s=>s.candidates).filter(c=>priority.has(c.canonical_id)&&c.exact_geometry.status==='inside_verified_corridor_with_uncertainty');
 console.log('Priority shortlist (still candidates):',JSON.stringify(shortlist,null,2));
 if(!sources.some(s=>s.complete)||!verifiedGeometry)process.exitCode=1;
}
