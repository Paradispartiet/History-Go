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
  function setup(entries,extra=[],controls=[],moving=false,zoom=17,areas=[],vectors=[]) {
    const map={getZoom:()=>zoom,isMoving:()=>moving, getLayer:()=>vectors.length>0, queryRenderedFeatures:()=>vectors, project:([x,y])=>({x,y}),getContainer:()=>({
      getBoundingClientRect:()=>rect(0,0,400,400),
      querySelectorAll:()=>[...areas,...entries].map(x=>x.element).concat(extra)
    })};
    const run=factory(map,new Map(areas.map((e,i)=>[e.id ?? i,e])),new Map(entries.map((e,i)=>[e.id ?? i,e])),{querySelectorAll:()=>controls});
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
  function illustrate(a) { a.element.classList={contains:name=>name==="has-place-illustration"}; return a; }
  check("Only visible illustrations earn early names",()=>{
    const a=illustrate(entry(80,80)),b=entry(270,260);
    setup([a,b],[],[],false,13.49);assert(a.label.style.display==="none");
    setup([a,b],[],[],false,13.5);assert(a.label.style.visibility==="visible"&&b.label.style.display==="none");
    setup([a,b],[],[],false,15);assert(a.label.style.visibility==="visible"&&b.label.style.visibility==="visible");
  });
  check("Illustrated places have priority over ordinary area names",()=>{
    const a=illustrate(entry(100,100,20,20,130,30)),b=entry(170,100,20,20,130,30);
    setup([a],[],[],false,17,[b]);assert(a.label.style.bottom==="auto"&&b.label.style.top==="auto");
  });
  check("Equal-priority labels are independent of marker insertion order",()=>{
    const a=entry(100,100,20,20,130,30),b=entry(170,100,20,20,130,30);a.id="a";b.id="b";
    setup([b,a]);const first=[a.label.style.top,b.label.style.top];
    setup([a,b]);assert(first[0]===a.label.style.top&&first[1]===b.label.style.top&&b.label.style.top==="auto");
  });
  check("Rendered vector-only points reserve space for other labels",()=>{
    const a=entry(120,100);a.id="a";
    const vector={properties:{id:"other",mapLod:"detail"},geometry:{type:"Point",coordinates:[140,154]}};
    setup([a],[],[],false,17,[],[vector]);assert(a.label.style.visibility==="visible"&&a.label.style.top==="auto");
  });
  check("A vector point does not block its own name",()=>{
    const a=entry(120,100);a.id="a";
    const vector={properties:{id:"a",mapLod:"detail"},geometry:{type:"Point",coordinates:[140,154]}};
    setup([a],[],[],false,17,[],[vector]);assert(a.label.style.visibility==="visible"&&a.label.style.bottom==="auto");
  });
  check("Invalid zoom hides all labels",()=>{const a=illustrate(entry(120,100));setup([a],[],[],false,NaN);assert(a.label.style.display==="none");});
  return results;
}
for (const path of ["js/map.js","dist/web/map.js","js/map.ts"]) {
  test(path + " measured label layout", () => {
    const source = readFileSync(path,"utf8");
    const start = source.indexOf("function hideNativeDetailLabels()");
    const end = source.indexOf("function syncMapLogoFeatureState(",start);
    if(start<0||end<0) throw Error("Missing layout functions");
    const code = source.slice(start,end);
    const result = runCases((MAP,placeAreaMarkers,placeDetailMarkers,document) => {
      return runInNewContext(code+"\nupdateNativeDetailLabelVisibility", {MAP,placeAreaMarkers,placeDetailMarkers,document,START:{zoom:13},PLACE_DETAIL_LABEL_MIN_ZOOM:15,L_DOTS:"dots",useNativeTouchDetailMarkers:()=>false,mapLogoFallbackSide:()=>16});
    });
    if(result.length!==17) throw Error("Missing cases");
  });
}
