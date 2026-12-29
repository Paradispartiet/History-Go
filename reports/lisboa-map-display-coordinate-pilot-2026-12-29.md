# Lisboa – kildebasert digital kartkoordinat, pilot 29.12.2026

Prosjekteieren godkjente individuelt dokumentert digital koordinatvask; GPS-innsjekk, radius og besøksadgang skal være uendret. Dette er en K2, avgrenset kartpresentasjonsendring, ikke endring av GPS, innsjekks-/premieport, tilganger, rutemotor eller grunnkoordinatkontrakt.

| Sted | Eksakt digital kilde | Digitalt kartpunkt | Tidligere GPS-punkt/r (uendret) |
| --- | --- | --- | --- |
| Rua Nova do Carvalho | CML Vias e Ruas objekt 33691 | 38.70719226, -9.14369113 | 38.7062, -9.1452, 120 m |
| Praça do Município | [OSM way 96771431 v21](https://www.openstreetmap.org/way/96771431) | 38.70804487, -9.13912542 | 38.708, -9.137, 120 m |

- Rua Nova do Carvalho: [kommunens navngitte linje, objekt 33691](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/1/query?where=DESIGNACAO+LIKE+%27%25Nova+do+Carvalho%25%27&outFields=OBJECTID%2CCOD_VIA%2CDESIGNACAO%2CShape__Length&outSR=4326&f=json), ca. 160 m lang; digitalt midtpunkt med 1,23 m avstand til fersk navngitt [OSM-way 146283133 v15](https://www.openstreetmap.org/way/146283133), kontrollert 29.12.2026. Kommunen bekrefter også [identiteten Rua Rosa](https://www.lisboa.pt/cidade-informa/noticias/detalhe/luta-contra-a-hepatite-c-assinalada-em-lisboa-1).
- Praça do Município: fersk OSM-way 96771431 v21 er et navngitt torgpolygon. Digitalt sentrum ligger 22,36 m innenfor kanten. Uavhengig kommunalt [byromsdokument, side 26, figur 13](https://www.lisboa.pt/fileadmin/portal/temas/urbanismo/planos_pormenor/baixa_pombalina/pecas_escritas/relatorio_anexos/pp_baixa_pombalina_relatorio_05_relatorio_setorial_carac_espaco_publico.pdf#page=26) viser torget som eget byrom, ikke rådhuset; CML navngitt perimetervei 33673 dokumenterer stedsnavnet. Korrigering gjelder torget, ikke rådhusinngang.
- OSM-data © OpenStreetMap contributors, ODbL. Ingen kildefoto/flyfotopiksler publiseres. Ferske OSM-svar 146283133: SHA-256 b257adc00a5a9ab6ba0bab2369d5d4a1f7cfa4c3b9d841b53a86109e2dd5bb4d; 96771431: fcb2f333135e67559e94dbe1bb1b4c61ae18a150ad89b28dcbd4eb4b2bc105b3.

## Avgrensning og kontroll

- Det finnes ingen r, anchors eller fysisk tilgang i mapDisplayCoordinate. Bare dokumentert Lisboa-ID med gyldig kilde/kontrakt, displayOnly:true og tillatt presentasjonsrolle bruker det i hovedkartet og kartkameraet. Ugyldig/manglende metadata og andre byer faller tilbake til eksisterende kartoppførsel.
- Canonical lat/lon/r, fysisk besøk/ankre, GPS-, Nearby-, Møtes-, rute- og innsjekkskode beholdes. GeoJSON har egen display-only-markering og beholder opprinnelig place-coordinate-trust; skjermflyging bruker digitalt punkt, cached fullkort kan ikke overstyre oppdatert indeks. Ikke godkjenning av besøksinngang eller gamle GPS-ankre.
- Eksisterende 1 545 indeksrader er identiske bortsett fra to ekstra nested kartfelt og Pink Street sitt tidligere tomme bildefelt. Canonical/runtime-recordene beholder all tidligere GPS-, radius- og tilgangsmetadata; Pink Street får et kildekontrollert dokumentarfoto i tillegg. Begge eksisterende index-projeksjoner er eksakt like, runtime stable JSON-format verifisert mot originalen.
- Lokal RED/GREEN: ni målrettede tester består, inklusive faktisk kartbundle/GeoJSON, kartkamera/no-op klikk, reell GPS-port og automatisk discovery med/uten helper, cached place-open, kildevalidering og full koordinat-/radiusparitet for de to stedene. Eksakt esbuild 0.28.1 gjenskapte originalens map.js byte-identisk før ny produksjonsbygging; nye legacy/dist-bundles er like. Målrettet TypeScript-kontroll bestått. Full CI, nettlesermatrise, merge og offentlig filparitet er separate porter.
- Ingen kartillustrasjon aktiveres i denne PR-en. Arkiverte kildebeviste motiver kan først aktiveres etter offentlig verifisering av displaypunkt og relevant visuell/kildemessig kontroll.

## Dokumentarfoto og regresjonsreparasjon

- Pink Street: [originalt dokumentarfoto](https://commons.wikimedia.org/wiki/File:Lisbon_Pink_Street.jpg), FuriousYogi, 17.04.2019, CC BY-SA 4.0. Verifisert faktisk original 4032×3024, 4 528 868 byte, SHA-1 388964d831f4fa306f1af47c967e2b9c4eb4f10a, SHA-256 64820396d2246b01e4f0ec07b1bc540ee7656df9e25fdba82ff4aa9d8f8429c1. Uendret original-URL med full kreditering, ingen komprimering eller beskjæring, ingen endring i koordinat eller adgang. Fotoet er ikke kartillustrasjonen.
- Bildeporten er ikke svekket. Tidligere manglende bilde blir faktisk gyldig remote; bildekøen reduseres med ett sted. Cacheversjonen legger Lisboa-token foran eksisterende Criciúma/MuZoo-suffiks, slik at eksisterende versjonskontrakt bevares.
