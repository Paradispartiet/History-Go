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
21 eksakte Git-blobber fra #7626 er overført til eksisterende canonical sti bilder/kart/steder/. Alle 21 filnavn har én match i stedsmanifestet. Registerets candidates dokumenterer fil, kildecommit, blob og reviewstatus; approved er fortsatt tomt til geometri/identitet er godkjent. Lokal nyere bildepakke er ikke overført. Kartmotorens eksisterende område- og detaljmarkører er koblet til resolveren i kandidatens TS og begge runtimefiler. I tråd med #7626 prioriteres godkjent stedsillustrasjon i vanlig kartmodus fra zoom 15,8. Kategori-Badges og favorittmodus er egne valg. Eksisterende fallback uten godkjent logo er beholdt inntil kart-PR-ene samordnes. Ingen aktivering uten godkjent registeroppføring. Deterministisk buildparitet, reell nettleserkontroll (inkludert desktop WebGL-dobbelmarkør), nyere bildeoverføring og godkjenning gjenstår. PlaceCard plasserer den separate transparente, godkjente stedsillustrasjonen i normal leseflyt umiddelbart etter den eksisterende «Om stedet»-teksten, inne i Om-seksjonens visningsområde, i en kompakt sentrert flate som ikke overlapper QuizCard/frontbildet. Ingen fallback under fotografiet eller i tittelraden. Badges og Personer forblir på fotografiet; illustrasjonen klippes ikke av sticky-fotorammen og ruller sammen med resten av stedskortet. Manglende eller feilslått bilde gir ingen tom visningsflate. Kartillustrasjonen er ikke et QuizCard- eller fotomotiv. Ingen duplisering av binærfiler.

## Før merge
K3 (delt register og runtime-integrasjon); kontroller alle ID-er, original-/derivatintegritet, faktisk fildekning, kartets zoom og modus, reell PlaceCard-visning, stedsbytte, skjuling ved manglende bilde/bildefeil, sticky hero og QuizCard. Samordne #7779 og #7763 uten å overskrive dem. Kjør `node --test tests/place-map-logos.test.mjs` og relevante eksisterende nettlesertester, build og obligatoriske gates. Kjørbar kontroll og seksdimensjonal sluttvurdering gjenstår. Fysisk iPad og live-verifisering separate.

## Visuell kontroll 2026-12-08
Alle 21 gamle WebP-bilder fra #7626 er visuelt inspisert (9 skråmotiver, 9 fasademotiver, 3 ovenfra). Dette er ikke flyfotobasert godkjenning. Ingen blir aktivert på grunnlag av denne kontrollen. Nyere originaler i bildebiblioteket må overføres uten å forveksles med de eldre variantene. Den nye kontrakttesten krever samsvar mellom faktisk binærfil (Git blob SHA), canonical stedsfil, eksplisitt visuell godkjenning av samme blob og referanse før en approved-oppføring. #7790 har parallell kollisjonskontroll for karttekst; samordne med den før merge, ikke overskriv kartmotoren.

## Hurtigløp for bildearkivering

Vedtatt 2026-12-09. Dette gjelder ordinær innlegging av kartillustrasjoner, ikke opprettelse eller fullproduksjon av canonical Places, endring av koordinater, aktivering av nye motiver eller runtime-endringer.

### Arkivering (K1)

1. Lagre originalen i History GO/Kartlogoer og lag en transparent, karttilpasset WebP (normalt 512 px på lengste side). Behold alle tidligere varianter og gi hver ny variant et entydig filnavn og variant-ID.
2. Overfør WebP til `bilder/kart/steder/` på GitHub umiddelbart og registrer den i `data/places/map-logos.json`. Behold originalens proveniens, dimensjoner og hash samt WebP-hash, Git-blob og filstørrelse. Bruk korrekt canonical Place-ID og filsti; hvis identiteten ikke er løst, behold null-ID med eksplisitt reviewbehov. Nye uavklarte varianter skal være inaktive: aldri legg dem i `approved`.
3. Kjør bare nødvendige, målrettede arkivkontroller:
   - Filintegritet: gyldig WebP, riktig dimensjon og alfakanal, samsvarende hash/Git-blob.
   - Registerintegritet: entydig variant og sti, riktig stedsidentitet eller eksplisitt uavklart ID, ingen overskriving/sletting eller utilsiktet aktivering. Sjekk diff og final-head/base; bruk eksisterende målrettet kartlogokontrakt der relevant.
   - Merge og verifisering: merge etter relevante obligatoriske gates, og les tilbake bilde og register fra main. Bekreft identisk Git-blob før neste sted påbegynnes. Rapporter merge og eventuell produksjonskontroll separat.
4. Gjennomfør én samlet relevant kontroll for stedets bildepakke. Ikke start ekstra Fagverk-, quiz-, Knowledge-, PlaceCard- eller full nettleserregresjon når kun inaktive bildevarianter og tilhørende metadata endres. Ikke start dupliserte CI-kjøringer.
5. Dersom eksisterende bred CI er obligatorisk eller automatisk trigget, skal den ikke omgås. En eventuell smalere CI-ruting er en egen endring som må bevare eksisterende kontrakter, stabile obligatoriske sluttsignaler og negativ-/avbruddskontroller etter `docs/COMMON_CONTROL_STANDARD_V1.md`. Denne dokumentasjonsregelen endrer ikke workflows eller branch protection.

### Aktivering (separat port)

Faglig, historisk og geometrisk kontroll skjer før en variant legges i `approved`, ikke som forutsetning for å bevare den i arkivet. Verifiser eksakt motiv, riktig Place-ID og godkjent Git-blob mot dokumenterte referanser. Ved kart-/runtime-endringer gjelder relevante visnings- og regresjonskontroller. Inaktiv arkivering skal aldri tolkes som faglig godkjenning eller live-aktivering. Ukjent geometri, manglende sted eller svakt motiv dokumenteres uten å blokkere arkiveringen. Ikke generer nye varianter bare for å fylle antall; gjenbruk godkjent eksisterende motiv.

