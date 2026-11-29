import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root));
const manifest = JSON.parse(await read("docs/R2_MEDIA_VERIFIED_PILOT.json"));
const files = new Map();
for (const [path, row] of Object.entries(manifest.images)) {
  const bytes = await read(path);
  files.set("/" + path, bytes);
  files.set("/" + row.key, bytes);
}
const browser = await chromium.launch({ headless: true });
try {
  for (const viewport of [{width:390,height:844},{width:1024,height:768},{width:1440,height:900}]) {
    const page = await browser.newPage({ viewport });
    let allowRemote = true, allowLocal = true;
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === manifest.test_origin) {
        const body = files.get(url.pathname);
        return allowRemote && body ? route.fulfill({body,contentType:"image/webp"}) : route.abort();
      }
      if (url.origin !== "http://localhost:8765") return route.abort();
      if (url.pathname.startsWith("/bilder/")) {
        const body = files.get(url.pathname);
        return allowLocal && body ? route.fulfill({body,contentType:"image/webp"}) : route.abort();
      }
      // Stub only auth in this isolated UI test; actual auth remains a live test.
      if (url.pathname === "/js/auth/require-login.js") return route.fulfill({
        body:'document.documentElement.classList.add("hg-auth-verified");',
        contentType:"application/javascript"
      });
      if (url.pathname === "/js/aha.js") return route.fulfill({body:"",contentType:"application/javascript"});
      const types = {"/r2-media-pilot.html":"text/html","/js/core/r2-media-pilot.mjs":"application/javascript","/docs/R2_MEDIA_VERIFIED_PILOT.json":"application/json"};
      if (!Object.hasOwn(types,url.pathname)) return route.abort();
      return route.fulfill({body:await read(url.pathname.slice(1)),contentType:types[url.pathname]});
    });
    await page.goto("http://localhost:8765/r2-media-pilot.html");
    const status = async expected => {
      await page.waitForFunction(expected => document.querySelector("#status")?.textContent === expected, expected);
      assert.equal(await page.locator("#images img").count(), 10);
    };
    await status("R2 0 · Lokale 10 · Feil 0 · Venter 0");
    await page.locator("#remote").click();
    await status("R2 10 · Lokale 0 · Feil 0 · Venter 0");
    allowRemote = false;
    await page.locator("#remote").click();
    await status("R2 0 · Lokale 10 · Feil 0 · Venter 0");
    allowLocal = false;
    await page.locator("#remote").click();
    await status("R2 0 · Lokale 0 · Feil 10 · Venter 0");
    console.log(`${viewport.width}x${viewport.height}: four simulated network scenarios passed`);
    await page.close();
  }
} finally {
  await browser.close();
}
