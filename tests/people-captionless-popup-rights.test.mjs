import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";
const source = fs.readFileSync("js/ui/popup-utils.js", "utf8");

test("legacy popup and reward retain named people and do not show a restricted uncaptioned image", () => {
  const dom = new JSDOM("<!doctype html><body></body>", { url:"https://history-go.test/", runScripts:"outside-only", pretendToBeVisual:true });
  try {
    const w = dom.window;
    w.PLACES=[]; w.PEOPLE=[]; w.RELATIONS=[];
    w.eval(source);
    w.launchConfetti = () => {};
    w.requestAnimationFrame = fn => { fn(); return 0; };
    const legacyPersonPopup = w.showPersonPopup;
    const fixtures = [
      { id:"credit",name:"Kreditering",image:"credit-original.jpg",imageCard:"credit-card-alias.jpg",cardImage:"credit-card.jpg",imageMeta:{adjacentCredit:true},restricted:true },
      { id:"watermark",name:"Vannmerket",image:"full-original.jpg",imageCard:"full-alias.png",cardImage:"padded.png",imageMeta:{preserveFullImage:true},restricted:true },
      { id:"ordinary",name:"Vanlig",image:"ordinary.jpg",imageCard:"ordinary-alias.jpg",cardImage:"ordinary-card.jpg" }
    ];
    for(const p of fixtures){
      legacyPersonPopup(p);
      const legacy=w.document.querySelector(".person-popup");
      assert.ok(legacy);
      assert.match(legacy.textContent,new RegExp(p.name));
      assert.equal(legacy.querySelectorAll("img.hg-popup-face,img.hg-popup-cardimg").length,p.restricted?0:2);
      let reopened=null;w.showPersonPopup=person=>{reopened=person;};
      w.showRewardPerson(p);
      const reward=w.document.querySelector(".reward-popup");
      assert.ok(reward);
      assert.equal(reward.querySelectorAll("img#rewardCardImg").length,p.restricted?0:1);
      if(p.restricted)assert.match(reward.textContent,new RegExp(p.name));
      else assert.equal(reward.querySelector("img#rewardCardImg").getAttribute("src"),p.cardImage);
      reward.querySelector("button.reward-ok").click();
      assert.equal(reopened,p,"reward must still open the same person's detailed profile");
    }
  } finally { dom.window.close(); }
});

test("Nearby People keeps names and click actions but hides unsupported portrait URLs", () => {
  const dom = new JSDOM('<body><div id="leftPeopleList"></div></body>', { url:"https://history-go.test/",runScripts:"outside-only" });
  try {
    const w=dom.window;
    w.PEOPLE=[
      {id:"credit",name:"Kreditering",image:"credit.jpg",cardImage:"credit-card.jpg",imageMeta:{adjacentCredit:true}},
      {id:"watermark",name:"Vannmerket",image:"full.jpg",cardImage:"padded.png",imageMeta:{preserveFullImage:true}},
      {id:"ordinary",name:"Vanlig",image:"normal.jpg",cardImage:"normal-card.jpg"}
    ];
    w.PLACES=[];
    let opened=null;w.showPersonPopup=p=>{opened=p;};
    w.eval(fs.readFileSync("dist/web/nearbyPeopleList.js","utf8"));
    w.HGNearbyPeopleList.render();
    for(const p of w.PEOPLE){
      const item=w.document.querySelector('[data-person-id="'+p.id+'"]');
      assert.ok(item);
      assert.match(item.textContent,new RegExp(p.name));
      if(p.id==="ordinary")assert.equal(item.querySelector("img").getAttribute("src"),p.cardImage);
      else {assert.equal(item.querySelector("img"),null);assert.ok(item.querySelector(".nearby-thumb-icon"));}
      item.click();assert.equal(opened,p);
    }
  } finally {dom.window.close();}
});
