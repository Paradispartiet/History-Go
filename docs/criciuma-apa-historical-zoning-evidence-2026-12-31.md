# Criciúma: historiske APA-kart gjenfunnet – kildekontroll 31.12.2026

**Beslutning: HOLD.** Ingen koordinat, radius, fysisk adgang, GPS, digital åpning eller eksisterende kartdata endres. Kartene dokumenterer et historisk planforslag/vedtak, ikke en nåtidig juridisk flate eller besøkssted.

## Faktisk funn

Kommunens [CDM-dokument 07.11.2019](https://planodiretor.criciuma.sc.gov.br/arquivos/1617630492-DELIBERACOES-DA-REUNIAO-DO-CDM-REUNIAO-DIA-07-11-2019.pdf) leverte HTTP 200 med 18 PDF-sider. Deliberação 5 på PDF-side 9 godkjente forvaltningsplaner, lovutkast samt kart over ytre og indre soner. De tre kartene med markerte ytre grenser og sonefarger er faktisk vedlagt: Bosque do Repouso s.10, Morro Albino e Estevão s.11 (kartet skriver «Esteves»), Morro Cechinel s.12. Hvert kart har målestokk og meridian-/nordingsrutenett. Ingen av de tre angir datum/CRS eksplisitt på den trykte siden.

- Bosque: 2019-kartet viser to avgrensede partier og to soner, ZCB (biodiversitetsvern) og ZUP (offentlig nytte).
- Albino/Estevão: langstrakt og uregelmessig sammenhengende område sør for sentrale Criciúma, med ZCB, ZOE, ZOS og ZOI, ikke et enkelt toppunkt.
- Cechinel: større sammensatt APA med separate deler, ZCB, ZOE og ZUP. Dette kan ikke likestilles med et bestemt utsiktspunkt eller astronomipark.

Lovene [7.605](https://planodiretor.criciuma.sc.gov.br/arquivos/1660325316-L76051-2.PDF), [7.606](https://planodiretor.criciuma.sc.gov.br/pdf/1660324884-L76061-2.PDF), [7.607](https://planodiretor.criciuma.sc.gov.br/pdf/1660324933-L76071-2.PDF) av 12.12.2019 ble hentet direkte (henholdsvis 3,4,3 sider). Art. 3 henviser til memorial descritivo, art. 16 til plan og kart; disse fullstendige vedleggene er ikke i de tre PDF-ene. 2019-CDM-kartene kan ikke erstatte de rettslige vedleggene.

## Historisk grid-diagnostikk

Manuell grov avtegning av røde omriss fra 1202×1700 raster, kalibrert på to visuelle rutenettlinjer i hver akse. Prøveprojeksjon WGS84 UTM sone 22S, ikke bekreftet av kartets metadata. Avstander er omtrentlige, IKKE survey-presisjon, og kun til avtegnet historisk ytteromriss.

| Eldre History GO-markør | Diagnostisk resultat mot 2019-kart |
| --- | --- |
| Bosque do Repouso | Omtrent 0,5 km øst for nærmeste historiske ytre kant. |
| Morro Albino e Estevão | Omtrent 3,6 km nord for nærmeste historiske ytre kant; utenfor kartutsnittet. |
| Morro Cechinel | Innenfor historisk stor APA-flate, grovt 0,6 km fra ytterkant. Ikke dokumentasjon på utsiktspunkt eller besøksadkomst. |

Dette støtter opprettholdelse av koordinatsperrene, særlig for Albino. Ingen publisering av avtegnede polygoner som gjeldende grenser.

## Nyere avgrensning

[Anexo 02 (08.08.2024)](https://planodiretor.criciuma.sc.gov.br/pdf/1724247566-anexo-02-08-08-24.pdf), direkte HTTP 200, har et oversiktsbilde uten eksakt koordinatrutenett og viser til kommunens digitale SIG: https://criciuma.portal.geo360.com.br/icad/map/ (direkte HTTP 503). [Anexo 03](https://planodiretor.criciuma.sc.gov.br/pdf/1724247548-anexo-03-08-08-24.pdf) viser de nyere sonekategoriene og parameterne, men ikke juridisk yttergeometri.

[CDM 13.11.2025](https://planodiretor.criciuma.sc.gov.br/pdf/1763118236-ATA-REUNIAO-13-11-2025-CDM-10-de-2025.pdf), direkte HTTP 200, s.6–7, omtaler endrede soner og et tilfelle hvor et område tidligere var tatt ut av Bosque-APA. Miljøfaglig vurdering ønsket å bevare og tilbakeføre arealer til opprinnelig ZCB; kommunens utviklingsråd avviste den aktuelle nye omreguleringen. Dette er vedtakshistorikk, ikke et komplett nåværende juridisk kart. Privatpersoner, matrikkelnumre og detaljer om individuelle eiendommer er ikke gjengitt.

[CDM 14.08.2025](https://planodiretor.criciuma.sc.gov.br/pdf/1755620159-ATA-REUNIAO-14-08-2025-CDM-7-de-2025.pdf), s.9, viser nyere Z-APA-kontekst for Morro Casagrande/Morro do Céu og advarer om at GEOSEUC kan ha avvik og må sammenholdes med feltkontroll. Dette er ikke kartfesting av Morro do Céu.

## Neste port

Gjeldende offisiell geometri med utgave/datum, separat dokumentert stedstype og eventuell lovlig offentlig observasjonsmulighet. 2019-rasteret er en nyttig kildehistorisk forbedring, men ikke tilstrekkelig til digital godkjenning, og aldri til fysisk besøk. Alle fire steder forblir uaktiverte. Kildehashene og det reproducerbare omtrentlige visualiseringsregnestykket er oppbevart privat; underliggende flyfoto, kartbilder eller private saksdetaljer distribueres ikke.

## Kildekvitteringer

Kontrollert ved direkte HTTP-henting 31.12.2026. SHA-256 gjelder kildefilens byteinnhold, ikke ny juridisk geometri.

| Kilde | HTTP | Byte | SHA-256 |
|---|---:|---:|---|
| [minutes2019](https://planodiretor.criciuma.sc.gov.br/arquivos/1617630492-DELIBERACOES-DA-REUNIAO-DO-CDM-REUNIAO-DIA-07-11-2019.pdf) | 200 | 3124334 | 5489f4d9ce5760f60fc95d45e2f3d7ec9ea8654aa86daf404b0d036bd2415cd5 |
| [law7605](https://planodiretor.criciuma.sc.gov.br/arquivos/1660325316-L76051-2.PDF) | 200 | 165700 | 21dfb28c0c0d76dfdbfc25984247dd7af649006bef256c2f3f5195d1dd23a3ef |
| [law2020](https://planodiretor.criciuma.sc.gov.br/pdf/1660324884-L76061-2.PDF) | 200 | 168356 | b9203483f037f4366715a39c79b386e66ff4a09fb77ef1c000a554282e0ddf05 |
| [law7607](https://planodiretor.criciuma.sc.gov.br/pdf/1660324933-L76071-2.PDF) | 200 | 179423 | 88c8fb91c6d09f9c5778e07e8c981dd9b23a9ec24806ee2e00e4121303ab9296 |
| [annex2024](https://planodiretor.criciuma.sc.gov.br/pdf/1724247548-anexo-03-08-08-24.pdf) | 200 | 564123 | e7453316687b94a0a3c3edaba132057012d96f8dc9a8bd10ccec4e1ffd9bdb3d |
| [zone2024](https://planodiretor.criciuma.sc.gov.br/pdf/1724247566-anexo-02-08-08-24.pdf) | 200 | 144547 | dd18e59aa6a92902f95ad2830ecafa094d6ada13b098b58a9c1427f314cff0a9 |
| [nov2025](https://planodiretor.criciuma.sc.gov.br/pdf/1763118236-ATA-REUNIAO-13-11-2025-CDM-10-de-2025.pdf) | 200 | 427728 | 1e1e9209ae14e60786895b4c9abe14c5ad47a0dde8cd035c04e0330c62eb9fe3 |
| [minutes2025](https://planodiretor.criciuma.sc.gov.br/pdf/1755620159-ATA-REUNIAO-14-08-2025-CDM-7-de-2025.pdf) | 200 | 325378 | 122988f3524d9e0056956923b745b1bb542cffddff6fce4bc23a6c26a95f7a09 |
| [current_SIG](https://criciuma.portal.geo360.com.br/icad/map/) | 503 | – | – |

## Morro do Céu: 2011-plan og senere opphevelse

En ny kildevei gjennom UNESCs offentlige [DSpace-metadata](https://repositorio.unesc.net/server/api/core/items/a7e69004-00a8-4de1-ac2f-b9ab8d0ad92b) gav tilgang til den faktiske [167-siders forvaltningsplanen](https://repositorio.unesc.net/server/api/core/bitstreams/50286755-3e52-4efb-9775-3e10a2747f5d/content) (6 527 291 byte) og [seks kartvedlegg](https://repositorio.unesc.net/server/api/core/bitstreams/7c5aff9e-183f-40b9-819e-47f800516c09/content) (4 207 230 byte). Kartvedleggene omfatter vegetasjon, helning, geologi, geomorfologi, jordtyper og sonering; det siste er datert august 2011. Ingen av disse bildene kopieres til History GO.

Planens PDF-side 14 beskriver en historisk flate på 83,58 hektar og ti UTM-vertikser i SAD69. Beregning med SAD69 / UTM 22S (EPSG:29192, pyproj 3.8.0, transformasjonens angitte nøyaktighet 5 m) viser at den eldre markøren ligger innenfor polygonet dannet av de ti oppgitte punktene, ca. 95 m fra nærmeste kant. Det enkle polygonet har bare ca. 71,26 hektar mot planens 83,58 hektar, så de ti punktene er ikke alene en fullstendig, nøyaktig avgrensning. Dette er historisk diagnostikk, ikke en nåværende besøkskoordinat.

Den faktisk hentede [kommuneloven 7.844 av 16.02.2021, publisert 17.02.2021](https://apoio.criciuma.sc.gov.br/files/doe-2664-17-02-2021.pdf) art. 3 opphever opprettelsesloven 5.207/2008, og gjenoppretter eiendomsrettighetene. Den aktuelle [MPSC-publikasjonen 03.05.2022](https://documentos.mpsc.mp.br/portal/Conteudo/publicacoes/do_mpsc_2022-05-03.pdf) PDF-side 14 omtaler avslutningen av undersøkelsen av opphevelsen og miljøvernkonteksten. Det tidligere parkarealet kan derfor ikke presenteres som nåværende offentlig park. 2024/2025 Z-APA-kontekst erstatter ikke en aktuell, dokumentert flate eller adgang. HOLD beholdes.

| Kilde | HTTP | Byte | SHA-256 |
|---|---:|---:|---|
| [morro-plan-2011](https://repositorio.unesc.net/server/api/core/bitstreams/50286755-3e52-4efb-9775-3e10a2747f5d/content) | 200 | 6527291 | 2288f680c0165cf7fb8622d4121587c2002b7d085d7d25aca6da50f370a9a8e2 |
| [morro-annex-2011](https://repositorio.unesc.net/server/api/core/bitstreams/7c5aff9e-183f-40b9-819e-47f800516c09/content) | 200 | 4207230 | 46d67ffe25850779e6acf19098a7a82af5f8298097520cbe7662df5e898a513d |
| [morro-repeal-2021](https://apoio.criciuma.sc.gov.br/files/doe-2664-17-02-2021.pdf) | 200 | 1643685 | ef50d1a99932a2f340c662c29d6196bb5861273f520cb3ddad8bd8bd630c664f |
| [morro-mpsc-2022](https://documentos.mpsc.mp.br/portal/Conteudo/publicacoes/do_mpsc_2022-05-03.pdf) | 200 | 1607213 | 3a21979b75e00849de4e8e06cb1998f07a132b097dc643f1f3243b53a916ded1 |
