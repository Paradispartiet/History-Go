import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";

const read = p => JSON.parse(fs.readFileSync(p, "utf8"));
const id = "ingvar_ambjornsen";
const photo = "bilder/kort/people/ingvar_ambjornsen.jpg";
const source = read("data/people/litteratur/oslo/people_litteratur_oslo.json");

test("Ingvar Ambjørnsen uses the original, credited CC BY-SA photograph", () => {
  const p = source.find(row => row.id === id);
  assert.equal(source.filter(row => row.id === id).length, 1);
  assert.equal(p.wikidataId, "Q706658");
  assert.equal(p.image, photo);
  assert.equal(p.cardImage, photo);
  assert.equal(p.imageMeta.creator, "Jarle Vines");
  assert.match(p.imageMeta.credit, /Jarle Vines/);
  assert.equal(p.imageMeta.license, "CC BY-SA 3.0");
  assert.equal(p.imageMeta.licenseUrl, "https://creativecommons.org/licenses/by-sa/3.0/");
  assert.equal(p.imageMeta.sourcePage, "https://commons.wikimedia.org/wiki/File:Ingvar_Ambj%C3%B8rnsen.jpg");
  assert.equal(createHash("sha1").update(fs.readFileSync(photo)).digest("hex"), "263f8fabb2f95d81b03161d5b52852f63e16070a");
  const attributed = read("data/people/people_image_attributions.json").filter(row => row.personId === id);
  assert.equal(attributed.length, 1);
  assert.equal(attributed[0].file, photo);
  assert.equal(attributed[0].credit, p.imageMeta.credit);
  assert.equal(attributed[0].licenseUrl, p.imageMeta.licenseUrl);
});

test("History Go and Civication consume the same restored identity, not a second record", () => {
  const p = source.find(row => row.id === id);
  const shards = read("data/runtime/people-all.json").files.flatMap(read);
  const inRuntime = shards.filter(row => row.id === id);
  const inPlace = read("data/runtime/place-open/deichman_grunerlokka.json").people.filter(row => row.id === id);
  assert.equal(inRuntime.length, 1);
  assert.equal(inPlace.length, 1);
  for (const item of [...inRuntime, ...inPlace]) {
    assert.equal(item.image, photo);
    assert.equal(item.cardImage, photo);
    assert.deepEqual(item.imageMeta, p.imageMeta);
  }
  const index = read("data/Civication/historyPeople_index.json");
  const matches = Object.values(index.categories || index).filter(Array.isArray).flat().filter(row => row.id === id);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].image, photo);
  assert.equal(matches[0].cardImage, photo);
  assert.equal(matches[0].placeId, p.placeId);
});
