import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const sources=["js/map.ts","js/map.js","dist/web/map.js"];
function getPaint(source){
  const glow=source.match(/function getPlaceGlowPaint\(isArea = false\) \{[\s\S]*?\n\s*\}(?=\n\s*function getPlaceLabelPaint)/)?.[0];
  const visibility=source.match(/function getPlaceDetailVisibility\([^)]*\) \{[\s\S]*?\n\s*\}/)?.[0];
  assert(glow&&visibility);
  return (standard,area)=>JSON.parse(JSON.stringify(vm.runInNewContext(
    visibility.replace("opacity?: number | unknown[]","opacity")+"\n"+glow+"\ngetPlaceGlowPaint(isArea)",
    {PLACE_DETAIL_MIN_ZOOM:9.8,PLACE_DETAIL_FULL_ZOOM:12.7,isStandardMapStyle:()=>standard,isArea:area}
  )));
}
function containsZoom(v){return Array.isArray(v)&&(v[0]==="zoom"||v.some(containsZoom));}
function validZoomShape(expr){
 if(!containsZoom(expr))return true;
 return ["interpolate","step"].includes(expr[0])&&JSON.stringify(expr[expr[0]==="interpolate"?2:1])==='["zoom"]'&&!expr.slice(expr[0]==="interpolate"?3:2).some(containsZoom);
}
function evaluate(expr,zoom,trust,illustrated){
 if(!Array.isArray(expr))return expr;
 const [op,...args]=expr, ev=x=>evaluate(x,zoom,trust,illustrated);
 switch(op){
 case "zoom":return zoom;
 case "interpolate":{
  const input=ev(args[1]),stops=args.slice(2);
  if(input<=stops[0])return ev(stops[1]);
  for(let i=2;i<stops.length;i+=2)if(input<=stops[i]){
   const left=ev(stops[i-1]),right=ev(stops[i+1]),factor=(input-stops[i-2])/(stops[i]-stops[i-2]);
   return left+(right-left)*factor;
  }
  return ev(stops.at(-1));
 }
 case "*":return args.reduce((n,a)=>n*ev(a),1);
 case "case":return ev(args[0])?ev(args[1]):ev(args[2]);
 case "boolean":{const v=ev(args[0]);return typeof v==="boolean"?v:ev(args[1]);}
 case "feature-state":assert.equal(args[0],"illustrated");return illustrated;
 case "get":assert.equal(args[0],"coordinateTrust");return trust;
 case "in":return ev(args[1]).includes(ev(args[0]));
 case "literal":return args[0];
 default:throw Error("unexpected expression "+op);
 }
}
test("glow opacity uses a MapLibre-valid top-level camera expression in all shipped builds, retaining feature-state, trust and fade semantics",()=>{
 for(const file of sources){
  const paint=getPaint(fs.readFileSync(file,"utf8"));
  for(const standard of [true,false])for(const area of [true,false]){
   const expr=paint(standard,area)["circle-opacity"];
   assert.ok(validZoomShape(expr),file+" must not nest a zoom expression under multiplication");
   for(const zoom of [5,9.8,10.5,11.25,12.7,16])for(const trust of ["verified","review","unknown"])for(const illustrated of [true,false,undefined]){
    const fade=area?1:Math.max(0,Math.min(1,(zoom-9.8)/(12.7-9.8)));
    const expected=(standard?trust==="verified"?0.24:0.12:0.45)*fade*(illustrated?0:1);
    assert.ok(Math.abs(evaluate(expr,zoom,trust,illustrated)-expected)<1e-9,[file,zoom,standard,area,trust,illustrated]);
   }
  }
 }
});
