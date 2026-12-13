const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium, webkit } = require('playwright');

const root = 'https://psyko-recovery.test/History-Go/';
const recoveryURL = root + 'psyko-recovery.html';
const loginURL = root + 'login.html';
const sdkURL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
const tokenKey = 'sb-wshmybqyksrwkawqleiz-auth-token';
const noteKey = 'hg_psychology_workbench_v1';
const raw = JSON.stringify([{ id: 'synthetic-note', situation: 'Synthetic recovery test only' }]);
const pass = 'synthetic-recovery-passphrase';
const allowedFiles = new Set([
  'psyko-recovery.html', 'js/aha.js', 'js/auth/require-login.js',
  'js/psychologyPrivateBackup.js', 'js/ui/psyko-legacy-recovery.js'
]);

for (const [name, browserType] of [['Chromium', chromium], ['WebKit', webkit]]) {
  test(name + ': actual recovery document is auth-only and exports explicitly', async () => {
    const browser = await browserType.launch({ headless: true });
    try {
      for (const scenario of ['missing', 'invalid', 'valid']) {
        const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block' });
        try {
          const blocked = [], authCalls = [], errors = [];
          await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.href === sdkURL) {
              // Synthetic SDK, not a real login. Preserve the actual login gate.
              return route.fulfill({ contentType: 'application/javascript', body: `
                window.supabase = { createClient: () => ({
                  auth: {
                    getUser: async () => {
                      console.log('synthetic-auth:getUser');
                      return ${scenario === 'valid' ? "{data:{user:{id:'synthetic-user',is_anonymous:false}},error:null}" : "{data:{user:null},error:{message:'synthetic invalid token'}}"};
                    },
                    getSession: async () => {
                      console.log('synthetic-auth:getSession');
                      return {data:{session:{user:{id:'synthetic-user'}}},error:null};
                    }
                  },
                  from: name => {
                    console.log('synthetic-auth:unexpected-db:' + name);
                    throw new Error('Non-auth request forbidden');
                  }
                }) };
              ` });
            }
            if (url.origin === new URL(root).origin && url.pathname.startsWith('/History-Go/')) {
              const file = url.pathname.slice('/History-Go/'.length);
              if (file === 'login.html') {
                return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Synthetic login destination</title>' });
              }
              if (allowedFiles.has(file)) {
                return route.fulfill({
                  contentType: file.endsWith('.html') ? 'text/html' : 'application/javascript',
                  body: await fs.readFile(file, 'utf8')
                });
              }
            }
            blocked.push(url.href);
            return route.abort();
          });
          await context.addInitScript(({scenario, tokenKey, noteKey, raw}) => {
            if (!location.pathname.endsWith('/psyko-recovery.html')) return;
            localStorage.setItem(noteKey, raw);
            if (scenario !== 'missing') localStorage.setItem(tokenKey, 'synthetic-token-only');
            const audit = window.__recoveryAudit = {reads: [], writes: []};
            const proto = Storage.prototype;
            const get = proto.getItem, set = proto.setItem, remove = proto.removeItem, clear = proto.clear;
            proto.getItem = function(key) {
              if (this === localStorage) audit.reads.push(String(key));
              return get.call(this, key);
            };
            proto.setItem = function(key, value) {
              if (this === localStorage) audit.writes.push(['set', String(key)]);
              return set.call(this, key, value);
            };
            proto.removeItem = function(key) {
              if (this === localStorage) audit.writes.push(['remove', String(key)]);
              return remove.call(this, key);
            };
            proto.clear = function() {
              if (this === localStorage) audit.writes.push(['clear']);
              return clear.call(this);
            };
          }, {scenario, tokenKey, noteKey, raw});
          const page = await context.newPage();
          page.on('console', msg => {
            if (msg.text().startsWith('synthetic-auth:')) authCalls.push(msg.text());
          });
          page.on('pageerror', e => errors.push(e.message));
          if (scenario !== 'valid') {
            // An immediate location.replace can interrupt goto.
            await page.goto(recoveryURL).catch(() => {});
            await page.waitForURL(url => url.pathname.endsWith('/login.html'));
            assert.equal(new URL(page.url()).searchParams.get('next'), '/History-Go/psyko-recovery.html');
            assert.equal(new URL(page.url()).origin, new URL(loginURL).origin);
            assert.deepEqual(authCalls, scenario === 'missing' ? [] : ['synthetic-auth:getUser']);
            assert.equal(await page.evaluate(key => localStorage.getItem(key), noteKey), raw);
            assert.equal(await page.evaluate(() => localStorage.getItem('aha_profile_id')), null);
          } else {
            await page.goto(recoveryURL);
            await page.waitForFunction(() => window.HGLoginGate?.allowed === true &&
              document.getElementById('archive-export')?.disabled === false);
            assert.equal(await page.locator('html').getAttribute('class'), 'hg-auth-verified');
            assert.deepEqual(authCalls, ['synthetic-auth:getUser']);
            const before = await page.evaluate(() => window.__recoveryAudit);
            assert.deepEqual(before.writes, []);
            assert.ok(before.reads.length > 0);
            assert.ok(before.reads.every(key => key === tokenKey));
            await page.locator('#archive-password').fill(pass);
            await page.locator('#archive-confirm').fill(pass);
            await page.locator('#archive-export').click();
            const link = page.getByRole('link', { name: 'Last ned kryptert arkiv' });
            await link.waitFor();
            const downloadPromise = page.waitForEvent('download');
            await link.click();
            const downloaded = await downloadPromise;
            const encrypted = await fs.readFile(await downloaded.path(), 'utf8');
            assert.ok(!encrypted.includes('Synthetic recovery test only'));
            const decrypted = await page.evaluate(async ({encrypted,pass}) =>
              window.HGPsychologyPrivateBackup.decryptFullArchive(encrypted, pass), {encrypted,pass});
            assert.equal(JSON.stringify(decrypted[noteKey]), raw);
            const after = await page.evaluate(() => window.__recoveryAudit);
            assert.deepEqual(after.writes, []);
            assert.ok(after.reads.includes(noteKey));
            assert.equal(await page.evaluate(key => localStorage.getItem(key), noteKey), raw);
            assert.equal(await page.locator('#archive-password').inputValue(), '');
            assert.equal(await page.locator('#archive-confirm').inputValue(), '');
            assert.deepEqual(authCalls, ['synthetic-auth:getUser']);
          }
          assert.deepEqual(errors, []);
          assert.deepEqual(blocked, []);
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  });
}
