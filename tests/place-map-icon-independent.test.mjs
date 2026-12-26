import test from "node:test";
import assert from "node:assert/strict";
import {createMapIconTierPolicy} from "../js/ui/place-map-icon-tiers.mjs";
const type="museum",base="bilder/kart/typer/";
const hash="a".repeat(64),blob="b".repeat(40);
const icon={type,sourceKind:"type-original",src:base+"museum-v1.webp",gitBlob:blob,sha256:hash,master:{png:base+"kilde/museum-v1.png",pngSHA256:hash,svg:base+"kilde/museum-v1.svg",svgSHA256:hash},rights:"original_project_art",visualReview:{approved:true}};
const assignment={placeId:"example_museum",type,reason:"Reviewed exhibition museum.",placeFile:"data/places/kunst/oslo/example_museum.json",review:{status:"source_verified",sourceSHA256:hash,runtimeSHA256:hash,coordStatus:"verified",sourceCommit:blob}};
const create=( standardIcons=[icon],assignments=[assignment])=>createMapIconTierPolicy({version:1,variants:[],standardIcons,assignments});
test("independent map-only source has exact safe asset paths and reviewed assignments",()=>{
 const policy=create();
 assert.deepEqual(policy.fallback("example_museum"),{src:icon.src,tier:"standard",scope:"type",type});
 assert.equal(policy.classify("example_museum",icon.src),null);
 assert.equal(policy.classify("example_museum","bilder/kart/steder/example_museum-v7.webp").tier,"approved-illustration");
 assert.equal(policy.fallback("another_museum"),null);
});
test("independent asset rights, path, hashes, review and assignments fail closed",()=>{
 for(const changed of [{src:"../museum.webp"},{src:base+"castle-v1.webp"},{sha256:"bad"},{gitBlob:"bad"},{sourcePlaceId:"someplace"},{rights:"unknown"},{visualReview:{approved:false}},{master:{...icon.master,svg:base+"kilde/castle-v1.svg"}},{master:{...icon.master,pngSHA256:"bad"}}]){
  assert.equal(create([{...icon,...changed}]).fallback(assignment.placeId),null,JSON.stringify(changed));
 }
 for(const changed of [{review:null},{review:{...assignment.review,coordStatus:"invalid"}},{review:{...assignment.review,status:"candidate"}},{review:{...assignment.review,sourceSHA256:"bad"}},{placeFile:"../x.json"},{reason:""}]){
  assert.equal(create([icon],[{...assignment,...changed}]).fallback(assignment.placeId),null,JSON.stringify(changed));
 }
 assert.equal(create([icon,icon]).fallback(assignment.placeId),null);
 assert.equal(create([icon],[assignment,assignment]).fallback(assignment.placeId),null);
});
