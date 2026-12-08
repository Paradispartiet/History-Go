import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
function cases(source) {
  const start=source.indexOf("function mapLogoVisible("),end=source.indexOf("function mapLogoSrc(",start);
  assert.ok(start>=0 && end>start);
  const approved=new Set(["a","b"]);
  const ctx={MAP:{project:([x,y])=>({x,y})},PLACE_DETAIL_BADGE_MIN_ZOOM:15.8,PLACE_MAP_LOD_DETAIL:"detail",isBadgeMarkerMode:()=>false,favoriteSymbolMode:()=>false,interpolatePlaceAreaMarkerSide:()=>20,nativeDetailDotDiameter:()=>8,mapLogoSrc:(id,zoom)=>approved.has(id)&&zoom>=15.8?"approved":""};
  const select=runInNewContext(source.slice(start,end)+"\nselectMapLogoEntries",ctx);
  const point=(id,x,y,area=false)=>({properties:{id,mapLod:area?"area":"detail"},geometry:{coordinates:[x,y]}});
  const entry=(id,loaded=true)=>({element:{dataset:{placeId:id},style:{}},badgeImage:{dataset:{placeMapLogo:"1"},complete:true,naturalWidth:loaded?100:0}});
  const a=entry("a"),b=entry("b"),only=[point("a",100,100)];
  const eq=(entries,points,z,expected)=>{const result=select(entries,points,z);assert.equal(result.size,expected.length);for(const e of expected)assert.ok(result.has(e));};
  eq([a],only,17,[a]);eq([a],only,15.79,[]);eq([a],only,15.8,[a]);
  eq([a,b],[...only,point("b",140,100)],17,[]);
  eq([a,b],[...only,point("b",200,100)],17,[a,b]);
  eq([a],[...only,point("unmounted",125,100)],17,[]);
  eq([a],[...only,point("area",130,100,true)],17,[]);
  eq([entry("a",false)],only,17,[]);
  eq([a],[...only,point("b",140,100)],17,[]);
  ctx.isBadgeMarkerMode=()=>true;eq([a],only,17,[]);
  ctx.isBadgeMarkerMode=()=>false;ctx.favoriteSymbolMode=()=>true;eq([a],only,17,[]);
  ctx.favoriteSymbolMode=()=>false;ctx.MAP={};eq([a],only,17,[]);
}
for(const path of ["js/map.ts","js/map.js","dist/web/map.js"])test(path+" approved native artwork collision selection",()=>cases(readFileSync(new URL("../"+path,import.meta.url),"utf8")));
