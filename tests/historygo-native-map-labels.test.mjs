import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

function runCases(source) {
  const start=source.indexOf("function hideNativeDetailLabels()");
  const end=source.indexOf("function syncMapLogoFeatureState(",start);
  assert.ok(start>=0 && end>start);
  const rect=(x,y,w,h)=>({left:x,top:y,right:x+w,bottom:y+h,width:w,height:h});
  const entry=(x,y,w=40,h=40,lw=100,lh=15)=>{
    const element={style:{},getBoundingClientRect:()=>rect(x,y,w,h)};
    const label={style:{},textContent:"Stedsnavn",getBoundingClientRect(){
      if(this.style.left==="calc(100% + 7px)")return rect(x+w+7,y+h/2-lh/2,lw,lh);
      if(this.style.right==="calc(100% + 7px)")return rect(x-lw-7,y+h/2-lh/2,lw,lh);
      return rect(x+w/2-lw/2,this.style.bottom==="auto"?y+h+7:y-lh-7,lw,lh);
    }};
    return {element,label};
  };
  const obstacle=(x,y,w,h)=>({getBoundingClientRect:()=>rect(x,y,w,h)});
  const vertical=[obstacle(85,145,120,50),obstacle(85,65,120,30)];
  function run(entries,extra=[],controls=[],moving=false,zoom=17,native=true,favorite=false){
    const MAP={getZoom:()=>zoom,isMoving:()=>moving,getContainer:()=>({getBoundingClientRect:()=>rect(0,0,400,400),querySelectorAll:()=>[...entries.map(e=>e.element),...extra]})};
    const placeDetailMarkers=new Map(entries.map((e,i)=>[i,e]));
    runInNewContext(source.slice(start,end)+"\nupdateNativeDetailLabelVisibility()",{MAP,placeAreaMarkers:new Map(),placeDetailMarkers,START:{zoom:13},PLACE_DETAIL_LABEL_MIN_ZOOM:15,useNativeTouchDetailMarkers:()=>native,favoriteSymbolMode:()=>favorite,document:{querySelectorAll:()=>controls}});
  }
  let a=entry(120,100);run([a]);assert.equal(a.label.style.top,"calc(100% + 7px)");assert.equal(a.label.style.visibility,"visible");
  a=entry(120,100);run([a,entry(120,150)]);assert.equal(a.label.style.top,"auto");
  a=entry(120,100);run([a],vertical);assert.equal(a.label.style.left,"calc(100% + 7px)");
  a=entry(120,100);run([a],[...vertical,obstacle(167,105,120,30)]);assert.equal(a.label.style.right,"calc(100% + 7px)");
  a=entry(120,100);run([a],[...vertical,obstacle(167,105,120,30),obstacle(0,105,113,30)]);assert.equal(a.label.style.display,"none");
  a=entry(0,100);run([a]);assert.equal(a.label.style.left,"calc(100% + 7px)");
  a=entry(120,100);run([a],[],[obstacle(80,145,160,35)]);assert.equal(a.label.style.top,"auto");
  a=entry(120,100);run([a],[],[],true);assert.equal(a.label.style.display,"none");
  a=entry(120,100);run([a],[],[],false,14);assert.equal(a.label.style.display,"none");
  a=entry(120,100);run([a],[],[],false,17,false);assert.equal(a.label.style.visibility,"visible");
  a=entry(120,100);run([a],[],[],false,17,false,true);assert.equal(a.label.style.visibility,"visible");
  a=entry(120,100,40,40,120,30);run([a],vertical);assert.equal(a.label.style.left,"calc(100% + 7px)");run([a]);assert.equal(a.label.style.left,"50%");assert.equal(a.label.style.right,"auto");
}
for (const path of ["js/map.ts","js/map.js","dist/web/map.js"]) test(path+" native map placement",()=>runCases(readFileSync(path,"utf8")));
