# Lisboa – MAC/CCB: museumsmålepunkt og museumsmodul (K0)

Kontrollert 31.12.2026. Sted `lisbon_mac_ccb_berardo`, kun kildegrunnlag. Dette er **ikke** godkjenning av kartplassering, fysisk besøksanker, inngang, rute eller GPS.

## Identitet og institusjon

Museets [egen nettside](https://www.ccb.pt/macccb/) og [Visit Lisboa](https://www.visitlisboa.com/pt-pt/locais/mac-ccb-museu-de-arte-contemporanea-e-centro-de-arquitetura) bekrefter at MAC/CCB er museet i Centro Cultural de Belém, Praça do Império. Visit Lisboa sin faktiske JSON-LD navngir museet, adresse og offisielt nettsted, men inneholder ingen koordinater. [CCBs institusjonshistorie](https://www.ccb.pt/sobreoccb/) skiller de tre ferdigbygde modulene: konferanser, forestillinger og utstillinger. Sistnevnte huset Museu Coleção Berardo frem til 2022; MAC/CCB er dagens museumsidentitet. [Praça CCB](https://www.ccb.pt/visitar/praca-ccb/) ligger mellom forestillingssenteret og kunstmuseet. Den faktiske [CCB-plantegningen i Mercado-reglementet, side 7](https://www.ccb.pt/wp-content/uploads/2026/02/RegulamentoMercado2026_v6fevereiro_mobile.pdf#page=7) ble lest visuelt og skiller museet fra konferansedelen. Den er skjematisk, ikke innmålt.

## To kildepunkter som ikke er samme punkt

| Referanse | Rolle og kontroll | Lat/lon, WGS84 | Avstand fra dagens History Go-punkt |
|---|---|---|---|
| History Go | Eksisterende canonical `lat/lon`, r = 100 m, ingen separat mapDisplayCoordinate | 38.6967000, -9.2069000 | – |
| OSM node 1204384734 v15 | Navngitt «Museu de Arte Contemporânea MAC/CCB», old_name Berardo, samme offisielle nettsted | 38.6956474, -9.2093100 | ca. 239,67 m |
| CML POICultura, Museus OBJECTID 3 | Eldre navn «Museu Coleção Berardo», Praça do Império/CCB. Aktivt registerfelt er ikke en attest for dagens kartposisjon. | 38.6957476924, -9.2077316608 | ca. 128,15 m |

OSM og CML befinner seg ca. 137,43 m fra hverandre; begge er innenfor den samme sammensatte kommunale Edificado-flaten OBJECTID 1347. Enkel lokal avstand til nærmeste ring er henholdsvis ca. 13,36 m og 9,86 m. Det gamle History Go-punktet er utenfor denne flaten (ca. 95,06 m til nærmeste ring). Disse geometrier og avstander er en lokal analyse av offentlige WGS84-kildedata, ikke oppmålt byggegrense eller adkomst.

Faktisk kontrollert:

- [OSM navngitt node](https://www.openstreetmap.org/node/1204384734), [API v15](https://api.openstreetmap.org/api/0.6/node/1204384734.json), 1 128 byte, SHA-256 `523ffe7377d51b1fc93fea664fef29cb6564df5b32104545201a915e066b17f7`.
- [CML POICultura Museus](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POICultura/FeatureServer/3/query?where=OBJECTID%3D3&outFields=OBJECTID%2CINF_NOME%2CINF_MORADA%2CINF_ACTIVO&outSR=4326&f=json), offentlig kommunal punktkilde, OBJECTID 3.
- [CML Edificado](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0/query?where=OBJECTID%3D1347&outFields=OBJECTID&outSR=4326&f=json), sammensatt byggflate. Lokalt uttrekk i nærområdet ga sju flater, SHA-256 `b2b608ade07b8d86b81deddba8ce1742724a42d603b5f078b1ffc4886598e86e`.
- 9 forskjellige faktiske flyfotofliser ved z19 rundt museumsdelen, og ytterligere 12 forskjellige ved z18 for hele CCB og Praça do Império; HTTP 200, innhold og SHA-256 kontrollert. Oversikten viser at OSM-punktet ligger i vestre del av komplekset, CMLs eldre punkt i østlig del og eksisterende History Go-punkt ved parkanlegget på motsatt side. Bildenes opptaksdato er ikke fastslått; bare geometrisk og visuelt referansegrunnlag. Ingen kildepiksler publisert.

**Vurdering:** CCBs egen modulbeskrivelse, faktiske skjematiske oversikt og flyfoto støtter at OSMs navngitte museumspunkt er et bedre underbygget **digitalt referansepunkt for museet** enn CMLs eldre punkt på komplekset. Det er en ny kildeutredning, ikke bevis på en nøyaktig fysisk inngang, og den faller utenfor tidligere godkjenningsomfang. Behold eksisterende canonical, radius, fysisk status og mapDisplayCoordinate uendret inntil særskilt vedtak.

## Kartillustrasjon

Den inaktive V1, `bilder/kart/steder/lisbon_mac_ccb_berardo-v1.webp` (512 × 341 RGBA; SHA-256 `eee8e45c47ce63add21013d8354cd7711159507335c13b874c5d6b58f8f93bfd`), samsvarer kunstnerisk med det offentlig dokumenterte museumsfasadepartiet: kalksteinsvolum, mørk utkraget boks og glasert felt. Faktisk [CCB-foto](https://www.ccb.pt/wp-content/uploads/2025/11/Entrada-domuseu2049-scaled.jpg) ble kontrollert visuelt; motivet er forenklet, ingen foto eller logo er kopiert. Ikke erstatt en god eksisterende illustrasjon med ny skisse. V1 forblir inaktiv, ingen GPS, radius, tilgang eller rute endres.

Beslutning: **HOLD**, kildegrunnlag klart for separat digital plasseringskontroll. Ingen endring i kartregister, stedsdata, runtime eller publisert fotografi.
