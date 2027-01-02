import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

// Actual application route acceptance for the Etterstadgata 6 illustration.
// No truncated place list, fake marker, synthetic click, CSS override, or forced scroll.
const root = process.cwd();
const target = 'etterstadgata_6';
const peers = ['valerenga_kirke', 'frigo_friluftssenteret'];
const ids = [target, ...peers];
const rows = JSON.parse(fs.readFileSync(path.join(root, 'data/places/places_index.json'), 'utf8'));
const registry = JSON.parse(fs.readFileSync(path.join(root, 'data/places/map-logos.json'), 'utf8'));
const expected = Object.fromEntries(ids.map(id => [id, registry.approved.find(r => r.placeId === id)?.src]));
const places = Object.fromEntries(ids.map(id => [id, rows.find(r => r.id === id)]));
assert.equal(expected[target], 'bilder/kart/steder/etterstadgata_6-v270-replacement.webp');
for (const id of ids) {
  assert.ok(places[id] && Number.isFinite(places[id].lat) && Number.isFinite(places[id].lon));
  assert.ok(expected[id], 'Approved illustration missing: ' + id);
  assert.ok(fs.statSync(path.join(root, expected[id])).size > 1000);
}
const mime = {
  '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json',
  '.css':'text/css', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.woff':'font/woff',
  '.pbf':'application/x-protobuf', '.mvt':'application/vnd.mapbox-vector-tile'
};
const rectInViewport = (r, width, height) => r.width > 0 && r.height > 0 && r.left >= 0 &&
  r.top >= 0 && r.right <= width && r.bottom <= height;

test('Etterstadgata 6 and both approved neighbours retain independent real map/PlaceCard identities', { timeout: 600000 }, async t => {
  const server = http.createServer((request, response) => {
    let name;
    try { name = decodeURIComponent(new URL(request.url, 'http://local').pathname); }
    catch { response.writeHead(400).end(); return; }
    const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404).end(); return;
    }
    response.writeHead(200, { 'content-type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    const stream = fs.createReadStream(file);
    response.on('close', () => stream.destroy());
    stream.on('error', () => response.destroy());
    stream.pipe(response);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({ headless:true, args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader'] });
    for (const view of [
      { tag:'mobile', width:390, height:844, mobile:true },
      { tag:'desktop', width:1280, height:800, mobile:false }
    ]) {
      await t.test(view.tag, async () => {
        const context = await browser.newContext({
          viewport:{ width:view.width, height:view.height }, isMobile:view.mobile, hasTouch:view.mobile,
          locale:'nb-NO', serviceWorkers:'block'
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await context.addInitScript(() => {
          localStorage.setItem('hg_onboarding_shown_v1','1');
          localStorage.setItem('HG_TEST_MODE','1');
          localStorage.setItem('hg_lang','nb');
          localStorage.setItem('hg_map_marker_mode','dots');
        });
        try {
          await page.goto(base + '/index.html?hgTest=1#/map', { waitUntil:'domcontentloaded', timeout:60000 });
          await page.waitForFunction(() => window.__HG_APP_READY__ === true &&
            window.__HG_ROUTER_STARTED__ === true && !!window.HGMap?.getMap?.(), null, { timeout:60000 });
          const close = page.locator('#hgOnboardingModal .hg-onb-close');
          if (await close.isVisible()) await close.click();
          await page.waitForFunction(({ id, src }) => window.HGPlaceMapLogos?.get(id)?.src === src,
            { id:target, src:expected[target] }, { timeout:30000 });
          const jointZoom = view.mobile ? 15 : 16;
          const scenarios = [
            [target,16,null], [target,18,null],
            [target,jointZoom,peers[0]], [peers[0],jointZoom,target],
            // The FRIGO pair is 790px apart vertically at z16 (512-tile projection),
            // exceeding the 800px desktop viewport with both 66px markers.
            // z15 keeps both fully visible while retaining independent real taps.
            [target,15,peers[1]], [peers[1],15,target]
          ];
          for (const [id, zoom, peer] of scenarios) {
            if (await page.evaluate(() => location.hash !== '#/map')) {
              await page.evaluate(() => window.HGAppRouter.toMap({replace:true}));
              await page.waitForFunction(() => location.hash === '#/map' &&
                document.body.classList.contains('hg-view-map') &&
                document.getElementById('placeCard')?.classList.contains('is-hidden'), null, {timeout:30000});
            }
            const row = places[id];
            const other = peer ? places[peer] : row;
            const center = [(row.lon + other.lon) / 2, (row.lat + other.lat) / 2];
            // Move the actual map camera only; preserve the full existing world/marker registry.
            await page.evaluate(({center,zoom}) => {
              const api = window.HGMap, map = api.getMap();
              api.resize();
              api.setMarkerMode('dots');
              map.jumpTo({center, zoom, pitch:0, bearing:0});
              api.refreshMarkers();
            }, {center,zoom});
            await page.waitForFunction(() => window.HGMap.getMap().isStyleLoaded() &&
              !window.HGMap.getMap().isMoving() && !!window.HGMap.getMap().getSource('hg-places'), null, {timeout:60000});
            // Actual map gesture suppression expires shortly after moving camera.
            await page.waitForTimeout(800);
            const selector = '.hg-place-detail-marker[data-place-id="' + id + '"]';
            const src = expected[id];
            await page.waitForFunction(({selector,src}) => {
              const marker = document.querySelector(selector);
              const img = marker?.querySelector('img[data-place-map-logo="1"]');
              if (!marker?.classList.contains('has-place-illustration') || !img || !img.complete ||
                img.naturalWidth <= 0 || img.getAttribute('src') !== src) return false;
              const r = img.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 &&
                r.right <= innerWidth && r.bottom <= innerHeight &&
                document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)?.closest(selector) === marker;
            }, {selector,src}, {timeout:40000});
            if (peer) {
              await page.waitForFunction(({peer,src}) => {
                const marker = document.querySelector('.hg-place-detail-marker[data-place-id="' + peer + '"]');
                const img = marker?.querySelector('img[data-place-map-logo="1"]');
                const r = img?.getBoundingClientRect();
                return img?.complete && img.naturalWidth > 0 && img.getAttribute('src') === src &&
                  r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 &&
                  r.right <= innerWidth && r.bottom <= innerHeight;
              }, {peer,src:expected[peer]}, {timeout:40000});
            }
            const marker = await page.locator(selector).evaluate(el => {
              const img = el.querySelector('img[data-place-map-logo="1"]');
              const rect = img.getBoundingClientRect(), x = rect.x + rect.width/2, y = rect.y + rect.height/2;
              return { x,y,rect:rect.toJSON(),src:img.getAttribute('src'),naturalWidth:img.naturalWidth,
                naturalHeight:img.naturalHeight,
                hitId:document.elementFromPoint(x,y)?.closest('.hg-place-detail-marker[data-place-id]')?.dataset.placeId };
            });
            assert.equal(marker.hitId,id,'Real marker is obstructed');
            assert.equal(marker.src,src);
            assert.ok(rectInViewport(marker.rect,view.width,view.height));
            if (id === target) {
              assert.equal(marker.naturalWidth,512);
              assert.equal(marker.naturalHeight,323);
            }
            console.log('ACTUAL_ETTERSTAD_MARKER_PASS', view.tag, id, zoom, JSON.stringify(marker));
            if (view.mobile) await page.touchscreen.tap(marker.x,marker.y);
            else await page.mouse.click(marker.x,marker.y);
            await page.waitForFunction(id => {
              const card = document.getElementById('placeCard');
              return location.hash === '#/place/' + id && card?.dataset.currentPlaceId === id &&
                card.getAttribute('aria-hidden') !== 'true' && !card.classList.contains('is-hidden') &&
                getComputedStyle(card).pointerEvents !== 'none';
            }, id, {timeout:45000});
            // Natural CSS transition must end in the visible viewport. Do not force scrolling/geometry.
            await page.waitForFunction(() => {
              const card = document.getElementById('placeCard'), r = card?.getBoundingClientRect();
              if (!card || !r || r.height < 100 || r.top >= innerHeight || r.bottom <= 0) return false;
              const transform = getComputedStyle(card).transform;
              const m = transform === 'none' ? null : new DOMMatrixReadOnly(transform);
              return !m || m.isIdentity || (Math.abs(m.m41)<.5 && Math.abs(m.m42)<.5 &&
                Math.abs(m.m11-1)<.001 && Math.abs(m.m22-1)<.001);
            }, null, {timeout:60000});
            await page.waitForFunction(({src}) => {
              const img = document.querySelector('#placeCard img.pc-map-logo:not([hidden])');
              if (!img?.complete || img.naturalWidth <= 0 || img.getAttribute('src') !== src) return false;
              const r = img.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 &&
                r.right <= innerWidth && r.bottom <= innerHeight;
            }, {src}, {timeout:60000});
            const card = await page.locator('#placeCard img.pc-map-logo:not([hidden])').evaluate(img => ({
              src:img.getAttribute('src'),naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,
              rect:img.getBoundingClientRect().toJSON()
            }));
            assert.equal(card.src,marker.src);
            assert.equal(card.naturalWidth,marker.naturalWidth);
            assert.equal(card.naturalHeight,marker.naturalHeight);
            assert.equal(await page.locator('#placeCard img.pc-map-logo').count(),1);
            assert.ok(rectInViewport(card.rect,view.width,view.height));
            assert.ok((await page.locator('#pcTitle').textContent()).trim().length);
            console.log('ACTUAL_ETTERSTAD_MAP_CARD_TAP_PASS', view.tag, id, zoom, peer, JSON.stringify(card));
          }
          assert.deepEqual(errors,[],'Unexpected JavaScript page exceptions');
        } catch (error) {
          const diagnostics = await page.evaluate(() => {
            const card = document.getElementById('placeCard'), img = card?.querySelector('.pc-map-logo');
            return {hash:location.hash,ready:window.__HG_APP_READY__,cardId:card?.dataset.currentPlaceId,
              aria:card?.getAttribute('aria-hidden'),class:card?.className,
              transform:card&&getComputedStyle(card).transform,cardBox:card?.getBoundingClientRect().toJSON(),
              img:img&&{src:img.getAttribute('src'),hidden:img.hidden,complete:img.complete,naturalWidth:img.naturalWidth,
                box:img.getBoundingClientRect().toJSON()},
              visible:document.visibilityState,markers:[...document.querySelectorAll('.hg-place-detail-marker')].map(el=>({id:el.dataset.placeId,box:el.getBoundingClientRect().toJSON(),img:el.querySelector('img[data-place-map-logo="1"]')?.getBoundingClientRect().toJSON()}))};
          }).catch(()=>null);
          console.error('ACTUAL_ETTERSTAD_MAP_CARD_TAP_FAILURE', view.tag, JSON.stringify(diagnostics), errors);
          throw error;
        } finally { await context.close(); }
      });
    }
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
});
