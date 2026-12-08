# Stedsillustrasjoner — felles kart / PlaceCard (integreringskandidat)

Oppgave #7784. Én godkjent illustrasjon per canonical Place-ID, samme bildekilde for kart og PlaceCard. Ingen kategori-Badge som erstatning. `data/places/map-logos.json` er et foreslått felles register; bare `approved` er aktivt. `HGPlaceMapLogos.load()` laster én gang og `get(placeId)` gir godkjent bildekilde eller null.

## Verifiserte Place-ID-er, ikke aktiverte bilder

| Sted | ID |
|---|---|
| Birkelunden | birkelunden |
| Sofienbergparken | sofienbergparken |
| Olaf Ryes plass | olaf_ryes_plass |
| Myraløkka | myralokka |
| Kuba-parken | kuba_parken |
| Beierbrua | beierbrua |
| Nedre Foss | nedre_foss |
| Sagene festivitetshus | sagene_festivitetshus |

BLÅ har to canonical poster, `bla` (subkultur) og `blaa` (musikk), identiske koordinater. Ikke slå sammen postene. Bestem eksplisitt om begge skal bruke samme illustrasjon før godkjenning. Birkelunden har to bildekandidater, velg én etter motivkontroll.

## Status
Registeret er bevisst tomt inntil faktiske godkjente WebP-filer er overført og kontrollert. Kartmotorens eksisterende område- og detaljmarkører er koblet til resolveren i kandidatens TS og begge runtimefiler. Illustrasjon prioriteres i Badge-modus fra zoom 15,8; favoritt- og prikkemodus beholdes. Ingen aktivering uten godkjent registeroppføring. Deterministisk buildparitet, reell nettleserkontroll og bildeoverføring gjenstår. PlaceCard-kandidaten bruker en separat transparent illustrasjon rett under tittelbildet, ikke inne i det pinnede bildet eller QuizCard. Ingen duplisering av binærfiler.

## Før merge
K3 (delt register og runtime-integrasjon); kontroller alle ID-er, original-/derivatintegritet, faktisk fildekning, kartets zoom og modus, reell PlaceCard-visning, stedsbytte, skjuling ved manglende bilde/bildefeil, sticky hero og QuizCard. Samordne #7779 og #7763 uten å overskrive dem. Kjør `node --test tests/place-map-logos.test.mjs` og relevante eksisterende nettlesertester, build og obligatoriske gates. Kjørbar kontroll og seksdimensjonal sluttvurdering gjenstår. Fysisk iPad og live-verifisering separate.
