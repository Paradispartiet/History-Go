// Resolve the authored social places exactly as the city map does. Do not
// manufacture place rows from snapshot IDs: that would accept broken links.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "../..");
const sourcePaths = [
  "by/oslo/places/vigelandsparken.json",
  "by/oslo/places/st_hanshaugen_park.json",
  "by/oslo/places/deichman_bjorvika.json",
  "litteratur/oslo/places_litteratur/deichman_grunerlokka.json",
  "historie/oslo/places/frognerseteren.json",
  "naeringsliv/oslo/places_naeringsliv_oslo_oppdag_kvadraturen_batch_02/cafe_engebret.json",
  "film_tv/oslo/cinemateket_oslo.json",
  "kunst/oslo/places_kunst/munch_museet.json",
  "scenekunst/oslo/places_scenekunst/oslo_nye_teater_hovedscenen.json",
  "scenekunst/oslo/places_scenekunst/operahuset.json",
  "sport/europa/norway/oslo_sport/jordal_amfi.json",
];

function loadSocialLocations(engine, phaseLocations) {
  const window = {};
  const source = fs.readFileSync(path.join(root, "js/Civication/systems/CivicationSocialPlaceResolver.js"), "utf8");
  vm.runInNewContext(source, { window });
  const socialPlaces = sourcePaths.map((file) => {
    const place = JSON.parse(fs.readFileSync(path.join(root, "data/places", file), "utf8"));
    const resolved = window.CivicationSocialPlaceResolver.buildSocialPlaceFromPlace(place.place || place);
    assert.ok(resolved, "Canonical social place not resolved: " + file);
    return resolved;
  });
  return engine.mergeSocialPlacesIntoLocations(phaseLocations, socialPlaces);
}

module.exports = { loadSocialLocations };
