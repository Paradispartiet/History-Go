# Criciúma – MuZoo campus: navngitt museumsmarkør i bibliotekbygget

31.12.2026. **Forskningskandidat – digital institusjonsplassering, ikke publisering eller besøksanker. Campussted forblir stengt.** Parkavdelingen som brukeren tidligere godkjente digitalt uten GPS forblir uendret.

## Identitet

Universitetets [katalog over organer og sektorer](https://files.unesc.net/portal/capa/index/220/) (direkte HTTP200, SHA-256 `e619887f251a6cc06a7a98c95daeb4d5c079407043173f6c2682b1dabecda138`) oppgir MuZoos koordinasjon ved Bloco da Biblioteca, sala 8. Universitetets [fagplan 2016, PDF-side 65](https://www.unesc.net/portal/resources/files/44/PPC%20LICENCIATURA%20C%20BIOLOGICAS%202016.pdf#page=65) angir samme museum og rom (direkte HTTP200, SHA-256 `ccd7769089069d4647b54d53d1f2769b432e3fec27083a392671183c61a633e9`). Det er et historisk rombelegg, ikke en måling av nåværende rom eller dør.

Universitetets [campuskart](https://www.unesc.net/mapadassalaspdf) omdirigerer faktisk til Mapa_2017.pdf (direkte HTTP200, SHA-256 `01f04423fc9ccafe1393d794080e229a914ffbacb1dfa9b98ba7e4fbbaaa6d0f`, PDF-metadata juli 2017). Kartets bygg 04 er bibliotek/rektorat; bygg 02 er administrasjon. Det skal ikke beskrives som et nytt kart fra 2026.

Universitetets [museumspresentasjon](https://www.propex.unesc.net/en/noticias/postagem/preservacao-da-memoria-regional-unesc-mantem-tres-museus-dedicados-a-historia-e-cultura-da-regiao) og kommunens turistportal dokumenterer at to av de fire campusutstillingene ligger i bibliotekbygget, med andre utstillinger i andre bygg. Universitetssiden ga 503 ved direkte henting, men uttrykkelig webindeksert tekst. Dette støtter bibliotekets rolle som ett av museets vertshus, ikke én plassering for samtlige utstillinger.

## Uavhengig digital geometri

- [OSM node 13516764021 v1](https://www.openstreetmap.org/node/13516764021), kartlagt 01.02.2026: navngitt **Museu de Zoologia da UNESC**, operator UNESC, tourism=museum. Den dokumenterte representasjonsmarkøren er **−28.7017069, −49.4085807**. API direkte HTTP200, 660 byte, SHA-256 `6cd4f36e6256c616b40b533dd83c65baecb691b9ef092f9c5b983f59edc8b9f1`.
- Markøren ligger innenfor [OSM way 165665603 v8](https://www.openstreetmap.org/way/165665603), navngitt **Biblioteca Universitária**, building=university, amenity=library. Nabobygg 165665604 er separat administrasjonsblokk. Boksdata direkte HTTP200 SHA-256 `7aa77a44d522a0a468b4bb21e70b3078f10245512b0ab3c0fb61b54703a1e7`. Det navngitte museumspunktet ligger ca. 12,93 m innenfor bibliotekpolygonen; omtrentlig areal 3 955 m², lokal planprojeksjon, ikke oppmåling.
- [Esri World Imagery](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) Identify oppgir opptak 04.05.2025, Vantor WV03, 0,31 m kildeoppløsning og 5 m posisjonsnøyaktighet, z12–18. Ni ulike z18-fliser ble visuelt sammenholdt med polygon og navngitt museumspunkt. Bibliotekets T-formede tak og punktets posisjon på takflaten er forenlige med kartleggingen. Metadata SHA-256 `ce03e67209c161e3eef89955ffd70550ddb78c97c626461a0f32a4a148974801`.

Dette er bedre belegg enn et tilfeldig universitetssentrum og peker entydig på det navngitte bibliotekbygget. Det er **ikke** et mål på rom 8, inngang, besøksvei, gjeldende åpningstid eller universell tilgjengelighet. OSM-åpningstider brukes ikke som bekreftelse; de avviker fra universitetskatalogen.

## Beslutning

Bevar den eksisterende campusregistreringens `needs_source` / `needs_geometry`, fysisk besøkslås og stengt digital status. Ingen canonical lat/lon/r, mapDisplayCoordinate, GPS, besøks- eller kartillustrasjonsendring er gjort. Stedsregistreringen omfatter flere bygg; ved eventuell separat digital godkjenning må bibliotekmarkøren merkes tydelig som representativ institusjonsplassering, ikke en fysisk inngang. Ingen del av den separate parkavdelingen endres.

Kildebildet og satellittflater er kun inspisert som private forskningsreferanser; de er ikke republisert eller kopiert inn i prosjektets illustrasjoner. OSM-geometri attribueres OpenStreetMap-bidragsytere (ODbL).
