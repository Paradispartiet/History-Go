import assert from "node:assert/strict";
// The one grandfathered source duplicate is intentional legacy input; the
// compiler keeps its first (canonical) record. All other identities must be
// unique and source/runtime rows must remain exactly equal.
export const flattenFauna = xs => xs.flatMap(x => x.kind === "emne_pack" ? flattenFauna(x.items) : [x]);
export function assertFaunaSourceRuntimeParity(json){
 const files=json("data/natur/fauna/manifest.json").files;
 const grouped=new Map();
 for(const file of files){
  const data=json("data/natur/fauna/"+file);
  const rows=Array.isArray(data)?data:Array.isArray(data.fauna)?data.fauna:[data];
  for(const row of flattenFauna(rows)){
   assert(row.id,"Every canonical fauna record must have an ID");
   const values=grouped.get(row.id)||[];values.push({file,row});grouped.set(row.id,values);
  }
 }
 const duplicates=[...grouped].filter(([,values])=>values.length>1);
 assert.deepEqual(duplicates.map(([id,values])=>[id,values.map(x=>x.file)]),[["emne_fauna_munk",["extra_missing_fauna_ids.json","fugler_etne_stordalen.json"]]],"Only the known, exact legacy Munk duplicate is allowed");
 const runtime=flattenFauna(json("data/runtime/nature-all.json").groups.fauna.flatMap(json));
 assert.equal(new Set(runtime.map(x=>x.id)).size,runtime.length,"Runtime IDs must be unique");
 assert.equal(runtime.length,grouped.size,"No missing or additional runtime fauna record");
 assert.deepEqual(runtime.map(x=>x.id),[...grouped.keys()],"Canonical ordering and IDs must match the runtime");
 for(const item of runtime)assert.deepEqual(item,grouped.get(item.id)[0].row,"Canonical first source record must exactly match runtime: "+item.id);
 return runtime;
}
