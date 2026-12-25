import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const root='.';
for(const file of ['js/map.ts','js/map.js','dist/web/map.js']){
 test(file+' coalesces marker image load/error refreshes once per animation frame and retains independent area/detail callbacks',()=>{
  const src=fs.readFileSync(root+'/'+file,'utf8');
  const syncStart=src.indexOf('function syncMapMarkerImage('),helperStart=src.indexOf('const pendingMapMarkerImageRefreshes ='),end=src.indexOf('function syncPlaceAreaDomMarkers(',syncStart);
  const code=src.slice(helperStart>=0?helperStart:syncStart,end).replace('entry: any, kind: string, src: string, badgeClass: string, onChange: () => void','entry, kind, src, badgeClass, onChange').replace('onChange: () => void','onChange').replace('new Set<() => void>()','new Set()');
  const frames=[],images=[],counter={detail:0,area:0};
  const win={requestAnimationFrame:fn=>{frames.push(fn);return frames.length;}};
  const document={createElement:()=>{const img={dataset:{},handlers:{},addEventListener(name,fn){this.handlers[name]=fn},remove(){this.removed=true}};images.push(img);return img;}};
  const sync=new Function('document','loadMapBadgeImage','window',code+'\nreturn syncMapMarkerImage')(document,(img,src)=>{img.src=src},win);
  const detail=()=>counter.detail++,area=()=>counter.area++;
  const entries=[];
  for(let n=0;n<240;n++){const e={element:{appendChild(){}},badgeSrc:'',badgeImage:null};sync(e,'badge','badge.webp','badge',detail);entries.push(e);}
  for(let n=0;n<60;n++){const e={element:{appendChild(){}},badgeSrc:'',badgeImage:null};sync(e,'badge','badge.webp','badge',area);entries.push(e);}
  for(const [n,img] of images.entries())img.handlers[n%2?'load':'error']();
  assert.deepEqual(counter,{detail:0,area:0},'image completion must not synchronously repeat whole-map layout');
  assert.equal(frames.length,2,'one scheduled refresh per callback group');
  while(frames.length)frames.shift()();
  assert.deepEqual(counter,{detail:1,area:1});
  const first=entries[0].badgeImage;sync(entries[0],'badge','','badge',detail);first.handlers.load();
  assert.equal(frames.length,0,'retired image cannot schedule a refresh');
  images[1].handlers.load();assert.equal(frames.length,1);frames.shift()();
  assert.deepEqual(counter,{detail:2,area:1},'later genuine completion is not lost');
 });
}
