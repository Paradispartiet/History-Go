// Actual shipped PlaceCard renderer against generated candidate files, using a
// DOM-only fixture and in-memory manifest overlay. No manifest writes or browser claim.
import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import {JSDOM} from "jsdom";
export async function verifyCandidateRuntime(root,candidates){
 const bundle=await fs.readFile(path.join(root,"js/ui/place-card-quizcards-patch.js"),"utf8");
 const results=[];
 for(const {n,cardPath,card} of candidates){
  const dom=new JSDOM('<!doctype html><body><div id="placeCard"></div><button id="pcFrontCardFlip"></button><div id="pcQuizCardContent" hidden></div><img id="pcQuizCardImage" alt=""></body>',{url:"https://history-go.test/",runScripts:"outside-only"});
  try{
   const {window}=dom,requested=[],rel=cardPath.replace(/^data\/quizcards\//,""),name=card.cards[0].title;
   window.TEST_MODE=true;window.visited={};window.HG_I18N={t:(_k,fallback)=>fallback};window.openPlaceCard=async()=>true;
   window.document.getElementById("placeCard").dataset.currentPlaceId=n.id;
   window.DataHub={loadQuizCardsCollection:async p=>{
    requested.push(p);
    if(p===n.cat+"/manifest.json")return {collections:[path.basename(rel)]};
    if(p===rel)return card;
    return null;
   }};
   window.eval(bundle);await window.openPlaceCard({id:n.id,category:n.cat,name});
   const c=window.document.getElementById("pcQuizCardContent"),flip=window.document.getElementById("pcFrontCardFlip");
   assert.ok(requested.includes(n.cat+"/manifest.json")&&requested.includes(rel),n.id+" manifest lookup");
   assert.equal(c.hidden,false,n.id+" visible DOM content");
   assert.equal(c.querySelectorAll(".pc-rendered-quiz-list li").length,10,n.id+" ten rows");
   assert.ok(flip.classList.contains("has-quiz-card"),n.id+" flip binding");
   for(const q of card.cards[0].questions){assert.ok(c.textContent.includes(q.question),n.id+" question "+q.number);assert.ok(c.textContent.includes(q.answer),n.id+" answer "+q.number)}
   results.push({targetId:n.id,questions:10,status:"dom_renderer_passed_not_browser_qa"});
  }finally{dom.window.close()}
 }
 return results;
}
