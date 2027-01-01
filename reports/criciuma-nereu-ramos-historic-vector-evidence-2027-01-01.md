# Criciúma: historisk vektorkart av Praça Nereu Ramos (K0)

**Dato:** 2027-01-01. Dokumentasjon/kildekontroll; ikke kartaktivering.
**Steder:** `criciuma_casa_da_cultura` og `criciuma_monumento_ao_mineiro`.

## Ny kilde: faktisk original fra UFSC

Ivanete de Mesquita Orsi Vieira, *Configuração e apropriação do espaço público: estudo de duas praças em Criciúma/SC*, masteroppgave ved Universidade Federal de Santa Catarina (2010). [Repository record](https://repositorio.ufsc.br/handle/123456789/103312). Den alternative, ordinære [institusjonelle PDF-lenken](https://repositorio.ufsc.br/xmlui/bitstream/handle/123456789/103312/286697.pdf?sequence=1) ga HTTP 200, 29 619 311 byte, SHA-256 `eb318444e06ebbe6b79163fb282726101f55310312bd4e1f026c27100e5ce4ce`. 108 PDF-sider; PDF-side 74, figur 21 (trykt side 73), er en vektortegning merket 1:1000. PDF-side 75, trykt 74, figur 22, viser sørfasaden fotografert i 2009.

Figur 21 navngir Casa da Cultura i den sørøstlige bygningsrekken, og Monumento ao Mineiro som et separat objekt på plassen, på samme side av torget som ligger overfor Shopping Della Giustina. Kirken, gatenettet, butikkområdene, monumentet og bygningsrekken er separate former. Monumentet er tegnet med to kantede omriss, ikke som et entydig åttesidet objekt. Det historiske kartet er ikke en installasjonsmåling fra 2026. Figur 22 gir visuell støtte til bygningens sørside og sammenheng med nabofasadene.

## Uavhengig kart og kontroll

Macan og Vieira, *Edifício multifuncional associado a edificação de valor histórico em centro tradicional*, [UNESC-arkitektur, figur 05 på PDF-side 6](https://periodicos.unesc.net/ojs/index.php/arquitetura/article/download/7326/6432/19899#page=6). Original PDF HTTP 200, 1 850 126 byte, SHA-256 `ed89d293bd03e762a5f9aadc9e638d53024599a5ba3de4a8c2c1b98e90906296`. Nummer 03 navngir Casa da Cultura ved den sørøstlige plassen. Nummer 02 er katedralen, og nummer 04 er Terminal Coletivo Urbano. Dette er et orienterende kart med grafisk skala, ikke en koordinatfestet, navngitt takpolygon.

UNESCs eldre prosjektrapport *Escola de Dança em Criciúma*, 2014/01, [PDF-side 50/trykt side 49, figur 64](https://repositorio.unesc.net/server/api/core/bitstreams/0c896df1-c6a1-479c-b33c-aae9adf8997d/content#page=50), HTTP 200, 10 958 594 byte, SHA-256 `fc676d558d1538e6b83c7882df47da837fe4041d7f7aa6c40063ce482043b45d`. Det historiske fasadebildet viser en toetasjes, steinkledd bygning med geometrisk front og inngangsparti. Rapporten beskriver datidens virksomhet, ikke dagens åpning.

Ny [OSM-uttrekk](https://api.openstreetmap.org/api/0.6/map?bbox=-49.373,-28.6805,-49.367,-28.6755) HTTP 200, 326 401 byte, SHA-256 `ed1fff733590e9ba7e4477ad08efcf4e734c01862d23191c7e07f88dd0619820`: navngitt katedral way 1221408502 v2, Shopping Della way 922223399 v2, Praça Nereu Ramos way 165773276 v5. Way 921808181 v1 er et unavngitt åttesidet minnesmerke; navnet og formen til dagens objekt er ikke vedtatt på grunnlag av dette alene. OSM er ODbL, © OpenStreetMap contributors.

### Orienterende kalibrering, ikke oppmåling

Figur 21 ble lest fra original PDF med PyMuPDF: de 17 fylte vektortrekantene som utgjør den navngitte Casa da Cultura-formen (vektorindeks 0–16 etter siderotasjon) gir et vektet geometrisk sentrum i figurkoordinater. Monumentets to viste konturer ble lest separat, avrundet. Katedralens fire omtrentlig samsvarende ytterhjørner er første kalibreringsmodell; den andre bruker i tillegg tre omtrentlige gatekryss og ett hjørne ved Shopping Della. Kontrollene er manuelt identifisert og verken uavhengige landmålingspunkter eller kontroll av dagens innganger.

| Modell | Kontroller | RMS restavvik | Maks restavvik | Omtrentlig historisk Casa-areal |
|---|---:|---:|---:|---:|
| 4 katedralhjørner, likformighet | 4 | 3,19 m | 4,53 m | 166 m² |
| 8 blandede, affin | 8 | 7,69 m | 14,93 m | 180 m² |

De to modellene skiller seg med ca. 10,48 m for Casa-sentrum, ca. 10,46 m for monumentets større kontur og ca. 10,10 m for den mindre. Modell 2 har større kontrollspredning og større intern restfeil; modell 1 har geografisk konsentrerte kontroller og ekstrapolerer mot sørøst. Ingen velges som fasit. For orientering, ikke bruk som kartmarkører:

| Historisk objekt | Modell 1 (lat, lon, avrundet) | Modell 2 (lat, lon, avrundet) |
|---|---|---|
| Casa da Cultura | -28.67820, -49.36906 | -28.67820, -49.36895 |
| Monumento, større kontur | -28.67828, -49.36941 | -28.67831, -49.36931 |
| Monumento, mindre kontur | -28.67823, -49.36935 | -28.67825, -49.36925 |

Casa-resultatene ligger ca. 12 m og 2 m fra den tidligere dokumenterte Bairu-kartlenken for bygningen (-28.6782174,-49.3689414); ca. 54 og 62 m fra det ugyldige kanoniske torgpunktet. Den tidligere dokumenterte, **unavngitte** Microsoft ML Buildings-polygonen `5c33e488-960c-4c11-b518-50ab84b5aa38` (190,52 m², ODbL, Overture Maps) har sentrum ca. 20 m og 10 m fra de to historiske modellene. Bairu-punktet ligger kun 1,45 m innenfor polygonkanten, og en annen polygon ligger 4,27 m fra Bairu-punktet. Dette gir bedre grunnlag for å avgrense undersøkelsesområdet, men ikke sikker tilordning av tak.

For monumentet ligger de historiske større konturens to sentre ca. 9,6 m og 1,0 m fra vertex-middelpunktet i OSMs unavngitte way 921808181 v1. Dette er faktisk ny geografisk støtte for nærområdet, men det eldre kartets kantede form og nyere dokumenterte rektangulære portikon er ikke identisk med dagens OSM-åttekant. Modellene ligger ca. 25 og 15 m fra tidligere kommunalt navngitt punkt (-28.6783175,-49.3691548), og ca. 60 og 56 m fra ugyldig kanonisk punkt. Det blir derfor fortsatt ingen eksakt ankergodkjenning.

Ni forskjellige aktuelle Esri World Imagery z18-tiles (HTTP 200, distinkte SHA-256) ble inspisert privat rundt sentrum. Overlagte historiske kontrollpunkter støtter korrekt område, men tett trekronedekke og skyggene gjør at en eksakt nåværende objektkontur ikke kan leses. Flisene og kildens figur gjengis ikke. Tidligere daterte bildebevis gjelder 4. mai 2025, før monumentets rehabilitering; dette er ikke ny etteråpningsdokumentasjon.

## Offentlige prosjektkilder: avgrensning

- Casa da Cultura: tidligere verifisert [PNCP sak 82916818000113-1-000074/2025](https://pncp.gov.br/app/editais/82916818000113/2025/74), [offisielt vedlegg](https://pncp.gov.br/pncp-api/v1/orgaos/82916818000113/compras/2025/74/arquivos/2). Termo de Referência PDF side 2 oppgir adresse Praça Dr. Nereu Ramos 50, to plan og ca. 408,50 m² totalt (ikke grunnflate). Kravet om fremtidig oppmåling/planer i målestokk 1:50 betyr ikke at de ferdige planene finnes i vedlegget.
- Ny kontroll av den separate [PNCP sak 82916818000113-1-000106/2024](https://pncp.gov.br/app/editais/82916818000113/2024/106) for Praça Coberta: [offisielt edital](https://pncp.gov.br/pncp-api/v1/orgaos/82916818000113/compras/2024/106/arquivos/1) HTTP 200, 1 265 598 byte, SHA-256 `009663a551def9663e49e7a59fd06453c242836f7977030f130cac4d59299901`. Den offentlige BLL-menyen Arquivos ga [prosjektarkivet](https://lanceeletronico.blob.core.windows.net/processfiles/619df7975d0b43c2becaed4cc3c376f6.zip) HTTP 200, 102 100 245 byte, SHA-256 `8c2debc809581e3f2e5a243e74ef374bcf789d1d60e630436b7094a9c0bbc39f`. Tre relevante prosjekt-PDF-er ble kontrollert, ingen personlige dokumenter. UNESCs beste relevante arkitekturark 01 – eksisterende og foreslått situasjon, datert 19.04.2024 (5 494 379 byte, SHA-256 `166af15306d4a4ee88329843d362ca5b99d8ae17f65f5dbb7987e7aa1c62b3a0`) avgrenser 882,13 m² rundt Avenida Getúlio Vargas/Rui Barbosa og den tidligere butikkfasaden. Memorialet side 6 (SHA-256 `05c4c6bf44f26b4bf3f145344c60de452a53966972ca0d87ac7285d77d75ede1`) sier at eiendomsregisterblad ikke var tilgjengelig og at kommunal kartbase ble brukt. Saken ble tilbakekalt; prosjektgjengivelsene er ikke bevis for bygget tak eller restaurert monument, og dekker ikke et nytt oppmålt Casa/Monumento-anker. Ingen prosjektplaner, kildetegninger eller foto publiseres her.

## Vedtak

**HOLD for begge kartkoordinatene.** Historisk stedsidentitet og relasjonen mellom de to objektene og Shopping Della er betydelig bedre underbygd; dagens eksakte objekt-/takplassering og fysisk besøksadkomst er fortsatt ikke verifisert. Ikke bytt ut markører eller radier, ikke aktiver ny kartillustrasjon, og ikke inferer inngang, rute, fysisk tilgang eller GPS-innsjekk fra disse beregningene.

Ved start av denne kontrollen var de to kanoniske stedene uendret: Casa `coordStatus=invalid`, `physicalVisitDisabled=true`, r=70; Mineiro `coordStatus=invalid`, `physicalVisitDisabled=true`, r=45. K0 dokumentasjon med kun denne rapportfilen; ingen endringer i sted, runtime, kartregister, bilder, quiz, Knowledge, GPS, tilgang eller innstillinger. Criciúma-omfang 51 steder, 43 digitalt åpne, åtte holdt lukket og fysisk godkjenning 0/51.
