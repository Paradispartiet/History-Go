import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium, webkit } from 'playwright';
const root=process.cwd();
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
// Native browsers cancel resource requests when routes are reloaded. Explicitly
// close paused file streams on disconnect; Node pipe() alone leaves the fd open.
const serverIO={opened:0,closed:0,aborted:0,readErrors:0,active:new Map()};
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'});
 const stream=fs.createReadStream(file);
 serverIO.opened++;serverIO.active.set(stream,path.relative(root,file));
 stream.once('close',()=>{serverIO.closed++;serverIO.active.delete(stream);});
 stream.once('error',error=>{serverIO.readErrors++;console.error('STATIC READ ERROR',path.relative(root,file),String(error));res.destroy(error);});
 res.once('close',()=>{if(!res.writableFinished)serverIO.aborted++;stream.destroy();});
 stream.pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const results=[];
// Diagnostic observations only: never delay or bypass the native readiness gate.
function observeNavigation(page){
 const pending=new Map(),boundaries=[];let crashed=false;
 const localPath=request=>{try{const u=new URL(request.url());return u.hostname==='127.0.0.1'?u.pathname.slice(0,160):null;}catch{return null;}};
 page.on('request',request=>pending.set(request,{type:request.resourceType(),path:localPath(request),started:Date.now()}));
 const finish=request=>pending.delete(request);
 page.on('requestfinished',finish);page.on('requestfailed',finish);
 page.on('crash',()=>{crashed=true;});
 page.on('framenavigated',frame=>{if(frame!==page.mainFrame())return;try{const u=new URL(frame.url());boundaries.push({path:u.pathname,hash:u.hash,at:Date.now()});if(boundaries.length>8)boundaries.shift();}catch{}});
 return ()=>({
  crashed,boundaries:[...boundaries],
  pendingByType:[...pending.values()].reduce((counts,req)=>(counts[req.type]=(counts[req.type]||0)+1,counts),{}),
  oldestLocal:[...pending.values()].filter(req=>req.path).slice(0,8).map(req=>({type:req.type,path:req.path,ageMs:Date.now()-req.started}))
 });
}
async function navigationSnapshot(page,stage){
 const failure=stage.includes('timeout')||stage.includes('failure');
 let timer;
 // On a missing renderer, bound extra diagnosis without altering the original assertion.
 const state=await Promise.race([
  page.evaluate(failure=>{
   const errorText=value=>typeof value==='string'?value.slice(0,300):typeof value?.message==='string'?value.message.slice(0,300):null;
   const keys=Object.keys(window.__HG_SCRIPT_PROMISES__||{}).slice(-12);
   const snapshot={
    timeOrigin:performance.timeOrigin,href:location.href,documentReady:document.readyState,
    navigationType:performance.getEntriesByType('navigation')[0]?.type||null,
    appReady:window.__HG_APP_READY__===true,routerReady:window.__HG_ROUTER_STARTED__===true,
    bootStage:window.__HG_BOOT_STAGE__||null,lastError:window.__HG_LAST_ERROR__?.label||null,
    lastErrorMessage:errorText(window.__HG_LAST_ERROR__),
    loadError:errorText(window.__HG_APP_LOAD_ERROR__),
    criticalMissing:window.__HG_INDEX_RUNTIME_MISSING__||null,
    trackedScriptKeys:keys
   };
   if(!failure)return snapshot;
   const resources=performance.getEntriesByType('resource');
   const safeUrl=value=>{try{return new URL(value,document.baseURI);}catch{return null;}};
   const detail=keys.map(key=>{
    const url=safeUrl(key),script=[...document.scripts].find(item=>url&&safeUrl(item.src)?.href===url.href);
    const timing=resources.filter(item=>url&&safeUrl(item.name)?.href===url.href).at(-1);
    return {key,present:!!script,loaded:script?.dataset.hgLoaded==='1',timing:timing?{durationMs:Math.round(timing.duration),responseEndMs:Math.round(timing.responseEnd)}:null};
   });
   const header=document.getElementById('headerMenuButton'),card=document.getElementById('placeCard');
   return {...snapshot,scriptStates:detail,headerPresent:!!header,headerDisplay:header?getComputedStyle(header).display:null,
    cardId:card?.dataset.currentPlaceId||null,bodyClass:document.body?.className?.toString().slice(0,200)||null,
    localResourceCounts:resources.filter(item=>safeUrl(item.name)?.origin===location.origin).reduce((counts,item)=>(counts[item.initiatorType]=(counts[item.initiatorType]||0)+1,counts),{})};
  },failure).catch(e=>({diagnosticError:String(e).slice(0,300)})),
  new Promise(resolve=>{timer=setTimeout(()=>resolve({diagnosticError:'snapshot unavailable after 5000ms'}),5000);})
 ]).finally(()=>clearTimeout(timer));
 console.log('NAVIGATION BOUNDARY '+JSON.stringify({stage,...state}));
 return state;
}
async function bootEvidence(page,stage) {
 const state=await Promise.race([page.evaluate(()=>{
  const scripts=[...document.scripts].filter(x=>x.src).map(x=>({src:new URL(x.src).pathname,loaded:x.dataset.hgLoaded==='1'}));
  const modal=document.getElementById('hgOnboardingModal'),close=modal?.querySelector('.hg-onb-close');
  const lastError=window.__HG_LAST_ERROR__,loadError=window.__HG_APP_LOAD_ERROR__;
  return {appReady:window.__HG_APP_READY__===true,routerReady:window.__HG_ROUTER_STARTED__===true,
    document:document.readyState,body:document.body?.className,route:location.hash,
    scriptCount:scripts.length,loadedCount:scripts.filter(x=>x.loaded).length,lastScripts:scripts.slice(-12),
    unfinishedDynamicScripts:scripts.filter(x=>!x.loaded&&x.src.startsWith('/js/')).slice(-15),
    lastError:lastError?{label:lastError.label,message:lastError.message}:null,
    loadError:loadError?.message||null,modal:!!modal,modalHidden:modal?.getAttribute('aria-hidden'),
    close:!!close,closeRect:close?.getBoundingClientRect().toJSON(),
    onboardingShown:localStorage.getItem('hg_onboarding_shown_v1')==='1'};
 }).catch(error=>({error:String(error)})),new Promise(r=>setTimeout(()=>r({diagnosticTimeout:true}),5000))]);
 console.error('BOOT EVIDENCE '+JSON.stringify({stage,state,serverIO:{opened:serverIO.opened,closed:serverIO.closed,aborted:serverIO.aborted,readErrors:serverIO.readErrors,active:[...serverIO.active.values()].slice(-15)}}));
}
async function ready(page,stage='initial'){
 // App and router are independent signals; retain original deadline.
 try {await page.waitForFunction(()=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true,null,{timeout:90000,polling:100});}
 catch(error){await bootEvidence(page,stage);throw error;}
}
async function tap(page,selector){
 const hit=await page.locator(selector).evaluate(el=>{
  const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  return {x,y,w:r.width,h:r.height,stack:document.elementsFromPoint(x,y).slice(0,7).map(n=>({id:n.id,cls:String(n.className),display:getComputedStyle(n).display,visibility:getComputedStyle(n).visibility,pe:getComputedStyle(n).pointerEvents,z:getComputedStyle(n).zIndex}))};
 });
 console.log('TAP '+selector+' '+JSON.stringify(hit));
 assert.ok(hit.w>0&&hit.h>0,'Tap target must be visible: '+selector);
 // Native touch with scrolling, stability and hit-target checks; never force input.
 await page.locator(selector).tap();
}
async function cardVisible(page,id){
 await page.waitForFunction(id=>{
  const c=document.getElementById('placeCard'),r=c?.getBoundingClientRect();
  return location.hash==='#/place/'+encodeURIComponent(id)&&c?.dataset.currentPlaceId===id&&r?.height>100&&getComputedStyle(c).display!=='none'&&getComputedStyle(c).visibility!=='hidden'&&getComputedStyle(c).pointerEvents!=='none'&&!document.body.classList.contains('map-only')&&!document.body.classList.contains('mode-map');
 },id,{timeout:30000});
}
// Read-only diagnostics of the actual local GeoJSON source, independent of external basemap.
// Wrap setData only to count calls, preserve original receiver/return/errors; restore afterwards.
async function beginOverviewDiagnostics(page){
 await page.evaluate(()=>{
  const map=window.HGMap.getMap(),sourceId='hg-places',ring=[],identities=new WeakMap(),wrapped=new Map();
  let serial=0,styleEvents=0,setDataCalls=0;
  const identify=source=>source?(identities.has(source)?identities.get(source):(identities.set(source,++serial),serial)):null;
  const push=e=>{ring.push({at:Math.round(performance.now()),...e});if(ring.length>96)ring.shift();};
  const captureSource=()=>{
   const source=map.getSource(sourceId);
   if(!source||wrapped.has(source)||typeof source.setData!=='function')return;
   const own=Object.getOwnPropertyDescriptor(source,'setData'),original=source.setData;
   const wrapper=function(...args){setDataCalls++;push({event:'setData',sourceIdentity:identify(source)});return Reflect.apply(original,this,args);};
   try{source.setData=wrapper;if(source.setData===wrapper)wrapped.set(source,{own,wrapper});}catch{}
  };
  const sourceEvent=e=>{if(e.sourceId!==sourceId)return;captureSource();push({event:e.type,sourceIdentity:identify(map.getSource(sourceId)),sourceDataType:e.sourceDataType||null,isSourceLoaded:e.isSourceLoaded??null,coord:e.coord?.canonical?{z:e.coord.canonical.z,x:e.coord.canonical.x,y:e.coord.canonical.y}:null});};
  const styleEvent=e=>{styleEvents++;push({event:e.type,sourceIdentity:identify(map.getSource(sourceId)),styleEvents});};
  const errorEvent=e=>{const message=String(e.error?.message||e.error||'');if(e.sourceId===sourceId||e.source?.id===sourceId||message.startsWith('layers.hg-place'))push({event:'source-or-place-layer-error',sourceIdentity:identify(map.getSource(sourceId)),message:message.slice(0,200)});};
  map.on('sourcedata',sourceEvent);map.on('sourcedataloading',sourceEvent);map.on('styledata',styleEvent);map.on('error',errorEvent);
  captureSource();
  window.__HG_TEST_OVERVIEW_DIAGNOSTICS__={
   snapshot(layer){
    captureSource();
    const source=map.getSource(sourceId),l=map.getLayer(layer),canvas=map.getCanvas(),rect=canvas.getBoundingClientRect();
    const state={sourceIdentity:identify(source),sourceType:source?.type||null,sourceLoaded:null,sourceFeatureCount:null,uniqueSourceIds:null,renderedCount:null,styleEvents,setDataCalls,layerExists:!!l,layerSource:l?.source||null,layerType:l?.type||null,visibility:l?map.getLayoutProperty(layer,'visibility')||'visible':null,filter:l?map.getFilter(layer)||null:null,minzoom:l?.minzoom??null,maxzoom:l?.maxzoom??null,canvas:{pixelWidth:canvas.width,pixelHeight:canvas.height,width:rect.width,height:rect.height},zoom:map.getZoom(),moving:map.isMoving()};
    try{state.sourceLoaded=!!source&&map.isSourceLoaded(sourceId);const features=source?map.querySourceFeatures(sourceId):[];state.sourceFeatureCount=features.length;state.uniqueSourceIds=new Set(features.map(f=>f.properties?.id).filter(Boolean)).size;}catch(error){state.sourceProbeError=String(error).slice(0,200);}
    try{state.renderedCount=l?map.queryRenderedFeatures(undefined,{layers:[layer]}).filter(f=>Boolean(f.properties?.id)).length:null;}catch(error){state.renderProbeError=String(error).slice(0,200);}
    return {...state,ring:[...ring]};
   },
   stop(){map.off('sourcedata',sourceEvent);map.off('sourcedataloading',sourceEvent);map.off('styledata',styleEvent);map.off('error',errorEvent);for(const [source,{own,wrapper}] of wrapped){if(source.setData!==wrapper)continue;if(own)Object.defineProperty(source,'setData',own);else delete source.setData;}delete window.__HG_TEST_OVERVIEW_DIAGNOSTICS__;}
  };
 });
}
async function logOverviewDiagnostics(page,layer,mode,zoom,outcome){
 const detail=await page.evaluate(layer=>window.__HG_TEST_OVERVIEW_DIAGNOSTICS__?.snapshot(layer)||null,layer).catch(e=>({diagnosticError:String(e).slice(0,300)}));
 console.log('OVERVIEW BOUNDARY '+JSON.stringify({mode,zoom,outcome,detail}));
}
// Exercise the actual MapLibre renderer, not the simulated map fixture.
// Both marker modes must retain rendered detail-place features at distant zoom.
async function exerciseOverviewLayer(page) {
 const layer='hg-places-overview-dots';
 await page.evaluate(()=>{
  const map=window.HGMap.getMap();
  // Marker-mode/zoom changes must not replace the canonical vector source.
  window.__hgTestOverviewSource=map.getSource('hg-places');
  if(window.__hgTestMapEvents)return;
  const ring=[];window.__hgTestMapEvents=ring;
  for(const kind of ['error','styledata','sourcedata','idle'])map.on(kind,e=>{
    if(kind==='sourcedata'&&e.sourceId!=='hg-places')return;
    ring.push({kind,at:Math.round(performance.now()),source:e.sourceId||null,sourceType:e.sourceDataType||null,isSourceLoaded:e.isSourceLoaded??null,error:e.error?.message||null});
    if(ring.length>40)ring.shift();
  });
 });
 await beginOverviewDiagnostics(page);
 const original=await page.evaluate(()=>{
  const api=window.HGMap,map=api.getMap(),c=map.getCenter();
  return {mode:api.getMarkerMode(),center:[c.lng,c.lat],zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()};
 });
 try{
  for(const mode of ['badges','dots']){
   for(const zoom of [5,8]){
    await page.evaluate(({mode,zoom})=>{
     const api=window.HGMap;
     api.setMarkerMode(mode);
     api.getMap().jumpTo({center:[10.7522,59.921],zoom,pitch:0,bearing:0});
    },{mode,zoom});
    // Marker-mode changes must not rewrite identical canonical GeoJSON.
    // Zoom/tile work can still be asynchronous: require two consecutive
    // nonempty rendered samples at the requested mode and zoom.
    // Global source loading is diagnostic only: unrelated tile work can remain pending.
    // page.evaluate awaits the entire async polling loop. An async predicate
    // in waitForFunction can be treated as a truthy Promise before it resolves.
    const rendered=await page.evaluate(async ({layer,zoom,mode})=>{
     const api=window.HGMap,map=api.getMap();
     const deadline=performance.now()+30000;
     let previousPositive=false,last={};
     while(performance.now()<deadline){
      let count=0,loaded=false;
      const activeMode=api.getMarkerMode(),actualZoom=map.getZoom();
      const layerExists=!!map.getLayer(layer),moving=map.isMoving();
      try{
       loaded=!!map.getSource('hg-places')&&map.isSourceLoaded('hg-places');
       if(activeMode===mode&&layerExists&&!moving&&Math.abs(actualZoom-zoom)<=0.01){
        count=map.queryRenderedFeatures(undefined,{layers:[layer]}).filter(f=>Boolean(f.properties?.id)).length;
       }
      }catch(error){last.error=String(error);}
      last={...last,activeMode,actualZoom,layerExists,moving,loaded,count};
      if(count>0&&previousPositive)return count;
      previousPositive=count>0;
      await new Promise(resolve=>setTimeout(resolve,250));
     }
     // Only on failure, capture source and renderer state; never alter the
     // existing count, mode, zoom, movement or deadline acceptance criteria.
     const details={};
     try {
      const source=map.getSource('hg-places'),canvas=map.getCanvas(),serialized=source?.serialize?.();
      details.styleLoaded=map.isStyleLoaded();details.mapLoaded=map.loaded();
      details.canvas={width:canvas.width,height:canvas.height,clientWidth:canvas.clientWidth,clientHeight:canvas.clientHeight};
      details.sourceFeatureCount=Array.isArray(serialized?.data?.features)?serialized.data.features.length:null;
      details.tileFeatures=map.querySourceFeatures('hg-places').length;
      details.layerVisibility=map.getLayoutProperty(layer,'visibility')||'visible';
      details.events=window.__hgTestMapEvents||[];
      const cache=map.style?.sourceCaches?.['hg-places']||map.style?._sourceCaches?.['hg-places'];
      details.sourceCache=cache?{loaded:typeof cache.loaded==='function'?cache.loaded():null,
        tiles:Object.entries(cache._tiles||{}).slice(0,16).map(([key,t])=>({key,state:t.state,uses:t.uses,hasData:typeof t.hasData==='function'?t.hasData():null}))}:null;
     }catch(error){details.error=String(error);}
     throw new Error('Overview did not stabilize: '+JSON.stringify({mode,zoom,...last,details}));
    },{layer,zoom,mode}).catch(async error=>{await logOverviewDiagnostics(page,layer,mode,zoom,"failed");throw error;});
    assert.ok(rendered>0,'Actual overview rendering in '+mode+' at zoom '+zoom);
    assert.equal(await page.evaluate(()=>{
     const map=window.HGMap.getMap();
     return !!map.getLayer('hg-places-glow') && map.getSource('hg-places')===window.__hgTestOverviewSource;
    }),true,'Valid glow layer and stable GeoJSON source in '+mode+' at zoom '+zoom);
    await logOverviewDiagnostics(page,layer,mode,zoom,'passed');
    console.log('REAL OVERVIEW '+JSON.stringify({mode,zoom,rendered}));
   }
  }
  await page.evaluate(()=>window.HGMap.getMap().jumpTo({zoom:10}));
  await page.waitForFunction(layer=>{
   const map=window.HGMap.getMap();
   if(!map.getLayer(layer)||map.getZoom()<9.8)return false;
   try{return map.queryRenderedFeatures(undefined,{layers:[layer]}).length===0;}catch{return false;}
  },layer,{timeout:15000});
  console.log('REAL OVERVIEW HANDOVER PASSED');
 }finally{
  await page.evaluate(()=>window.__HG_TEST_OVERVIEW_DIAGNOSTICS__?.stop()).catch(error=>console.error('OVERVIEW DIAGNOSTIC CLEANUP '+String(error)));
  await page.evaluate(original=>{
   const api=window.HGMap;
   api.setMarkerMode(original.mode);
   const {center,zoom,pitch,bearing}=original;
   api.getMap().jumpTo({center,zoom,pitch,bearing});
  },original);
 }
}
async function mapHit(page,previousId){
 await page.evaluate(()=>window.HGMap.getMap().jumpTo({center:[10.759,59.922],zoom:16}));
 await page.waitForTimeout(1200);
 const probe=await page.evaluate(previousId=>{
  const map=window.HGMap.getMap(),layers=['hg-places-hit','hg-place-areas-hit'].filter(id=>map.getLayer(id));
  const markers=[...document.querySelectorAll('.hg-place-detail-marker,.hg-place-area-marker')].map(el=>{
   const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   const hits=layers.length?map.queryRenderedFeatures([x,y],{layers}).map(f=>f.properties?.id):[];
   return {id:el.dataset.placeId,x,y,w:r.width,h:r.height,hits};
  }).filter(m=>m.id!==previousId&&m.w>0&&m.x>35&&m.x<innerWidth-130&&m.y>100&&m.y<innerHeight-160);
  const selected=markers.find(m=>document.elementFromPoint(m.x,m.y)?.closest?.('[data-place-id]')?.dataset.placeId===m.id)||markers.find(m=>m.hits[0]===m.id);
  const stack=selected?document.elementsFromPoint(selected.x,selected.y).slice(0,8).map(n=>({id:n.id,cls:String(n.className),z:getComputedStyle(n).zIndex,pe:getComputedStyle(n).pointerEvents,display:getComputedStyle(n).display,visibility:getComputedStyle(n).visibility})):[];
  return {selected,markers:markers.slice(0,12),stack};
 },previousId);
 console.log('MARKER '+JSON.stringify(probe));assert.ok(probe.selected,'A visible, unobstructed place marker is required');
 const hit=probe.selected;
 await page.touchscreen.tap(hit.x,hit.y);await cardVisible(page,hit.id);
 console.log('PLACE OPENED '+hit.id+' '+page.url());return hit.id;
}
async function backToMap(page){
 await navigationSnapshot(page,'before-back');
 await tap(page,'[data-hg-nav-back]');
 // Trace mode deliberately removes the query parameter via a new document.
 // Like the initial entry and reload, wait for DOM readiness then require the
 // existing app/router contract and the closed card; unrelated subresources
 // must not turn the URL phase into a second, implicit startup gate.
 try { await page.waitForURL(/#\/map$/,{waitUntil:'domcontentloaded',timeout:30000}); } catch(error){await navigationSnapshot(page,'back-url-timeout');throw error;}
 await navigationSnapshot(page,'back-url-reached');await ready(page);
 await navigationSnapshot(page,'back-ready');
 await page.waitForFunction(()=>{
  const c=document.getElementById('placeCard');if(!c)return true;const s=getComputedStyle(c);return !c.dataset.currentPlaceId&&c.getAttribute('aria-hidden')==='true'&&(s.display==='none'||(s.pointerEvents==='none'&&Number(s.opacity)===0));
 },null,{timeout:15000});
 console.log('BACK TO MAP '+page.url());
}
async function exerciseFavoriteMapPicker(page, favoriteId) {
 try {
  await page.waitForFunction(() => !!document.querySelector('.map-controls .hg-map-favorite-filter #hgMapFavoriteTrigger'),null,{timeout:15000});
  const button=page.locator('#hgMapFavoriteTrigger');
  assert.equal(await button.evaluate(el=>el.closest('.map-controls')!==null),true);
 } catch (error) {
  // Preserve the original timeout and failure. Record only DOM/bootstrap state
  // needed to distinguish an unloaded optional module from a replaced map dock.
  const evidence = await page.evaluate(() => {
   const describe = (el) => {
    if (!el) return null;
    const r=el.getBoundingClientRect(),s=getComputedStyle(el);
    return {id:el.id,cls:String(el.className),connected:el.isConnected,parent:el.parentElement?.className||'',hidden:el.hidden,display:s.display,visibility:s.visibility,rect:{x:r.x,y:r.y,width:r.width,height:r.height}};
   };
   return {
    href:location.href,ready:window.__HG_APP_READY__===true,router:window.__HG_ROUTER_STARTED__===true,
    mapApi:!!window.HGMap,hasMap:!!window.HGMap?.getMap?.(),pickerApi:!!window.HGHomeFavoriteMapPicker,
    lastBootError:window.__HG_LAST_ERROR__?.label||null,
    bodyClass:document.body?.className||'',docks:[...document.querySelectorAll('.map-controls')].map(dock=>({dock:describe(dock),category:describe(dock.querySelector('.hg-map-category-filter')),host:describe(dock.querySelector('.hg-map-favorite-filter')),trigger:describe(dock.querySelector('#hgMapFavoriteTrigger'))})),
    triggers:[...document.querySelectorAll('#hgMapFavoriteTrigger')].map(describe),
    panels:[...document.querySelectorAll('#hgHomeFavoriteMapPicker')].map(describe),
    pickerScripts:[...document.scripts].filter(script=>script.src.includes('home-favorite-map-picker.js')).map(script=>({src:script.src,connected:script.isConnected})),
    pickerPromiseKeys:Object.keys(window.__HG_SCRIPT_PROMISES__||{}).filter(key=>key.includes('home-favorite-map-picker.js')),
    favoriteCount:window.HGFavoritePlaces?.count?.()??null
   };
  }).catch(e => ({diagnosticError:String(e)}));
  console.error('FAVORITE DOCK TIMEOUT '+JSON.stringify(evidence));
  throw error;
 }
 await tap(page,'#hgMapFavoriteTrigger');
 await page.locator('#hgHomeFavoriteMapPicker').waitFor({state:'visible'});
 await tap(page,'[data-favorite-view="favorites"]');
 console.log('FAVORITE AFTER FILTER '+JSON.stringify(await page.evaluate(id=>({
   id,active:window.HGFavoritePlaces?.has?.(id),ids:window.HGFavoritePlaces?.getIds?.(),
   stored:localStorage.getItem('hg_favorite_place_ids_v1'),only:window.HGMap?.getFavoriteViewOnly?.()
 }),favoriteId)));
 await page.waitForFunction(() => window.HGMap?.getFavoriteViewOnly?.()===true);
 assert.equal(await page.evaluate(id=>window.HGFavoritePlaces.has(id),favoriteId),true,'Favorite comes from PlaceCard star');
 await tap(page,'[data-favorite-style="star"]');
 await page.waitForFunction(()=>window.HGMap?.getFavoriteMarkerStyle?.()==='star');
 await tap(page,'[data-favorite-view="all"]');
 // setFavoriteViewOnly changes its semantic state synchronously; the picker
 // renders aria-pressed in that same native event task. Read that outcome
 // before scheduling polling (WebKit can delay a polling task during map
 // repaint). If not yet committed, wait within the SAME 15s total deadline.
 const allDeadline=Date.now()+15000;
 let timer;
 try {
  const immediate=await Promise.race([
   page.evaluate(()=>({only:window.HGMap?.getFavoriteViewOnly?.(),pressed:document.querySelector('[data-favorite-view="all"]')?.getAttribute('aria-pressed')})),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Favorite native state read exceeded 15000ms')),15000)})
  ]);
  clearTimeout(timer);
  console.log('FAVORITE ALL IMMEDIATE '+JSON.stringify(immediate));
  if(immediate.only!==false||immediate.pressed!=='true') {
   const remaining=allDeadline-Date.now();
   assert.ok(remaining>0,'Favorite native state must commit inside 15000ms');
   await page.waitForFunction(()=>window.HGMap?.getFavoriteViewOnly?.()===false&&document.querySelector('[data-favorite-view="all"]')?.getAttribute('aria-pressed')==='true',null,{polling:100,timeout:remaining});
  }
 } catch(error) {
  console.error('FAVORITE ALL STATE '+JSON.stringify(await page.evaluate(()=>({only:window.HGMap?.getFavoriteViewOnly?.(),panelHidden:document.getElementById('hgHomeFavoriteMapPicker')?.hidden,trigger:!!document.getElementById('hgMapFavoriteTrigger'),pressed:document.querySelector('[data-favorite-view="all"]')?.getAttribute('aria-pressed')}))));
  throw error;
 } finally { clearTimeout(timer); }
 await tap(page,'[data-favorite-close]');
 await page.locator('#hgHomeFavoriteMapPicker').waitFor({state:'hidden'});
 await tap(page,'#headerMenuButton');
 await page.waitForFunction(()=>document.getElementById('headerMenuButton')?.getAttribute('aria-expanded')==='true');
 await tap(page,'#headerMenuButton');
 await page.waitForFunction(()=>document.getElementById('headerMenuButton')?.getAttribute('aria-expanded')==='false');
 console.log('FAVORITE MAP PICKER PASSED '+favoriteId);
}
async function exerciseCard(page,id){
 await cardVisible(page,id);
 await tap(page,'#headerMenuButton');
 await page.waitForFunction(()=>document.getElementById('headerMenuButton')?.getAttribute('aria-expanded')==='true');
 await tap(page,'#headerMenuButton');
 await page.waitForFunction(()=>document.getElementById('headerMenuButton')?.getAttribute('aria-expanded')==='false');
 await tap(page,'#pcRoute');
 try {
  await page.locator('#pcRouteMenu').waitFor({state:'visible'});
 } catch (error) {
  const detail=await page.evaluate(()=>{
   const card=document.getElementById('placeCard');
   const route=document.getElementById('pcRoute');
   const drawer=document.getElementById('nearbyListContainer');
   const rect=route?.getBoundingClientRect();
   const x=rect?(rect.left+rect.right)/2:0,y=rect?(rect.top+rect.bottom)/2:0;
   return {url:location.href,placeId:card?.dataset.currentPlaceId,cardHidden:card?.getAttribute('aria-hidden'),footerBound:window.__HG_FOOTER_ACTIONS_BOUND__,routeMenuExists:!!document.getElementById('pcRouteMenu'),routeHit:document.elementFromPoint(x,y)?.outerHTML.slice(0,400),drawerClass:drawer?.className,trace:window.HGDeviceTapTrace?.snapshot?.()||null};
  });
  console.error('ROUTE MENU AFTER TAP '+JSON.stringify(detail));
  throw error;
 }
 await tap(page,'#pcRoute');
 await page.locator('#pcRouteMenu').waitFor({state:'detached'});
 const favoriteBefore=await page.locator('#pcFavorite').textContent();
 await tap(page,'#pcFavorite');
 await page.waitForFunction(before=>document.getElementById('pcFavorite')?.textContent!==before,favoriteBefore);
 await tap(page,'#pcFavorite');
 await page.waitForFunction(before=>document.getElementById('pcFavorite')?.textContent===before,favoriteBefore);
 await tap(page,'#pcCollapseBtn');
 try {
  await page.waitForFunction(()=>document.getElementById('placeCard')?.getAttribute('aria-hidden')==='true');
 } catch (error) {
  const diagnostic = await page.evaluate(() => {
   const pc=document.getElementById('placeCard');
   const mini=document.getElementById('pcMini');
   const button=document.getElementById('pcCollapseBtn');
   const describe=el=>el?{className:el.className,ariaHidden:el.getAttribute('aria-hidden'),display:getComputedStyle(el).display,pointerEvents:getComputedStyle(el).pointerEvents}:null;
   return {url:location.href,placeCard:describe(pc),mini:describe(mini),collapseButton:describe(button),bodyClass:document.body.className,trace:window.HGDeviceTapTrace?.snapshot?.()||null};
  });
  console.error('COLLAPSE STATE AFTER TAP '+JSON.stringify(diagnostic));
  throw error;
 }
 // The footer thumbnail must still respond after a place was opened from the map.
 await tap(page,'#pcMini');await cardVisible(page,id);
}
try{
 for(const [name,engine,width,height] of [['webkit-ipad',webkit,820,1180],['chromium-phone',chromium,390,844]]){
  for(const tracing of [false,true]){
   let browser,page,networkSnapshot;
   const failedRequests=[];
   const result={name,tracing,flows:[],errors:[]};
   const carto={requests:0,responses:0,finished:0,failed:0,pending:new Map(),failures:[],slow:[]};
   const cartoUrl=url=>{try {const u=new URL(url);return ["basemaps.cartocdn.com","tiles.basemaps.cartocdn.com"].includes(u.hostname)?u.origin+u.pathname:null;}catch{return null;}};
   function recordCartoEnd(req,failed) {
    const url=cartoUrl(req.url());if(!url)return;
    const started=carto.pending.get(req);carto.pending.delete(req);
    const elapsed=started==null?null:Date.now()-started;
    if(failed){carto.failed++;if(carto.failures.length<20)carto.failures.push({url,elapsed,error:req.failure()?.errorText});}
    else{carto.finished++;if(elapsed>5000&&carto.slow.length<20)carto.slow.push({url,elapsed});}
   }

   try{
    browser=await engine.launch({headless:true});
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,locale:'nb-NO'});
    ctx.setDefaultTimeout(15000);
    // Keep native observers and input handling: never repair the app from the test.
    page=await ctx.newPage();
    networkSnapshot=observeNavigation(page);
    page.on('requestfailed',req=>{try{const url=new URL(req.url());failedRequests.push({origin:url.origin,path:url.pathname.slice(0,200),reason:req.failure()?.errorText||null});if(failedRequests.length>40)failedRequests.shift();}catch{}});
    page.on('pageerror',e=>result.errors.push(e.message));
    // Record only the public basemap dependency; no interception, retries,
    // timing changes or alternate basemap. Preserve each native assertion.
    page.on('request',req=>{if(cartoUrl(req.url())){carto.requests++;carto.pending.set(req,Date.now());}});
    page.on('response',res=>{if(cartoUrl(res.url()))carto.responses++;});
    page.on('requestfinished',req=>recordCartoEnd(req,false));
    page.on('requestfailed',req=>recordCartoEnd(req,true));
    const entry=base+'/index.html'+(tracing?'?hgTapTrace=1':'');
    await page.goto(entry+'#/map',{waitUntil:'domcontentloaded',timeout:60000});await ready(page,'initial-map');
    try {
     await page.locator('#hgOnboardingModal').waitFor({state:'visible',timeout:15000});
    } catch (error) {
     console.error('WELCOME STATE '+JSON.stringify(await page.evaluate(()=>{
      const m=document.getElementById('hgOnboardingModal');
      let flag,mission,storageError;
      try { flag=localStorage.getItem('hg_onboarding_shown_v1');mission=localStorage.getItem('hg_civication_mode_v1'); } catch(e) { storageError=String(e); }
      const style=m?getComputedStyle(m):null,rect=m?.getBoundingClientRect(),close=m?.querySelector('.hg-onb-close');
      return {appReady:window.__HG_APP_READY__,routerReady:window.__HG_ROUTER_STARTED__,documentReady:document.readyState,hasOnboarding:!!window.HGOnboarding,modal:!!m,display:style?.display,visibility:style?.visibility,pointerEvents:style?.pointerEvents,rect:rect?.toJSON(),closeRect:close?.getBoundingClientRect()?.toJSON(),flag,missionActive:!!mission,storageError};
     })));
     throw error;
    }
    try {await tap(page,'.hg-onb-close');}catch(error){await bootEvidence(page,'welcome-close');throw error;}
    await page.locator('#hgOnboardingModal').waitFor({state:'hidden'});
    if(tracing){
     await page.waitForFunction(()=>!!window.HGDeviceTapTrace);
     assert.equal(await page.locator('#hgDeviceTapTrace').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
    }else{
     assert.equal(await page.evaluate(()=>typeof window.HGDeviceTapTrace),'undefined');
    }
    await page.waitForFunction(()=>!!window.HGMap?.getMap());
    // A constructed MapLibre instance can precede its initial style/source.
    // Establish the real initial map readiness before changing camera/mode;
    // exerciseOverviewLayer keeps its original 30s per rendered sample and
    // every feature/zoom/handover assertion.
    if(!tracing) {
     await page.waitForFunction(()=>{
      const map=window.HGMap?.getMap?.();
      return !!map && map.isStyleLoaded() && !!map.getSource('hg-places') && !!map.getLayer('hg-places-overview-dots') && !!map.getLayer('hg-places-glow');
     },null,{timeout:30000,polling:100});
     await exerciseOverviewLayer(page);
    }
    let previousId;
    for(let i=0;i<2;i++){
     const id=await mapHit(page,previousId);
     await exerciseCard(page,id);
     if(tracing){
      const trace=await page.evaluate(()=>window.HGDeviceTapTrace.snapshot());
      assert.ok(trace.opens.some(e=>e.place===id));
      assert.ok(trace.events.some(e=>e.type==='click'));
      console.log('DEVICE TRACE '+JSON.stringify(trace));
     }
     // Save one favorite through the real PlaceCard action, then exercise
     // the homepage picker and confirm other UI stays tappable afterwards.
     if(i===0) {
      await tap(page,'#pcFavorite');
      await page.waitForFunction(id=>window.HGFavoritePlaces?.has?.(id)===true,id);
     }
     if(i===0) console.log('FAVORITE BEFORE BACK '+JSON.stringify(await page.evaluate(id=>({
       id, active:window.HGFavoritePlaces?.has?.(id),ids:window.HGFavoritePlaces?.getIds?.(),
       stored:localStorage.getItem('hg_favorite_place_ids_v1'),href:location.href
     }),id)));
     await backToMap(page);
     if(i===0) {
       console.log('FAVORITE AFTER BACK '+JSON.stringify(await page.evaluate(id=>({
         id,active:window.HGFavoritePlaces?.has?.(id),ids:window.HGFavoritePlaces?.getIds?.(),
         stored:localStorage.getItem('hg_favorite_place_ids_v1'),href:location.href
       }),id)));
       await exerciseFavoriteMapPicker(page,id);
     }
     result.flows.push({place:id,mapTap:true,header:true,favorite:true,footer:true,back:true});
     previousId=id;
     // The shared back link intentionally navigates to the ordinary map URL.
     // Re-enter the explicit diagnostic URL before the next traced flow.
     if(tracing){
      await page.goto(entry+'#/map',{waitUntil:'domcontentloaded',timeout:60000});await ready(page,'trace-return-map');
      await page.waitForFunction(()=>!!window.HGDeviceTapTrace&&!!window.HGMap?.getMap());
     }
    }
    // Retain direct-link and returning-session coverage as a separate path.
    await page.goto(entry+'#/place/stortinget',{waitUntil:'domcontentloaded',timeout:60000});await ready(page,'direct-link');
    await exerciseCard(page,'stortinget');
    await navigationSnapshot(page,'before-direct-reload');
    await page.reload({waitUntil:'domcontentloaded'});await ready(page,'returning-session-reload');
    await navigationSnapshot(page,'after-direct-reload');
    await exerciseCard(page,'stortinget');
    result.flows.push({place:'stortinget',directLink:true,reloaded:true});
    // WebKit can report cancelled fetches from a prior document when the test
    // navigates/reloads. Keep those separate from real application exceptions.
    const cancelledNavigationRequests=result.errors.filter(message=>
      message.endsWith(' due to access control checks.') &&
      (message.startsWith('/127.0.0.1:') || message.startsWith('/tiles.basemaps.cartocdn.com/'))
    );
    const applicationErrors=result.errors.filter(message=>!cancelledNavigationRequests.includes(message));
    result.cancelledNavigationRequests=cancelledNavigationRequests.length;
    if(cancelledNavigationRequests.length) console.log('CANCELLED NAVIGATION FETCHES '+cancelledNavigationRequests.length);
    assert.deepEqual(applicationErrors,[],'No uncaught application JavaScript errors');
    result.passed=true;await ctx.close();
   }catch(e){result.passed=false;result.failure=String(e.stack||e);result.failedRequests=failedRequests;console.error(result.failure);
    result.cartoEvidence={requests:carto.requests,responses:carto.responses,finished:carto.finished,failed:carto.failed,failures:carto.failures,slow:carto.slow,pending:[...carto.pending.entries()].slice(0,30).map(([req,started])=>({url:cartoUrl(req.url()),elapsed:Date.now()-started}))};
    console.error('CARTO DEPENDENCY EVIDENCE '+JSON.stringify(result.cartoEvidence));
    result.failureNetwork=networkSnapshot?.()||null;
    if(page&&!page.isClosed())result.failureState=await navigationSnapshot(page,'flow-failure');
   }
   finally{await browser?.close();result.serverIO={opened:serverIO.opened,closed:serverIO.closed,aborted:serverIO.aborted,readErrors:serverIO.readErrors,active:serverIO.active.size};
   results.push(result);console.log('NAVIGATION RESULT '+JSON.stringify(result));}
  }
 }
}finally{await new Promise(r=>server.close(r));}
assert.ok(results.length===4&&results.every(r=>r.passed),'Native touch navigation must pass with and without tracing on both engines');
