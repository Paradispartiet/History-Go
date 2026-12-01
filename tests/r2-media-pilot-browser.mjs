import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const workerOrigin = "https://history-go-media.history-go-aha.workers.dev";
const root = new URL("../", import.meta.url);
const read = path => readFile(new URL(path, root));
const manifest = JSON.parse(await read("docs/R2_MEDIA_VERIFIED_PILOT.json"));
const files = new Map();
for (const [path, row] of Object.entries(manifest.images)) {
  const bytes = await read(path);
  files.set("/" + path, bytes);
  files.set("/" + row.key, bytes);
}
const isWebKit = process.argv.includes("--webkit");
const browser = await (isWebKit ? webkit : chromium).launch({ headless: true });
const viewports = isWebKit
  ? [{width:390,height:844},{width:768,height:1024},{width:1024,height:768}]
  : [{width:390,height:844},{width:1024,height:768},{width:1440,height:900}];
try {
  for (const viewport of viewports) {
    // A fresh context per WebKit network outcome prevents the decoded-image
    // memory cache from satisfying a deliberately blocked repeat request.
    const scenarios = isWebKit ? ["local", "remote", "fallback", "both-fail"] : ["sequence"];
    for (const scenario of scenarios) {
    const page = await browser.newPage({ viewport, ...(isWebKit ? {isMobile:true, hasTouch:true, deviceScaleFactor:2} : {}) });
    let allowRemote = scenario !== "fallback" && scenario !== "both-fail";
    let allowLocal = scenario !== "both-fail";
    let remoteRequests = 0;
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === workerOrigin) {
        remoteRequests++;
        const body = files.get(url.pathname);
        return allowRemote && body ? route.fulfill({body,contentType:"image/webp",headers:{"Cache-Control":"no-store"}}) : route.abort();
      }
      if (url.origin !== "http://localhost:8765") return route.abort();
      if (url.pathname.startsWith("/bilder/")) {
        const body = files.get(url.pathname);
        return allowLocal && body ? route.fulfill({body,contentType:"image/webp",headers:{"Cache-Control":"no-store"}}) : route.abort();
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
      try {
        await page.waitForFunction(expected => document.querySelector("#status")?.textContent === expected, expected);
      } catch (error) {
        console.error("R2_PILOT_DIAGNOSTICS", JSON.stringify({viewport, scenario, expected, remoteRequests, errors,
          state: await page.evaluate(() => ({status:document.querySelector("#status")?.textContent,
            images:[...document.querySelectorAll("#images img")].map(img => ({src:img.src, complete:img.complete, width:img.naturalWidth}))}))}));
        throw error;
      }
      const images = page.locator("#images img");
      assert.equal(await images.count(), 10);
      if (expected.includes("Feil 0")) {
        assert.equal(await images.evaluateAll(nodes => nodes.filter(img => img.complete && img.naturalWidth > 0).length), 10);
      }
    };
    const localOK = "R2 0 · Lokale 10 · Feil 0 · Venter 0";
    const remoteOK = "R2 10 · Lokale 0 · Feil 0 · Venter 0";
    const bothFail = "R2 0 · Lokale 0 · Feil 10 · Venter 0";
    await status(allowLocal ? localOK : bothFail);
    assert.equal(remoteRequests, 0, "Default must not request R2");
    if (scenario === "local" || scenario === "sequence") {
      await page.locator("#fallback").click();
      await status(localOK);
      assert.equal(await page.getByText(/ · lokal reserve$/).count(), 10);
      assert.equal(remoteRequests, 0, "Simulated failure must not contact R2");
    }
    if (scenario !== "local") {
      await page.locator("#remote").click();
      await status(allowRemote ? remoteOK : allowLocal ? localOK : bothFail);
      assert.ok(remoteRequests >= 10, "Each R2 image must actually be requested");
    }
    if (scenario === "sequence") {
      allowRemote = false;
      await page.locator("#remote").click();
      await status(localOK);
      allowLocal = false;
      await page.locator("#remote").click();
      await status(bothFail);
    }
    console.log(`${isWebKit ? "WebKit" : "Chromium"} ${viewport.width}x${viewport.height}: ${scenario} passed`);
    await page.close();
    }
  }
} finally {
  await browser.close();
}
