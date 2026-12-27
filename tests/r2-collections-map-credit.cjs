const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),assert=require("node:assert/strict");
const ROOT=path.resolve(__dirname,"..");
const manifest=JSON.parse(fs.readFileSync(path.join(ROOT,"docs/R2_COLLECTION_MAP_ORIGINALS_20261227.json"),"utf8"));
const load=p=>fs.readFileSync(path.join(ROOT,p),"utf8");
const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const marker='  if (document.readyState === "loading")';
let code=load("js/ui/place-rounds-visual-collections.js");
assert(code.includes(marker),"Visual collection test access point changed");
code=code.replace(marker,"  global.__audit={collectionItems,selectedIds,defFor,renderRows}; return;\n"+marker);
for(const r of manifest.collections){
  const runtime=JSON.parse(load(r.runtime)),w={PLACES:[runtime.place],PEOPLE:runtime.people||[],BRANDS:runtime.brands||[],addEventListener(){}};
  vm.runInNewContext(code,{window:w,document:{},console,URL});
  const a=w.__audit;assert(a.selectedIds(runtime.place).includes(r.collection),r.id+" active collection");
  const item=a.collectionItems(runtime.place,r.collection).find(x=>x.id===r.id&&x.image===r.path);
  assert(item,r.id+" active selected item");
  const h=a.renderRows([item],a.defFor(runtime.place,r.collection),true),m=r.meta;
  const visible=h.replace(/<[^>]+>/g," ");
  assert(visible.toLowerCase().includes(esc(m.creator).toLowerCase()),r.id+" creator");
  assert(visible.includes(esc(m.credit.replace(/^(?:foto|illustrasjon):\s*/i,""))),r.id+" credit");
  assert(h.includes('href="'+esc(m.sourcePage)+'"'),r.id+" source");
  assert(visible.includes(esc(m.license)),r.id+" license");
  if(m.license!=="Public domain"){
    assert(h.includes('href="'+esc(m.licenseUrl)+'"'),r.id+" license link");
    assert(visible.includes(esc(m.transformation))||(/without crop|without cropping/i.test(m.transformation)&&visible.includes("Tilpasset WebP uten beskjæring")),r.id+" modification");
  }
}
(async()=>{
 const registry=JSON.parse(load("data/places/map-logos.json")),w={};
 vm.runInNewContext(load("js/ui/place-map-logos.js"),{window:w,URL,document:{getElementById:()=>null},fetch:async()=>({ok:true,json:async()=>registry})});
 await w.HGPlaceMapLogos.load();
 for(const r of manifest.maps){
   const c=w.HGPlaceMapLogos.getCredit(r.placeId);
   assert(c&&c.src===r.path&&c.creator==="History Go"&&c.license==="project_asset"&&c.licenseUrl===null,r.placeId+" exact project map credit");
   assert(c.references.length>0&&c.reviewNote===r.visualReview.note.trim(),r.placeId+" source references and documented review");
 }
 console.log("Actual selected collection attribution 68/68; exact active map credit resolver 28/28");
})().catch(e=>{console.error(e);process.exitCode=1})
