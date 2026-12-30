#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { chromium } from 'playwright';

const root = process.cwd();
const [placeId] = process.argv.slice(2);

if (!placeId) {
  console.error('Usage: node scripts/verify-place-closeout-browser.mjs <place_id>');
  process.exit(2);
}

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
}

const workflow = readJson(`data/places/workflow/${placeId}.json`);
if (workflow.manual_reviews?.final_ui?.status !== 'PASS') {
  console.log(`Place closeout browser QA skipped for ${placeId}: manual_reviews.final_ui is not PASS.`);
  process.exit(0);
}

const runtime = readJson(`data/runtime/place-open/${placeId}.json`);
const place = runtime.place;
assert.equal(place?.id, placeId, `runtime place-open payload does not resolve ${placeId}`);
assert.equal(place?.place_card_profile?.schema, 'history_go_place_card_profile_v2', 'closeout requires place_card_profile_v2');

const expectedCollections = Object.entries(workflow.collections || {})
  .filter(([, value]) => value?.status === 'PASS')
  .map(([id]) => id);
assert.ok(expectedCollections.length >= 1 && expectedCollections.length <= 4, 'closeout expects 1-4 PASS collections');
assert.deepEqual(
  place.place_card_profile.collection_ids,
  expectedCollections,
  'PlaceCard collection_ids must match PASS collections in workflow order',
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
const outDir = path.join(root, 'artifacts', 'place-closeout', placeId);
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
      isMobile: profile.isMobile || false,
      hasTouch: profile.hasTouch || false,
      locale: 'nb-NO',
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
        const editorial = card.classList.contains('is-unified-place') && card.classList.contains('is-place-sheet-direct');
        return collections.every(({ iconId, id }) => {
          const el = document.getElementById(iconId);
          if (!(el instanceof HTMLElement)) return false;
          const rect = el.getBoundingClientRect();
          if (el.hidden || el.getAttribute('aria-hidden') === 'true' || el.dataset.collectionId !== id) return false;
          if (editorial && card.dataset.pcEditorialRounds === '1') {
            const slot=card.querySelector('[data-pc-editorial-round="'+iconId+'"]');
            const button=slot?.querySelector('button.pc-editorial-round-button');
            const img=button?.querySelector('img');
            const visible=button?.getBoundingClientRect();
            return el.dataset.pcEditorialSource==='1' && getComputedStyle(el).display==='none'
              && button instanceof HTMLButtonElement && visible?.width>0 && visible?.height>0
              && img instanceof HTMLImageElement && img.complete && img.naturalWidth>0;
          }
          if (editorial && (id === 'brands' || el.dataset.pcRoundGallerySource === '1') && id !== 'people') {
            const button = id === 'brands'
              ? card.querySelector('.pc-sheet-canonical-about [data-pc-round-gallery-brand="1"] button')
              : card.querySelector('[data-pc-round-gallery-section] [data-pc-round-gallery-item="'+iconId+'"]');
            const image = button?.querySelector('img');
            const textBrand = id === 'brands' && button?.classList.contains('pc-round-gallery-brand-link')
              && Boolean(card.querySelector('#pcBrandsList .pc-brand-entry'));
            return getComputedStyle(el).display === 'none' && button instanceof HTMLButtonElement
              && (textBrand || (image instanceof HTMLImageElement && Boolean(image.getAttribute('src'))));
          }
          return rect.width > 0 && rect.height > 0;
        });
      },
      { count: expectedUiCollections.length, collections: expectedUiCollections },
      { timeout: 60_000 },
    );
    } catch (error) {
      const diagnostic = await page.evaluate(collections => {
        const card = document.getElementById('placeCard');
        return {
          classes: card?.className, mode: card?.dataset.collectionMode, count: card?.dataset.collectionCount,
          galleries: [...(card?.querySelectorAll('[data-pc-round-gallery-item], [data-pc-round-gallery-brand], [data-pc-editorial-round]') || [])].map(el=>({item:el.getAttribute('data-pc-round-gallery-item'),brand:el.getAttribute('data-pc-round-gallery-brand'),editorial:el.getAttribute('data-pc-editorial-round'),image:el.querySelector('img')?.getAttribute('src')})),
          icons: collections.map(({id,iconId})=>{const el=document.getElementById(iconId);return {id,iconId,actualId:el?.dataset.collectionId,hidden:el?.hidden,display:el?getComputedStyle(el).display:null,width:el?.getBoundingClientRect().width,source:el?.dataset.pcRoundGallerySource};})
        };
      }, expectedUiCollections);
      fs.writeFileSync(path.join(outDir, profile.name+'-collection-preflight.json'), JSON.stringify({diagnostic,pageErrors},null,2)+'\n');
      await page.screenshot({path:path.join(outDir,profile.name+'-collection-preflight.png')}).catch(()=>{});
      console.error('Place closeout collection preflight:',JSON.stringify(diagnostic));
      throw error;
    }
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
      const card=document.getElementById('placeCard');
      const inline=card?.dataset.pcEditorialRounds==='1' ? card.querySelector('[data-pc-editorial-round="'+iconId+'"] button') : null;
      const image = inline?.querySelector('img') || el?.querySelector(':scope > img.pc-person-img');
      return {
        id,
        actualId: el?.dataset?.collectionId || '',
        position: Number(el?.dataset?.collectionPosition ?? -1),
        inTitleRow: Boolean(el?.closest('.pc-title-row')),
        inCollectionGrid: Boolean(el?.closest('.pc-icons-quad')),
        itemCount: Number(el?.dataset?.collectionItemCount || 0),
        previewLoaded: image instanceof HTMLImageElement ? image.complete && image.naturalWidth > 0 : false,
      };
    }), expectedUiCollections);

    const popupChecks = [];
    for (const expected of expectedUiCollections) {
      const before = await page.evaluate(() => window.__HG_PLACE_CLOSEOUT_POPUPS__?.length || 0);
      const gallery = await page.evaluate(({id,iconId})=>{
        const card=document.getElementById('placeCard'), el=document.getElementById(iconId);
        if(!card?.classList.contains('is-place-sheet-direct') || !el) return null;
        // Editorial mode owns the interactive round even if a delayed hydration
        // has changed the legacy element's own display; its ancestor can still hide it.
        if(card.dataset.pcEditorialRounds==='1'){
          const selector='#placeCard [data-pc-editorial-round="'+iconId+'"] button.pc-editorial-round-button';
          const button=document.querySelector(selector);
          return {selector,inline:true,section:button?.closest('[data-hg-place-sheet-section]')?.getAttribute('data-hg-place-sheet-section')||null};
        }
        const rect=el.getBoundingClientRect();
        if(getComputedStyle(el).display!=='none' && getComputedStyle(el).visibility!=='hidden' && rect.width>0 && rect.height>0) return null;
        const selector=id==='brands'
          ? '#placeCard .pc-sheet-canonical-about [data-pc-round-gallery-brand="1"] button'
          : '#placeCard [data-pc-round-gallery-section] [data-pc-round-gallery-item="'+iconId+'"]';
        const button=document.querySelector(selector);
        return {selector,section:id==='brands'?'about':button?.closest('[data-pc-round-gallery-section]')?.getAttribute('data-pc-round-gallery-section')};
      },expected);
      if(gallery?.inline) {
        // The inline editorial round is the actual clickable reader surface.
        // Prove a distinct, loaded canonical thumbnail and visible button,
        // then click it; the same popup assertion below remains mandatory.
        assert.ok(gallery.section,'Inline editorial collection must belong to a real section');
        const action=page.locator(gallery.selector);
        await action.waitFor({state:'visible',timeout:15000});
        const info=await action.evaluate(button=>{const img=button.querySelector('img');return {loaded:img instanceof HTMLImageElement&&img.complete&&img.naturalWidth>0,label:button.getAttribute('aria-label')||''};});
        assert.ok(info.loaded&&info.label.trim(),'Inline collection must have a loaded image and accessible label');
        const labelAction=action.locator(":scope > .pc-round-gallery-label, :scope > span:last-child").first();
      await (await labelAction.isVisible()?labelAction:action).click();
      } else if(gallery) {
        assert.ok(gallery.section,'Editorial collection must have a real section');
        const jump = page.locator('#placeCard > [data-hg-place-sheet-nav="1"] [data-hg-place-sheet-jump="'+gallery.section+'"]');
        const section = page.locator('#placeCard [data-hg-place-sheet-section="'+gallery.section+'"]').first();
        // Objects galleries are siblings of the canonical history section.
        // A Place with no history_layers may legitimately omit that section
        // and its nav button while still rendering an interactive Objects gallery.
        // Do not demand a fabricated timeline; do demand the real gallery.
        let historyGalleryOnly = false;
        if (gallery.section === 'history' && expected.id === 'objects') {
          const route = await page.waitForFunction(selector => {
            const card = document.getElementById('placeCard');
            const anchor = card?.querySelector('[data-hg-place-sheet-section="history"]');
            const nav = card?.querySelector(':scope > [data-hg-place-sheet-nav="1"] [data-hg-place-sheet-jump="history"]');
            const button = card?.querySelector(selector.replace(/^#placeCard /, ''));
            const host = button?.closest('[data-pc-round-gallery-section="history"]');
            if (!(anchor instanceof HTMLElement) || !(nav instanceof HTMLButtonElement)
                || !(button instanceof HTMLButtonElement) || !(host instanceof HTMLElement)) return false;
            if (!anchor.hidden && !nav.hidden) return 'section';
            if (anchor.hidden && !anchor.querySelector('[data-hg-place-sheet-owner="history"], [data-hg-place-sheet-owner="chronology"]')
                && nav.hidden && anchor.nextElementSibling === host
                && button.getBoundingClientRect().width > 0
                && button.getBoundingClientRect().height > 0) return 'gallery-only';
            return false;
          }, gallery.selector, {timeout:15000});
          historyGalleryOnly = await route.jsonValue() === 'gallery-only';
          await route.dispose();
        }
        if (historyGalleryOnly) {
          assert.equal(await section.isVisible(), false, 'absent canonical timeline must remain hidden');
          assert.equal(await jump.isVisible(), false, 'omitted timeline must not expose a navigation button');
          console.log('Objects gallery is independently visible; canonical history timeline is omitted.');
        } else {
          await jump.press('Enter');
          await section.waitFor({state:'visible',timeout:15000});
        }
        const action=page.locator(gallery.selector);
        // Wait for the hydrated gallery before interacting. Locator.click performs
        // its own scrolling and retries if a render replaces the target element.
        await page.waitForFunction(selector=>{
          const button=document.querySelector(selector), img=button?.querySelector('img'), rect=button?.getBoundingClientRect();
          const textBrand = button?.classList.contains('pc-round-gallery-brand-link')
            && Boolean(document.querySelector('#pcBrandsList .pc-brand-entry'));
          return button instanceof HTMLButtonElement && rect?.width>0 && rect?.height>0
            && (textBrand || (img instanceof HTMLImageElement && img.complete && img.naturalWidth>0));
        },gallery.selector,{timeout:30000});
        const labelAction=action.locator(":scope > .pc-round-gallery-label, :scope > span:last-child").first();
      await (await labelAction.isVisible()?labelAction:action).click();
      } else {
        await page.locator('#'+expected.iconId).click();
      }
      await page.waitForFunction(
        (count) => (window.__HG_PLACE_CLOSEOUT_POPUPS__?.length || 0) > count,
        before,
        { timeout: 10_000 },
      );
      const popup = await page.evaluate(() => window.__HG_PLACE_CLOSEOUT_POPUPS__.at(-1));
      popupChecks.push({
        expectedId: expected.id,
        kind: popup?.kind || '',
        title: popup?.title || '',
        hasContent: String(popup?.html || '').trim().length > 20,
      });

      const popupRoot = page.locator('.hg-popup.placecard-round-popup.visible');
      await popupRoot.locator('[data-close-popup]').click();
      await popupRoot.waitFor({ state: 'detached', timeout: 10_000 });
    }

    const aboutJump = page.locator('#placeCard > [data-hg-place-sheet-nav="1"] [data-hg-place-sheet-jump="about"]');
    if (await aboutJump.isVisible()) await aboutJump.press('Enter');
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
      collectionItemsPresent: collectionState.every((item) => item.itemCount >= 1),
      collectionPreviewsLoaded: collectionState.every((item) => item.previewLoaded === true),
      collectionPopups: popupChecks.every((item) => item.hasContent && item.title.trim().length > 0),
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
      quizHash,
      pageErrors,
    };
    reports.push(report);
    fs.writeFileSync(path.join(outDir, `${profile.name}.json`), JSON.stringify(report, null, 2) + '\n');

    if (Object.values(required).some((value) => value !== true)) failed = true;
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
