import test from "node:test";
import assert from "node:assert/strict";
import { validateStoryDating } from "../dist/tools/lib/storyDating.mjs";
const cases = [
  {
    "year": 1900,
    "date": "1900",
    "ok": true
  },
  {
    "year": 0,
    "date": "0",
    "ok": true
  },
  {
    "year": -57,
    "date": "57 f.Kr.",
    "ok": true
  },
  {
    "year": null,
    "date": "",
    "ok": false
  },
  {
    "year": 1.2,
    "date": "",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "approximate",
      "label": "Kring 1160",
      "year": 1160
    },
    "date": "Kring 1160",
    "ok": true
  },
  {
    "year": null,
    "dating": {
      "kind": "range",
      "label": "410–560 e.Kr.",
      "start_year": 410,
      "end_year": 560
    },
    "date": "410–560 e.Kr.",
    "ok": true
  },
  {
    "year": null,
    "dating": {
      "kind": "range",
      "label": "Bronsealderen",
      "start_year": -1800,
      "end_year": -500
    },
    "date": "Bronsealderen",
    "ok": true
  },
  {
    "year": null,
    "dating": {
      "kind": "period",
      "label": "Bronsealderen"
    },
    "date": "Bronsealderen",
    "ok": true
  },
  {
    "year": null,
    "dating": {
      "kind": "age",
      "label": "Kring 1,5 milliardar år sidan",
      "years_ago": 1500000000
    },
    "date": "Kring 1,5 milliardar år sidan",
    "ok": true
  },
  {
    "year": 1160,
    "dating": {
      "kind": "approximate",
      "label": "Kring 1160",
      "year": 1160
    },
    "date": "Kring 1160",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "range",
      "label": "410–560",
      "start_year": 560,
      "end_year": 410
    },
    "date": "410–560",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "range",
      "label": "410–560",
      "start_year": 410
    },
    "date": "410–560",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "age",
      "label": "Gammal",
      "years_ago": -1
    },
    "date": "Gammal",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "age",
      "label": "Gammal",
      "years_ago": 1.5
    },
    "date": "Gammal",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "period",
      "label": " "
    },
    "date": " ",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "period",
      "label": "Bronsealderen"
    },
    "date": "Jernalderen",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "unknown",
      "label": "Ukjend"
    },
    "date": "Ukjend",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "period",
      "label": "Bronsealderen",
      "year": 123
    },
    "date": "Bronsealderen",
    "ok": false
  },
  {
    "year": null,
    "dating": null,
    "date": "",
    "ok": false
  },
  {
    "year": null,
    "dating": {
      "kind": "approximate",
      "label": "Kring 1160",
      "year": "1160"
    },
    "date": "Kring 1160",
    "ok": false
  },
{
  "year": null,
  "dating": {
    "kind": "unknown",
    "label": "Ukjend datering",
    "reason": "Registeret oppgjev ikkje alder."
  },
  "date": "Ukjend datering",
  "ok": true
},
{
  "year": null,
  "dating": {
    "kind": "unknown",
    "label": "Ukjend datering",
    "reason": " "
  },
  "date": "Ukjend datering",
  "ok": false
},
{
  "year": 1900,
  "dating": {
    "kind": "unknown",
    "label": "Ukjend datering",
    "reason": "Alder ukjend."
  },
  "date": "Ukjend datering",
  "ok": false
},
{
  "year": null,
  "dating": {
    "kind": "unknown",
    "label": "Ukjend datering",
    "reason": "Alder ukjend.",
    "year": 1900
  },
  "date": "Ukjend datering",
  "ok": false
},
{
  "year": null,
  "dating": {
    "kind": "unknown",
    "label": "Ukjend datering",
    "reason": "Alder ukjend."
  },
  "date": "1900",
  "ok": false
}
];
for (const [i, c] of cases.entries()) test("Story dating contract "+i, () => assert.equal(validateStoryDating(c.year,c.dating,c.date) === null,c.ok));
