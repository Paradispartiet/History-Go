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
  check("Illustrations block both positions",()=>{const a=entry(120,100);const extra=[{style:{},getBoundingClientRect:()=>rect(85,145,120,50)},{style:{},getBoundingClientRect:()=>rect(85,65,120,30)}];setup([a],extra);assert(a.label.style.display==="none");});
  check("Map controls block lower label",()=>{const a=entry(120,100);setup([a],[],[{style:{},getBoundingClientRect:()=>rect(80,145,160,35)}]);assert(a.label.style.top==="auto");});
  check("Multiline and area labels share collision space",()=>{const a=entry(100,100,20,20,130,30);const b=entry(170,100,20,20,130,30);setup([b],[],[],false,17,[a]);assert(a.label.style.visibility==="visible"&&b.label.style.visibility==="visible"&&b.label.style.top==="auto");});
  check("Viewport edge suppresses clipped label",()=>{const a=entry(0,100);setup([a]);assert(a.label.style.display==="none");});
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
    if(result.length!==8) throw Error("Missing cases");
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
