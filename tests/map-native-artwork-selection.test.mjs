import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

function cases(source) {
  const start=source.indexOf("function getMapIllustrationSource(");
  const end=source.indexOf("function updateNativeDetailDotSizes(",start);
  assert.ok(start>=0 && end>start);
  const ctx={MAP:{project:([x,y])=>({x,y})},favoriteViewOnly:false,isBadgeMarkerMode:()=>true,useNativeTouchDetailMarkers:()=>true,nativeDetailBadgeDiameter:()=>40,nativeDetailDotDiameter:()=>8};
  const {selectMapIllustrationEntries:select,getMapIllustrationSource:validate,mapIllustrationDiameter:diameter}=runInNewContext(source.slice(start,end)+"\n({selectMapIllustrationEntries,getMapIllustrationSource,mapIllustrationDiameter})",ctx);
  const image={complete:true,naturalWidth:100};
  const point=(x,y,art=true,badge=true)=>({lon:x,lat:y,element:{style:{}},illustrationImage:art?image:null,badgeImage:badge?image:null});
  const a=point(100,100), b=point(150,100), c=point(230,100), d=point(162,100);
  const eq=(actual,expected)=>{assert.equal(actual.size,expected.length);for(const p of expected)assert.ok(actual.has(p));};
  eq(select([a],[],17),[a]);
  eq(select([a,b],[],17),[]);
  eq(select([a,c],[],17),[a,c]);
  eq(select([a,d],[],17),[a]);
  eq(select([a],[],16),[]);
  eq(select([point(100,100,false)],[],17),[]);
  const area={marker:{getLngLat:()=>({lng:130,lat:100})},element:{style:{width:"40px",height:"40px"}}};
  eq(select([a],[area],17),[]);
  const hidden=point(130,100);hidden.element.style.opacity="0";
  eq(select([a,hidden],[],17),[a]);
  const broken=point(100,100);broken.illustrationImage={complete:true,naturalWidth:0};
  eq(select([broken],[],17),[]);
  ctx.favoriteViewOnly=true;eq(select([a],[],17),[]);
  ctx.favoriteViewOnly=false;ctx.useNativeTouchDetailMarkers=()=>false;eq(select([a],[],17),[]);
  assert.equal(diameter(16.5),56);assert.equal(diameter(20),80);
  assert.equal(validate(" bilder/kart/oslo/test.webp "),"bilder/kart/oslo/test.webp");
  assert.equal(validate("assets/map-illustrations/test.png"),"assets/map-illustrations/test.png");
  for(const value of ["https://example.com/test.webp","bilder/places/test.webp","bilder/kart/../test.png","bilder/kart/test.jpg",null])assert.equal(validate(value),"");
}
for(const path of ["js/map.ts","js/map.js","dist/web/map.js"])test(path+" native artwork selection",()=>cases(readFileSync(new URL("../"+path,import.meta.url),"utf8")));
