// Candidate research only. No canonical data writes.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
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
const flora=read('data/natur/flora/manifest.json').files.flatMap(f=>read(path.join('data/natur/flora',f)));
const index=new Map();
for(const f of flora){const key=normalize(f.latin||f.taxonomy?.latin_navn);if(!key)continue;const items=index.get(key)||[];items.push(f);index.set(key,items);}
function corridorDistance(lon,lat){
 const project=([x,y])=>[(x-place.lon)*R*rad*Math.cos(lat0*rad),(y-lat0)*R*rad];
 const p=project([lon,lat]); let best=Infinity;
 for(let i=1;i<pts.length;i++){const a=project(pts[i-1]),b=project(pts[i]);const vx=b[0]-a[0],vy=b[1]-a[1];const t=Math.max(0,Math.min(1,((p[0]-a[0])*vx+(p[1]-a[1])*vy)/(vx*vx+vy*vy)));best=Math.min(best,Math.hypot(p[0]-a[0]-t*vx,p[1]-a[1]-t*vy));}
 return best;
}
function eligible(o,source){
 const lon=Number(o.decimalLongitude??o.Longitude??o.longitude),lat=Number(o.decimalLatitude??o.Latitude??o.latitude);
 const raw=o.coordinateUncertaintyInMeters??o.Precision??o.precision;
 const precision=raw==null||String(raw).trim()===''?NaN:Number(String(raw).replace(',','.'));
 const year=Number(o.year??String(o.CollectedDate??o.EventDate??'').match(/(?:19|20)\d{2}/)?.[0]);
 const name=normalize(o.species||o.ScientificName||o.scientificName);
 const matches=index.get(name)||[];
 if(!Number.isFinite(lon)||!Number.isFinite(lat)||lon<west||lon>east||lat<south||lat>north||!Number.isFinite(precision)||precision<=0||precision>35||!Number.isFinite(year)||year<2000||year>new Date().getUTCFullYear()||matches.length!==1)return null;
 if(o.occurrenceStatus&&o.occurrenceStatus!=='PRESENT')return null;
 if(o.hasGeospatialIssues===true||o.informationWithheld||o.dataGeneralizations||o.sensitive===true||o.Sensitive===true)return null;
 // Approximation using known crossings, NOT an exact clipped river polygon.
 const distance=corridorDistance(lon,lat);
 if(distance>45+precision)return null;
 const f=matches[0];
 return {source,canonical_id:f.id,scientific_name:f.latin||f.taxonomy?.latin_navn,year,precision_m:precision,approx_corridor_distance_m:Math.round(distance),dataset:source==='GBIF'?String(o.datasetKey||''):String(o.DatasetName||o.Institution||''),source_record:source==='GBIF'&&o.key?'https://www.gbif.org/occurrence/'+o.key:typeof o.ObsUrl==='string'&&/^https:\/\//.test(o.ObsUrl)?o.ObsUrl:null,status:'candidate_only'};
}
function rows(payload,depth=0){
 if(Array.isArray(payload))return payload;
 if(!payload||typeof payload!=='object'||depth>4)return null;
 for(const k of ['Results','results','Items','items','Observations','observations','Data','data','Rows','rows','Records','records','Result','result']){const found=rows(payload[k],depth+1);if(found!==null)return found;}
 return null;
}
async function get(url){const res=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(25000)});if(!res.ok)throw Error('HTTP '+res.status);return res.json();}
async function query(source){
 const result={source,pages:0,raw_count:0,complete:false,candidates:[],error:null};
 try {
  for(let i=0;i<12;i++){
   const u=new URL(source==='GBIF'?'https://api.gbif.org/v1/occurrence/search':'https://artskart2.artsdatabanken.no/publicapi/api/observations/list/');
   const size=200;
   if(source==='GBIF'){u.searchParams.set('geometry',wkt(corners));u.searchParams.set('kingdomKey','6');u.searchParams.set('hasCoordinate','true');u.searchParams.set('limit',String(size));u.searchParams.set('offset',String(i*size));}
   else{u.searchParams.set('gmWktPolygon',wkt(corners.map(merc)));u.searchParams.set('PageIndex',String(i));u.searchParams.set('PageSize',String(size));}
   const p=await get(u);const a=rows(p);
   if(a===null)throw Error('Unknown response schema');
   result.pages++;result.raw_count+=a.length;
   result.candidates.push(...a.map(o=>eligible(o,source)).filter(Boolean));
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
 console.log('Five candidate-filter checks passed'); 
}else{
 const sources=await Promise.all(['Artskart','GBIF'].map(query));
 // Cross-provider duplicate observations are possible; do not sum counts as independent evidence.
 const report={schema:'history_go_fossveien_flora_candidate_query_v1',place_id:place.id,generated_at:new Date().toISOString(),status:'candidate_only',scope:{query_bbox:[west,south,east,north],method:'45 m padded crossing envelope; approximate distance to crossing polyline, not exact river geometry',max_precision_m:35,min_year:2000},sources,note:'No candidate is approved. Check exact river geometry, observation locality and habitat, identity, duplicates, sensitive data and image rights before mapping. API error or zero matches is not absence of flora.'};
 fs.mkdirSync('artifacts/fossveien-flora-research',{recursive:true});
 fs.writeFileSync('artifacts/fossveien-flora-research/candidates.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(sources.map(s=>({source:s.source,pages:s.pages,raw_count:s.raw_count,candidate_count:s.candidates.length,complete:s.complete,error:s.error})),null,2));
 if(!sources.some(s=>s.complete))process.exitCode=1;
}
