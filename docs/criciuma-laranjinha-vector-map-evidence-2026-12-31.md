# Caixa de Embarque, Laranjinha: kartkilde kontrollert på nytt, 31.12.2026

**HOLD – ingen endring av kartkoordinat, GPS, radius, gjeldende besøksadgang eller eksisterende godkjente V2-motiv.** Heritage-objektet er ikke identisk med en abstrakt markeringsprikk i et historisk regionalt kart.

## Primærkildene

- Kommunens [Viva Criciúma kulturarvside](https://viva.criciuma.sc.gov.br/historia/patrimonio-historico/16), direkte HTTP 200, navngir steinanlegget i bydelen Laranjinha og beskriver at det er ute av drift. Kartlenkens faktiske href er `-`; adresselenken nederst på nettsiden gjelder rådhuset, ikke kullasteanlegget.
- Nettsidens [historiske illustrasjonsfoto](https://viva.criciuma.sc.gov.br/img/caixa.jpg), direkte HTTP 200, 1024×756, viser vogner, transportbånd og en stål-/trekonstruksjon for kullasting. Ikke i seg selv et bilde av dagens steinruin, ingen GPS eller dato i EXIF. Den konkrete [Fototeca 956](https://viva.criciuma.sc.gov.br/historia/fototeca?foto=956) og [bilde 956](https://viva.criciuma.sc.gov.br/arquivo_historico/956.jpg) leverte HTTP200; 6808×5714, tekstetikett Laranjinha, 1950, eget motiv med trekonstruksjon mot en skråning. Disse to er ikke samme foto. 1950 er arkivets dateringsetikett, ikke sikker innvielse/byggeår. Ingen av bildene er kopiert eller publisert som prosjektasset.
- Den autentiske [UNESC-utgaven av Memórias e identidades](https://repositorio.unesc.net/server/api/core/bitstreams/162f82de-031f-41b9-ae9d-bed0601ae73a/content) (2017), faktisk direkte HTTP200, 112 sider, 13 060 278 byte. PDF-side 28 har de to daterte Gilmar Axé-motivene fra 2003 og 2017 av steinanlegget. PDF-side 91 viser regionalt kart, og side 92 skiller eksplisitt nr. 5 (den tidligere lasteplassen i Rio Maina) fra nr. 6 (ruinen i Laranjinha), under arbeidets kulturminner.
- Det nåværende kommunale [lovtidende-arkivets siste side](https://criciuma.sc.gov.br/does?pag=221), faktisk HTTP 200, avsluttes med juni 2015; det dekker ikke vernevedtaket fra juli 2011 via dagens liste. Dette er ikke bevis på at vedtaket er borte.

## Hvorfor regionalt kart ikke er et eksakt koordinatbelegg

PDF-side 91 er vektorgrafikk, ikke et enkelt lavoppløselig raster. Kartet oppgir SIRGAS 2000 / UTM sone 22S. Vektor-rutenettets åtte lengdegrad- og fire breddegradstikker ble lest numerisk, og en lokal affin tilpasning til EPSG:31982 med separate x/y-skalaer gir ca. 9,6 m RMS-residuum for graticule-kontrollpunktene. **Dette er ikke nøyaktigheten til kulturminneprikkene.** Symboler og svart/hvite tall ligger tett oppå hverandre. Det er ikke mulig å knytte nr. 6 entydig til en bestemt farget prikk.

Tre oransje vektorsymboler i den vestlige Criciúma-klyngen måtte derfor kontrolleres uavhengig. De projiserte symbolsentrene ligger ved **Metropol**, ikke et entydig stedfestet kullasteanlegg:
- Den faktiske [OSM-avgrensede kartspørringen](https://api.openstreetmap.org/api/0.6/map.json?bbox=-49.433,-28.652,-49.425,-28.644), HTTP200, navngir Campo do Metropol (way 449679310 v2) og Ginásio Metropol (way 449679311 v1). Tre symboler ligger ca. 9–57 m fra fotballanleggets omriss eller 11 m fra hallen. Bbox har ingen OSM-railway-ways, men det alene beviser ikke fravær av historiske spor.
- Ni forskjellige faktiske Esri World Imagery z18-fliser viser fotballbane, hall og boliggater ved denne klyngen. Opptaksdato er ikke bekreftet. De er kun gjennomgått som privat visuell referanse, ingen piksler distribuert. Ingen entydig steinmur med sidegående toglinje er identifisert.

Derfor kan ikke de overlappende regionale markørene brukes til et presist objektanker. Et dokumentert digitalt stedspunkt må komme fra en entydig objektgeometri eller særskilt navngitt punkt, og fysisk adgang må vurderes separat. Eksisterende ugyldig koordinat beholdes sperret; tidligere og nyere kulturminnekilder beholdes. Ingen påstand om anleggets nåværende bevaringstilstand eller besøk.

## Kildekvitteringer

| Kilde | HTTP | Byte | SHA-256 |
|---|---:|---:|---|
| [viva.dat](https://viva.criciuma.sc.gov.br/historia/patrimonio-historico/16) | 200 | 175875 | af6bb17f3fc7afdb732ae3e2d30c596f2bdd0ab0e4ff30b057d75a87e869fe28 |
| [municipal-caixa.jpg](https://viva.criciuma.sc.gov.br/img/caixa.jpg) | 200 | 122996 | 682f9673f654e7f7f281ec2f057b287cfa6f74560acf364ea52d726cfc6b826f |
| [foto956.html](https://viva.criciuma.sc.gov.br/historia/fototeca?foto=956) | 200 | 237037 | f69973275e3145e3f292d38b8718265f95c918fc0ddb97bf3db6bfe86e02c6d1 |
| [archive956.jpg](https://viva.criciuma.sc.gov.br/arquivo_historico/956.jpg) | 200 | 3865388 | 54299f2c2ffe91430e17f5853300c10b72caa6aa96b10be8b4db56ffc136c49f |
| [memorias.pdf](https://repositorio.unesc.net/server/api/core/bitstreams/162f82de-031f-41b9-ae9d-bed0601ae73a/content) | 200 | 13060278 | 96b8a38162dd7c3b478a5e2d4507b5ce8d1a2cc983e2884627da9acda8afd68c |
| [osm-bbox.json](https://api.openstreetmap.org/api/0.6/map.json?bbox=-49.433,-28.652,-49.425,-28.644) | 200 | 150593 | f150519b71cee7881905f50341ae1342a5c61a399df99ebe6832d790232602a7 |
| [does221.html](https://criciuma.sc.gov.br/does?pag=221) | 200 | 59734 | fa1a8261a8ceb09cacea13e148ccfd7829b7442df52c3e617439fb34f8403348 |
| [maparticle.dat](https://engeplus.com.br/noticia/adeus-ao-irreverente-flecha-negra-123466) | 200 | 170851 | 79f5bd2af08245d63ff457f8fe1b99986b572a3a66ff0e28a69f32e560bf6b1b |
