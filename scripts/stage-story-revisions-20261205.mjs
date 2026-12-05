import fs from "node:fs";
import { execFileSync } from "node:child_process";
const base = "0f1e046ac8b591eb998d4bcad98ad50e3bf2017c";
const branch = "stories/integration-20261205";
const pins = [[7710,"c53a2c9eb8f2af68834864d9e5693ffa2461e5bf",5],[7711,"2e7359e47fc6f34e11c32f832d021dc196e90b9c",6],[7712,"3c1e43079680a26df330a5b967466e5ad6778d06",7],[7714,"b50f26df2b86ad10748042e9cf670fb9701c106c",6],[7715,"82f5dbe7a22d7cb4699f3c4a9b266c733e7b5350",1],[7716,"149945335e9093ef9438853fbeb012f886a33b8c",1],[7717,"ce3871a58907f47370fa7ba7fde0475e498ffeac",6],[7718,"8b8fe1bf5aec590a3e52cab2333f7867d99e1732",5],[7719,"d82ce05d7f5082db000baed362e66d0ca48fb8be",5],[7720,"09bd5a545020429e567793b3d55ac13643abc0c3",5],[7721,"5f5851317a0990ce9e61082b2732ebc49636231e",5],[7722,"533a479b365596af1d30c8c42c802d6d46d34a4d",14],[7723,"d424b2ef019547e759ba05e0d74c1d8cbe0a8437",19],[7724,"40462cfe93373177322142ed2e5dbe3961adc554",18],[7725,"54567fabab8a8624a16e74f982b50f1f54731ff5",12],[7726,"a87b10b193ae39b7275130b1a8102a3d89f23ad0",14],[7727,"2f4d7c02b22cae2c0d9a3150b0689d1680f6b316",19]];
const newPaths = ["data/stories/stories_alnaelvstien.json","data/stories/stories_alna_smalvoll.json","data/stories/stories_alna_bryn.json","data/stories/stories_ekebergparken_museum.json","data/stories/stories_ekeberg_helleristninger.json","data/stories/stories_ekebergsletta.json"];
const birkelunden = "På en benk i Birkelunden møttes Jack Johnsen og en gruppe på 10–12 pensjonister. Etter en tid fikk de låne en hvilebrakke til møtene. Da gruppen i 1937 hadde vokst til 18 personer, stiftet de foreningen. Pensjonistforbundet bruker navnet «Venner i Bjerkelunden», mens foreningen også er omtalt som «Venner i Birkelund».\n\nJohnsen var formann i 23 år og fikk verv i pensjonistenes landsomfattende organisasjonsarbeid. I 1984 ble det reist en byste av ham i Birkelunden. På sokkelen står det «Reist av pensjonister 1984».";
const tinghus = "Den første rettspsykiatriske erklæringen i 22. juli-saken konkluderte med at den tiltalte var psykotisk og strafferettslig utilregnelig. Vurderingen vakte omfattende offentlig debatt. Oslo tingrett oppnevnte på eget initiativ to nye sakkyndige, selv om verken påtalemyndigheten eller den tiltalte hadde bedt om det. Den 10. april 2012 forelå den andre erklæringen. Den ga et motsatt svar: De nye sakkyndige mente at den tiltalte ikke var psykotisk og kunne holdes strafferettslig ansvarlig.\n\nDen 16. april begynte hovedforhandlingen i den spesialtilpassede rettssalen i Oslo tinghus. De fire sakkyndige forklarte seg og begrunnet konklusjonene sine. Retten skulle selv vurdere bevisene og avgjøre tilregnelighetsspørsmålet. Fornærmede, etterlatte og vitner fikk også forklare seg. På grunn av sakens omfang ble det opprettet et eget pårørendesenter og mediesenter. Rettsforhandlingene ble overført til flere andre domstoler i landet. Hovedforhandlingen ble avsluttet 22. juni.\n\nDen 24. august leste rettens leder Wenche Elizabeth Arntzen opp den enstemmige dommen. Retten fant den tiltalte tilregnelig og dømte ham til 21 års forvaring med ti års minstetid. Verken påtalemyndigheten eller den domfelte anket. I 2013 oppnevnte regjeringen et offentlig utvalg for å gjennomgå tilregnelighetsreglene og rettspsykiatriens rolle i straffesaker. Utvalget la fram NOU 2014: 10 i 2014, med forslag til endringer i lovverket og organiseringen av rettspsykiatrisk sakkyndighet.";

if (process.env.GITHUB_REF !== "refs/heads/" + branch) throw new Error("Wrong integration branch");
const git = (...args) => execFileSync("git", args, {encoding:"utf8",maxBuffer:32*1024*1024});
const run = (...args) => execFileSync("git",args,{stdio:"inherit"});
run("fetch","--no-tags","--depth=1","origin",base,...pins.map(p=>p[1]));
const storyPath = p => /^data\/stories\/stories_(?!manifest|episode_v1_manifest)[^/]+\.json$/u.test(p);
const split = s=>s.split("\0").filter(Boolean);
const changedPaths = (a,b)=>split(git("diff","--name-only","-z",a,b));
const modifiedPaths = (a,b)=>new Set(split(git("diff","--diff-filter=M","--name-only","-z",a,b)));
const readAt=(sha,path)=>JSON.parse(git("show",sha+":"+path));
const read=path=>JSON.parse(fs.readFileSync(path,"utf8"));
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fields=["id","type","quality_profile","place_id","person_id","related_people","related_places","next_scenes"];
const staged=new Map(),seenIds=new Set(),yearChanges=[];
const newSet = new Set(newPaths);
const startFiles=changedPaths(base,"HEAD").filter(storyPath);
if(startFiles.length!==newPaths.length||startFiles.some(p=>!newSet.has(p)))throw new Error("Unexpected new-story set");
const register=(path,rows,pr)=>{
 if(staged.has(path))throw new Error("Overlapping story files: "+path);
 const old=readAt(base,path);
 if(!Array.isArray(rows)||rows.length!==old.length)throw new Error("Story count mismatch: "+path);
 let count=0;
 for(let i=0;i<rows.length;i++){
  const s=rows[i],o=old[i];
  if(!fields.every(k=>eq(s[k],o[k])))throw new Error("Identity changed: "+s.id);
  if(seenIds.has(s.id))throw new Error("Duplicate ID: "+s.id);
  seenIds.add(s.id);
  if(s.story!==o.story)count++;
  if(s.year!==o.year)yearChanges.push({id:s.id,before:o.year,after:s.year});
 }
 staged.set(path,{rows,pr,count});
};
for(const path of newPaths)register(path,read(path),0);
for(const [pr,sha,expected] of pins){
 const all=changedPaths(base,sha);
 const files=all.filter(storyPath);
 const mods=modifiedPaths(base,sha);
 const other=all.filter(p=>!storyPath(p));
 if(files.length!==expected||files.some(p=>!mods.has(p)))throw new Error("Source file set mismatch PR "+pr);
 if(other.some(p=>pr!==7720||!/^data\/runtime\/(?:stories-all\/part-\d+\.json|place-open\/[^/]+\.json)$/u.test(p)))throw new Error("Unexpected source diff PR "+pr);
 for(const p of files){
  if(!eq(read(p),readAt(base,p)))throw new Error("Base source modified: "+p);
  register(p,readAt(sha,p),pr);
 }
}
if(staged.size!==154)throw new Error("Expected 154 files, got "+staged.size);
const count=[...staged.values()].reduce((s,v)=>s+v.count,0);
if(count!==204)throw new Error("Expected 204 changed stories, got "+count);
// Restore verified factual particulars required by the existing regression tests.
// Do not change the tests or remove the evidence records.
staged.get("data/stories/stories_birkelunden.json").rows[0].story=birkelunden;
staged.get("data/stories/stories_oslo_tinghus.json").rows[0].story=tinghus;
// Exact formula from tools/check_stories_integrity.mts at the pinned base.
// Apply only where episode_v1 requires it. The canonical checker independently verifies the result.
const txt=v=>typeof v==="string"?v.trim():"";
const matches=(pattern,value)=>value.match(pattern)?.length??0;
function runtimeScore(s){
 const value=(txt(s.summary)+" "+txt(s.story)).trim().toLowerCase();
 const narrative=Math.min(3+matches(/\bkonflikt|strid|debatt|drama\b/g,value),5);
 const historical=Math.min(2+matches(/\bkrig|valg|regjering|okkupasjon\b/g,value)+matches(/\bbyutvikling|industri|arbeider\b/g,value),5);
 const n=Array.isArray(s.sources)?s.sources.length:0;
 const source=n>=3?5:n===2?4:n===1?3:1;
 const play_value=Math.min(3+matches(/\bmorsom|absurd|merkelig|underlig\b/g,value)+matches(/\bkonflikt|skandale|drama|vendepunkt\b/g,value),5);
 const originality=Math.min(3+matches(/\buvanlig|unik|første gang|sjelden\b/g,value)+matches(/\bmerkelig|underlig|absurd\b/g,value),5);
 return {narrative,historical,source,play_value,originality,total:narrative+historical+source+play_value+originality};
}
const strict=new Set(read("data/stories/stories_episode_v1_manifest.json").files);
let rescored=0;
for(const [p,{rows}] of staged){
 for(const s of rows){
  if(strict.has(p)||s.quality_profile==="episode_v1"){
   const expected=runtimeScore(s);
   if(!Object.entries(expected).every(([k,v])=>s.score?.[k]===v)){s.score={...s.score,...expected};rescored++;}
  }
 }
 fs.writeFileSync(p,JSON.stringify(rows,null,2)+"\n");
}
console.log(JSON.stringify({sourcePRs:pins.length,files:staged.size,changedStories:count,newStories:7,rescored,yearChanges},null,2));
