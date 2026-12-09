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
21 eksakte Git-blobber fra #7626 er overført til eksisterende canonical sti bilder/kart/steder/. Alle 21 filnavn har én match i stedsmanifestet. Registerets candidates dokumenterer fil, kildecommit, blob og reviewstatus; approved er fortsatt tomt til geometri/identitet er godkjent. Lokal nyere bildepakke er ikke overført. Kartmotorens eksisterende område- og detaljmarkører er koblet til resolveren i kandidatens TS og begge runtimefiler. I tråd med #7626 prioriteres godkjent stedsillustrasjon i vanlig kartmodus fra zoom 15,8. Kategori-Badges og favorittmodus er egne valg. Eksisterende fallback uten godkjent logo er beholdt inntil kart-PR-ene samordnes. Ingen aktivering uten godkjent registeroppføring. Deterministisk buildparitet, reell nettleserkontroll (inkludert desktop WebGL-dobbelmarkør), nyere bildeoverføring og godkjenning gjenstår. PlaceCard-kandidaten bruker en separat transparent illustrasjon rett under tittelbildet, ikke inne i det pinnede bildet eller QuizCard. Ingen duplisering av binærfiler.

## Før merge
K3 (delt register og runtime-integrasjon); kontroller alle ID-er, original-/derivatintegritet, faktisk fildekning, kartets zoom og modus, reell PlaceCard-visning, stedsbytte, skjuling ved manglende bilde/bildefeil, sticky hero og QuizCard. Samordne #7779 og #7763 uten å overskrive dem. Kjør `node --test tests/place-map-logos.test.mjs` og relevante eksisterende nettlesertester, build og obligatoriske gates. Kjørbar kontroll og seksdimensjonal sluttvurdering gjenstår. Fysisk iPad og live-verifisering separate.

## Visuell kontroll 2026-12-08
Alle 21 gamle WebP-bilder fra #7626 er visuelt inspisert (9 skråmotiver, 9 fasademotiver, 3 ovenfra). Dette er ikke flyfotobasert godkjenning. Ingen blir aktivert på grunnlag av denne kontrollen. Nyere originaler i bildebiblioteket må overføres uten å forveksles med de eldre variantene. Den nye kontrakttesten krever samsvar mellom faktisk binærfil (Git blob SHA), canonical stedsfil, eksplisitt visuell godkjenning av samme blob og referanse før en approved-oppføring. #7790 har parallell kollisjonskontroll for karttekst; samordne med den før merge, ikke overskriv kartmotoren. 
