# Criciúma: ny historisk vektorkilde for Morro do Céu

**HOLD – ingen kartaktivering, koordinatendring, GPS, radius, rute, fysisk adgang eller digital åpning.** Oppfølger til [historiske APA-kart](criciuma-apa-historical-zoning-evidence-2026-12-31.md). Det tidligere parkområdet er ikke det samme som et nåværende besøkspunkt, og de tre APA-ene må ikke blandes med den tidligere parken.

## Faktisk vektorfunn

[IFFSC/FURB – FlorestaSC, Unidades de Conservação](https://monitora.furb.br/layers/geonode:ucs_sc/metadata_detail), publisert 26.09.2023, er et sekundært, samlet vektordatasett fra flere institusjoner. Datasettet har ikke spesifisert lisens. Originalgeometrien er derfor kun undersøkt som kildemateriale og gjengis ikke her. Metadata beskriver et samlet datasett laget i 2023 og ikke en oppmåling av hver grense i 2023.

Den faktiske WFS-tjenesten https://monitora.furb.br/geoserver/ows returnerte én kommunal/alias-match i EPSG:32722: `geonode:ucs_sc`, feature `ucs_sc.131`, Parque Natural Municipal Morro do Céu, Criciúma, opprettelseslov 5.207 av 26.08.2008. Oppgitt kilde er CNUC (kildeår 2023), [registerkart](https://cnuc.mma.gov.br/map). Registrert areal er 83,58 ha, beregnet areal 85,1003 ha. Polygonet har seks hjørner (utelatt lukningspunkt). Samme objekt ble funnet i en separat geografisk spørring mot samme datakilde i EPSG:4326. Navnefeltene har tegnkodingsfeil i tjenestens svar; navn normalisert mot opprettelsesloven og kjent sted. Omprojisert geometri samsvarer med den første WFS-leveransen; forskjellen i ytterkant er mindre enn én millimeter, hvilket kun viser numerisk samsvar mellom tjenestens to leveranser.

**Kildekonflikt:** Den kommunale [opphevelsesloven 7.844/2021](https://apoio.criciuma.sc.gov.br/files/doe-2664-17-02-2021.pdf), art. 3, opphever lov 5.207/2008; [MPSC 03.05.2022](https://documentos.mpsc.mp.br/portal/Conteudo/publicacoes/do_mpsc_2022-05-03.pdf) s.14 bekrefter opphevelseskonteksten. At FURB-sammenstillingen fra 2023 fortsatt har den tidligere registreringen er ikke dokumentasjon på gjenopprettet varig vern eller offentlig tilgang. Nyere kommunale sonehenvisninger er en annen type dokumentasjon.

## Sammenligning med UNESC-planen fra 2011

De ti historiske SAD69/UTM22S-punktene fra [forvaltningsplanens PDF-side 14](https://repositorio.unesc.net/server/api/core/bitstreams/50286755-3e52-4efb-9775-3e10a2747f5d/content) er omregnet til WGS84/UTM22S (EPSG:32722). Pyproj 3.7.2 valgte SAD69 to WGS 84 (16), oppgitt transformasjonsnøyaktighet 5 meter; Shapely 2.1.2 beregnet følgende diagnostikk:

| Beregning | Resultat |
| --- | ---: |
| 2011 – enkelt polygon fra ti trykte punkter | 71,26 ha |
| FURB/CNUC-sammenstilling – seks hjørner | 85,10 ha |
| Overlapp | 68,56 ha |
| Andel av 2011-polygonet innen FURB-polygonet | 96,21 % |
| Andel av FURB-polygonet innen 2011-polygonet | 80,56 % |
| Hausdorff-avstand mellom omriss | ca. 227 m |
| Eldre markør – innen begge polygoner | Ja |
| Avstand til ytterkant, 2011 / FURB | ca. 95 m / 173 m |

Dette dokumenterer at den gamle markøren var lokalisert i et historisk parkareal, men kildene er ikke selvstendige juridiske bevis på gjeldende grense. Overlappsberegningen er en kildekritisk diagnose, ikke et nytt kartpunkt eller tillatelse til besøk.

## Kontroll mot nåværende føderalt register

[Føderalt CNUC WFS](https://cnuc-mapserv.mma.gov.br/cgi-bin/mapserv), tjenestetype `ms:ucs_selected`, deklarerer EPSG:4674 som standard. Direkte bbox med bredt utsnitt (lat/lon) −28,85, −49,60, −28,54, −49,18 ga tre treff med navn Xokleng, Aguaí og Baleia Franca – ingen av de fire Criciúma-målene. Geografisk treff innebærer ikke kommunenavn, lovfesting eller adgang. Navne-/kommunefilter med Crici, Cechinel, Albino, Repouso, Casagrande og Morro do Céu returnerte ingen poster (antall totale treff ikke oppgitt). Separat Criciúma-kommunefilter returnerte også null. Positiv navnekontroll på Xokleng returnerte nøyaktig én korrekt post; en separat positiv kommunekontroll på Nova Veneza fikk tidsavbrudd, så kommune-feltets negative resultat er ikke alene uttømmende. Dette er en negativ kjøring mot disse registrene, **ikke** et bevis på at lovbeskyttelsen til de tre APA-ene er opphevet. State IMA [CNUC-lagkatalog 188](https://geo.ima.sc.gov.br/server/rest/services/Hosted/%C3%81reas_Protegidas/FeatureServer/layers) viser lagmetadata, men faktiske FeatureServer/MapServer-forespørsler returnerte HTTP 404 HTML; det er en separat teknisk kildebegrensning.

## Kildekvitteringer

Alle følgende hentinger er datert 31.12.2026; SHA-256 er et avtrykk av mottatt kildesvar, ikke en rettsvirkning.

| Kilde | HTTP | Byte | SHA-256 |
| --- | ---: | ---: | --- |
| FURB metadata | 200 | 36369 | a508c809dc230b9c9817e9fc28a083013764cdedeec8935ad78a98c81efa16df |
| FURB kommunal/alias, EPSG32722 | 200 | 1454 | 09ce3404f7c38c5aba401eb8ac9693c991efd8a0e9585f83af90da15d8374638 |
| FURB bbox, EPSG4326 | 200 | 194017 | cc347eedca0729c9a503988a37388f8ce95a7f707373b114561a568ff49b8696 |
| Føderalt CNUC bbox | 200 | 280301 | 25a10f2efc6b563e27c782d47afd2b39c366fc68c7663d0d8af62763b18f3ab0 |
| Føderalt CNUC navn/kommune | 200 | 828 | 1cbddeefd233961d8a5bb5dd0139d46a5ae2f79af4848098c7fbaa9a2c7df8db |
| Føderalt CNUC Criciúma alene | 200 | 828 | 9eb1f5315063773bc2b5d453f539aaf98ac4fd3bfbc18bcc5e2e6009e8c8462f |
| Føderalt CNUC positiv Xokleng-navnekontroll | 200 | 3559 | 7927c829739165e14f8825b8f395ea36b5639760213bf8e570f048c89ec948d4 |
| IMA MapServer lag 188 | 404 | 94347 | 24119bbaf7d486aff62c903082938904658785770840bb73f7e575c0057ea13a |

Kildemodellen, kommuneloven, overordnet rettslig status, nøyaktig geometri, offentlig adgang og spillbesøk må fortsatt behandles separat. Ingen publisering av kildegeometri, ingen koordinatendring.
