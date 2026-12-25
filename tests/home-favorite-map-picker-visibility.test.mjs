import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runInNewContext } from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("favorittvelgeren er aktiv bare i kartdock ved badgevelgeren", () => {
  const html = read("index.html"), app = read("js/app.js");
  const picker = read("js/ui/home-favorite-map-picker.js");
  const css = read("css/home-favorite-map-picker.css");
  assert.match(html, /css\/home-favorite-map-picker\.css\?v=20261111-safe-map1/);
  assert.match(html, /js\/app\.js\?v=20261114-badge-rim-class1/);
  assert.match(app, /loadHomeFavoriteMapPicker/);
  assert.match(app, /HGHomeFavoriteMapPicker\?\.init\?\.\(\)/);
  assert.match(app, /optional control unavailable/);
  assert.match(app, /bootCritical[\s\S]*loadHomeFavoriteMapPicker/);
  assert.doesNotMatch(app, /resetFavoriteMapOnHotfix/);
  assert.match(picker, /document\.querySelector\("\.map-controls"\)/);
  assert.match(picker, /dock\?\.querySelector\("\.hg-map-category-filter"\)/);
  assert.match(picker, /dock\.insertBefore\(host, badgeFilter\)/);
  assert.match(picker, /hgMapFavoriteTrigger/);
  assert.doesNotMatch(picker, /document\.getElementById\("nearbyFavoritesFilterBtn"\)/);
  assert.doesNotMatch(picker, /HGNearbyFilters\?\.setFavoritesOnly/);
  assert.match(css, /\.hg-map-favorite-filter\s*\{/);
  assert.match(css, /\.hg-home-favorite-map-picker\[hidden\]/);
  assert.match(read("js/map-controls-runtime.ts"), /\.hg-map-category-filter/);
});

test("tomt favorittsett kan ikke gi blankt forsidekart ved oppstart", () => {
  const app=read("js/app.js");
  assert.match(app, /restoreFavoriteMapSafely/);
  assert.match(app, /HGFavoritePlaces\?\.count\?\.\(\)/);
  assert.match(app, /setFavoriteViewOnly\(false\)/);
});

test("original navigasjon, stedskort og profilkart er urørt", () => {
  assert.match(read("tests/index-real-touch-debug-browser.mjs"), /exerciseFavoriteMapPicker/);
  assert.match(read("js/map.ts"), /setFavoriteViewOnly/);
  assert.match(read("js/ui/nearbyFilterControls.ts"), /nearbyFavoritesFilterBtn/);
});


test("local favorite tap handling opens once and preserves mouse, keyboard and scrolling", () => {
  const source=read("js/ui/home-favorite-map-picker.js");
  const begin=source.indexOf("function bindTapSurface("),end=source.indexOf("\n  function close()",begin);
  let now=1000;
  class Element { closest() { return this; } }
  const a=new Element(),b=new Element(),listeners=new Map(),activated=[];
  const surface={contains:x=>x===a||x===b,addEventListener:(name,fn)=>listeners.set(name,fn)};
  const bind=runInNewContext(source.slice(begin,end)+"\nbindTapSurface",{Element,Date:{now:()=>now}});
  bind(surface,"button",target=>activated.push(target));
  const emit=(name,target=a,extra={})=>listeners.get(name)({target,pointerId:1,pointerType:"touch",isPrimary:true,clientX:10,clientY:20,detail:1,preventDefault(){},stopPropagation(){},...extra});
  emit("pointerdown");emit("pointerup");emit("click");
  assert.deepEqual(activated,[a],"a touch and compatibility click open only once");
  now+=600;
  emit("pointerdown");emit("pointermove",a,{clientY:50});emit("pointerup",a,{clientY:50});
  assert.equal(activated.length,1,"scroll does not activate");
  emit("pointerdown");emit("pointercancel");emit("pointerup");
  assert.equal(activated.length,1,"cancel does not activate");
  emit("pointerdown");emit("pointerup",b);
  assert.equal(activated.length,1,"a different release target is not activated");
  emit("pointerdown");emit("pointerdown",b,{pointerId:2,isPrimary:false});emit("pointerup"); 
  assert.equal(activated.length,1,"multitouch does not activate");
  emit("click",b,{pointerType:"mouse"});emit("click",a,{detail:0});
  assert.deepEqual(activated,[a,b,a],"mouse and keyboard activation remain available");
  emit("pointerdown",b,{pointerType:"pen"});emit("pointerup",b,{pointerType:"pen"});emit("click",b);
  assert.deepEqual(activated,[a,b,a,b],"pen and compatibility click are deduplicated");
});

test("favorite picker keeps an observer after first mount and reattaches its existing panel", () => {
  const picker=read("js/ui/home-favorite-map-picker.js");
  const begin=picker.indexOf("let dockObserver = null;"),end=picker.indexOf("window.HGHomeFavoriteMapPicker =",begin);
  let mounted=false,attempts=0,callback,observes=0;
  const button={isConnected:false},panel={isConnected:false},host={};
  const init=()=>{attempts++;if(!mounted)return false;button.isConnected=panel.isConnected=true;button.parentElement=panel.parentElement=host;return true;};
  const ensure=runInNewContext(picker.slice(begin,end)+"\nensureVisible",{button,panel,init,document:{body:{}},window:{addEventListener(){}},MutationObserver:class{constructor(cb){callback=cb}observe(){observes++}}});
  assert.equal(ensure(),false);
  mounted=true;callback();assert.equal(attempts,2);
  assert.equal(ensure(),true);assert.equal(observes,1);
  callback();assert.equal(attempts,3,"ordinary DOM changes do not rerender picker");
  button.isConnected=panel.isConnected=false;callback();
  assert.equal(attempts,4,"dock replacement mounts again");
  assert.equal(panel.isConnected,true);
  assert.match(picker,/document.getElementById\("hgHomeFavoriteMapPicker"\) \|\| panel/);
  assert.match(picker,/if \(panel.parentElement !== host\) host.appendChild\(panel\)/);
});


test("a delayed compatibility click cannot re-toggle an accepted touch or pen sequence", () => {
  const source=read("js/ui/home-favorite-map-picker.js");
  const begin=source.indexOf("function bindTapSurface("),end=source.indexOf("\n  function close()",begin);
  let now=1000;
  class Element { closest() { return this; } }
  const a=new Element(),b=new Element(),listeners=new Map(),activated=[];
  const surface={contains:x=>x===a||x===b,addEventListener:(name,fn)=>listeners.set(name,fn)};
  const bind=runInNewContext(source.slice(begin,end)+"\nbindTapSurface",{Element,Date:{now:()=>now}});
  bind(surface,"button",target=>activated.push(target));
  const emit=(name,target=a,extra={})=>listeners.get(name)({target,pointerId:1,pointerType:"touch",isPrimary:true,clientX:10,clientY:20,detail:1,preventDefault(){},stopPropagation(){},...extra});
  emit("pointerdown");emit("pointerup");now+=1500;emit("click");
  assert.deepEqual(activated,[a],"late compatibility click from the same physical tap remains duplicate");
  emit("pointerdown");emit("pointerup");now+=1800;
  emit("click",b,{detail:0,pointerType:""}); // keyboard action is independent
  emit("click"); // late companion still suppressed after keyboard activation
  assert.deepEqual(activated,[a,a,b]);
  emit("pointerdown",b,{pointerType:"mouse"});emit("pointerup",b,{pointerType:"mouse"});emit("click",b,{pointerType:"mouse"});
  emit("pointerdown",a,{pointerId:3,pointerType:"pen"});emit("pointerup",a,{pointerId:3,pointerType:"pen"});now+=1000;emit("click",a,{pointerId:3,pointerType:"pen"});
  assert.deepEqual(activated,[a,a,b,b,a],"new independent pointer sequences and keyboard remain functional");
});
