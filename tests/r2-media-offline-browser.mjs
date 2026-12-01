import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

// Use the actual pilot page, resolver, SW and verified local WebP files.
// Auth alone is stubbed: this test does not claim real account acceptance.
const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root));
const manifest = JSON.parse(await read("docs/R2_MEDIA_VERIFIED_PILOT.json"));
const prefix = "/History-Go/";
const files = new Map();
for (const [path, type] of Object.entries({
  "r2-media-pilot.html": "text/html",
  "sw.js": "application/javascript",
  "js/core/r2-media-pilot.mjs": "application/javascript",
  "docs/R2_MEDIA_VERIFIED_PILOT.json": "application/json"
})) files.set(prefix + path, {body: await read(path), type});
for (const path of Object.keys(manifest.images)) {
  files.set(prefix + path, {body: await read(path), type: "image/webp"});
}
files.set(prefix + "js/aha.js", {body: "", type: "application/javascript"});
files.set(prefix + "js/auth/require-login.js", {
  body: 'document.documentElement.classList.add("hg-auth-verified");',
  type: "application/javascript"
});
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const entry = files.get(url.pathname);
  res.writeHead(entry ? 200 : 404, {
    "Content-Type": entry?.type || "text/plain",
    "Cache-Control": "no-store"
  });
  res.end(entry?.body || "");
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const pilotURL = origin + prefix + "r2-media-pilot.html";
let browser;
try {
  // Never contact the live R2 development origin in this test.
  browser = await chromium.launch({
    args: ["--host-resolver-rules=MAP " + new URL(manifest.test_origin).hostname + " ~NOTFOUND"]
  });
  for (const warm of [true, false]) {
    const context = await browser.newContext({
      viewport: {width: 1024, height: 768}, serviceWorkers: "allow"
    });
    try {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", {cacheDisabled: true});
      await page.goto(pilotURL);
      const status = async expected => {
        await page.waitForFunction(expected => document.querySelector("#status")?.textContent === expected, expected, {timeout: 30000});
        assert.equal(await page.locator("#images img").count(), 10);
      };
      const localStatus = "R2 0 · Lokale 10 · Feil 0 · Venter 0";
      await status(localStatus);
      // Explicit test registration; the isolated page does not register a SW itself.
      await page.evaluate(async () => {
        await navigator.serviceWorker.register("./sw.js");
        await navigator.serviceWorker.ready;
      });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      const urls = Object.keys(manifest.images).map(path => origin + prefix + path);
      // Always remove any precached copies before measuring the two conditions.
      await page.evaluate(async urls => {
        for (const key of await caches.keys()) {
          const cache = await caches.open(key);
          for (const url of urls) await cache.delete(url);
        }
      }, urls);
      if (warm) {
        await page.locator("#local").click();
        await status(localStatus);
        // cache.put is asynchronous in the real SW; wait for all ten exact keys.
        await page.waitForFunction(async urls => {
          const cache = await caches.open((await caches.keys()).find(key => key.startsWith("hg-runtime-")));
          return (await Promise.all(urls.map(url => cache.match(url)))).every(Boolean);
        }, urls);
      } else {
        assert.equal(await page.evaluate(async urls => {
          const hits = await Promise.all(urls.map(url => caches.match(url)));
          return hits.filter(Boolean).length;
        }, urls), 0);
      }
      await context.setOffline(true);
      await page.locator("#remote").click();
      await status(warm ? localStatus : "R2 0 · Lokale 0 · Feil 10 · Venter 0");
      if (warm) {
        assert.equal(await page.locator("#images img").evaluateAll(images =>
          images.filter(img => img.complete && img.naturalWidth > 0).length), 10);
      }
      // Offline reload must show the SW's connection-required page, not an
      // old cached protected HTML document or an apparent successful login.
      await page.reload({waitUntil: "domcontentloaded"});
      await page.getByRole("heading", {name: "Tilkobling kreves"}).waitFor();
      assert.equal(await page.locator("#remote").count(), 0);
      console.log("R2_OFFLINE_CACHE_PASS", warm ? "warm-cache-10-local" : "cold-cache-10-errors", "navigation-blocked");
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
