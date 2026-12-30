import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const root=path.resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||process.cwd());
const require=createRequire(path.join(root,'package.json'));
const id=process.argv.includes('--grindheim')?'grindheim_kyrkje_etne':process.argv.includes('--stodle')?'stodle_kyrkje':'saebotunet_etne', rel='data/places/historie/vestland/etne/'+id+'.json';
const p=JSON.parse(fs.readFileSync(path.join(root,rel)));
assert.equal(p.id,id);
assert.equal(p.fagverk.status,'curated');
const expectedLevel=id==='grindheim_kyrkje_etne'?'standard':'full';
assert.equal(p.fagverk.level,expectedLevel);
assert.equal(p.externalLinks.length,id==='grindheim_kyrkje_etne'?6:5);
const runtime='data/runtime/place-open/'+id+'.json';
const media=[['image','imageMeta'],['frontImage','frontImageMeta']];
assert.equal(new Set(media.map(([_,key])=>p[key].sourcePage)).size,2);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
  let target;
  try{target=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{res.writeHead(400).end();return;}
  if(!target.startsWith(root+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{'content-type':mime[path.extname(target)]||'application/octet-stream','cache-control':'no-store'});
  fs.createReadStream(target).pipe(res);
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const base='http://127.0.0.1:'+server.address().port;
const fail=[];let browser;
function check(c,msg){if(!c)fail.push(msg);}
function payload(place){for(const k of ['image','imageMeta','frontImage','frontImageMeta','popupDesc','externalLinks','fagverk'])assert.deepEqual(place[k],p[k],k);}
const visibleCredit=(page,region,url,creator)=>page.locator(region+' a').evaluateAll((links,{url,creator})=>links.some(a=>{
  const line=a.closest('li,p,figcaption')||a.parentElement;
  const css=getComputedStyle(a);
  return a.href===url&&a.getClientRects().length>0&&css.visibility==='visible'&&line?.innerText?.includes(creator);
}),{url,creator});
try{
  const response=await fetch(base+'/'+runtime);assert.equal(response.status,200);payload((await response.json()).place);
  for(const [field] of media){
    const response=await fetch(base+'/'+p[field]);assert.equal(response.status,200);
    assert.equal(response.headers.get('content-type'),'image/webp');
    assert(Buffer.from(await response.arrayBuffer()).equals(fs.readFileSync(path.join(root,p[field]))));
  }
  console.log('Preview HTTP payload and both exact WebPs verified');
  if(!process.argv.includes('--http-only')){
    const {chromium}=require('playwright');
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
    for(const [name,width,height,isMobile] of [['phone',390,844,true],['desktop',1440,960,false]]){
      const context=await browser.newContext({viewport:{width,height},isMobile,hasTouch:isMobile,locale:'nb-NO',serviceWorkers:'block'});
      await context.addInitScript(()=>{localStorage.setItem('hg_onboarding_shown_v1','1');localStorage.setItem('HG_TEST_MODE','1');localStorage.setItem('hg_lang','nb');});
      let page,activeField='before viewer';
      try{
        page=await context.newPage();
        await page.addInitScript(()=>{
          // Keep a bounded, read-only trace of the viewer lifetime. No waits,
          // synthetic clicks or changes to the page's modal/scroll behavior.
          const trace=[]; window.__hgPhotoTrace=trace;
          function snapshot(event,stack=''){
            const dialog=document.getElementById('pcImageViewer'); if(!dialog)return;
            const card=document.getElementById('placeCard');
            const button=dialog.querySelector('button[autofocus]');
            const rect=e=>{const r=e?.getBoundingClientRect();return r?[r.x,r.y,r.width,r.height]:null;};
            const br=rect(button);const hit=br?document.elementFromPoint(br[0]+br[2]/2,br[1]+br[3]/2):null;
            const images=['pcHeaderImage','pcFrontImage'].map(id=>{const e=document.getElementById(id);return {id,src:e?.currentSrc,box:rect(e),visible:e&&getComputedStyle(e).visibility,expand:e?.parentElement?.querySelector('.pc-photo-expand')?.isConnected};});
            trace.push({ms:Math.round(performance.now()),event,stack:stack.slice(0,900),open:dialog.open,modal:dialog.matches(':modal'),dialog:rect(dialog),button:br,hit:hit?.id||hit?.className||hit?.tagName,place:card?.dataset.currentPlaceId,cardClass:card?.className,cardHidden:card?.getAttribute('aria-hidden'),full:dialog.querySelector('img')?.currentSrc,images,scroll:[scrollX,scrollY],viewport:[visualViewport?.offsetTop,visualViewport?.height]});
            if(trace.length>32)trace.shift();
          }
          for(const method of ['showModal','close']){
            const original=HTMLDialogElement.prototype[method];
            HTMLDialogElement.prototype[method]=function(...args){
              if(this.id==='pcImageViewer')snapshot(method+':before',new Error().stack||'');
              const result=Reflect.apply(original,this,args);
              if(this.id==='pcImageViewer')snapshot(method+':after');
              return result;
            };
          }
          for(const event of ['close','cancel','pointerdown','touchstart','scroll'])document.addEventListener(event,e=>{
            if(e.target?.id==='pcImageViewer'||document.getElementById('pcImageViewer')?.open)snapshot(event);
          },{capture:true,passive:true});
        });
        const seen=page.waitForResponse(r=>r.url()===base+'/'+runtime&&r.ok(),{timeout:45000});
        await Promise.all([page.goto(base+'/index.html?hgTest=1#/place/'+id,{waitUntil:'domcontentloaded',timeout:45000}),seen]);
        payload((await (await seen).json()).place);
        await page.waitForFunction(id=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&document.querySelector('#placeCard')?.dataset.currentPlaceId===id,id,{timeout:45000});
        for(const [field,selector,widthExpected] of [['image','#pcHeaderImage',1536],['frontImage','#pcFrontImage',1024]]){
          await page.waitForFunction(({selector,src,w})=>{const img=document.querySelector(selector);return img?.naturalWidth===w&&img.currentSrc.endsWith('/'+src);},{selector,src:p[field],w:widthExpected},{timeout:10000});
        }
        if(p.imageMeta.historicalOnly === true){
          check(await page.locator('#pcHeaderHero .pc-photo-caption').innerText().then(s=>s.includes(p.imageMeta.historicalCaption)),name+': visible archival image caption');
        }
        for(const [field,key] of media){
          activeField=field;
          const label = field === 'image' ? /^Forstørr toppbilde/ : /^Forstørr frontbilde/;
          const photoTarget=page.getByRole('button',{name:label});
          const bounds=await photoTarget.boundingBox();
          await photoTarget.click({timeout:15000,position:{x:Math.round(bounds.width/2),y:20}});
          const viewer=page.locator('#pcImageViewer[open]');
          await viewer.waitFor({state:'visible'});
          const caption=viewer.locator('#pcImageCaption');
          const expectedCaption=p[key].historicalCaption||p[key].caption;
          const captionText=await caption.innerText();
          check(captionText.includes(expectedCaption)&&captionText.includes(p[key].creator),name+': exact caption and photographer for '+field);
          const original=caption.getByRole('link',{name:'Originalfoto',exact:true});
          check(await original.isVisible()&&await original.getAttribute('href')===p[key].sourcePage,name+': correct clickable original for '+field);
          if(p[key].source==='wikimedia_commons'){
            const license=caption.getByRole('link',{name:p[key].license,exact:true});
            check(await license.isVisible()&&await license.getAttribute('href')===p[key].licenseUrl,name+': visible Commons license');
            check(captionText.includes(p[key].transformation),name+': Commons crop disclosed');
          }
          if(isMobile) await viewer.getByRole('button',{name:'Lukk',exact:true}).tap({timeout:10000});
          else await page.keyboard.press('Escape');
          await viewer.waitFor({state:'hidden',timeout:10000});
        }
        const fag=await context.newPage();
        await fag.goto(base+'/fagverk-sted.html?place='+id,{waitUntil:'domcontentloaded',timeout:45000});
        activeField='Fagverk';
        await fag.waitForFunction(({id,expectedLevel})=>document.body.dataset.placeId===id&&document.querySelector('#fagverkPlaceCoverageStatus')?.dataset.level===expectedLevel&&document.querySelector('#fagverkPlaceContent')?.hidden===false,{id,expectedLevel},{timeout:45000});
        await fag.waitForFunction(src=>{const img=document.querySelector('#fagverkPlaceImage');return !img?.hidden&&img?.naturalWidth===1536&&img.currentSrc.endsWith('/'+src);},p.image,{timeout:10000});
        check(await fag.locator('#fagverkPlaceArticle').isVisible(),name+': curated article must display');
        check((await fag.locator('#fagverkPlaceArticle p').count())===p.fagverk.article.length,name+': exact article paragraph count');
        for(const [field,key] of media){
          const displayed=await fag.locator('img').evaluateAll((imgs,src)=>imgs.some(img=>img.currentSrc.endsWith('/'+src)&&img.naturalWidth>0&&img.getClientRects().length>0),p[field]);
          if(displayed)check(await visibleCredit(fag,'main',p[key].sourcePage,p[key].creator),name+': visible Fagverk credit for '+field);
        }
        if(id==='grindheim_kyrkje_etne'){
          // Each active photo has its own credit row. A credit in the general
          // reference list, or the non-Norwegian 3.0 deed, is not enough.
          for(const [field,key] of media){
            const rows=fag.locator('.hg-active-photo-credit').filter({has:fag.locator('a[href="'+p[key].sourcePage+'"]')});
            check(await rows.count()===1,name+': exactly one Fagverk credit row for '+field);
            if(await rows.count()===1){
              check(await rows.isVisible()&&await rows.innerText().then(t=>t.includes(p[key].creator)&&t.includes(p[key].transformation)),name+': visible author and transformation for '+field);
              const license=rows.getByRole('link',{name:'CC BY-SA 3.0 NO',exact:true});
              check(await license.isVisible()&&await license.getAttribute('href')===p[key].licenseUrl,name+': exact Norwegian license for '+field);
            }
          }
        }
        if(id==='stodle_kyrkje'){
          const archive=p.frontImageMeta.sourcePage;
          check(await fag.locator('main a').evaluateAll((links,archive)=>links.some(a=>a.href===archive&&a.getClientRects().length>0),archive),name+': archive linked among Fagverk sources');
        }
        check(await fag.locator('#fagverkPlaceMapLink').getAttribute('href').then(x=>x?.includes(id)),name+': map link returns to same place');
      }catch(error){
        const trace=await page?.evaluate(()=>window.__hgPhotoTrace||[]).catch(()=>[]);
        console.log('Viewer failure trace '+id+' '+name+' '+activeField+': '+JSON.stringify(trace));
        fail.push(name+' '+activeField+': '+error.message.slice(0,2200));
      }
      finally{await context.close();}
    }
    assert.deepEqual(fail,[],'Applying the release gate requires visible credit, not only metadata');
  }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
