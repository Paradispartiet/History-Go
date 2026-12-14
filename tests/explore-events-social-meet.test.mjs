import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { JSDOM } from "jsdom";

const read = path => fs.readFileSync(path, "utf8");
const json = path => JSON.parse(read(path));

const index = read("index.html");
const civication = read("Civication.html");
const profile = read("profile.html");
const app = read("js/app.js");
const config = read("js/config.js");
const source = read("js/ui/leftPanelMode.ts");
const bundle = read("dist/web/leftPanelMode.js");
const onsite = read("js/ui/place-onsite-surface.js");
const nearbyCss = read("css/nearby.css");
const headerMenu = read("js/ui/header-menu.js");
const socialUi = read("js/social/HGSocialMeetUI.js");
const spotmeetingUi = read("js/social/HGSpotmeetingUI.js");
const contract = json("data/categories/place_onsite_contract.json");
const placeStatusMigration = read("supabase/migrations/009_social_meet_place_status.sql");

test("Events og Møtes vises ikke som globale Utforsk-tabs", () => {
  assert.doesNotMatch(index, /data-leftmode="events"/);
  assert.doesNotMatch(index, /data-leftmode="social"/);
  assert.doesNotMatch(index, /id="leftEventsList"/);
  assert.doesNotMatch(index, /id="leftSocialList"/);
  assert.match(index, /id="btnSocialMeet"/);
  assert.match(index, /aria-label="Møtes"/);
  assert.match(nearbyCss, /\.nearby-tabs\{[\s\S]*flex-wrap:\s*wrap[\s\S]*overflow:\s*visible/);
});

test("index laster de faktiske Events-, Social Meet- og PlaceCard-runtimene", () => {
  const sharedUi = app.match(/loadHGSocialMeetUI[^\n]*?(js\/social\/HGSocialMeetUI\.js\?v=[0-9]{8}-[a-z0-9-]+)/)?.[1];
  assert.ok(sharedUi, "Index loads the versioned Social Meet UI");
  assert.ok(civication.includes(sharedUi), "Index and Civication load the same Social Meet UI release");
  assert.match(app, /loadHGSocialMeetSupabaseClient[\s\S]*HGSocialMeetSupabaseClient\.js\?v=20260913-social-ready1/);
  const sharedAdapter = app.match(/loadHGSocialMeetAdapter[^\n]*?(js\/social\/HGSocialMeetAdapter\.js\?v=[0-9]{8}-[a-z0-9-]+)/)?.[1];
  assert.ok(sharedAdapter, "Index loads the versioned Social Meet adapter");
  assert.ok(civication.includes(sharedAdapter) && profile.includes(sharedAdapter),
    "Index, Civication and profile load the same adapter release");
  assert.match(app, /loadHGSocialMeetProfileBridge[\s\S]*HGSocialMeetProfileBridge\.js\?v=[0-9]{8}-[a-z0-9-]+/);
  assert.match(app, /loadHGSpotmeetingUI[\s\S]*js\/social\/HGSpotmeetingUI\.js\?v=[0-9]{8}-[a-z0-9-]+/);
  assert.match(app, /loadEventsRuntime[\s\S]*js\/events\/events_loader\.js\?v=20260912-live-surfaces2/);
  assert.match(app, /loadPlaceOnsiteSurface[\s\S]*js\/ui\/place-onsite-surface\.js\?v=[0-9]{8}-[a-z0-9-]+/);
  assert.match(app, /loadPlaceCard[\s\S]*js\/ui\/place-card\.js\?v=[0-9]{8}-[a-z0-9-]+/);
  assert.match(app, /dist\/web\/leftPanelMode\.js\?v=20260912-live-surfaces2/);
  assert.match(app, /dist\/web\/left-panel\.js\?v=20260912-live-surfaces2/);
  assert.match(app, /loadPlaceCardStatusSurface[\s\S]*js\/ui\/place-card-status-surface\.js\?v=[0-9]{8}-[a-z0-9-]+/);
  assert.match(index, /js\/config\.js\?v=[0-9]{8}-[a-z0-9-]+/);
  const onsiteCss = index.match(/css\/place-onsite-surface\.css\?v=([0-9]{8}-[a-z0-9-]+)/)?.[0];
  assert.ok(onsiteCss, "PlaceCard loads a versioned on-site stylesheet");
  assert.ok(read("js/ui/place-card-status-surface.js").includes(onsiteCss),
    "HTML and dynamic PlaceCard loader must agree on the stylesheet version");
  assert.match(index, /js\/ui\/header-menu\.js\?v=[0-9]{8}-[a-z0-9-]+/, "Main header loads the versioned menu script");
  assert.match(index, /js\/app\.js\?v=[0-9]{8}-[a-z0-9-]+/);
});

test("produksjonsfrontend bruker canonical FastAPI-backend og localhost forblir lokal", () => {
  assert.match(config, /window\.location\?\.hostname !== "paradispartiet\.github\.io"/);
  assert.match(config, /window\.HG_SOCIAL_MEET_BACKEND = "fastapi"/);
  assert.match(config, /baseUrl:\s*"https:\/\/history-go-backend\.onrender\.com"/);
  assert.match(config, /enabled:\s*true/);
});

test("header-Møtes åpner Social Meet direkte og er ikke avhengig av Utforsk", () => {
  assert.match(headerMenu, /HG_SocialMeetUI\?\.open/);
  assert.match(headerMenu, /sourceSurface:\s*"headerMenu"/);

  const dom = new JSDOM(`<!doctype html><body>
    <div id="headerMenu">
      <button id="headerMenuButton" type="button"></button>
      <div id="headerMenuPanel" hidden>
        <div class="header-menu-actions">
          <button id="btnSocialMeet" type="button">Møtes</button>
        </div>
      </div>
    </div>
  </body>`, { url: "https://history-go.test/", runScripts: "outside-only" });

  const calls = [];
  dom.window.HG_SocialMeetUI = { open: options => calls.push(options) };
  dom.window.eval(headerMenu);
  dom.window.document.dispatchEvent(new dom.window.Event("DOMContentLoaded", { bubbles: true }));
  dom.window.document.getElementById("btnSocialMeet").click();

  assert.equal(calls.length, 1);
  assert.equal(calls[0].filter, "all");
  assert.equal(calls[0].sourceSurface, "headerMenu");
  dom.window.close();
});

test("PlaceCard-Møtes går direkte til Folk å møte her og beholder Social Meet som oppfølging", () => {
  assert.match(onsite, /if \(action === "meet"\) return openKnowledgeMeet\(placeId\)/);
  assert.match(onsite, /HG_SpotmeetingUI\?\.open/);
  assert.match(onsite, /sourceSurface:\s*"placeCardOnSite"/);
  assert.doesNotMatch(onsite, /data-hg-meet-hub-action/);

  assert.match(onsite, /preferredAction:\s*"here"/);
  assert.match(spotmeetingUi, /Folk her nå/);
  assert.match(spotmeetingUi, /Folk å møte/);
  assert.match(spotmeetingUi, /Vis meg her i 60 min/);
  assert.match(spotmeetingUi, /place_status/);
  assert.match(spotmeetingUi, /selvoppgitt/i);
  assert.match(spotmeetingUi, /Mine møter/);
  assert.match(spotmeetingUi, /clearPlaceStatus/);
  assert.match(spotmeetingUi, /discoverCandidates/);
  assert.match(spotmeetingUi, /data-hg-spotmeeting-send/);
});

test("place-status er midlertidig og endrer ikke public profile freshness", () => {
  assert.match(placeStatusMigration, /current_place_visible_until/);
  assert.match(placeStatusMigration, /current_place_consent_version/);
  assert.match(placeStatusMigration, /social_meet_place_status/);
  assert.match(placeStatusMigration, /drop trigger if exists set_hg_profiles_updated_at/);
  const trigger = placeStatusMigration.match(/create trigger set_hg_profiles_updated_at[\s\S]*?execute function public\.set_updated_at\(\);/)?.[0] || "";
  assert(trigger, "migration recreates hg_profiles freshness trigger");
  assert.doesNotMatch(trigger, /current_place_id|current_place_visible_until|current_place_consent_version/);
});

test("Events rendres fra canonical HGEvents i PlaceCard", () => {
  assert.match(onsite, /global\.HGEvents/);
  assert.match(onsite, /getUpcomingByPlace/);
  assert.match(onsite, /openEvents/);
  assert.doesNotMatch(source, /navigator\.geolocation|nearby users|distance-to-person/i);
  assert.doesNotMatch(onsite, /navigator\.geolocation|nearby users|distance-to-person/i);
});

test("PlaceCard-kjernen kan ikke skjule eller tømme onsite-flaten etter render", () => {
  const placeCard = read("js/ui/place-card.js");
  assert.doesNotMatch(placeCard, /eventsBox\.hidden\s*=\s*true/);
  assert.doesNotMatch(placeCard, /LEGACY EVENTS \/ SOCIAL PLACE-CARD SURFACE RETIRED/);
  assert.match(placeCard, /HGPlaceOnSiteSurface\?\.decorate\?\.\(true\)/);
});

test("PlaceCard har canonicale snarveier til Events og samlet Møtes", () => {
  assert.equal(contract.movedSurfaces.events, "PlaceCard → Utforsk → Events");
  assert.match(contract.movedSurfaces["social-meet"], /PlaceCard → Utforsk → Møtes/);
  assert.equal(contract.actions.events.label, "Events");
  assert.equal(contract.actions.meet.label, "Møtes");
  assert.match(onsite, /CORE_SHORTCUTS = \["events", "meet"\]/);
  assert.doesNotMatch(onsite, /data-hg-meet-hub-action/);
  assert.match(onsite, /HG_SpotmeetingUI\?\.open/);
  assert.match(spotmeetingUi, /Mine møter/);

  // Social Meet skal fortsatt ikke injisere en separat automatisk statusflate i PlaceCard.
  assert.doesNotMatch(socialUi, /renderPlaceSummary|insertAdjacentHTML\(['"]beforeend['"],\s*html\)/);
  assert.match(socialUi, /data-hg-social-meet-onsite/);
  assert.match(socialUi, /node\.remove\(\)/);
});
