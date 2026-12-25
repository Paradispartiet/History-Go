import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { chromium, webkit } from "playwright";

const root = process.cwd();
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  const file = path.resolve(root, "." + pathname);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    response.writeHead(404); response.end("Not found"); return;
  }
  response.setHeader("content-type", types[path.extname(file)] || "application/octet-stream");
  response.end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port;

// Same browser/HTTP harness as shared-header acceptance. The real index/profile
// documents and scripts are served; only external dependencies are blocked.
async function exerciseProfileCard(browser, width, engine = "Chromium") {
  const height = width <= 390 ? (width === 320 ? 568 : 844) : 900;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width <= 768, isMobile: width <= 390 });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
  const page = await context.newPage();
  try {
    await page.addInitScript(() => localStorage.setItem("hg_onboarding_shown_v1", "1"));
    await page.goto(base + "/index.html#/map", { waitUntil: "domcontentloaded", timeout: 30000 });
    // Existing shared-navigation harness also releases this shell because
    // external map/CDN requests are deliberately unavailable here.
    await page.evaluate(() => {
      document.body.classList.remove("hg-load-failed");
      document.body.classList.add("hg-loaded");
      window.__profileCardHomeSentinel = { route: location.hash, timeOrigin: performance.timeOrigin };
      localStorage.setItem("quiz_progress", JSON.stringify({ historie: { completed: ["profile-card-fixture-1", "profile-card-fixture-2"] } }));
    });
    await page.waitForFunction(() => !!window.HGProfileCard);
    const initialUrl = page.url();
    const trigger = page.locator("#miniProfile");
    const card = page.locator("#hgProfileCard");
    const profile = page.frameLocator("#hgProfileCardContent iframe");
    const clickOrTap = async (locator) => width <= 768 ? locator.tap() : locator.click();
    const opened = async () => {
      await card.waitFor({ state: "visible" });
      await profile.locator("#profileMain").waitFor({ state: "visible", timeout: 30000 });
      await page.waitForFunction(() => {
        const frame = document.querySelector("#hgProfileCardContent iframe");
        return frame?.contentDocument?.readyState === "complete";
      }, null, { timeout: 30000 });
      assert.equal(page.url(), initialUrl, "Home route unchanged");
      assert.equal(await trigger.getAttribute("aria-expanded"), "true");
      assert.equal(await profile.locator(".profile-tab").count(), 7, "All canonical profile tabs present");
      assert.equal(await profile.locator(".profile-header-left").isVisible(), false, "No duplicate profile branding");
      assert.equal(await profile.locator(".site-footer").isVisible(), false, "No duplicate footer");
      assert.equal(await profile.locator("#editProfileBtn").isVisible(), true, "Existing settings still reachable");
      const bounds = await card.boundingBox();
      assert.ok(bounds && bounds.x >= -1 && bounds.y >= -1 &&
        bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= height + 1,
        "Profile card must fit viewport " + width + ": " + JSON.stringify(bounds));
    };
    const closed = async () => {
      await card.waitFor({ state: "hidden", timeout: 12000 });
      await page.waitForFunction(() => !history.state?.hgProfileCardOpen);
      assert.equal(page.url(), initialUrl, "Closing keeps home route");
      assert.equal(await trigger.getAttribute("aria-expanded"), "false");
      assert.equal(await page.evaluate(() => document.activeElement?.id), "miniProfile", "Focus returns to mini profile");
      assert.equal(await page.locator("#hgProfileCardContent iframe").count(), 0);
      assert.equal(await page.evaluate(() =>
        window.__profileCardHomeSentinel.timeOrigin === performance.timeOrigin), true, "Home document not reloaded");
    };

    await clickOrTap(trigger);
    await opened();
    await clickOrTap(profile.locator("[data-tab='samling']"));
    assert.equal(await profile.locator("[data-tab='samling']").getAttribute("aria-selected"), "true");
    await profile.locator("[data-panel='samling']").waitFor({ state: "visible" });
    await clickOrTap(profile.locator("[data-tab='merker']"));
    assert.equal(await profile.locator("[data-tab='merker']").getAttribute("aria-selected"), "true");
    await clickOrTap(profile.locator("[data-tab='oversikt']"));
    assert.equal(await profile.locator("[data-tab='oversikt']").getAttribute("aria-selected"), "true");
    // Profile progress is read from shared origin storage rather than copied.
    assert.equal(await profile.locator("#statQuizzes").textContent(), "2");
    if (width <= 390) {
      const scrolled = await profile.locator("[data-panel='oversikt']").evaluate(el => {
        const surfaces = [el, document.querySelector("#profileMain")];
        return surfaces.some(node => {
          if (!node || node.scrollHeight <= node.clientHeight) return false;
          node.scrollTop = 30;
          return node.scrollTop > 0;
        });
      });
      assert.ok(scrolled, "Long profile contents must scroll on mobile");
    }
    if (width === 390) {
      await clickOrTap(profile.locator("#hgPersonalProfileButton"));
      const inner = profile.locator("#hgPersonalProfileDialog");
      await inner.waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await inner.waitFor({ state: "hidden" });
      assert.equal(await card.isVisible(), true, "Escape closes inner profile dialog first");
    }
    await clickOrTap(page.locator("#hgProfileCardClose"));
    await closed();
    // Opening with Enter and Escape in the child document (not only in parent).
    await trigger.focus();
    await trigger.press("Enter");
    await opened();
    await profile.locator("[data-tab='oversikt']").focus();
    await page.keyboard.press("Escape");
    await closed();
    // Real browser history navigation must operate on the card, not the map.
    await clickOrTap(trigger);
    await opened();
    await page.goBack({ waitUntil: "commit" });
    await closed();
    await page.goForward({ waitUntil: "commit" });
    await opened();
    await clickOrTap(page.locator("#hgProfileCardClose"));
    await closed();
    assert.equal(await trigger.getAttribute("href"), "profile.html", "Standalone fallback remains");
    if (width === 390) {
      // Fixture signs in only the in-browser service seam; destination is fulfilled
      // locally. Verify the real AHA button does not navigate the child iframe.
      await context.route("https://paradispartiet.github.io/AHA-EchoNet/**", route =>
        route.fulfill({ contentType: "text/html", body: "<!doctype html><title>AHA navigation fixture</title>" }));
      await clickOrTap(trigger);
      await opened();
      await profile.locator("[data-collection-aha-button]").evaluate(() => {
        window.HistoryGoAHAAuth.refresh = async () => ({ signed_in: true });
        window.exportHistoryGoData = () => {};
      });
      await clickOrTap(profile.locator("[data-collection-aha-button]"));
      await page.waitForURL("https://paradispartiet.github.io/AHA-EchoNet/**", { timeout: 12000 });
      assert.equal(await page.title(), "AHA navigation fixture", "AHA opens the owning tab");
    }
    console.log("PROFILE CARD " + engine + " browser acceptance passed at " + width + "x" + height + " (" + (width <= 768 ? "touch" : "pointer") + ")");
  } finally {
    await context.close();
  }
}

let browser;
try {
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem("hg_onboarding_shown_v1", "1"));

    for (const [pathname, label, destination] of [
      ["profile.html", "Til kartet", "/index.html"],
      ["knowledge.html", "Til min samling", "/profile.html"],
      ["sprakatlas.html", "Til kartet", "/index.html"],
      ["finn-fauna.html", "Til kartet", "/index.html"],
      ["finn-flora.html", "Til kartet", "/index.html"]
    ]) {
      await page.goto(base + "/" + pathname, { waitUntil: "domcontentloaded", timeout: 30000 });
      const back = page.locator(".hg-universal-back").first();
      await back.waitFor({ state: "visible", timeout: 12000 });
      const home = page.locator(".hg-universal-home").first();
      await home.waitFor({ state: "visible", timeout: 12000 });
      assert.equal(await home.getAttribute("aria-label"), "History GO – hjem til kartet");
      assert.equal(new URL(await home.getAttribute("href"), base).hash, "#/map");
      assert.equal(new URL(await home.locator("img").getAttribute("src"), base).pathname, "/bilder/logo_historygo.PNG");
      assert.equal((await back.textContent()).trim(), "←", pathname + ": arrow only");
      assert.equal(await back.getAttribute("aria-label"), "Tilbake til " + label.replace(/^Til /, ""), pathname + ": accessible destination");
      const href = await back.getAttribute("href");
      assert.ok(href && new URL(href, base).pathname === destination, pathname + ": safe return URL");
      const homeRect = await home.boundingBox();
      const rect = await back.boundingBox();
      assert.ok(homeRect && rect && homeRect.x + homeRect.width <= rect.x + 2,
        pathname + ": small HG logo must be left of the return arrow");
      assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= width + 1, pathname + ": within " + width + "px viewport");
      if (pathname.startsWith("finn-")) {
        assert.equal((await back.textContent()).trim(), "←", pathname + ": icon-only back arrow");
        const brand = page.locator(".ne-header .ne-brand img");
        await brand.waitFor({ state: "visible" });
        const logoRect = await brand.boundingBox();
        const logoHref = await page.locator(".ne-brand").getAttribute("href");
        assert.equal(new URL(logoHref, base).hash, "#/map", pathname + ": logo opens History Go map");
        assert.ok(logoRect?.width >= 78, pathname + ": enlarged logo");
        const menuRect = await page.locator("#natureMenuToggle").boundingBox();
        assert.ok(logoRect && menuRect && rect, pathname + ": header parts rendered");
        assert.ok(rect.x + rect.width <= logoRect.x + 1, pathname + ": arrow and logo do not overlap");
        assert.ok(logoRect.x + logoRect.width <= menuRect.x + 1, pathname + ": logo and menu do not overlap");
        assert.equal(await page.locator("#natureBack").count(), 1, pathname + ": only one back link");
      }
    }

    await page.goto(base + "/Civication.html", { waitUntil: "domcontentloaded", timeout: 30000 });
    const civiLogo = await page.locator(".topbar-left .hg-universal-home").boundingBox();
    const civiBack = await page.locator(".topbar-left .hg-universal-back").boundingBox();
    const civiHeader = await page.locator("body.civi-app .topbar").boundingBox();
    const civiNav = await page.locator("body.civi-app .civi-footer").boundingBox();
    const civiWorld = await page.locator("body.civi-app .civi-world").boundingBox();
    assert.ok(civiLogo && civiBack && civiLogo.x + civiLogo.width <= civiBack.x + 2,
      "Civication HG logo stays left of return arrow");
    assert.ok(civiHeader && civiNav && civiWorld, "Civication navigation rendered");
    assert.ok(civiNav.y >= civiHeader.y + civiHeader.height - 2,
      "Civication tabs sit directly below header");
    assert.ok(civiNav.y + civiNav.height <= civiWorld.y + 2,
      "Civication content begins below top navigation");
    assert.ok(civiNav.y + civiNav.height < 400,
      "Civication navigation must not be at viewport bottom");
    assert.equal(await page.locator("nav.civi-footer .civi-category-tab").count(), 6,
      "Civication tabs remain in the DOM");

    await page.goto(base + "/index.html#/map", { waitUntil: "domcontentloaded", timeout: 30000 });
    assert.equal(await page.locator("header.site-header > .hg-universal-home").count(), 0,
      "index map must not display a small secondary History GO logo");
    // The full map depends on external tiles/CDNs, deliberately blocked in this
    // isolated navigation check. Mark its shell ready so the startup gate does
    // not block the real pointer interaction under test.
    await page.evaluate(() => {
      document.body.classList.remove("hg-load-failed");
      document.body.classList.add("hg-loaded");
      location.hash = "#/place/navigation-test";
    });
    const placeBack = page.locator(".hg-universal-back").first();
    await placeBack.waitFor({ state: "visible", timeout: 12000 });
    assert.equal(await page.locator("header.site-header > .hg-universal-home").count(), 0,
      "index place view must not show small map-home logo");
    assert.equal((await placeBack.textContent()).trim(), "←", "map back link shows only the arrow");
    assert.equal(await placeBack.getAttribute("aria-label"), "Tilbake til kartet");
    const logo = page.locator("header.site-header > .hg-brand");
    await logo.waitFor({ state: "visible", timeout: 12000 });
    assert.equal(await logo.evaluate((el) => el.tagName), "BUTTON", "home logo is a real button");
    assert.equal(await logo.getAttribute("aria-label"), "Åpne History Go-startsiden");
    assert.equal(await page.locator("#btnStartMenu").count(), 0, "the old Hurtigmeny shortcut is absent");
    const logoRect = await logo.boundingBox();
    assert.ok(logoRect && logoRect.width >= (width <= 860 ? 84 : 105), "HG logo is nearly twice its former size at " + width + "px");
    const headerRect = await page.locator("header.site-header").boundingBox();
    assert.ok(headerRect && logoRect.y >= headerRect.y - 1,
      "HG logo stays within the top edge of the header at " + width + "px");
    const backRect = await placeBack.boundingBox();
    const exploreRect = await page.locator("header.site-header #nearbyExploreToggle").boundingBox();
    assert.ok(logoRect && backRect && exploreRect, "header elements are measurable");
    assert.ok(backRect.x >= logoRect.x + logoRect.width - 1, width + "px: back arrow does not cover the logo, " + JSON.stringify({ logoRect, backRect }));
    assert.ok(backRect.x + backRect.width <= exploreRect.x + 1,
      width + "px: back arrow does not cover Utforsk without a redundant small home logo");
    // Use the genuine welcome module even with external map dependencies blocked.
    if (!(await page.evaluate(() => Boolean(window.HGOnboarding?.open)))) {
      await page.addScriptTag({ path: "js/ui/onboarding-welcome.js" });
    }
    await logo.click();
    await page.locator("#hgOnboardingModal[aria-hidden='false']").waitFor({ state: "visible" });
    assert.equal(new URL(page.url()).hash, "#/place/navigation-test", "logo opens welcome without losing current place route");
    await page.locator(".hg-onb-close").click();
    await placeBack.click();
    await page.waitForFunction(() => location.hash === "#/map");
    assert.equal(await page.locator("header.site-header > .hg-universal-home").count(), 0,
      "index map still has no secondary logo after return");
    await context.close();
    console.log("Shared header browser navigation ok at " + width + "px");
  }
  for (const width of [320, 390, 768, 1440]) {
    await exerciseProfileCard(browser, width);
  }
  // iOS-like browser engine on the two phone sizes, with the same real UI.
  await browser.close();
  browser = await webkit.launch({ headless: true });
  for (const width of [320, 390]) {
    await exerciseProfileCard(browser, width, "WebKit");
  }
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

