# Lisboa – Hipódromo do Campo Grande: ny kilde- og motivkontroll (K1, inaktiv)

2. januar 2027. **HOLD for digital aktivering.** Denne pakken dokumenterer et selvstendig, kildebelagt kartpunktforslag og arkiverer en ny original illustrasjonsvariant. Den endrer ikke canonical lat/lon/r, besøk, GPS, quiz, eksisterende V1 eller godkjente illustrasjoner.

## Sted og geometri

Sociedade Hípica Portuguesa [beskriver Campo Eng.º Moniz Galvão](https://sociedadehipica.pt/) som sin gressbane med en murt tribune. [FEI-programmet 2025, V2](https://www.fep.pt/Portals/0/Ficheiros/Disciplinas/Obst%C3%A1culos/2025/DS%20DEF%20CSI%20Lisbon%2022-25%20May%202025%20V2.pdf?ver=TW51EnOJSd4_CIgxcbPU1g%3D%3D) identifiserer den navngitte konkurransebanen som gress, 130 × 70 m; [FEI-programmet 2026, V2](https://www.fep.pt/Portals/0/Ficheiros/Disciplinas/Obst%C3%A1culos/2026/DS%20DEF%20CSIO%20Lisbon%2021-24%20May%202026%20V2.pdf?ver=uc8ToyCqtCu-ejgkbeyAaA%3D%3D) angir samme dimensjoner for Main Arena. Dette er den rektangulære konkurransebanen, ikke en oval veddeløpsbane, den andre treningsbanen, klubbbygningen eller hele institusjonsområdet.

Kommunens offentlige [Desporto_Instalacoes, lag 0](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Desporto_Instalacoes/FeatureServer/0) returnerer fire nøyaktig navngitte poster for Hipódromo do Campo Grande, Avenida Professor Gama Pinto, 1600-008, Alvalade (informasjonsdato 26.08.2016). I separat [Desporto_EntidadesDesportivas, lag 0](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Desporto_EntidadesDesportivas/FeatureServer/0) står Sociedade Hípica Portuguesa, OBJECTID 933. Dette er en egen institusjonsmarkør, ikke banens punkt.

[OSM way 95109618 v4](https://www.openstreetmap.org/way/95109618) er eksplisitt navngitt Hipódromo do Campo Grande, `leisure=pitch`, `sport=equestrian`. De fire hjørnene gir omtrentlig ytterflate 10 852 m², lengste side 131,9 m og korte side 82,3 m (ytteravgrensning, ikke det samme som konkurranseflaten). Aktuell faktisk satellittvisning z20 viser samme grønt rektangel, lang lav brunlig overbygning mot vestsiden, liten grønn-taket paviljong på østsiden, grus-/sandflate utenfor og uregelmessige trær. De navngitte OSM-hjørnene samsvarer visuelt med arenaens avgrensning. Kartfliser er kun undersøkt; ingen kildepiksler redistribueres. Faktisk mottatt 5 × 5 flismosaikk (z20, x497604–497608, y401650–401654) har SHA-256 `7c90611d437b9d66064fa5bc6d4c80e79d09216c903795bfdd296a1b703b21e0`; flisbildene er ikke publisert.

| Kilde / hvilket objekt | Koordinat WGS84 | Avstand fra CML 3565 | Innenfor navngitt banepolygon |
|---|---|---:|---|
| CML Instalações OBJECTID 3565 | 38.7570403671, -9.1602756598 | 0 m | Ja |
| OSM 95109618, beregnet sentrum | 38.7570044602, -9.1602705675 | 4,02 m | Ja |
| FEI CSIO 2026 arrangementsangivelse | 38.756620, -9.160160 | 47,81 m | Ja |
| FEI CSIO 2025 arrangementsangivelse | 38.756900, -9.159550 | 64,83 m | Nei, 6,85 m fra kanten |
| CML Instalações 3566 (annen flate) | 38.7573062320, -9.1588973812 | 123,11 m | Nei |
| CML Instalações 3567 (annen flate) | 38.7576669333, -9.1612518754 | 109,63 m | Nei |
| CML Instalações 3568 (annen flate) | 38.7566605695, -9.1585699861 | 153,81 m | Nei |
| CML Entidades 933 (SHP) | 38.7567855287, -9.1609318496 | 63,56 m | Nei |
| History Go eksisterende canonical | 38.759600, -9.155100 | 531,43 m | Nei, 491,62 m fra kanten |

CML 3565 ligger ca. 39,50 m innenfor navngitt OSM-bane, sammenfaller i praksis med det uavhengige polygonsentrum og ligger på gressbanen i faktisk satellittvisning. FEI 2026 vender også tilbake til selve banen og har forskjellig rolle som arrangementsangivelse. Anbefalt **digitalt kartpunkt** etter særskilt godkjenning er CML 3565, **38.757040, -9.160276**. Ingen av kildene beviser en fysisk besøksinngang eller en allmenn adgang til konkurranseområdet. En korrigering av digital kartplassering er derfor ikke en endring av canonical GPS lat/lon/r=350 eller besøksmotoren. Beregninger i lokal tangentprojeksjon, tilnærmet – ikke oppmåling. Eksakt canonical blob ved kontroll c968e2f93e59cbfec0e8c46a85031893286a23a7: `caf160613ec80ac6ca4bcedbd6967f1919a48d89`; ingen eksisterende separat mapDisplayCoordinate.

## Ny inaktiv kartillustrasjon V2

V2 er en original KI-generert redaksjonell History Go-miniatyr – **illustrasjon, ikke fotografi**. Egen tidligere prosjektvariant V1 ble brukt som stilgrunnlag; faktiske bilde-/kartkilder ble kun undersøkt og omformet til beskrivende formfakta. Ingen kildepiksler, logoer eller skilt er kopiert. V2 viser avlang rektangulær gressbane, lang lav murtribune med dempet brunlig tak, liten grønn-taket paviljong på motsatt side, uregelmessige brede trekroner og få representative, flyttbare hinder. Det er en forenklet formrepresentasjon, ikke oppmålt arkitektur eller påstand om nøyaktig arrangementsoppsett. Første utkast ble holdt tilbake fordi vegetasjon berørte bildekanten; den valgte versjonen har klar, transparent kant rundt hele motivet. V1 bevares uendret, også inaktiv.

- Uendret valgt original PNG: 1448 × 1086 RGBA, 1 767 082 byte, SHA-256 `d5302144b5665dcc77fb2513e051e97745ea8a2e62f64b201819488951a8556d`. Originalen er separat sikret, eksakt checksum bekreftet.
- Separat normal kartderivat: 512 × 384 RGBA WebP, 154 074 byte, SHA-256 `324422fdc86441864bdc006ed8d3f751fad7202a456482646ae824809de88361`, Git blob `4a820d9a12cfcec22791fb6e2ac9fe366a091d70`. Lossless encoding; dekodede RGBA-piksler er identiske med den separat nedskalerte kartvarianten. Originalen er ikke komprimert eller overskrevet.
- Transparens: alpha 0–255; ved alpha>12 er avgrensning (22,23,488,344) av 512×384. Kontrollert visuelt 40/56/64/80/96/128 px på lys, grønn og mørk kartbakgrunn; lesbar grønn flate og kontrast mellom tribune og paviljong, ingen avkuttede bygg.
- Ingen endring av `approved`; ny variant i intake-registeret med `approved:false` og `visualReview.approved:false`. Faglig/visuell plassering og særskilt digital beslutning før eventuell aktivering. Ingen kildefoto eller kartflis legges inn.

## Kildekvitteringer

| Direkte kontroll | HTTP | Byte | SHA-256 |
|---|---:|---:|---|
| FEP 2025 V2 PDF | 200 | 369 697 | `2d5c0a71054dae22f7e9c1b6b3a16cfea167d6c5bd761c87fb7cf633201ad153` |
| FEP 2026 V2 PDF | 200 | 492 200 | `2eb585b07eb5f07007c64784e3b1a14657c63125245375b869144b10ec5f366f` |
| CML Instalações query | 200 | 2 191 | `ba38064d17c39cb882e4843897b4335966e60a17a8d7ed03e9a5f5b00f3c544b` |
| CML Entidades query | 200 | 1 363 | `dc871c02fa0384d7d93930eb632417c48b434bb3052db393968e4f1cdaa2a029` |
| OSM map JSON bbox -9.163,38.754,-9.155,38.760 | 200 | 3 701 347 | `92e339b466979b8a98d77275f06d1deda1710f8b2e8e6d12876569c57644565c` |
| SHP hovedside | 200 | 244 308 | `5d471083850b4f7f3dd9d3f4f047a5b603aada7e8c9128301d2527e64dc06f2b` |

CML GET filter i begge lag: `UPPER(DESIGNACAO) LIKE '%HÍPICA%' OR UPPER(DESIGNACAO) LIKE '%HIPICA%' OR UPPER(DESIGNACAO) LIKE '%HIPÓDROMO%' OR UPPER(DESIGNACAO) LIKE '%HIPODROMO%' OR UPPER(MORADA) LIKE '%HIPÓDROMO%'`; `outFields=OBJECTID,DESIGNACAO,MORADA,CODIGOPOSTAL,FREGUESIA,DATA_INF`, `returnGeometry=true`, `outSR=4326`. Ingen person- eller kontaktdata er hentet fra de kommunale lagene. De offisielle arrangementsdokumentene er benyttet kun til stedsnavn, bane og koordinater. Ingen rutebeskrivelse eller adgangsrett videreføres.
