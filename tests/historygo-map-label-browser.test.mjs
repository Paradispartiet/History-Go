import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium, webkit } from "playwright";

const css = readFileSync("css/map.css","utf8");
const source = readFileSync("js/map.js","utf8");
const start = source.indexOf("function hideNativeDetailLabels()");
const end = source.indexOf("function syncMapLogoFeatureState(",start);
assert.ok(start >= 0 && end > start);
const logic = source.slice(start,end);

for (const [engine, launcher] of [["chromium",chromium],["webkit",webkit]]) {
  for (const [width,height] of [[390,844],[820,1180],[1180,820]]) {
    test(engine + " measured label geometry " + width + "x" + height, async () => {
      const browser = await launcher.launch({headless:true});
      try {
        const page = await browser.newPage({viewport:{width,height},hasTouch:true});
        await page.setContent('<body class="hg-app"><div id="map" style="position:relative;width:100vw;height:100vh;overflow:hidden"></div></body>');
        await page.addStyleTag({content:css});
        await page.addStyleTag({content:"body{margin:0} #map{position:relative!important;inset:auto!important;width:100vw!important;height:100vh!important}"});
        const result = await page.evaluate(({logic})=>{
          const container=document.querySelector("#map");
          const placeAreaMarkers=new Map(),placeDetailMarkers=new Map();
          let moving=false;
          let zoom=17;
          const MAP={getZoom:()=>zoom,isMoving:()=>moving,getContainer:()=>container};
          const START={zoom:13},PLACE_DETAIL_LABEL_MIN_ZOOM=15;
          const layout=new Function("MAP","placeAreaMarkers","placeDetailMarkers","START","PLACE_DETAIL_LABEL_MIN_ZOOM",logic+"\nreturn updateNativeDetailLabelVisibility;")(MAP,placeAreaMarkers,placeDetailMarkers,START,PLACE_DETAIL_LABEL_MIN_ZOOM);
          const w=container.clientWidth;
          const names=["Centralbanken","Cinemateket i Oslo","Hotel du Nord","Magistratgården","Den gamle krigsskolen","The Mini Bottle Gallery","Statholdergården","Avisen Tiden – Rådhusgata","Oslo posthus"];
          for (let i=0;i<names.length;i++) {
            const area=i===0;
            const element=document.createElement("div");
            element.className="maplibregl-marker "+(area?"hg-place-area-marker":"hg-place-detail-marker");
            const size=i===4?80:42;
            Object.assign(element.style,{position:"absolute",left:(w/2-120+(i%3)*88)+"px",top:(170+Math.floor(i/3)*78)+"px",width:size+"px",height:size+"px",background:"#345",borderRadius:"50%"});
            if(i===4) element.setAttribute("data-hg-map-collision-obstacle","");
            const label=document.createElement("span");
            label.className="hg-place-detail-label";
            label.textContent=names[i];
            element.append(label);
            container.append(element);
            (area?placeAreaMarkers:placeDetailMarkers).set(i,{element,label});
          }
          layout();
          const entries=[...placeAreaMarkers.values(),...placeDetailMarkers.values()];
          const visible=entries.filter(e=>e.label.style.visibility==="visible"&&e.label.style.display!=="none");
          const obstacles=entries.map(e=>e.element.getBoundingClientRect());
          const rects=visible.map(e=>e.label.getBoundingClientRect());
          const collides=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
          const viewport=container.getBoundingClientRect();
          const overlaps=rects.some((a,i)=>obstacles.some(b=>collides(a,b))||rects.slice(i+1).some(b=>collides(a,b)));
          const outside=rects.some(r=>r.left<viewport.left||r.right>viewport.right||r.top<viewport.top||r.bottom>viewport.bottom);
          const count=visible.length;
          const font=getComputedStyle(entries[0].label).fontFamily;
          moving=true;layout();
          const hiddenWhileMoving=entries.every(e=>e.label.style.display==="none");
          moving=false;zoom=14;layout();
          const hiddenAtLowZoom=entries.every(e=>e.label.style.display==="none");
          entries[0].element.classList.add("has-place-illustration");
          layout();
          const earlyIllustrationVisible=entries[0].label.style.visibility==="visible"&&entries[0].label.style.display!=="none";
          const ordinaryHidden=entries.slice(1).every(e=>e.label.style.display==="none");
          const artWeight=getComputedStyle(entries[0].label).fontWeight;
          const normalSize=getComputedStyle(entries[1].label).fontSize;
          return {count,overlaps,outside,font,hiddenWhileMoving,hiddenAtLowZoom,earlyIllustrationVisible,ordinaryHidden,artWeight,normalSize};
        },{logic});
        assert.ok(result.count>=2,"At least two names must remain visible");
        assert.equal(result.overlaps,false);
        assert.equal(result.outside,false);
        assert.match(result.font,/Avenir Next/);
        assert.equal(result.hiddenWhileMoving,true);
        assert.equal(result.hiddenAtLowZoom,true);
        assert.equal(result.earlyIllustrationVisible,true);
        assert.equal(result.ordinaryHidden,true);
        assert.equal(result.artWeight,"600");
        assert.equal(result.normalSize,"11px");
      } finally {await browser.close();}
    });
  }
}

// Actual app regression for the reference-reviewed naturalistic Oslo additions.
import "./historygo-map-label-activation-browser.test.mjs";
