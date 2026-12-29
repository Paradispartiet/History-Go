#!/usr/bin/env node
// Full real-app quiz playthrough, including persisted progress and reward.
// Fotogalleriet acceptance uses --ipad to add portrait/landscape touch playthroughs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const placeId = process.argv[2];
assert.match(placeId || '', /^[a-z0-9_]+$/, 'Require a canonical place ID');
const root = process.cwd();
const manifest = JSON.parse(fs.readFileSync('data/quiz/manifest.json', 'utf8'));
const entries = manifest.sets.filter(entry => entry.targetId === placeId);
assert.ok(entries.length > 0, 'No active fullquiz manifest rows for target');
const files = [...new Set(entries.map(entry => entry.file))];
assert.equal(files.length, 1, 'One canonical fullquiz file per target, even with multiple set rows');
const quiz = JSON.parse(fs.readFileSync(files[0], 'utf8'));
if (entries.some(entry => entry.set_id)) {
  assert.deepEqual(entries.map(entry => entry.set_id), quiz.sets.map(set => set.set_id), 'Manifest and canonical set ordering differ');
}
assert.equal(quiz.targetId, placeId);
const questions = quiz.sets.flatMap(set => set.questions);
assert.equal(new Set(questions.map(q => q.question)).size, questions.length);
questions.forEach(q => assert.equal(q.options[q.answerIndex], q.answer, q.id));
const mime = {'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2'};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  res.writeHead(200, {'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream'});
  res.end(fs.readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const output = path.join(root, 'artifacts', 'place-quiz', placeId);
fs.mkdirSync(output, {recursive:true});
// Preserve the existing two-profile contract for other Places. Opt into iPad
// acceptance on the Fotogalleriet workflow with --ipad.
const withIpad = process.argv.includes('--ipad');
const profiles = [
  {name:'desktop', viewport:{width:1440,height:1000}},
  {name:'mobile', viewport:{width:390,height:844}, isMobile:true, hasTouch:true},
  ...(withIpad ? [
    {name:'ipad-portrait', viewport:{width:820,height:1180}, hasTouch:true},
    {name:'ipad-landscape', viewport:{width:1024,height:768}, hasTouch:true}
  ] : [])
];
let browser;
const reports = [];
try {
  browser = await chromium.launch({
    headless: true, executablePath: process.env.CHROME_BIN || undefined,
    args:['--no-sandbox','--disable-dev-shm-usage']
  });
  for (const profile of profiles) {
    const context = await browser.newContext({
      viewport:profile.viewport, isMobile:profile.isMobile||false, hasTouch:profile.hasTouch||false
    });
    await context.addInitScript(() => {
      localStorage.setItem('hg_onboarding_shown_v1','1');
      localStorage.setItem('HG_TEST_MODE','1');
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(String(err?.stack || err)));
    try {
      await page.goto(base + '/index.html?hgTest=1#/place/' + placeId, {waitUntil:'domcontentloaded',timeout:90000});
      await page.waitForFunction(id => window.__HG_APP_READY__ === true &&
        window.__HG_ROUTER_STARTED__ === true &&
        document.querySelector('#placeCard')?.dataset.currentPlaceId === id,
        placeId,{timeout:90000});
      await page.waitForFunction(() => typeof window.QuizEngine?.getTargetSummary === 'function',null,{timeout:60000});
      const before = await page.evaluate(id => window.QuizEngine.getTargetSummary(id),placeId);
      assert.equal(before.mode,'sets');
      assert.equal(before.totalSets,quiz.sets.length);
      assert.equal(before.completedSets,0);
      const physicalBefore = await page.evaluate(id => Boolean(window.HGPhysicalVisits?.isVisited?.(id) || window.visited?.[id]),placeId);
      await page.evaluate(() => {
        window.__QA_UNLOCKS__ = [];
        window.addEventListener('hg:target-unlock',e => window.__QA_UNLOCKS__.push(e.detail));
        // Current product contract: digital quiz is independent of physical visits.
        window.TEST_MODE = false;
        window.QuizEngine.init({quizFeedbackMs:120});
      });
      await page.locator('#pcQuiz').click({timeout:20000});
      await page.waitForFunction(id => location.hash.startsWith('#/quiz/' + id),placeId,{timeout:15000});
      // Regression: a real daily-progress notification must not obscure
      // questions or capture touch input. Exercise the actual reward lane in
      // the default browser acceptance target and the recorded failure target.
      if (profile.hasTouch && ['abelonegarden','kulturkirken_jakob_litteratur'].includes(placeId)) {
        await page.waitForFunction(() => document.getElementById('quizModal')?.style.display === 'flex');
        assert.equal(await page.evaluate(() => window.HG_DailyProgressToast.show(
          'QA: quiz progress notice', 'Styrk læringssporet.', {type:'objective_completed'})),true);
        await page.waitForFunction(() => document.getElementById('hgDailyProgressToast')?.textContent.includes('QA: quiz progress notice'),
          null,{timeout:20000});
        const layering = await page.evaluate(() => {
          const toast=document.getElementById('hgDailyProgressToast');
          const modal=document.getElementById('quizModal');
          return {pointer:getComputedStyle(toast).pointerEvents,toastZ:Number(getComputedStyle(toast).zIndex),
            modalZ:Number(getComputedStyle(modal).zIndex),live:toast.getAttribute('aria-live')};
        });
        assert.equal(layering.pointer,'none','Daily progress cannot intercept mobile quiz taps');
        assert.ok(layering.toastZ < layering.modalZ,'Notification must stay behind the quiz controls');
        assert.equal(layering.live,'polite','Progress announcement must remain accessible');
        console.log('QUIZ_DAILY_PROGRESS_OVERLAY_OK',JSON.stringify(layering));
      }
      for (let si=0;si<quiz.sets.length;si++) {
        const set = quiz.sets[si];
        for (const [qi,q] of set.questions.entries()) {
          await page.waitForFunction(expected => document.querySelector('#quizQuestion')?.textContent?.trim() === expected,
            q.question,{timeout:20000});
          assert.equal(await page.locator('#quizChoices button').count(),q.options.length,set.set_id + ':' + qi);
          // The engine shuffles the visible answer buttons independently of
          // the source file's answerIndex. Match the exact rendered answer.
          const correct = page.locator('#quizChoices').getByRole('button',{name:q.answer,exact:true});
          assert.equal(await correct.count(),1,q.id+': correct answer must occur exactly once');
          assert.equal((await correct.innerText()).trim(),q.answer,q.id+': rendered answer diverges');
          if (profile.hasTouch) {
            // Keep the acceptance test faithful to an actual phone: touch the
            // rendered choice, rather than force-clicking an animated element.
            // Long mobile labels may animate as they wrap; retry only if the
            // actual quiz view does not advance after a real touch.
            let advanced = false;
            for (let attempt=0;attempt<3&&!advanced;attempt++) {
              await correct.evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'}));
              await page.waitForTimeout(150);
              const box=await correct.boundingBox();
              assert.ok(box && box.width>30 && box.height>18,q.id+': untappable answer box');
              const x=Math.min(profile.viewport.width-8,Math.max(8,box.x+box.width/2));
              const y=Math.min(profile.viewport.height-8,Math.max(8,box.y+box.height/2));
              const visibleButtonIndex=await correct.getAttribute('data-idx');
              const hit=await page.evaluate(({x,y})=>{
                const element=document.elementFromPoint(x,y);
                return {target:element?.tagName||null,choice:element?.closest?.('#quizChoices button')?.getAttribute('data-idx')||null};
              },{x,y});
              const tapped=hit.choice===visibleButtonIndex;
              if (!tapped) {
                await page.waitForTimeout(200);
                continue;
              }
              await page.touchscreen.tap(x,y);
              advanced=await page.waitForFunction(previous=>{
                const current=document.querySelector('#quizQuestion')?.textContent?.trim();
                const summary=document.querySelector('#quizSummaryPrimary');
                return current!==previous || (summary&&!summary.hidden&&summary.offsetParent!==null);
              },q.question,{timeout:3500}).then(()=>true).catch(()=>false);
            }
            assert.ok(advanced,q.id+': mobile tap did not advance the real quiz');
          } else {
            await correct.click({timeout:20000});
          }
        }
        await page.waitForFunction(id => JSON.parse(localStorage.getItem('hg_quiz_sets_v1')||'{}')[id]?.completed === true,
          set.set_id,{timeout:20000});
        await page.locator('#quizSummaryPrimary').waitFor({state:'visible',timeout:20000});
        const status = await page.evaluate(id => window.QuizEngine.getTargetSummary(id),placeId);
        assert.equal(status.completedSets,si+1,'Each set advances progress once');
        if(si+1<quiz.sets.length) await page.locator('#quizSummaryPrimary').click();
      }
      await page.waitForFunction(id => (window.__QA_UNLOCKS__||[]).some(e => e.kind==='place'&&e.id===id),
        placeId,{timeout:20000});
      const after = await page.evaluate(async id => ({
        summary: await window.QuizEngine.getTargetSummary(id),
        physical: Boolean(window.HGPhysicalVisits?.isVisited?.(id)||window.visited?.[id]),
        learningEvents: (JSON.parse(localStorage.getItem('hg_learning_log_v1')||'[]')||[])
          .filter(e => e.parentTargetId===id&&e.type==='quiz_set_complete').length,
        placeUnlocks: (window.__QA_UNLOCKS__||[]).filter(e=>e.kind==='place'&&e.id===id).length
      }),placeId);
      assert.equal(after.summary.isComplete,true);
      assert.equal(after.summary.completedSets,quiz.sets.length);
      assert.equal(after.learningEvents,quiz.sets.length);
      assert.equal(after.placeUnlocks,1);
      assert.equal(after.physical,physicalBefore,'Quiz must never record a physical visit');
      reports.push({profile:profile.name,placeId,questions:questions.length,after,pageErrors:errors});
      await page.screenshot({path:path.join(output,profile.name+'-pass.png'),fullPage:true});
      console.log('PASS: '+placeId+' / '+profile.name+': '+questions.length+' questions, '+quiz.sets.length+' sets, reward and no physical visit write');
    } catch (err) {
      await page.screenshot({path:path.join(output,profile.name+'-failed.png'),fullPage:true}).catch(()=>{});
      fs.writeFileSync(path.join(output,profile.name+'-errors.json'),JSON.stringify({message:String(err),errors},null,2));
      throw err;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
fs.writeFileSync(path.join(output,'summary.json'),JSON.stringify(reports,null,2)+'\n');
