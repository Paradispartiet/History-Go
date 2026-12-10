#!/usr/bin/env node
// Fossveien: verify the real PlaceCard, QuizCard flip, active quiz and Fagverk
// with touch/mobile, iPad-sized WebKit and desktop Chromium. This is distinct
// from static JSON parity. Run from repo root with installed Playwright browsers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { chromium, webkit } from 'playwright';

const root = process.cwd();
const id = 'fossveien_elvestrekning';
const sourcePath = 'data/places/natur/oslo/places_oslo_natur_akerselvarute/fossveien_elvestrekning.json';
const quizPath = 'data/quiz/natur/fossveien_elvestrekning_sets.json';
const quizCardPath = 'data/quizcards/natur/fossveien_elvestrekning_quizcard_v1.json';
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

const placeManifest = read('data/places/manifest.json');
const quizManifest = read('data/quiz/manifest.json');
const cardManifest = read('data/quizcards/natur/manifest.json');
const sourcePlace = read(sourcePath);
const runtime = read('data/runtime/place-open/' + id + '.json').place;
const quiz = read(quizPath);
const card = read(quizCardPath).cards.find(row => row.targetId === id);
const legacy = read('data/knowledge/preserved_quiz_sources/fossveien_elvestrekning_legacy_20261205.json');
const units = new Map(read('data/knowledge/knowledge_units.generated.json').units.map(u => [u.knowledge_unit_id, u]));

assert.equal(sourcePlace.id, id);
assert.equal(runtime.id, id);
assert.ok(placeManifest.files.includes(sourcePath.replace(/^data\//, '')));
assert.ok(quizManifest.sets.some(row => row.targetId === id));
assert.ok(cardManifest.collections.includes('fossveien_elvestrekning_quizcard_v1.json'));
assert.equal(sourcePlace.fagverk.status, 'curated');
assert.equal(runtime.fagverk.status, 'curated');
assert.ok(sourcePlace.image && sourcePlace.frontImage);
assert.notEqual(sourcePlace.image, sourcePlace.frontImage);
assert.equal(runtime.image, sourcePlace.image);
assert.equal(runtime.frontImage, sourcePlace.frontImage);
assert.notEqual(sourcePlace.imageMeta.sourceSha256, sourcePlace.frontImageMeta.sourceSha256);
assert.ok(fs.existsSync(path.join(root, sourcePlace.image)));
assert.ok(fs.existsSync(path.join(root, sourcePlace.frontImage)));
// Check the actual bound local WebP assets, not generic fallback art.
const review = read('reports/place-production/fossveien-photo-review-20261205.json');
for (const [key, asset] of Object.entries(review.assets)) {
  assert.equal(sourcePlace[key],asset.path);
  assert.ok(fs.existsSync(path.join(root,asset.path)));
  const bytes=fs.readFileSync(path.join(root,asset.path));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.outputSha256);
}
assert.deepEqual(quiz.sets.map(s=>s.questions.length), [7,7,7]);
const questions = quiz.sets.flatMap(set => set.questions);
assert.equal(questions.length, 21);
assert.equal(questions.filter(q => q.knowledge_link_status === 'linked').length, 21);
assert.equal(legacy.questions.length,42);
assert.equal(new Set(legacy.questions.flatMap(q=>q.knowledge_unit_ids)).size,43);
for (const q of [...legacy.questions,...questions]) for (const ku of q.knowledge_unit_ids) {
  assert.ok(units.get(ku)?.quiz_refs.includes(q.quiz_id), 'Missing Knowledge reference: '+ku);
}
const retired=new Set(legacy.questions.map(q=>q.quiz_id));
assert.ok(questions.every(q=>!retired.has(q.quiz_id)));
assert.equal(card.questions.length, 10);
const byId = new Map(questions.map(q => [q.id, q]));
for (const q of card.questions) {
  const source = byId.get(q.sourceQuestionId);
  assert.ok(source, 'QuizCard references a missing fullquiz question');
  assert.equal(source.knowledge_link_status, 'linked');
  assert.equal(q.question, source.question);
  assert.equal(q.answer, source.answer);
  assert.equal(q.answerIndex, source.answerIndex);
  assert.equal(q.sourceQuizId, source.quiz_id);
  assert.deepEqual(q.knowledge_unit_ids, source.knowledge_unit_ids);
}

const mime = {
 '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json',
 '.css':'text/css', '.png':'image/png', '.webp':'image/webp', '.svg':'image/svg+xml', '.woff2':'font/woff2'
};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, {'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const outDir = 'artifacts/fossveien_elvestrekning-real-app';
fs.mkdirSync(outDir, {recursive:true});
const modes = [
  {name:'phone-390',engine:chromium,width:390,height:844,mobile:true,touch:true},
  {name:'ipad-webkit-834',engine:webkit,width:834,height:1112,mobile:true,touch:true},
  {name:'desktop-1440',engine:chromium,width:1440,height:1000,mobile:false,touch:false}
];
const modeFilter = process.env.HG_FOSSVEIEN_BROWSER_MODE;
const selectedModes = modeFilter ? modes.filter(mode=>mode.name===modeFilter) : modes;
assert.ok(selectedModes.length,'Unknown browser mode: '+modeFilter);
const failures=[];
try {
  for (const mode of selectedModes) {
    const browser = await mode.engine.launch({
      headless:true,
      ...(mode.engine === chromium ? {args:['--no-sandbox','--disable-dev-shm-usage']} : {})
    });
    const context = await browser.newContext({
      viewport:{width:mode.width,height:mode.height},
      isMobile:mode.mobile,hasTouch:mode.touch,locale:'nb-NO'
    });
    try {
      await context.addInitScript(() => {
        localStorage.setItem('hg_onboarding_shown_v1','1');
        localStorage.setItem('HG_TEST_MODE','1');
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(String(error)));
      const pendingQuizRequests = new Set();
      const quizFailures = [];
      const isLocalQuizRequest = request => {
        const url = new URL(request.url());
        return url.origin === base && url.pathname.startsWith('/data/quiz/');
      };
      page.on('request', request => {
        if (isLocalQuizRequest(request)) pendingQuizRequests.add(request);
      });
      page.on('requestfinished', request => pendingQuizRequests.delete(request));
      page.on('requestfailed', request => {
        if (isLocalQuizRequest(request)) quizFailures.push({
          url:request.url(), error:request.failure()?.errorText || 'unknown'
        });
        pendingQuizRequests.delete(request);
      });
      // A PlaceCard summary can initiate the manifest/index load. Do not
      // destroy the current document while the real quiz engine is fetching
      // its files. Await the existing public API, not a mock or fixed sleep.
      const settleQuizBeforeNavigation = async () => {
        await page.waitForFunction(() => typeof window.QuizEngine?.getTargetSummary === 'function',
          null,{timeout:45000});
        const summary = await page.evaluate(id => window.QuizEngine.getTargetSummary(id), id);
        assert.equal(summary.targetId,id);
        assert.equal(summary.totalSets,3);
        assert.equal(summary.hasAny,true);
        const deadline=Date.now()+45000;
        while(pendingQuizRequests.size){
          if(Date.now()>deadline)throw Error('Quiz requests still pending before navigation: '+
            [...pendingQuizRequests].map(request=>request.url()).join(', '));
          await new Promise(resolve=>setTimeout(resolve,50));
        }
        assert.deepEqual(quizFailures,[],mode.name+': failed local quiz requests before navigation');
      };
      await page.goto(base + '/index.html?hgTest=1#/place/' + id, {waitUntil:'domcontentloaded',timeout:90000});
      await page.waitForFunction(id => window.__HG_APP_READY__ === true &&
        window.__HG_ROUTER_STARTED__ === true &&
        document.querySelector('#placeCard')?.dataset.currentPlaceId === id, id, {timeout:90000});
      await page.waitForFunction(() => document.querySelector('#pcFrontImage')?.complete &&
        document.querySelector('#pcFrontImage')?.naturalWidth > 0, null, {timeout:45000});
      const frontPhoto=await page.locator('#pcFrontImage').evaluate(img=>({url:img.currentSrc||img.src,width:img.naturalWidth,height:img.naturalHeight}));
      assert.equal(new URL(frontPhoto.url).pathname,'/'+sourcePlace.frontImage);
      assert.equal(frontPhoto.width,900);
      assert.equal(frontPhoto.height,1350);
      await page.screenshot({path:`${outDir}/${mode.name}-front.png`});
      const story = page.locator('#placeCard [data-hg-place-sheet-owner="stories"] [data-story-id="st_fossveien_elvestrekning_elva_mellom_byggene"]:visible').first();
      await story.waitFor({state:'visible',timeout:15000});
      assert.match(await story.innerText(), /Fra seilduk til arbeiderboliger/u);
      const illustration = story.locator('.pc-story-illustration');
      try { await illustration.waitFor({state:'visible',timeout:15000}); }
      catch(error) {
        console.error('Canonical story diagnostics', await page.evaluate(placeId=>({
          story:window.HGStories?.getByPlace?.(placeId)?.map(s=>({id:s.id,illustration:s.illustration})),
          helper:typeof window.HGStories?.renderIllustration,
          canonicalHtml:document.querySelector('[data-hg-place-sheet-owner="stories"]')?.outerHTML?.slice(0,7000)
        }),id));
        await page.screenshot({path:`${outDir}/${mode.name}-story-failure.png`});
        throw error;
      }
      await illustration.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => {
        const image = document.querySelector('#placeCard .pc-story-illustration img');
        return image?.complete && image.naturalWidth === 1536;
      }, null, {timeout:15000});
      assert.match(await illustration.locator('figcaption').innerText(), /KI-generert illustrasjon/u);
      assert.equal(await illustration.locator('img').getAttribute('src'),'bilder/stories/christiania-seildugsfabrik-illustrasjon.webp');
      await page.screenshot({path:`${outDir}/${mode.name}-story.png`});

      await page.evaluate(placeId => window.HGLeksikon.openPlace(placeId), id);
      const leksikon = page.locator('.leksikon-entry-popup:visible');
      await leksikon.locator('[data-leksikon-detail="place"]').click({timeout:15000});
      await leksikon.getByText('Røtter og erosjon', {exact:true}).waitFor({state:'visible',timeout:15000});
      await leksikon.locator('[data-close-popup]').click({timeout:15000});
      console.log('PASS', mode.name, 'rendered Fossveien story and Leksikon fact');
      const people = page.locator('#pcPeopleIcon:visible');
      await people.click({timeout:15000});
      await page.locator('.pc-round-popup-people [data-person="anne_bolette_holsen"]').click({timeout:15000});
      const person = page.locator('.hg-popup.person-popup-v2:visible');
      await person.getByRole('heading', {name:'Anne Bolette Holsen',exact:true}).waitFor({timeout:15000});
      await page.waitForFunction(() => {
        const portrait = document.querySelector('.person-popup-v2 [data-person-hero-image]');
        return portrait && !portrait.hidden && portrait.naturalWidth > 0
          && new URL(portrait.currentSrc).pathname.endsWith('/anne_bolette_holsen.webp');
      }, null, {timeout:15000});
      assert.match(await person.innerText(), /fikk sitt|fikk den navn etter Holsen/u);
      assert.equal(await person.getByRole('link', {name:'Portrett: ukjent fotograf / Nasjonalbiblioteket'}).count(), 1);
      await person.locator('[data-close-popup]').click({timeout:15000});
      console.log('PASS', mode.name, 'Fossveien People card and archival portrait');
      // Open the Fauna collection and each linked species card.
      const fishRefs=read('reports/place-production/fossveien-fish-image-provenance-20261206.json');
      const natureButton = () => page.locator("#pcFaunaIcon:visible");
      await natureButton().waitFor({state:'visible',timeout:45000});
      const collection = page.locator('.hg-popup.placecard-round-popup:visible').filter({has:page.locator('[data-visual-round-item="emne_fauna_laks"]')});
      for(const asset of fishRefs){
        // The canonical collection uses data-visual-round-item. Closing an
        // individual species can return to the still-open collection.
        // Never click through that modal to reopen the underlying round.
        if(!(await collection.isVisible())) {
          await natureButton().click({timeout:15000});
        }
        await collection.waitFor({state:'visible',timeout:15000});
        const member=collection.locator('[data-visual-round-item="'+asset.id+'"]');
        await member.waitFor({state:'visible',timeout:15000});
        assert.equal(await member.count(),1,'Duplicate canonical fauna item: '+asset.id);
        assert.equal(await member.getAttribute('data-fauna'),asset.id,'Canonical member must use existing nature bridge');
        await member.click({timeout:15000});
        const modal=page.locator('#natureCard:visible');
        try { await modal.waitFor({state:'visible',timeout:30000}); }
        catch (error) {
          console.error('Fauna navigation diagnostics',await page.evaluate(()=>({
            cardApi:typeof window.openNatureCard,
            bridgeApi:typeof window.HGNaturePlaceMap?.getForPlace,
            visiblePopups:[...document.querySelectorAll('.hg-popup.visible')].map(p=>p.className),
            natureCard:document.querySelector('#natureCard')?.outerHTML?.slice(0,2500)
          })));
          await page.screenshot({path:`${outDir}/${mode.name}-${asset.id}-navigation-failure.png`});
          throw error;
        }
        assert.equal((await modal.locator('.nature-card-latin').innerText()).trim(),asset.latin);
        // A detail can overlay its parent collection. Require the actual
        // close button to receive pointer input, not a forced click.
        await page.waitForFunction(name=>Array.from(document.querySelectorAll('#natureCard img')).some(img=>img.src.includes(name)&&img.complete&&img.naturalWidth>0),asset.path.split('/').at(-1),{timeout:30000});
        assert.ok((await modal.locator('.nature-card-image-credit').innerText()).includes(asset.disclosure));
        assert.ok((await modal.locator('.nature-card-image-credit').innerText()).includes(asset.credit));
        assert.equal(await modal.locator('.nature-card-image-credit a').getAttribute('href'),asset.sourcePage);
        assert.equal(await modal.locator('.nature-card-inner').getAttribute('data-documented-image'),'true');
        await page.screenshot({path:`${outDir}/${mode.name}-${asset.id}.png`});
        await page.waitForFunction(()=>{
          const close=document.querySelector('#natureCard .nature-card-close');
          if(!close)return false;
          const r=close.getBoundingClientRect();
          const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          return top===close||close.contains(top);
        },null,{timeout:15000});
        await modal.locator('.nature-card-close').click({trial:true,timeout:15000});
        await modal.locator('.nature-card-close').click({timeout:15000});
        await modal.waitFor({state:'hidden',timeout:15000});
        console.log('PASS',mode.name,'canonical fauna member',asset.id,'with credit and disclosure');
      }
      if(await collection.isVisible()){
        await collection.locator('[data-close-popup]').click({timeout:15000});
        await collection.waitFor({state:'hidden',timeout:15000});
      }
      await settleQuizBeforeNavigation();
      await page.reload({waitUntil:'domcontentloaded',timeout:90000});
      await page.waitForFunction(id=>window.__HG_APP_READY__===true&&window.__HG_ROUTER_STARTED__===true&&document.querySelector('#placeCard')?.dataset.currentPlaceId===id,id,{timeout:90000});
      console.log('PASS',mode.name,'both fauna images with source disclosure');
      const text = await page.locator('#placeCard').innerText();
      assert.ok(text.length > 120, id + ': PlaceCard lacks substantive text');
      await page.waitForFunction(() =>
        document.querySelector('#pcQuizCardContent .pc-rendered-quiz-card') &&
        document.querySelector('#pcFrontCardFlip')?.classList.contains('has-quiz-card'),
      null,{timeout:45000});
      const front = page.locator('#pcFrontCardFlip');
      const size = await front.boundingBox();
      assert.ok(size, 'PlaceCard flip not visible');
      const position = {x:22,y:Math.max(24,size.height-25)};
      await front.click({position,timeout:12000});
      await page.waitForFunction(() => document.querySelector('#pcFrontCardFlip')?.classList.contains('is-flipped'),
        null,{timeout:14000});
      assert.equal(await page.locator('#pcQuizCardContent li').count(),10,'QuizCard list not complete');
      await page.screenshot({path:`${outDir}/${mode.name}-flipped.png`});
      await page.locator('#pcQuizExpandBtn').click({timeout:12000});
      await page.locator('#pcQuizExpanded').waitFor({state:'visible',timeout:12000});
      assert.equal(await page.locator('#pcQuizExpandedContent li').count(),10,'Expanded QuizCard list incomplete');
      await page.locator('#pcQuizExpandedClose').click({timeout:12000});
      await front.click({position,timeout:12000});
      await page.locator('#pcQuiz').click({timeout:18000});
      await page.waitForFunction(id => location.hash.startsWith('#/quiz/' + id), id,{timeout:25000});
      await page.waitForFunction(() => document.querySelector('#quizChoices button:not(:disabled)'),null,{timeout:30000});
      const shown = (await page.locator('#quizQuestion').innerText()).trim();
      assert.ok(questions.some(q => q.question === shown), 'Quiz question not in canonical Fossveien fullquiz: ' + shown);
      // Verify the real engine's first presented question and visible choice set.
      const actualQuestion=questions.find(q=>q.question===shown);
      const choices=await page.locator('#quizChoices button:not(:disabled)').allTextContents();
      assert.deepEqual(choices.map(x=>x.trim()).sort(),[...actualQuestion.options].sort());
      await page.screenshot({path:`${outDir}/${mode.name}-quiz.png`});
      await settleQuizBeforeNavigation();
      await page.goto(base + '/fagverk-sted.html?place=' + id,{waitUntil:'domcontentloaded',timeout:90000});
      await page.waitForFunction(() => document.querySelector('#fagverkPlaceContent')?.hidden === false,
        null,{timeout:45000});
      assert.match(await page.locator('#fagverkPlaceTitle').innerText(), /Fossveien/u);
      assert.equal((await page.locator('#fagverkPlaceCoverageStatus').textContent()).trim(), 'Kuratert stedsfagverk');
      await page.locator('#fagverkPlaceArticle').getByText(/47 enkeltgroper/u).waitFor({state:'visible'});
      assert.equal(await page.locator('#fagverkPlaceLenses a').count(), 4);
      assert.equal(await page.locator('#fagverkPlaceSources a[href="https://kudos.dfo.no/dokument/67abfab5-3ce8-4d06-94e4-edde7773c0d6"]').count(), 1);
      await page.screenshot({path:`${outDir}/${mode.name}-fagverk.png`});
      // Some WebKit runners report third-party CARTO glyph CORS failures as page
      // errors. Keep app-error checks strict, but do not fail on that isolated
      // optional external basemap-font fetch. Do not silence other map/app errors.
      const externalFontError = error =>
        error.includes('Fetch API cannot load https: /tiles.basemaps.cartocdn.com/') &&
        error.includes('.pbf due to access control checks.');
      const actualAppErrors = errors.filter(error => !externalFontError(error));
      if (errors.length !== actualAppErrors.length) {
        console.warn(mode.name, 'external CARTO basemap font unavailable in test runner');
      }
      assert.deepEqual(quizFailures,[],mode.name + ': failed local quiz requests');
      assert.deepEqual(actualAppErrors,[],mode.name + ': page errors');
      console.log('PASS', mode.name, 'PlaceCard photo, QuizCard flip/expand, fullquiz route, Fagverk');
    } catch(error) {
      console.error('FAIL',mode.name,error);
      failures.push(mode.name+': '+String(error));
    } finally {
      await context.close();
      await browser.close();
    }
  }
  assert.deepEqual(failures,[],'Fossveien real app browser failures');
} finally {
  await new Promise(resolve => server.close(resolve));
}
