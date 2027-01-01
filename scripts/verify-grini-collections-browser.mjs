#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright';
import { collectionPreviewEvidence } from './lib/grini-collection-preview.mjs';

const root = process.cwd();
const [placeId] = process.argv.slice(2);

if (!placeId) {
  console.error('Usage: node scripts/verify-place-closeout-browser.mjs <place_id>');
  process.exit(2);
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
}

const runtime = readJson(`data/runtime/place-open/${placeId}.json`);
const place = runtime.place;
assert.equal(place?.id, placeId, `runtime place-open payload does not resolve ${placeId}`);
assert.equal(place?.place_card_profile?.schema, 'history_go_place_card_profile_v2', 'closeout requires place_card_profile_v2');

const expectedCollections = ['people','objects','brands','historical_events'];
assert.ok(expectedCollections.length >= 1 && expectedCollections.length <= 4, 'closeout expects 1-4 PASS collections');
assert.deepEqual(
  place.place_card_profile.collection_ids,
  expectedCollections,
  'PlaceCard collection_ids must match PASS collections in reviewed collection order',
);

const fixedIcons = {
  people: 'pcPeopleIcon',
  objects: 'pcObjectsIcon',
  brands: 'pcBrandsIcon',
};
const categoryCollections = expectedCollections.filter((id) => !(id in fixedIcons));
assert.ok(categoryCollections.length <= 1, `closeout supports one category-expression collection, found: ${categoryCollections.join(', ')}`);
const expectedUiCollections = expectedCollections.map((id) => ({
  id,
  iconId: fixedIcons[id] || 'pcCategoryCollectionIcon',
}));

const mime = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const relative = pathname === '/' ? '/index.html' : pathname;
  const file = path.resolve(root, `.${relative}`);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    response.writeHead(404);
    response.end('not found');
    return;
  }
  response.writeHead(200, { 'content-type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  response.end(fs.readFileSync(file));
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;
const outDir = path.join(root, 'artifacts', 'grini-closeout', placeId);
fs.mkdirSync(outDir, { recursive: true });

const profiles = [
  { name: 'desktop', viewport: { width: 1440, height: 1000 } },
  { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];

let browser;
const reports = [];
let failed = false;

try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_BIN || undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  for (const profile of profiles) {
    const context = await browser.newContext({
      viewport: profile.viewport,
      locale: "nb-NO",
      reducedMotion: "reduce",
      isMobile: profile.isMobile || false,
      hasTouch: profile.hasTouch || false,
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error?.stack || error)));

    await page.addInitScript(() => {
      try {
        localStorage.setItem('hg_onboarding_shown_v1', '1');
        localStorage.setItem('HG_TEST_MODE', '1');
      } catch {}
    });

    try {
    await page.goto(`${baseUrl}/index.html?hgTest=1#/place/${placeId}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    });
    await page.waitForFunction(
      () => window.__HG_APP_READY__ === true && window.__HG_ROUTER_STARTED__ === true,
      null,
      { timeout: 90_000 },
    );
    await page.waitForFunction(
      (id) => document.getElementById('placeCard')?.dataset?.currentPlaceId === id,
      placeId,
      { timeout: 60_000 },
    );
    try {
    await page.waitForFunction(
      ({ count, collections }) => {
        const card = document.getElementById('placeCard');
        if (card?.dataset?.collectionMode !== 'place-card-collections-v2') return false;
        if (Number(card?.dataset?.collectionCount || 0) !== count) return false;
        const editorial = card.classList.contains('is-unified-place')
          && card.classList.contains('is-place-sheet-direct');
        // This closeout asserts Grini's canonical editorial placement below.
        // Do not accept transitional legacy rounds before that surface mounts.
        if (!editorial) return false;
        return collections.every(({ iconId, id }) => {
          const el = document.getElementById(iconId);
          if (!(el instanceof HTMLElement)) return false;
          const rect = el.getBoundingClientRect();
          if (el.hidden || el.getAttribute('aria-hidden') === 'true' || el.dataset.collectionId !== id) return false;
          if (editorial) {
            // Place Sheet Direct moved qualifying collection actions into the
            // longread. The old round still owns the canonical popup handler,
            // but exactly one visible inline button must represent that item.
            const slots = card.querySelectorAll('[data-pc-editorial-round="'+iconId+'"]');
            const slot = slots[0];
            const button = slot?.querySelector('button.pc-editorial-round-button');
            const image = button?.querySelector('img');
            const box = button?.getBoundingClientRect();
            const sourceImage = el.querySelector(':scope > img');
            return slots.length === 1
              && getComputedStyle(el).display === 'none'
              && el.dataset.pcEditorialSource === '1'
              && slot.closest('.pc-sheet-canonical-about')
              && button instanceof HTMLButtonElement && box?.width > 0 && box?.height > 0
              && sourceImage instanceof HTMLImageElement
              && image instanceof HTMLImageElement && image.getAttribute('src') === sourceImage.getAttribute('src');
          }
          return rect.width > 0 && rect.height > 0;
        });
      },
      { count: expectedUiCollections.length, collections: expectedUiCollections },
      { timeout: 60_000 },
    );
    } catch (error) {
      const diagnostic = await page.evaluate((collections) => {
        const card = document.getElementById('placeCard');
        const brand = card?.querySelector('.pc-sheet-canonical-about [data-pc-editorial-round="pcBrandsIcon"]');
        const button = brand?.querySelector('button');
        const img = button?.querySelector('img');
        const box = button?.getBoundingClientRect();
        return {
          currentPlaceId: card?.dataset.currentPlaceId,
          collectionMode: card?.dataset.collectionMode,
          collectionCount: card?.dataset.collectionCount,
          classes: card?.className,
          editorials: card?.querySelectorAll('.pc-sheet-canonical-about').length ?? 0,
          brand: { exists: Boolean(brand), button: Boolean(button), width: box?.width ?? 0, height: box?.height ?? 0,
            image: img instanceof HTMLImageElement ? {src: img.getAttribute('src'), loading: img.loading, complete: img.complete, naturalWidth: img.naturalWidth} : null },
          icons: collections.map(({id,iconId}) => {
            const el=document.getElementById(iconId),rect=el?.getBoundingClientRect();
            return {id,iconId,exists:Boolean(el),actualId:el?.dataset.collectionId,hidden:el?.hidden,
              ariaHidden:el?.getAttribute('aria-hidden'),display:el?getComputedStyle(el).display:null,
              width:rect?.width??0,height:rect?.height??0,roundReady:el?.dataset.roundReady,
              imageSource:el?.querySelector('img')?.getAttribute('src')};
          })
        };
      }, expectedUiCollections);
      const full={message:String(error),diagnostic,pageErrors};
      fs.writeFileSync(path.join(outDir,profile.name+'-collection-preflight.json'),JSON.stringify(full,null,2)+'\n');
      console.error('Grini collections preflight diagnostics:',JSON.stringify(full));
      throw error;
    }
    // Every inline collection preview is scrolled into view and checked for
    // actual loaded pixels at its own popup step below.
    await page.waitForFunction(
      () => {
        const flip = document.getElementById('pcFrontCardFlip');
        const content = document.getElementById('pcQuizCardContent');
        // The back face is visibility:hidden until flipped; use textContent here.
        return flip?.classList.contains('has-quiz-card')
          && content instanceof HTMLElement
          && content.hidden === false
          && (content.textContent || '').trim().length > 20;
      },
      null,
      { timeout: 60_000 },
    );
    await page.waitForFunction(
      () => typeof window.showPlaceCardRoundPopup === 'function',
      null,
      { timeout: 30_000 },
    );

    await page.evaluate(() => {
      const original = window.showPlaceCardRoundPopup;
      window.__HG_PLACE_CLOSEOUT_POPUPS__ = [];
      window.showPlaceCardRoundPopup = function(options = {}) {
        window.__HG_PLACE_CLOSEOUT_POPUPS__.push({
          kind: String(options?.kind || ''),
          title: String(options?.title || ''),
          html: String(options?.html || ''),
        });
        return original.apply(this, arguments);
      };
    });

    const collectionState = await page.evaluate((collections) => collections.map(({ iconId, id }) => {
      const el = document.getElementById(iconId);
      const image = el?.querySelector(':scope > img.pc-person-img');
      return {
        id,
        actualId: el?.dataset?.collectionId || '',
        position: Number(el?.dataset?.collectionPosition ?? -1),
        inTitleRow: Boolean(el?.closest('.pc-title-row')),
        inCollectionGrid: Boolean(el?.closest('.pc-icons-quad')),
        itemCount: Number(el?.dataset?.collectionItemCount || 0),
        // Initial source state is useful for diagnostics but not the visible-preview gate.
        previewSourceReadyAtPreflight: image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
        previewLoaded: false,
        brandInEditorialAbout: id === 'brands' && Boolean(
          document.querySelector('#placeCard .pc-sheet-canonical-about [data-pc-editorial-round="pcBrandsIcon"] button.pc-editorial-round-button')?.getBoundingClientRect().width > 0
        ),
        brandSourceHiddenByEditorialLayout: id === 'brands' && getComputedStyle(el).display === 'none',
      };
    }), expectedUiCollections);

    const popupChecks = [];
    const peopleContextEvidence = [];
    for (const expected of expectedUiCollections) {
      const before = await page.evaluate(() => window.__HG_PLACE_CLOSEOUT_POPUPS__?.length || 0);
      // The canonical source rounds are CSS-hidden under Place Sheet Direct.
      // Use the actual visible inline action; the source remains distinct.
      const editorial = await page.locator('#placeCard').evaluate(card =>
        card.classList.contains('is-place-sheet-direct') && card.classList.contains('is-unified-place'));
      const gallerySelector = editorial
        ? '#placeCard [data-pc-editorial-round="'+expected.iconId+'"] button.pc-editorial-round-button'
        : null;
      const selector = gallerySelector || `#${expected.iconId}`;
      const action = page.locator(selector);
      // Re-resolve after a transient editorial re-render. Always observe the
      // real, visible representation at its popup step; never force a click.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await action.scrollIntoViewIfNeeded({timeout: 15000});
          break;
        } catch (error) {
          if (!/not attached to the DOM/i.test(String(error)) || attempt === 2) throw error;
          await action.waitFor({state:'visible',timeout:15000});
        }
      }
      // One browser-side observation proves actual decoded pixels AND exact
      // canonical source identity. Retain that observation (rather than an
      // earlier snapshot of the intentionally hidden, potentially lazy round).
      const preview = await page.waitForFunction(
        collectionPreviewEvidence,
        {selector, iconId:expected.iconId, editorial},
        {timeout:30_000}
      );
      const evidence = await preview.jsonValue();
      await preview.dispose();
      assert.equal(evidence?.loaded,true,`Visible preview must decode for ${expected.id}`);
      const state = collectionState.find(item => item.id === expected.id);
      state.previewLoaded = evidence.loaded;
      state.previewEvidence = evidence;
      const labelAction=action.locator(":scope > .pc-round-gallery-label, :scope > span:last-child").first();
      await (await labelAction.isVisible()?labelAction:action).click();
      await page.waitForFunction(
        (count) => (window.__HG_PLACE_CLOSEOUT_POPUPS__?.length || 0) > count,
        before,
        { timeout: 10_000 },
      );
      const popup = await page.evaluate(() => window.__HG_PLACE_CLOSEOUT_POPUPS__.at(-1));
      if(expected.id==='people') {
        assert.ok(popup.html.includes('einar_gerhardsen')&&popup.html.includes('frode_rinnan'),'Reviewed prisoners must be present');
        assert.ok(!popup.html.includes('trygve_bratteli')&&!popup.html.includes('arnulf_overland'),'Legacy profiles remain held back');
      }
      if(expected.id==='objects') {
        assert.ok(popup.html.includes('Illustrasjon – ikke fotografi'),'Visible illustration disclosure required');
        assert.ok(popup.html.includes('Molvig')&&popup.html.includes('11–2600'),'Both identified archive volumes required');
      }
      if(expected.id==='brands') assert.ok(popup.html.includes('Baker Hansen'));
      popupChecks.push({
        expectedId: expected.id,
        kind: popup?.kind || '',
        title: popup?.title || '',
        hasContent: String(popup?.html || '').trim().length > 20,
      });

      const popupRoot = page.locator('.hg-popup.placecard-round-popup.visible');
      await page.waitForFunction(()=>{
        // makePopup adds .visible on the next animation frame. An empty
        // image query must not make a not-yet-visible popup look ready.
        const popup = document.querySelector('.hg-popup.placecard-round-popup.visible');
        return popup instanceof HTMLElement && [...popup.querySelectorAll('img')].every(img=>img.complete&&img.naturalWidth>0);
      },null,{timeout:30000});
      if(expected.id === 'people') {
        // Reviewed context rows should not create a second, redundant relation
        // section. The canonical supplement still owns two source links.
        assert.equal(await popupRoot.locator('.pc-relations-section').count(),0,'Duplicate legacy context relationship section');
        const supplement=popupRoot.locator('[data-collection-supplement="people-relations"]');
        assert.equal(await supplement.count(),1,'Canonical relation supplement must remain');
        assert.equal(await supplement.locator('.hg-rel-source-link').count(),2,'Both documentary links must remain');
        for(const id of ['einar_gerhardsen','frode_rinnan']){
          const relationCard=supplement.locator('button.hg-relation-card-main[data-person="'+id+'"]');
          assert.equal(await relationCard.count(),1,'Keep the sourced canonical relation card');
          assert.equal(await relationCard.locator('.hg-relation-card-meta').count(),0,'Suppress unrelated primary-role metadata: '+id);
        }
        // A correct portrait is not enough: inspect the actual visible person
        // rows, not the hidden source or a standalone synthetic DOM.
        for(const [id, caption, portrait, wrong] of [
          ['einar_gerhardsen','Satt på Grini fra 1944 til frigjøringen i 1945.','bilder/kort/people/einar_gerhardsen.jpg','Høyblokka'],
          ['frode_rinnan','Arkitekt som var fange på Grini i 1941–42 og på nytt i 1943.','bilder/kort/people/frode_rinnan.webp','OBOS-anlegget']
        ]){
          const row=popupRoot.locator('button.pc-person[data-person="'+id+'"]');
          await row.waitFor({state:'visible',timeout:10000});
          const actual=await row.evaluate(el=>({
            caption:(el.querySelector('.pc-person-desc')?.textContent||'').trim(),
            year:el.querySelector('.pc-person-year')?.textContent||'',
            name:el.querySelector('.pc-person-name')?.textContent||'',
            portrait:el.querySelector('img')?.getAttribute('src')||'',
            pixels:el.querySelector('img')?.naturalWidth||0,
            text:el.textContent||''
          }));
          assert.equal(actual.caption,caption,'Place-context caption must be correct for '+id);
          assert.equal(actual.year,'','Primary-place year must not be shown on Grini: '+id);
          assert.equal(actual.portrait,portrait,'Canonical portrait must remain unchanged: '+id);
          assert.ok(actual.pixels>0&&actual.name.trim()&&!actual.text.includes(wrong));
          peopleContextEvidence.push({id,...actual});
        }
      }
      await page.screenshot({path:path.join(outDir,profile.name+'-collection-'+expected.id+'.png')});
      await popupRoot.locator('[data-close-popup]').click();
      await popupRoot.waitFor({ state: 'detached', timeout: 10_000 });
    }

    await page.locator('#pcFavorite').click();
    assert.equal(await page.evaluate(id=>window.HGFavoritePlaces.has(id),placeId),true);
    await page.locator('#pcFavorite').click();
    assert.equal(await page.evaluate(id=>window.HGFavoritePlaces.has(id),placeId),false);
    assert.equal(await page.locator('#pcVisit').isVisible(),true);
    await page.evaluate(id=>window.showPlacePopup(window.PLACES.find(p=>p.id===id)),placeId);
    const sheet=page.locator('#placeCard [data-hg-place-sheet-shell]');
    await sheet.waitFor({state:'visible',timeout:30000});
    // The section navigation is a direct child of PlaceCard, outside its scroll body.
    const nav=page.locator('#placeCard > [data-hg-place-sheet-nav="1"]');
    await nav.waitFor({state:'visible',timeout:30000});
    const tabChecks=[];
    for(const id of ['about','history','stories','news','reading','sources','language','learning']) {
      const jump=nav.locator('[data-hg-place-sheet-jump="'+id+'"]');
      await jump.waitFor({state:'visible',timeout:30000});
      // Sticky navigation and scrollIntoView can make pointer auto-scrolling
      // oscillate on narrow viewports; exercise the actual keyboard action.
      await jump.press('Enter');
      if(id==='sources') {
        const dialog=page.locator('#placeCard > dialog[data-hg-place-sheet-section="sources"]');
        await dialog.waitFor({state:'visible',timeout:15000});
        assert.equal(await dialog.evaluate(el=>el.open),true);
        assert.ok(await dialog.locator('a[href^="https:"]').count()>=5);
        tabChecks.push({id,textLength:(await dialog.innerText()).length});
        await page.screenshot({path:path.join(outDir,profile.name+'-section-'+id+'.png')});
        await dialog.locator('[data-hg-place-sources-close]').click();
        await dialog.waitFor({state:'hidden',timeout:10000});
        continue;
      }
      const panel=sheet.locator('[data-hg-place-sheet-section="'+id+'"]').first();
      await panel.waitFor({state:'visible',timeout:15000});
      await page.waitForFunction(sectionId=>{
        const section=document.querySelector('#placeCard [data-hg-place-sheet-section="'+sectionId+'"]');
        const nav=document.querySelector('#placeCard > [data-hg-place-sheet-nav]');
        const body=document.querySelector('#placeCard .pc-body');
        if(!section||!nav||!body)return false;
        const a=section.getBoundingClientRect(), n=nav.getBoundingClientRect(), b=body.getBoundingClientRect();
        // Navigation is permanently at the BOTTOM of PlaceCard: verify the
        // selected section starts in the visible reading pane ABOVE the nav.
        return a.height>24 && n.height>0 && a.top>=b.top-2
          && a.top<n.top-2 && a.bottom>b.top+24;
      },id,{timeout:15000}).catch(async error=>{
        const geometry=await panel.evaluate(el=>{
          const r=x=>{const b=x?.getBoundingClientRect();return b?{top:b.top,bottom:b.bottom,height:b.height}:null};
          const body=document.querySelector('#placeCard .pc-body');
          return {section:r(el),nav:r(document.querySelector('#placeCard > [data-hg-place-sheet-nav]')),body:r(body),scrollTop:body?.scrollTop};
        });
        throw new Error('Selected section not visible above bottom navigation: '+id+' '+JSON.stringify(geometry),{cause:error});
      });
      if(id==='history') assert.match(await panel.innerText(),/1941|1942/);
      if(id==='stories') assert.match(await panel.innerText(),/Beskjeden om frihet/);
      if(id==='news') assert.match(await panel.innerText(),/kommandanturet/i);
      if(id==='reading') assert.equal(await panel.locator('a[href*="digitalarkivet.no/view/"]').count(),2);
      if(id==='language') {
        await panel.locator('[data-language-collect]').first().click();
        assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('hg_knowledge_entries_v2')||'[]').some(x=>x.source?.type==='language_lexicon')));
      }
      tabChecks.push({id,textLength:(await panel.innerText()).length});
      await page.screenshot({path:path.join(outDir,profile.name+'-section-'+id+'.png')});
    }
    assert.equal(await nav.locator('[data-hg-place-sheet-jump="before-after"]').isHidden(),true,'No invented before/after pair may be shown');
    fs.writeFileSync(path.join(outDir,profile.name+'-tabs.json'),JSON.stringify(tabChecks,null,2));
    await nav.locator('[data-hg-place-sheet-jump="about"]').press('Enter');
    const beforeFlipText = await page.locator('#pcQuizCardContent').textContent();
    await page.locator('.pc-photo-quiz-flip').click();
    await page.waitForFunction(
      () => document.getElementById('pcFrontCardFlip')?.classList.contains('is-flipped') === true,
      null,
      { timeout: 10_000 },
    );
    const visibleBack = await page.locator('.pc-card-face-back').evaluate(el => ({
      visibility: getComputedStyle(el).visibility,
      content: (el.textContent || '').trim(),
    }));
    assert.equal(visibleBack.visibility, 'visible', 'QuizCard backside must become visible after the flip');
    assert.ok(visibleBack.content.length > 20, 'QuizCard backside must contain real quiz text after the flip');
    await page.locator('#pcFrontCardFlip').click();
    await page.waitForFunction(
      () => document.getElementById('pcFrontCardFlip')?.classList.contains('is-flipped') !== true,
      null,
      { timeout: 10_000 },
    );

    const base = await page.evaluate(() => {
      const card = document.getElementById('placeCard');
      const rect = card?.getBoundingClientRect?.();
      const images = Array.from(card?.querySelectorAll?.('img') || [])
        .map((img) => {
          const box = img.getBoundingClientRect();
          return {
            src: img.currentSrc || img.src || '',
            width: box.width,
            height: box.height,
            naturalWidth: img.naturalWidth,
            complete: img.complete,
          };
        })
        .filter((img) => img.width > 0 && img.height > 0 && img.src);
      return {
        title: (document.getElementById('pcTitle')?.textContent || '').trim(),
        placeId: card?.dataset?.currentPlaceId || '',
        visible: Boolean(rect && rect.width > 0 && rect.height > 0),
        collectionMode: card?.dataset?.collectionMode || '',
        collectionCount: Number(card?.dataset?.collectionCount || 0),
        horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
        images,
      };
    });

    await page.screenshot({ path: path.join(outDir, `${profile.name}-placecard.png`), fullPage: true });

    // Exercise the existing visit controller with synthetic positions in this
    // isolated browser context. Near point is the lawful public museum anchor.
    await page.evaluate(async id => {
      window.TEST_MODE=false;
      window.getPos=()=>({lat:59.91,lon:10.75});
      await window.openPlaceCard(window.PLACES.find(p=>p.id===id));
    },placeId);
    await page.locator('#pcVisit').click();
    assert.equal(await page.evaluate(id=>window.HGPhysicalVisits.isVisited(id),placeId),false,'Far-away click must not record a visit');
    await page.evaluate(async id => {
      window.getPos=()=>({lat:59.9557896,lon:10.5847011});
      await window.openPlaceCard(window.PLACES.find(p=>p.id===id));
    },placeId);
    await page.locator('#pcVisit').click();
    await page.waitForFunction(id=>window.HGPhysicalVisits.isVisited(id),placeId,{timeout:15000});
    assert.match(await page.locator('#pcVisit').innerText(),/Besøkt/);

    await page.locator('#pcQuiz').click();
    await page.waitForFunction(
      (id) => location.hash.startsWith(`#/quiz/${id}`),
      placeId,
      { timeout: 15_000 },
    );
    const quizHash = await page.evaluate(() => location.hash);

    const required = {
      exactPlace: base.placeId === placeId,
      titlePresent: base.title.length > 0,
      visible: base.visible === true,
      canonicalCollectionMode: base.collectionMode === 'place-card-collections-v2',
      collectionCount: base.collectionCount === expectedUiCollections.length,
      collectionIdsAndOrder: collectionState.every((item, index) =>
        item.actualId === expectedUiCollections[index].id && (item.id === 'people'
          ? item.inTitleRow && !item.inCollectionGrid
          : item.inCollectionGrid && item.position === expectedUiCollections.filter(row => row.id !== 'people').findIndex(row => row.id === item.id))
      ),
      brandEditorialPlacement: collectionState.find(item => item.id === 'brands')?.brandInEditorialAbout === true
        && collectionState.find(item => item.id === 'brands')?.brandSourceHiddenByEditorialLayout === true,
      collectionItemsPresent: collectionState.every((item) => item.itemCount >= 1),
      collectionPreviewsLoaded: collectionState.every((item) => item.previewLoaded === true),
      collectionPopups: popupChecks.every((item) => item.hasContent && item.title.trim().length > 0),
      peopleContextCorrect: peopleContextEvidence.length === 2,
      quizCardMaterialized: beforeFlipText.trim().length > 20,
      quizEntry: quizHash.startsWith(`#/quiz/${placeId}`),
      noHorizontalOverflow: base.horizontalOverflowPx <= 2,
      noPageErrors: pageErrors.length === 0,
      // A lazy/offscreen image with complete=false is still pending, not broken.
      // Broken requests have complete=true but naturalWidth=0.
      noBrokenVisibleImages: base.images.every((image) => !image.complete || Number(image.naturalWidth || 0) > 0),
    };

    const report = {
      placeId,
      profile: profile.name,
      expectedCollections,
      required,
      base,
      collectionState,
      popupChecks,
      peopleContextEvidence,
      quizHash,
      pageErrors,
    };
    reports.push(report);
    fs.writeFileSync(path.join(outDir, `${profile.name}.json`), JSON.stringify(report, null, 2) + '\n');

    if (Object.values(required).some((value) => value !== true)) failed = true;
    } catch(error) {await page.screenshot({path:path.join(outDir,profile.name+'-failure.png')}).catch(()=>{});throw error;}
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}

fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(reports, null, 2) + '\n');
if (failed) {
  console.error(`Place closeout browser QA failed for ${placeId}`);
  process.exit(1);
}
console.log(`Place closeout browser QA OK: ${placeId}`);
