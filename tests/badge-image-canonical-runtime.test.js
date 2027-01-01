#!/usr/bin/env node
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {JSDOM}=require("jsdom"),root=path.resolve(__dirname,".."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const ids=["scenekunst","psykologi","helse","utdanning","film_tv","media"];
const dom=new JSDOM('<html><body><div id="nearbyList"></div><div id="leftBadgesList"></div><div class="nearby-controls"><button id="nearbyFilterBtn"></button></div><div id="searchResults"></div></body></html>',{url:"https://example.test/History-Go/index.html",runScripts:"outside-only"});
const w=dom.window,q=selector=>w.document.querySelectorAll(selector),imgs=selector=>Array.from(q(selector),el=>el.getAttribute("src"));
async function main(){
 w.fetch=async url=>{const rel=new URL(url,w.location.href).pathname.replace(/^\/History-Go\//,"");return {ok:true,json:async()=>JSON.parse(read(rel))};};
 for(const p of ["js/DomainRegistry.js","js/core/categories.js","js/dataHub.js","dist/web/nearbyPlacesList.js","dist/web/nearbyBadgesPanel.js","dist/web/nearbyFilterControls.js","js/ui/search.js"])w.eval(read(p));
 const expected=ids.map(id=>JSON.parse(read("data/badges/"+id+".json")).image);
 for(const asset of expected){assert.match(asset,/\.webp$/);assert.equal(fs.existsSync(path.join(root,asset)),true);}
 assert.equal(w.DataHub.getBadgeImagePath("scenekunst"),"");assert.equal(w.DataHub.getBadgeImagePath("does_not_exist"),"");
 const places=ids.map(id=>({id:"place_"+id,name:id,category:id,_d:17}));
 w.HGNearbyPlaceSelector={select:()=>({items:places,filterMode:"all",sortMode:"distance",badgeFilter:"all",favoritesOnly:false})};
 let badgeFilter="all";w.HGNearbyFilters={getActiveBadgeFilter:()=>badgeFilter,getCategoryById:id=>w.CATEGORY_LIST.find(c=>c.id===id),getPlaceFilter:()=>"all",getSortMode:()=>"distance",getFavoritesOnly:()=>false};
 w.HGNearbyPlacesList.render();w.HGNearbyBadgesPanel.render();
 assert.equal(imgs("#nearbyList .nearby-badge").length,0);assert.equal(imgs("#leftBadgesList img").length,0);
 badgeFilter="scenekunst";w.HGNearbyFilterControls.init();assert.equal(imgs("#nearbyBadgeFilterBtn img").length,0);badgeFilter="all";
 let ready=0;w.addEventListener("hg:badgeCatalogReady",()=>ready++);await w.DataHub.loadBadges();
 assert.equal(ready,1);assert.deepEqual(ids.map(id=>w.DataHub.getBadgeImagePath(id)),expected);assert.equal(w.DataHub.getBadgeImagePath("populaerkultur"),w.DataHub.getBadgeImagePath("media"));assert.equal(w.DataHub.getBadgeImagePath("does_not_exist"),"");
 assert.deepEqual(imgs("#nearbyList .nearby-badge"),expected);
 for(const id of ids)assert.equal(w.document.querySelector('#leftBadgesList [data-badge-id="'+id+'"] img').getAttribute("src"),w.DataHub.getBadgeImagePath(id));
 badgeFilter="film_tv";w.HGNearbyFilterControls.updateBadgeFilterButton();assert.deepEqual(imgs("#nearbyBadgeFilterBtn img"),[w.DataHub.getBadgeImagePath("film_tv")]);
 w.renderSearchResults({people:[],places,categories:[]});assert.deepEqual(imgs("#searchResults .sr-badge"),expected);
 for(const p of ["js/map-controls-runtime.ts","dist/web/map-controls-runtime.js","dist/web/nearbyBadgesPanel.js","dist/web/nearbyFilterControls.js","dist/web/nearbyPlacesList.js","dist/web/search.js","js/ui/search.js","js/Civication/merits-and-jobs.js"])assert.ok(!read(p).includes("bilder/merker/${"),p);
 console.log("badge-image-canonical-runtime: PASS (6 actual WebPs, deferred refresh, alias, nearby/filter/search, no filename guesses)");
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>dom.window.close());
