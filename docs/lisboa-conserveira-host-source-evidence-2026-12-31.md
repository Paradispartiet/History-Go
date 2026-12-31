# Lisboa – Conserveira de Lisboa: butikk med dokumentert gateadresse og selvstendig vertsgeometri

**HOLD — kartillustrasjon V1 beholdes inaktiv.** Ingen koordinat, radius, GPS, adgang, rutemål, stedskort eller runtime endres. Dette er en utvidelse av kildebelegget, ikke godkjenning av ny kartmarkør.

## Kilder og adresse

- [Nasjonalt Comércio com História-register](https://www.comerciocomhistoria.gov.pt/listings/conserveira-de-lisboa-3243/) identifiserer butikken ved Rua dos Bacalhoeiros 34–34A. Registeret beskriver en mercearia fra 1930 som tok dagens navn i 1942 og spesialiserte seg på fiskekonserver. Siden ga HTTP 200.
- [Lisboas Lojas com História-register](https://lojascomhistoria.pt/lojas/conserveira-de-lisboa?lang=pt) oppgir samme adresse og viser et navngitt kartpunkt. Kartlenken, ikke Google-kartets bildepiksler, ble kontrollert direkte i sidens HTML.
- Kommunens [inventar for Baixa Pombalina](https://www.lisboa.pt/fileadmin/portal/temas/urbanismo/planos_pormenor/baixa_pombalina/pecas_escritas/relatorio_anexos/pp_baixa_pombalina_relatorio_12_inventario_municipal_patrimonio.pdf#page=5) registrerer 19.34, Conserveira, Bacalhoeiros 34–34C. Den [kommunale inventarlisten for cartelas/painéis](https://www.lisboa.pt/fileadmin/portal/temas/urbanismo/planos_pormenor/baixa_pombalina/pecas_escritas/relatorio_anexos/pp_baixa_pombalina_relatorio_08_3_paineis_cartelas_composicoes.pdf#page=3) registrerer et historisk reklameskilt ved nr. 34. Begge PDF-ene var lesbare i den offentlige søkeindeksen, men nye direkte forespørsler fikk HTTP 403. De er ikke registrert som nedlastede PDF-er.

## Uavhengig kontroll av kartfestingen

Ny, faktisk kontroll 31.12.2026: [OSM node 4378827190 v4](https://www.openstreetmap.org/node/4378827190) har riktig navn, gatenavn og husnummer 34. Navngitt punkt ligger innenfor [OSM bygningsflate 96315926 v3](https://www.openstreetmap.org/way/96315926) og CMLs [Edificado e Vias, FeatureServer 0](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0), objekt 44624, COD_SIG 1900111009001. Den kommunale bygningen er registrert med en **annen gateadresse, Rua da Madalena 32–38**. Det er forenlig med et hjørnebygg i gatemiljøet, men kommunens bygningsadresse alene dokumenterer ikke butikkens lokale eller adkomst. Punktet ligger ca. 1,44 m innenfor kommunens flate.

Adressefilteret Bacalhoeiros gir ingen særskilt 34-flate; den nærmeste bygningsflaten navngitt Bacalhoeiros, 46580 (32–32C), ligger ca. 6,58 m fra OSM-punktet. Dette er grunnen til at et rent adressefilter ikke er tilstrekkelig. Kommunens butikkregisterpunkt er ca. 7,44 m fra OSM-punktet og ca. 5,59 m utenfor den identifiserte CML-flaten. Det er en illustrasjon av forskjellen mellom to navngitte kartmål; ingen kilde bekrefter presis plassering av besøksinngang. Avstander er lokale omtrentlige metreringer (lengdegrad skalert med cosinus av breddegraden). Gammel kanonisk markør er ca. 237,85 m fra det navngitte OSM-punktet, mot gjeldende radius 60 m, som tidligere var grunn for HOLD.

Ni ulike, faktisk nedlastede Esri World Imagery z19-fliser ble kontrollert visuelt; de viser tett kvartalsbebyggelse med takflater, ikke butikkinteriør eller adgang. Ingen flyfotopiksler kopieres eller distribueres.

## Kvalitetskontroll av eksisterende kartmotiv

To faktiske, offentlig tilgjengelige kildefoto fra nasjonalt register ([fasade](https://www.comerciocomhistoria.gov.pt/wp-content/uploads/import/listings/3243_imagem1.jpg), [interiør](https://www.comerciocomhistoria.gov.pt/wp-content/uploads/import/listings/3243_imagem2.jpg)) viser det tradisjonelle gatepartiet: en lys, rektangulær steinramme, bred hvit markise, treparti på venstre side og utstillingsvindu på høyre side, samt trehyller med fargerike bokser. Fotografiene er visuelle dokumentasjonsreferanser, ikke nye History Go-bilder; lisens for videre distribusjon er ikke fastslått.

Det eksisterende inaktive KI-motivet V1 er kontrollert mot disse uavhengige kildene. Det representerer de karakteristiske elementene uten å kopiere foto eller logo. Det er en illustrasjon, ikke et fotografi eller en bekreftelse av nåværende adgang. Ny V2 er ikke nødvendig på dette grunnlaget.

| Faktisk kilde | HTTP | Byte | SHA-256 |
| --- | ---: | ---: | --- |
| Nasjonalt butikkregister | 200 | 76774 | 8d27b46a9b457f3383df3e9fb951469281aceaf6f8edccd690df79504724fcc8 |
| Kommunalt butikkregister | 200 | 76355 | abc14b079ec4b1c2ccba04d3e577452bf324b3090bbb69df71198972a3636c1b |
| CML adressefilter | 200 | 11289 | dcb0aebe8228c5a8285a7b9c34e5c2bcf702d537a0750ac0601f388811d14204 |
| CML romlig avgrensing | 200 | 6248 | 67119b7a21a3c3924ad29324a74f53bb5184d36d527f64f77c877b88cb6b81a7 |
| Offentlig kildefoto fasade | 200 | 254807 | d3e82a1d434e5797962112676900aca6a8dd39be93245b92daddf34cfa1185a4 |
| Offentlig kildefoto interiør | 200 | 296143 | 2bf7aa17d7e919eb02d4daa5b20b4606541befad38958e0cf3769a86c28d7246 |

V1, eksisterende offentlig arkivfil: SHA-256 53cd5eb0e2704d11c7553677171f0b9ffdce2d8e341884dcf36b61596031bbb4. Fortsatt inaktiv. Ingen GPS, koordinat eller adgangsendring.
