import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = path => fs.readFileSync(path, "utf8");

const profile = read("profile.html");
const knowledge = read("knowledge.html");
const classic = read("knowledge-profile.html");
const collectionRuntime = read("js/ui/personal-collection-v1.js");
const mapBridge = read("js/ui/personal-collection-map-bridge.js");
const knowledgeRuntime = read("js/knowledgePage.js");
const profileRuntime = read("js/profile.js");
const nextUp = read("js/nextUpRuntime.js");
const config = read("js/config.js");
const css = read("css/personal-collection-v1.css");
const docs = read("docs/PERSONAL_COLLECTION_V1.md");
const aha = read("js/aha.js");

function storageWriteKeys(source) {
  return [...source.matchAll(/localStorage\??\.setItem\(\s*["'`]([^"'`]+)["'`]/g)].map(match => match[1]);
}

test("profile.html is the canonical Min samling home", () => {
  assert.match(profile, /<title>Min samling \| History Go<\/title>/);
  assert.match(profile, /data-tab="oversikt"[^>]*>Oversikt/);
  assert.match(profile, /data-tab="samling"[^>]*>Samling/);
  assert.match(profile, /data-tab="kunnskap"[^>]*>Kunnskap/);
  assert.match(profile, /data-tab="merker"[^>]*>Merker/);
  assert.match(profile, /<\/header>\s*<nav class="profile-tabs"/);
  assert.match(profile, /js\/ui\/personal-collection-v1\.js/);
  assert.match(profile, /css\/personal-collection-v1\.css/);
  assert.doesNotMatch(profile, /Det du har oppdaget\.|Samlet på ett sted\./);
  assert.match(collectionRuntime, /visited_places/);
  assert.match(collectionRuntime, /people_collected/);
  assert.match(collectionRuntime, /hg_knowledge_entries_v2/);
  assert.match(collectionRuntime, /merits_by_category/);
  assert.match(collectionRuntime, /hg_user_notes_v1/);
});

test("Min samling creates no parallel personal collection store", () => {
  assert.deepEqual(storageWriteKeys(collectionRuntime), []);
  assert.deepEqual(storageWriteKeys(mapBridge), []);
  assert.doesNotMatch(collectionRuntime, /personal_collection_v\d|profile_collection_v\d|my_collection_v\d/i);
  assert.match(collectionRuntime, /HGKnowledgeV2\?\.getEntries/);
  assert.match(docs, /oppretter ingen ny localStorage-key eller collection-store/);
});

test("canonical footer Next Up remains the only suggestion/action surface", () => {
  assert.match(nextUp, /const PANEL_ID = "footerNextUpPanel"/);
  assert.match(nextUp, /const BUTTON_ID = "pcNextUpBtn"/);
  assert.match(nextUp, /btn\.textContent = "➜"/);
  assert.match(nextUp, /function renderNextUpV2/);
  assert.match(nextUp, /window\.toggleFooterNextUp = toggleNextUp/);

  assert.match(collectionRuntime, /footer `➜` is the authoritative Next Up surface|footer `➜`|autoritative Next Up|autoritative/i);
  assert.match(collectionRuntime, /index\.html\?nextup=1/);
  assert.doesNotMatch(collectionRuntime, /renderNextUpV2\s*\(/);
  assert.doesNotMatch(collectionRuntime, /HGNavigator\?\.buildForPlace|normalizeSuggestions|handleSuggestionClick/);

  assert.match(mapBridge, /footerNextUpPanel/);
  assert.match(mapBridge, /pcNextUpBtn/);
  assert.match(mapBridge, /toggleFooterNextUp/);
  assert.match(config, /js\/ui\/personal-collection-map-bridge\.js/);
});

test("Knowledge is consolidated into one canonical user-facing page", () => {
  assert.match(knowledge, /<title>Kunnskapen min \| History Go<\/title>/);
  assert.match(knowledge, /Min samling/);
  assert.match(knowledge, /js\/knowledgePage\.js/);
  assert.doesNotMatch(knowledge, /Klassisk kunnskapsprofil/);
  assert.match(classic, /location\.replace\(target\.href\)/);
  assert.match(classic, /knowledge\.html/);
});

test("Knowledge keeps language atlas, source and place provenance", () => {
  assert.match(knowledgeRuntime, /language_atlas/);
  assert.match(knowledgeRuntime, /language_lexicon/);
  assert.match(knowledgeRuntime, /atlas_provenance/);
  assert.match(knowledgeRuntime, /feature_evidence_id/);
  assert.match(knowledgeRuntime, /source_urls/);
  assert.match(knowledgeRuntime, /source_file/);
  assert.match(knowledgeRuntime, /collectionPlace/);
  assert.match(mapBridge, /HGMapView\?\.openPlace/);
  assert.match(mapBridge, /openPlaceCard/);
});

test("the collection hero owns identity, collection metrics and the three primary actions", () => {
  assert.match(profile, /data-personal-collection-hero="1"/);
  assert.match(profile, /id="hgPersonalProfileButton"[^>]*aria-haspopup="dialog"/);
  assert.match(profile, /id="profileName"/);
  assert.match(profile, /data-personal-avatar/);
  assert.doesNotMatch(profile, /data-(?:tab|panel)="meg"/);
  assert.match(profile, /data-collection-count="knowledge"/);
  assert.match(profile, /data-collection-count="people"/);
  assert.match(profile, /data-collection-count="badges"/);
  assert.match(profile, /data-collection-map/);
  assert.match(profile, /data-collection-aha-button/);
  assert.doesNotMatch(profile, /site-header[\s\S]{0,1600}id="profileCard"/);
});

test("Nylig samlet spans the four canonical collection object types", () => {
  assert.match(collectionRuntime, /Nylig samlet/);
  assert.match(collectionRuntime, /recentCard\("place"/);
  assert.match(collectionRuntime, /recentCard\("person"/);
  assert.match(collectionRuntime, /recentCard\("knowledge"/);
  assert.match(collectionRuntime, /recentCard\("badge"/);
  assert.match(collectionRuntime, /hg_groundhopper_stats_v1/);
  assert.match(collectionRuntime, /hg_knowledge_entries_v2/);
  assert.match(collectionRuntime, /people_collected/);
  assert.match(collectionRuntime, /merits_by_category/);
});

test("people and badges have filterable libraries with canonical object actions", () => {
  assert.match(profile, /id="peopleLibrary"/);
  assert.match(profile, /data-people-library-search/);
  assert.match(profile, /id="badgeLibrary"/);
  assert.match(profile, /data-badge-library-search/);
  assert.match(collectionRuntime, /data-person=/);
  assert.match(collectionRuntime, /data-badge-id=/);
  assert.match(collectionRuntime, /collectionPerson/);
  assert.match(collectionRuntime, /collectionBadge/);
});

test("canonical relation paths can include places, people, knowledge, subjects and earned badges", () => {
  assert.match(collectionRuntime, /explicitPlaceIds/);
  assert.match(collectionRuntime, /explicitPersonIds/);
  assert.match(collectionRuntime, /badgeForSubject/);
  assert.match(collectionRuntime, /data-node-kind="\$\{kind\}"/);
  assert.match(collectionRuntime, /collectionRelation/);
  assert.match(collectionRuntime, /Hver sti bruker bare eksplisitte/);
  // The explicit relationship feature may not infer connections from spatial proximity.
  // Explore uses the existing nearbyExploreToggle navigation control independently.
  const relationStart = collectionRuntime.indexOf("function explicitPlaceIds(");
  const relationEnd = collectionRuntime.indexOf("function renderGeography(", relationStart);
  assert.ok(relationStart >= 0 && relationEnd > relationStart);
  assert.doesNotMatch(collectionRuntime.slice(relationStart, relationEnd), /distance|nearest|nearby/i);
});

test("knowledge units expose every explicit place, related people and relationship exploration", () => {
  assert.match(knowledgeRuntime, /function entryPlaceIds/);
  assert.match(knowledgeRuntime, /function entryPersonIds/);
  assert.match(knowledgeRuntime, /placeIds\.map/);
  assert.match(knowledgeRuntime, /personIds\.map/);
  assert.match(knowledgeRuntime, /Utforsk sammenhenger/);
  assert.match(knowledgeRuntime, /focusRequestedEntry/);
});

test("the collection shows explicit geographic subtotals and uses the restrained gold map marker", () => {
  assert.match(profile, /id="collectionGeography"/);
  assert.match(collectionRuntime, /address\?\.city/);
  assert.match(collectionRuntime, /Uten områdemetadata/);
  assert.match(profileRuntime, /color: "#d8b24f"/);
  assert.doesNotMatch(profileRuntime.slice(profileRuntime.indexOf("function updateProfileMarkers"), profileRuntime.indexOf("function catColor")), /#ffd700|#f6c800/i);
});

test("AHA remains the existing History Go import boundary", () => {
  assert.match(collectionRuntime, /exportHistoryGoData/);
  assert.match(knowledgeRuntime, /exportHistoryGoData/);
  assert.match(aha, /HG_AHA_IMPORT_SCHEMA_VERSION = "aha_import_payload_v1"/);
  assert.match(aha, /hg_knowledge_entries_v2/);
  assert.doesNotMatch(collectionRuntime, /personal_collection.*export|profile_collection.*export/i);
  assert.doesNotMatch(knowledgeRuntime, /personal_collection.*export|profile_collection.*export/i);
});

test("Social Meet and privacy remain available as secondary profile functionality", () => {
  assert.match(profile, /data-tab="socialmeet"[^>]*>Social Meet/);
  assert.match(profile, /data-panel="socialmeet"/);
  assert.match(profile, /id="spotmeeting-inbox"/);
  assert.match(profile, /id="profileSettingsSocialMount"/);
  assert.match(profile, /id="social-privacy-settings"/);
  assert.match(profile, /window\.renderSpotmeetingInbox = renderSpotmeetingInbox/);
  assert.match(collectionRuntime, /\["socialmeet", "Social Meet"\]/);
});

test("the new personal surfaces use restrained History Go gold without turquoise or neon yellow", () => {
  assert.doesNotMatch(css, /#f6c800|#ffd700|rgba\(246\s*,\s*200\s*,\s*0/i);
  assert.doesNotMatch(css, /#a8d8c7|#78bca5|rgba\(168\s*,\s*216\s*,\s*199/i);
  assert.match(css, /--pc-accent:#d8b24f/);
  assert.match(css, /--kv2-accent:var\(--pc-accent\)/);
  assert.match(docs, /dempet, varm History Go-gull/i);
});

test("Spill uses one canonical tab key and keeps the independent game registry visible", () => {
  assert.match(profile, /data-tab="spill"[^>]*>Spill/);
  assert.match(profile, /data-panel="spill"><section class="profile-section profile-games-section"/);
  assert.match(profile, /class="profile-games-grid"/);
  assert.doesNotMatch(profile, /data-(?:tab|panel)="civication"/);
  assert.match(collectionRuntime, /\["spill", "Spill"\]/);
});


test("device-private profile fields never enter AHA export or readback", () => {
  const localPrivate = {"aha:account-a":{bio:"LOCAL_ONLY_A",photo:"data:image/jpeg;base64,PRIVATE",featured:["private"]},"aha:account-b":{bio:"LOCAL_ONLY_B"}};
  const initial = {version:2,nickname:"Explorer",color:"#123456",personal_by_owner:localPrivate};
  const values = new Map([["hg_user_profile_v1",JSON.stringify(initial)]]);
  const storage = {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
  const window = {dispatchEvent(){}};
  const context = vm.createContext({window,localStorage:storage,document:{currentScript:{getAttribute:()=>"1"},getElementById:()=>null},CustomEvent:class {},Event:class {},console});
  vm.runInContext(aha,context);
  window.HistoryGoAHAAuth.syncHistoryGoPayload = null;
  const payload = JSON.parse(window.exportHistoryGoData());
  assert.deepEqual(payload.local_profile,{version:2,nickname:"Explorer",color:"#123456"});
  assert(!JSON.stringify(payload).includes("LOCAL_ONLY"));
  const remote = {local_profile:{version:2,place:"Oslo",personal_by_owner:{"aha:account-a":{bio:"REMOTE_PRIVATE"}},photo:"REMOTE_PHOTO"}};
  assert.equal(window.HistoryGoAHAAuth.applyHistoryGoPayload(remote).ok,true);
  const restored = JSON.parse(storage.getItem("hg_user_profile_v1"));
  assert.deepEqual(restored.personal_by_owner,localPrivate);
  assert.equal(restored.place,"Oslo");
  assert.equal(restored.photo,undefined);
  assert(!storage.getItem("aha_import_payload_v1").includes("REMOTE_PRIVATE"));
  assert(!storage.getItem("aha_import_payload_v1").includes("REMOTE_PHOTO"));
  const cleaned = vm.runInContext('hgAhaShareableLocalProfile(hgAhaMerge({personal_by_owner:{legacy:{bio:"old"}},color:"#111111"},{nickname:"new"}))',context);
  assert.deepEqual(JSON.parse(JSON.stringify(cleaned)),{nickname:"new",color:"#111111"});
  assert.match(aha,/enrichedPayload\.local_profile = hgAhaShareableLocalProfile\(enrichedPayload\.local_profile\)/);
});
