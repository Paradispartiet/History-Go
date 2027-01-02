import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

// Use the shipped Place Sheet, gallery and collection renderer. Stub only
// application startup, network images and the final popup destination.
const read = path => readFileSync(path, "utf8");
const html = read("index.html");
const card = html.slice(html.indexOf('<div id="placeCard"'), html.indexOf('<footer class="site-footer'));
const park = JSON.parse(read("data/runtime/place-open/st_hanshaugen_park.json")).place;
const picture = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#46685c"/></svg>');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
try {
  for (const width of [320,390,768,1024,1440]) {
    const page = await browser.newPage({viewport:{width,height:960},hasTouch:true});
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    try {
      await page.setContent('<!doctype html><html lang="nb"><body class="hg-app">' + card + '</body></html>');
      for (const name of ["theme","base","layout","components","placeCard","place-card-sticky-header",
        "place-card-round-gallery","place-card-editorial-polish","place-image-framing","place-card-magazine",
        "place-popup-v2","place-popup-tabs","place-unified-surface","place-sheet","place-sheet-phase6",
        "place-sheet-reading","place-sheet-language","place-sheet-learning","place-sheet-special",
        "place-rounds-fill-layout","place-sheet-sources"]) {
        await page.addStyleTag({path:"css/"+name+".css"});
      }
      await page.addStyleTag({content:read("index.html").split('<style id="hg-placecard-live-layout-v6">')[1].split('</style>')[0]});
      await page.addStyleTag({content:"body{margin:0} #placeCard.is-open{position:relative;transform:none;inset:auto;width:100%;height:95vh;opacity:1;visibility:visible;box-sizing:border-box;margin:auto} #placeCard .pc-body{overflow:auto}"});
      await page.evaluate(({park,picture}) => {
        window.PLACES = [park];
        window.calls = [];
        window.openPlaceCard = async () => {};
        window.showPlaceCardRoundPopup = ({title,html}) => {
          window.calls.push(title);
          const popup=document.createElement("div");
          popup.className="placecard-round-popup";
          popup.innerHTML=html;
          document.body.append(popup);
        };
        const root = document.querySelector("#placeCard");
        root.classList.add("is-open");
        root.setAttribute("aria-hidden","false");
        root.dataset.currentPlaceId=park.id;
        document.querySelector("#pcTitle").textContent=park.name;
        document.querySelector("#pcDesc").textContent=park.desc;
        document.querySelector("#pcEventsBox").hidden=true;
        document.querySelector("#pcHeaderHero").classList.add("has-photo-source","has-image");
        document.querySelector("#pcHeaderImage").src=picture;
        document.querySelector("#pcFrontImage").src=picture;
        document.querySelector("#pcFrontCardFlip").classList.add("has-quiz-card");
        document.querySelector("#pcFrontCardFlip").onclick=() => window.calls.push("flip");
      },{park,picture});
      for (const path of ["dist/web/place-unified-surface.js","js/ui/place-rounds-visual-collections.js",
        "js/ui/place-card-round-gallery.js","js/ui/place-card-image-viewer.js"]) await page.addScriptTag({path});
      await page.evaluate(async () => {
        await window.HGPlaceUnifiedSurface.ensure(window.PLACES[0]);
        await window.HGPlaceCardCollections.apply();
      });
      const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
      await settle();
      const object = page.locator('[data-pc-editorial-round="pcObjectsIcon"]');
      const structure = page.locator('[data-pc-editorial-round="pcCategoryCollectionIcon"]');
      const placement = await page.evaluate(() => {
        const shell = document.querySelector(".pc-sheet-shell");
        return {
          slots:[...document.querySelectorAll("[data-pc-editorial-round]")].map(s=>[s.textContent,s.nextElementSibling?.textContent.slice(0,64)]),
          width:shell.clientWidth, article:shell.querySelector(".pc-sheet-hero-media").clientWidth,
          overflow:shell.scrollWidth-shell.clientWidth,
          wide:[...shell.querySelectorAll("*")].filter(node=>node.getBoundingClientRect().right>shell.getBoundingClientRect().right+1)
            .slice(0,8).map(node=>[node.className,node.clientWidth]),
          sidebar:getComputedStyle(shell.querySelector(".pc-side-stack")).display
        };
      });
      console.log(width, placement);
      assert.equal(placement.sidebar,"none");
      assert.ok(placement.article >= placement.width - 65);
      assert.match(await object.innerText(),/Gjenstander · 3/);
      assert.match(await structure.innerText(),/Bygg og anlegg · 1/);
      assert.match(await object.evaluate(s=>s.nextElementSibling.textContent),/Asbjørnsen-monumentet/);
      assert.match(await structure.evaluate(s=>s.nextElementSibling.textContent),/tårn/);
      if (process.env.PC_SHOTS) await page.screenshot({path:process.env.PC_SHOTS+"/"+width+".png"});
      await object.locator(".pc-editorial-round-button > span:last-child").tap();
      await structure.locator("button").press("Enter");
      assert.deepEqual(await page.evaluate(()=>window.calls),["Gjenstander","Bygg og anlegg"]);
      await page.evaluate(()=>document.querySelectorAll(".placecard-round-popup").forEach(node=>node.remove()));
      const viewer = page.locator("#pcImageViewer");
      await page.evaluate(()=>document.getElementById("pcFavorite").addEventListener("click",()=>window.calls.push("favorite"),{once:true}));
      await page.locator("#pcFavorite").tap();
      assert.equal((await page.evaluate(()=>window.calls)).at(-1),"favorite","Hero controls remain above photo tap target");
      assert.equal(await viewer.isVisible(),false);
      await page.evaluate(()=>window.calls.pop());
      for (const selector of ["#pcHeaderHero", ".pc-sheet-hero-media"]) {
        const zoom=page.locator(selector+" > .pc-photo-expand");
        const geometry=await zoom.evaluate(el=>{
          const photo=el.parentElement.querySelector(el.parentElement.id==="pcHeaderHero"?"#pcHeaderImage":"#pcFrontImage");
          const a=el.getBoundingClientRect(), b=photo.getBoundingClientRect();
          return {width:a.width,height:a.height,photoWidth:b.width,photoHeight:b.height,icons:el.children.length,background:getComputedStyle(el).backgroundColor};
        });
        assert.equal(geometry.icons,0,"No magnifier icon over a photo");
        assert.equal(geometry.background,"rgba(0, 0, 0, 0)");
        assert.ok(Math.abs(geometry.width-geometry.photoWidth)<=2 && Math.abs(geometry.height-geometry.photoHeight)<=2,"Photo-sized direct tap target");
        await zoom.tap({position:{x:20,y:20}});
        assert.ok(await viewer.isVisible());
        assert.match(await viewer.locator("p").innerText(),/St. Hanshaugen/);
        await viewer.getByText("100 %").tap();
        assert.equal(await viewer.locator("img").evaluate(i=>i.clientWidth),1600);
        await viewer.getByText("Vis hele").tap();
        assert.equal(await viewer.locator("img").evaluate(i=>getComputedStyle(i).objectFit),"contain");
        await page.keyboard.press("Escape");
        await viewer.waitFor({state:"hidden"});
      }
      if (width === 390) {
        const state = async hidden => page.evaluate(hidden => {
          const card=document.getElementById("placeCard");
          card.classList.toggle("is-hidden",hidden);
          card.classList.toggle("is-open",!hidden);
          card.setAttribute("aria-hidden",String(hidden));
        },hidden);
        const openPhoto=async()=> {
          await page.locator("#pcHeaderHero > .pc-photo-expand").tap({position:{x:20,y:20}});
          await viewer.waitFor({state:"visible"});
        };
        await openPhoto();
        await page.evaluate(async()=>{
          const card=document.getElementById("placeCard"),dialog=document.getElementById("pcImageViewer");
          const same=card.dataset.currentPlaceId;
          card.classList.remove("is-open");card.classList.add("is-hidden");card.setAttribute("aria-hidden","true");
          // Simulate exactly the temporary same-place hide seen in the live
          // trace; cross at least one sync frame before restoring the sheet.
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          const stillOpen=dialog.open&&dialog.matches(":modal");
          card.classList.remove("is-hidden");card.classList.add("is-open");card.setAttribute("aria-hidden","false");
          if(!stillOpen||card.dataset.currentPlaceId!==same)throw new Error("same-place repaint closed the live photo");
        });
        await viewer.getByText("Lukk").tap();
        await viewer.waitFor({state:"hidden"});
        await openPhoto();
        await state(true);
        await viewer.waitFor({state:"hidden"});
        await state(false);
        await openPhoto();
        await page.evaluate(()=>{
          const card=document.getElementById("placeCard");
          card.dataset.userCollapsedPlaceId=card.dataset.currentPlaceId;
        });
        await viewer.waitFor({state:"hidden"});
        await page.evaluate(()=>delete document.getElementById("placeCard").dataset.userCollapsedPlaceId);
      }
      const flip=page.locator(".pc-photo-quiz-flip");
      await flip.tap();
      assert.equal((await page.evaluate(()=>window.calls)).at(-1),"flip");
      await page.evaluate(()=>window.calls.pop());
      await page.evaluate(picture=>{
        const icon=document.getElementById("pcObjectsIcon");
        const img=new Image();
        img.alt="Monumentet";
        img.dataset.credit="Fotoarkivet";
        img.src=picture;
        icon.replaceChildren(img);
        document.getElementById("pcFrontCardFlip").classList.add("is-flipped");
      },picture);
      await settle();
      assert.equal(await page.locator(".pc-sheet-hero-media > .pc-photo-expand").count(),0);
      await object.locator(".pc-photo-expand").tap();
      assert.equal(await viewer.locator("p").innerText(),"Monumentet · Fotoarkivet");
      const source = page.locator("#pcObjectsIcon > img");
      await source.evaluate(img=>{img.dataset.caption="Asbjørnsen-monumentet";});
      await settle();
      assert.equal(await viewer.locator("p").innerText(),"Asbjørnsen-monumentet · Fotoarkivet");
      await source.evaluate(img=>{
        const replacement=img.cloneNode();
        replacement.alt="Monumentet i parken";
        replacement.dataset.credit="Byarkivet";
        replacement.dataset.fullSrc=img.src.replace("1600","2200");
        img.replaceWith(replacement);
      });
      await page.waitForFunction(()=>document.querySelector("#pcImageViewer[open] p")?.textContent==="Asbjørnsen-monumentet · Byarkivet");
      assert.equal(await viewer.locator("img").getAttribute("src"),picture);
      assert.deepEqual(await page.evaluate(()=>window.calls),["Gjenstander","Bygg og anlegg"]);
      await viewer.getByText("Lukk").tap();
      await viewer.waitFor({state:"hidden"});
      await object.locator(".pc-photo-expand").tap();
      assert.equal(await viewer.locator("img").evaluate(async img=>{await img.decode();return img.naturalWidth;}),2200);
      await viewer.getByText("Lukk").tap();
      await viewer.waitFor({state:"hidden"});
      await source.evaluate(img=>{img.dataset.fullSrc="data:image/png;base64,AA==";});
      await settle();
      await object.locator(".pc-photo-expand").tap();
      await page.waitForFunction(src=>{
        const img=document.querySelector("#pcImageViewer[open] img");
        return img?.currentSrc===src && img.naturalWidth===1600;
      },picture);
      assert.equal(await viewer.locator("p").innerText(),"Asbjørnsen-monumentet · Byarkivet");
      await viewer.getByText("Lukk").tap();
      await viewer.waitFor({state:"hidden"});
      // Profile sizes 1–4 reuse the same live owners. The synthetic names
      // and local artwork never enter the place registry outside this page.
      for (const size of [1,2,3,4]) {
        await page.evaluate(async ({size,picture})=>{
          const place=window.PLACES[0];
          place.place_card_profile={schema:"history_go_place_card_profile_v2",reason:"layout test",
            collection_ids:["objects","structures","brands","people"].slice(0,size)};
          place.objects[0].image=picture;
          place.brands=[{id:"brand",name:"Test",image:picture}];
          window.PEOPLE=size===4?[{id:"person",name:"Testperson",desc:"Dokumentert tilknytning til parken.",placeId:place.id,image:picture}]:[];
          await window.HGPlaceCardCollections.apply();
        },{size,picture});
        await settle();
        const layout=await page.evaluate(()=>{
          const slots=[...document.querySelectorAll("[data-pc-editorial-round]")];
          const shell=document.querySelector(".pc-sheet-shell");
          return [slots.length,new Set(slots.map(el=>el.nextElementSibling)).size,
            slots.every(el=>el.nextElementSibling?.matches("p") && el.getBoundingClientRect().width>0),
            shell.scrollWidth-shell.clientWidth];
        });
        assert.deepEqual(layout,[size,size,true,0]);
        if (size>=3) {
          const brands=page.locator('[data-pc-editorial-round="pcBrandsIcon"]');
          assert.ok(await brands.isVisible(),"Brands preview must be visible");
          await brands.locator("img").evaluate(async image => { if (!image.complete) await image.decode(); });
          await settle();
          assert.equal(await brands.locator(".pc-photo-expand").count(),0,
            "A Brands logo is a collection entry point, not a full-size photo");
          await page.evaluate(()=>document.getElementById("pcBrandsIcon").addEventListener("click",()=>window.calls.push("Brands tapped"),{once:true}));
          await brands.locator("img").tap();
          assert.equal((await page.evaluate(()=>window.calls)).at(-1),"Brands tapped",
            "Touching the actual logo opens its canonical collection");
          assert.equal(await viewer.isVisible(),false);
          await page.evaluate(()=>document.querySelectorAll(".placecard-round-popup").forEach(el=>el.remove()));
          await page.evaluate(()=>document.getElementById("pcBrandsIcon").addEventListener("click",()=>window.calls.push("Brands keyboard"),{once:true}));
          await brands.locator("button").press("Enter");
          assert.equal((await page.evaluate(()=>window.calls)).at(-1),"Brands keyboard",
            "Keyboard access to the same Brands collection is preserved");
          await page.evaluate(()=>document.querySelectorAll(".placecard-round-popup").forEach(el=>el.remove()));
          // Our fixture stubs only the final popup destination. Use the
          // canonical clickable brand member shape, then exercise the real
          // image viewer against it without calling the member action in JS.
          await page.evaluate(picture=>{
            window.showPlaceCardRoundPopup({title:"Brands",html:""});
            const popup=document.querySelector(".placecard-round-popup");
            const entry=document.createElement("button");
            entry.dataset.brand="brand";
            entry.className="pc-brand-entry";
            const img=document.createElement("img");
            img.src=picture; img.style.width="80px"; img.style.height="80px";
            entry.append(img);
            entry.addEventListener("click",()=>window.calls.push("Brand detail"));
            popup.append(entry);
          },picture);
          const brandPopup=page.locator(".placecard-round-popup");
          await brandPopup.locator("img").evaluate(image=>image.decode());
          await settle();
          assert.equal(await brandPopup.locator(".pc-photo-expand").count(),0,
            "A linked brand logo must not mask the brand details action");
          await brandPopup.locator("[data-brand] img").tap();
          assert.equal((await page.evaluate(()=>window.calls)).at(-1),"Brand detail");
          assert.equal(await viewer.isVisible(),false);
          await page.evaluate(()=>document.querySelectorAll(".placecard-round-popup").forEach(el=>el.remove()));
        }
        if (size===4) {
          const people=page.locator('[data-pc-editorial-round="pcPeopleIcon"]');
          assert.ok(await people.isVisible());
          const geometry=await people.evaluate(slot=>{
            const image=slot.querySelector("img"),copy=slot.querySelector(".pc-editorial-people-copy");
            const a=image?.getBoundingClientRect(),b=copy?.getBoundingClientRect();
            return {image:a?{w:a.width,h:a.height,right:a.right}:null,copy:b?{left:b.left,top:b.top,bottom:b.bottom}:null,text:copy?.textContent,radius:image?getComputedStyle(image).borderRadius:null};
          });
          assert.ok(geometry.image?.w>=82 && geometry.image.h>=82,"A clearly visible round person image");
          assert.equal(geometry.radius,"50%");
          assert.ok(geometry.copy && geometry.copy.left>=geometry.image.right,"Person context must be beside the portrait");
          assert.match(geometry.text,/Testperson/);
          assert.match(geometry.text,/Dokumentert tilknytning til parken/);
          assert.equal(await people.locator(".pc-photo-expand").count(),0,"People portrait is a collection action, not a separate photo");
          if(process.env.PC_SHOTS) await people.screenshot({path:process.env.PC_SHOTS+"/people-"+width+".png"});
          await page.evaluate(()=>document.getElementById("pcPeopleIcon").addEventListener("click",()=>window.calls.push("People"),{once:true}));
          await people.locator("button").tap();
          assert.equal((await page.evaluate(()=>window.calls)).at(-1),"People");
          await page.evaluate(()=>document.querySelectorAll(".placecard-round-popup").forEach(el=>el.remove()));
          await page.evaluate(picture=>{
            window.showPlaceCardRoundPopup({title:"Personer",html:""});
            const popup=document.querySelector(".placecard-round-popup");
            const entry=document.createElement("button");
            entry.dataset.person="person";
            entry.className="pc-person";
            const img=document.createElement("img");
            img.src=picture; img.className="pc-person-img"; img.style.width="80px"; img.style.height="80px";
            entry.append(img);
            entry.addEventListener("click",()=>window.calls.push("Person detail"));
            popup.append(entry);
          },picture);
          const peoplePopup=page.locator(".placecard-round-popup");
          await peoplePopup.locator("img").evaluate(image=>image.decode());
          await settle();
          assert.equal(await peoplePopup.locator(".pc-photo-expand").count(),0,
            "A linked person portrait must not mask the profile action");
          await peoplePopup.locator("[data-person] img").tap();
          assert.equal((await page.evaluate(()=>window.calls)).at(-1),"Person detail");
          assert.equal(await viewer.isVisible(),false);
          await page.evaluate(()=>document.querySelectorAll(".placecard-round-popup").forEach(el=>el.remove()));
        }
      }
      await page.locator("#pcHeaderHero > .pc-photo-expand").tap({position:{x:20,y:20}});
      await viewer.waitFor();
      await page.evaluate(async()=>{
        const next={...window.PLACES[0],id:"kort",popupDesc:"Kort tekst",desc:"Kort tekst",objects:[],subplaces:[],brands:[]};
        window.PLACES=[next];
        document.querySelector("#placeCard").dataset.currentPlaceId=next.id;
        await window.HGPlaceUnifiedSurface.ensure(next);
        await window.HGPlaceCardCollections.apply();
      });
      await settle();
      await viewer.waitFor({state:"hidden"});
      assert.equal(await object.count(),0);
      assert.equal(await structure.count(),0);
      assert.equal(await page.locator(".pc-side-stack:visible").count(),0);
      assert.deepEqual(errors,[]);
      assert.ok(placement.overflow <= 1,JSON.stringify(placement));
    } finally {await page.close();}
  }
} finally {await browser.close();}
