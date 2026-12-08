import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
function runCases(factory) {
  const results = [];
  function check(name, test) {
    test();
    results.push(name);
  }
  function assert(condition) { if (!condition) throw Error("Assertion failed"); }
  function rect(x,y,w,h) { return {left:x,top:y,right:x+w,bottom:y+h,width:w,height:h}; }
  function entry(x,y,w=40,h=40,labelWidth=100,labelHeight=15) {
    const element = {style:{},getBoundingClientRect:()=>rect(x,y,w,h)};
    const label={style:{},textContent:"Stedsnavn",getBoundingClientRect(){
      if (this.style.left === "calc(100% + 7px)") return rect(x+w+7,y+h/2-labelHeight/2,labelWidth,labelHeight);
      if (this.style.right === "calc(100% + 7px)") return rect(x-labelWidth-7,y+h/2-labelHeight/2,labelWidth,labelHeight);
      return rect(x+w/2-labelWidth/2,this.style.bottom==="auto"?y+h+7:y-labelHeight-7,labelWidth,labelHeight);
    }};
    return {element,label};
  }
  function setup(entries,extra=[],controls=[],moving=false,zoom=17,areas=[]) {
    const map={getZoom:()=>zoom,isMoving:()=>moving,getContainer:()=>({
      getBoundingClientRect:()=>rect(0,0,400,400),
      querySelectorAll:()=>[...areas,...entries].map(x=>x.element).concat(extra)
    })};
    const run=factory(map,new Map(areas.map((e,i)=>[i,e])),new Map(entries.map((e,i)=>[i,e])),{querySelectorAll:()=>controls});
    run();
  }
  check("Free space below marker",()=>{const a=entry(120,100);setup([a]);assert(a.label.style.visibility==="visible"&&a.label.style.bottom==="auto");});
  check("Adjacent badge forces label above",()=>{const a=entry(120,100);const b=entry(120,150);setup([a,b]);assert(a.label.style.visibility==="visible"&&a.label.style.top==="auto");});
  const verticalObstacles=()=>[{style:{},getBoundingClientRect:()=>rect(85,145,120,50)},{style:{},getBoundingClientRect:()=>rect(85,65,120,30)}];
  check("Illustrations block vertical positions, right remains available",()=>{const a=entry(120,100);setup([a],verticalObstacles());assert(a.label.style.visibility==="visible"&&a.label.style.left==="calc(100% + 7px)"&&a.label.style.transform==="translateY(-50%)");});
  check("Right obstacle forces left",()=>{const a=entry(120,100);setup([a],[...verticalObstacles(),{style:{},getBoundingClientRect:()=>rect(167,105,120,30)}]);assert(a.label.style.visibility==="visible"&&a.label.style.right==="calc(100% + 7px)"&&a.label.style.left==="auto");});
  check("All four positions blocked hides text",()=>{const a=entry(120,100);setup([a],[...verticalObstacles(),{style:{},getBoundingClientRect:()=>rect(167,105,120,30)},{style:{},getBoundingClientRect:()=>rect(0,105,113,30)}]);assert(a.label.style.display==="none");});
  check("Map controls block lower label",()=>{const a=entry(120,100);setup([a],[],[{style:{},getBoundingClientRect:()=>rect(80,145,160,35)}]);assert(a.label.style.top==="auto");});
  check("Multiline and area labels share collision space",()=>{const a=entry(100,100,20,20,130,30);const b=entry(170,100,20,20,130,30);setup([b],[],[],false,17,[a]);assert(a.label.style.visibility==="visible"&&b.label.style.visibility==="visible"&&b.label.style.top==="auto");});
  check("Viewport edge uses inward position",()=>{const a=entry(0,100);setup([a]);assert(a.label.style.visibility==="visible"&&a.label.style.left==="calc(100% + 7px)");});
  check("Repeated layout resets horizontal styles",()=>{const a=entry(120,100);setup([a],verticalObstacles());assert(a.label.style.left==="calc(100% + 7px)");setup([a]);assert(a.label.style.left==="50%"&&a.label.style.right==="auto"&&a.label.style.top==="calc(100% + 7px)"&&a.label.style.transform==="translateX(-50%)");});
  check("Moving map hides text",()=>{const a=entry(120,100);setup([a],[],[],true);assert(a.label.style.display==="none");});
  check("Low zoom hides text",()=>{const a=entry(120,100);setup([a],[],[],false,14);assert(a.label.style.display==="none");});
  return results;
}
for (const path of ["js/map.js","dist/web/map.js","js/map.ts"]) {
  test(path + " measured label layout", () => {
    const source = readFileSync(path,"utf8");
    const start = source.indexOf("function hideNativeDetailLabels()");
    const end = source.indexOf("function updateNativeDetailDotSizes()",start);
    if(start<0||end<0) throw Error("Missing layout functions");
    const code = source.slice(start,end);
    const result = runCases((MAP,placeAreaMarkers,placeDetailMarkers,document) => {
      return runInNewContext(code+"\nupdateNativeDetailLabelVisibility", {MAP,placeAreaMarkers,placeDetailMarkers,document,START:{zoom:13},PLACE_DETAIL_LABEL_MIN_ZOOM:15});
    });
    if(result.length!==11) throw Error("Missing cases");
  });
}

for (const path of ["js/map.ts", "js/map.js", "dist/web/map.js"]) {
  test(path + " accepts only dedicated local map illustration assets", () => {
    const source = readFileSync(path, "utf8");
    const start = source.indexOf("function getMapIllustrationSource(");
    const end = source.indexOf("function nativeDetailDotDiameter(", start);
    if (start < 0 || end < 0) throw Error("Missing illustration validation");
    const validate = runInNewContext(source.slice(start, end) + "\ngetMapIllustrationSource");
    const cases = [
      ["bilder/kart/oslo/centralbanken.webp", "bilder/kart/oslo/centralbanken.webp"],
      ["assets/map-illustrations/test.png", "assets/map-illustrations/test.png"],
      ["bilder/places/test.webp", ""],
      ["https://example.com/test.webp", ""],
      ["bilder/kart/../test.png", ""],
      ["bilder/kart/test.jpg", ""],
      [null, ""]
    ];
    for (const [input, expected] of cases) {
      if (validate(input) !== expected) throw Error("Unexpected result: " + input);
    }
  });
}

function illustrationCases(select) {
  const point = (x,y,art=true,badge=true) => ({lon:x,lat:y,illustrationImage:art?{complete:true,naturalWidth:100}:null,badgeImage:badge?{complete:true,naturalWidth:50}:null});
  const a=point(100,100), b=point(150,100), c=point(220,100);
  const eq=(actual,expected)=>{if(actual.size!==expected.length || expected.some(e=>!actual.has(e))) throw Error("Unexpected illustration selection");};
  eq(select([a],[],17),[a]);
  eq(select([a,b],[],17),[]);
  eq(select([a,c],[],17),[a,c]);
  const d=point(162,100);
  eq(select([a,d],[],17),[a]);
  eq(select([a],[],16),[]);
  const broken=point(100,100,false);
  eq(select([broken],[],17),[]);
  const area={marker:{getLngLat:()=>({lng:130,lat:100})},element:{style:{width:"40px",height:"40px"}}};
  eq(select([a],[area],17),[]);
  return 7;
}
for (const path of ["js/map.ts","js/map.js","dist/web/map.js"]) {
  test(path + " landmark artwork avoids other markers",()=>{
    const source=readFileSync(path,"utf8");
    const start=source.indexOf("function selectMapIllustrationEntries(");
    const end=source.indexOf("function updateNativeDetailDotSizes(",start);
    if(start<0 || end<0) throw Error("Missing illustration selection");
    const select=runInNewContext(source.slice(start,end)+"\nselectMapIllustrationEntries",{
      MAP:{project:([x,y])=>({x,y})},favoriteViewOnly:false,isBadgeMarkerMode:()=>true,
      nativeDetailBadgeDiameter:()=>40,nativeDetailDotDiameter:()=>6
    });
    if(illustrationCases(select)!==7) throw Error("Missing artwork tests");
  });
}

for (const path of ["js/map.ts", "js/map.js", "dist/web/map.js"]) {
  test(path + " keeps navigation labels and fades duplicate background POIs", () => {
    const source = readFileSync(path, "utf8");
    const start = source.indexOf("function standardBackgroundLabelOpacity(");
    const end = source.indexOf("function tuneStandardBaseMapStyle(",start);
    const fn = runInNewContext(source.slice(start,end)+"\nstandardBackgroundLabelOpacity");
    for (const name of ["road_label", "street-name", "rail_station", "water_label", "place_label", "city-name", "park-label", "transportation_name poi"]) {
      if (fn(name,.7) !== .7) throw Error("Navigation label unexpectedly hidden: "+name);
    }
    for (const name of ["poi_label", "shop-name", "amenity label", "building_name", "restaurant-label"]) {
      if (JSON.stringify(fn(name,.7)) !== JSON.stringify(["interpolate",["linear"],["zoom"],14,.7,15,0])) throw Error("POI not faded: "+name);
    }
  });
}

test("Place index preserves only dedicated map illustration paths", () => {
  const source = readFileSync("tools/build_places_index.mts", "utf8");
  const fields = source.match(/const LIGHT_FIELDS = (\[[\s\S]*?\]) as const;/);
  if (!fields) throw Error("Missing index fields");
  const start = source.indexOf("function pickLight(");
  const end = source.indexOf("async function readJson(",start);
  const functionCode = source.slice(start,end)
    .replace("place: PlaceRow", "place")
    .replace("): LightPlace", ")")
    .replace("const out: LightPlace", "const out");
  const pick = runInNewContext("const LIGHT_FIELDS = "+fields[1]+";\n"+functionCode+"\npickLight");
  const image = "bilder/places/test.webp";
  const art = "bilder/kart/oslo/test.webp";
  const original = {id:"test",name:"Test",lat:59.9,lon:10.7,image,frontImage:image,mapIllustration:" "+art+" "};
  const row = pick(original,"places/test.json");
  if(row.mapIllustration !== art || row.image !== image || row.frontImage !== image || row.lat !== original.lat || row.lon !== original.lon) throw Error("Index lost illustration or original data");
  for(const value of [image,"https://example.com/test.webp","bilder/kart/../test.png",null,42]) {
    if("mapIllustration" in pick({...original,mapIllustration:value})) throw Error("Invalid artwork was indexed");
  }
  if("mapIllustration" in pick({id:"test"})) throw Error("Absent artwork must stay absent");
});
