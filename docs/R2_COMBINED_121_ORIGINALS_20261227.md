# R2 – 121 eksisterende bildefiler, byte for byte

Denne puljen er en avgrenset, offentlig speiling av allerede publiserte,
rettighetskontrollerte bildefiler. Den endrer **ingen originale filer**,
produksjons-URL-er, Pages-innhold, klientkode, bucket, domene eller CORS.
Opprinnelig kildecommit: `6df1e23be7dd46f5a87c8e06706ba3a0d8bb83df`. Nytt eksakt kontrollgrunnlag: `546ac7a44986749798e54d9b46fc59ff4d9ac1a5`.
Alle 121 bildeblobs, innholdsadresser, metadata, format og bytes er uendret; aktive kilde-/runtime-bånd og renderer er kontrollert på nytt.

| Gruppe | Antall | Eksakte bytes |
|---|---:|---:|
| People, Commons | 74 | 61 785 060 |
| People, egne redaksjonelle illustrasjoner | 17 | 11 633 300 |
| Stedssamlinger, Commons | 23 | 2 500 560 |
| Egen stedsillustrasjon | 7 | 880 060 |
| **Totalt** | **121** | **76 798 980** |

Alle innholdshasher og nøkler er unike og skiller seg fra tidligere
verifiserte 649 objekter og den klargjorte 96-puljen. "Original" betyr
den eksisterende publiserte kildefilens eksakte bytes, inkludert eldre
dokumenterte redaksjonelle tilpasninger. Ingen ny komprimering,
skalering, konvertering eller beskjæring er utført.

## Kildegrunnlag og sperrer

- People: 224 attribusjonsoppføringer utenfor tidligere speiling ble
  undersøkt. 178 hadde identiske metadata i aktiv runtime og register.
  Faktisk offentlig person-popup viste komplett kreditering for 169
  relevante Commons/egne kandidater. Etter kontroll av aktuell
  Commons-kilde, opphav, lisens, dokumentert modifikasjon eller identisk
  SHA-1 til kildeoriginal, eksplisitt egen illustrasjonslisens og
  canonical data, beholdes 91. Sceneweb, usikre rettigheter, manglende
  kreditering, uklare tilpasninger og hashduplikater holdes tilbake.
- 91 filer: aktiv runtime og kildeoriginal i GitHub, 182/182 eksakte
  offentlige Pages/raw-responser med byte-/SHA-256-kontroll. 17 egne
  illustrasjoner har dokumentert redaksjonell identitetskontroll,
  ikke-foto-merking og CC0/CC BY 4.0.
- 23 samlingsbilder og 7 egne stedsillustrasjoner har separat tidligere
  full kilde-, krediterings- og offentlig bytekontroll. Alle 90
  bilde-/eier-/runtime-blobs og begge renderere er uendret på denne
  kildecommiten. 23 samlingsbilder har 46/46 eksakte kilderesponser;
  7 illustrasjoner har 14/14. Konkurranseoppføringen Norway Cup holdes
  separat; flaggrekken er et selvstendig aktivt objekt med full kreditering.
- Manifestet låser eksakt kildecommit, renderer, attribusjonsregister,
  canonical kilde, aktiv runtime, SHA-256, antall bytes og format.
  Alle regressjoner feiler lukket. Ingen kilde eller rettighet antas.

## Kontroll og manuell speiling

K4 (avgrenset ekstern lagringsskriving). PR-kjøring gjør kun inventar,
rettighets-/kilde-/krediteringskontroll og test, uten R2-hemmeligheter.
Den manuelle jobben kjører bare ved `workflow_dispatch` på `main`,
i eksisterende beskyttet `r2-media`-miljø med lesetilgang til repo.
Samme eksisterende speilingsmotor bruker innholdsadressert nøkkel,
betinger opprettelse på manglende objekt (`If-None-Match: *`),
kontrollerer alle adresser før skriving, og verifiserer SHA-256,
MIME og bytes. Ingen overskriving, sletting eller synkronisering
av andre R2-objekter. Bevis fra den faktiske manuelle kjøringen
må kontrolleres separat; en grønn PR er ikke en R2-overføring.

Ingen flytting av produksjonsleveranser eller Pages-frigjøring er
godkjent gjennom denne puljen. Permanente distribusjons- og
fallback-porter holdes separat.
