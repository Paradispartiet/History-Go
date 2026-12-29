# Criciúma – Mirante Realdo Santos Guglielmi: føderalt prosjektbelegg, 29.12.2026

**Evidensundersøkelse, ikke nytt kartpunkt.** Eksisterende ugyldig koordinatstatus, lat/lon, radius 90 m, fysisk besøkslås og GPS forblir urørt i denne dokumentasjonsendringen.

## Uavhengig føderal identitet

Den offentlige [Obrasgov-dokumentasjonen](https://api-publica.obrasgov.gestao.gov.br/obras/docs) beskriver prosjekt-, utførelses- og geometriendepunktene. Faktisk prosjektoppslag med navnefilter Mirante og delstat Santa Catarina ga 27 treff, der bare ett matchet bygging av utsiktstårn i Criciúma. [Prosjekt 34259.42-18](https://api-publica.obrasgov.gestao.gov.br/obras/projeto-investimento?id_projeto_investimento=34259.42-18) oppgir CR 874876/2018, Ministério do Turismo og Município de Criciúma, og status Concluída. [Utførelsesposten](https://api-publica.obrasgov.gestao.gov.br/obras/execucao-fisica?id_projeto_investimento=34259.42-18&tamanho_da_pagina=50) oppgir 100 % fysisk utførelse og siste oppdatering 23.12.2026. Det er prosjektstatus, ikke bekreftet løpende åpning eller besøksadgang.

[Geometriposten 568104](https://api-publica.obrasgov.gestao.gov.br/obras/geometria?id_projeto_investimento=34259.42-18&incluir_geometria_wkt=true&tamanho_da_pagina=50) er et enkelt punkt, kildeart Par de Lat/Long, kommune IBGE 4204608. Den dokumenterer et føderalt prosjektanker – ikke en oppmålt tårnsøyle, bygningens sentrum eller publikumsinngang.

## Uavhengig kart- og visuell kontroll

| Kilde | Rolle og avstand |
|---|---|
| Føderal geometripost 568104 | Prosjektpunkt 24,19 m fra den navngitte tårnnoden. Det ugyldige gamle punktet er 274,43 m unna. |
| [OSM node 12834858011 v2](https://www.openstreetmap.org/node/12834858011) | Navngitt utsiktstårn, tagget man_made=tower og tower:type=observation. Det ugyldige gamle punktet er 266,81 m unna. © OpenStreetMap-bidragsytere (ODbL). |
| [OSM way 440383678 v4](https://www.openstreetmap.org/way/440383678) | Navngir det tilstøtende astronomiske parkanlegget, ikke utsiktstårnet. Ikke bruk parkomrisset som tårnpolygon. |

Den faktiske Esri z18-mosaikken viser det sammenhengende rampe- og utsiktsanlegget, rund plattform, nabobygningen, kjørebanen og den røde domen på den andre siden. Det føderale prosjektpunktet ligger ved den øvre tilkomsten til anlegget, mens den navngitte OSM-noden ligger på den sammenhengende utsiktsstrukturen. Ingen av punktene er alene bevist som oppmålt tårnsentrum eller publikumsinngang. Høyere z19/z20-bilder var plassholdere, ikke bedre dokumentasjon. [4oitos dokumentasjon av åpningen](https://www.4oito.com.br/noticia/98-anos-de-emancipacao-politico-administrativa-criciuma-entrega-grandes-obras-aos-moradores-72168) og [HN Notícias' presentasjon av byparkene](https://hnnoticias.com.br/colunas/criciuma-a-cidade-dos-parques/) gir uavhengig gjenkjenning av tårnet, rampen og observasjonsdekkene. Flyfoto eller skråfoto er ikke oppmåling, og opptaksdato for satellittflaten er ukjent. Ingen referansefotografier eller satellittpiksler publiseres her.

Den historiske kommunale kunngjøringen for [konkurranse 317/PMC/2019, prosess 567060](https://apoio.criciuma.sc.gov.br/files/doe-2317-20-09-2019.pdf#page=59) lenker til CR 874876/2018. [Kontrakt 357/PMC/2019](https://apoio.criciuma.sc.gov.br/files/doe-2371-09-12-2019.pdf#page=18) gjelder det samme tårnet. Disse PDF-ene er indeksbelagt; direkte nedlasting svarte 503. Bruk det faktiske føderale oppslaget for identiteten, ikke et påstått kontrollert prosjektdokument.

Kontrollert med direkte HTTP 200 29.12.2026: OpenAPI SHA-256 187589ccb8db2161076ab150dcd224a9d2464a928efff61cc21b17098ef68f32; eksakt prosjektoppslag SHA-256 d4bd141da623b767e183ec786a9563f2f54e8daba442486ed997617723364ce5, filtrert prosjektspørring SHA-256 50f42a2a09a84c2dc1f4a055058a6d370c3b2d2eff5340a5ba38145eee95e49e; geometri SHA-256 3c20466242d8aed6368f46f60532c5b5fe9e0ac9a9bebc23efcf7b6bd608ab86; utførelse SHA-256 83062d5848cd1654b8336b82c27b1d8a223036858de48169f32c4c88be980cbb. Navngitte OSM-objekter ble hentet direkte fra API. Fire fotografiske referanser og ni z18-bildetiles ble kontrollert som research, ikke som gjenbrukbare illustrasjoner.

**Beslutning:** Føderalt prosjekt og navngitt OSM-tårn samstemmer på anleggsnivå. Kartpunktet er fremdeles HOLD, til presis objektrelasjon og kildekontrakt kan oppfylles uten fysisk adgang eller GPS-endring. Ingen koordinatgjennomsnitt, radiusendring, oppdiktet tårnpolygon eller inngang. Dette nye beviset kan brukes ved videre koordinatvask, men endrer ikke eksisterende markør.
