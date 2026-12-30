# Locomóvel da Praça da Chaminé – to daterte satellittflater, mulig objektsokkel

Dato: 30. desember 2026. Status: **HOLD – forskningskandidat, ikke godkjent kartpunkt eller GPS-besøksanker.** Denne rapporten endrer ingen canonical Place, koordinat, radius, mapDisplayCoordinate, adgang, GPS, aktivering eller runtime.

## Identitet og dateringskontroll

[Prefeitura/FCC, 2026](https://criciuma.sc.gov.br/noticia/patrimonio-industrial-locomovel-centenario-e-restaurado-e-preserva-a-historia-de-criciuma/19457) oppgir at den utstilte kraftmaskinen ble midlertidig fjernet fra plassen i april 2025. Direkte side ga HTTP503; opplysningen er indeksbelagt og allerede dokumentert i stedets eksisterende kildepakke. [Engeplus](https://engeplus.com.br/noticia/locomovel-da-praca-da-chamine-e-restaurado-em-criciuma-veja-fotos-225238) ble hentet direkte med fire fotografier; reportasjen fra desember 2025 viser at maskinen var tilbake, men ikke nøyaktig dato for gjenplasseringen. Bildene viser den blå/rødstripete sokkelen på en gressflate, med et moderne høyhus og andre omkringliggende urbane elementer i bakgrunnen. De fire tilgjengelige filene har ikke GPS-EXIF. Fotografiene brukes kun som private referanser, ikke som publiserte bilder.

[ARKEOS 58, s.331–332](https://canionsdosul.org/wp-content/uploads/2025/04/Revista_Arkeos-58_2024.pdf#page=332), direkte HTTP200, bekrefter typen og viser den utstilte maskinen på plassen i 2016. Studien skiller typen fra maskinen som ble installert for CBCA i 1914; det eksisterende stedets historiske tekst bevarer dette skillet.

## Selve koordinatsporet

Gjeldende verifiserte digitale arealanker for **plassen**, ikke maskinen, er −28.67892745, −49.3485026 (OSM way [240565342 v2](https://www.openstreetmap.org/way/240565342), ODbL). Den gamle ugyldige kandidaten for maskinen er −28.68015, −49.3512.

| Flate | Faktisk opptak | Observasjon | Omtrentlig forskningspunkt (lat, lon) |
| --- | --- | --- | --- |
| [Esri Wayback-publisering 27.06.2024](https://www.arcgis.com/home/item.html?id=1a9f5b090b2a43e49e70e4613b945e85) | 24.01.2023, Maxar WV03, 0,31 m kildeoppløsning, 5 m oppgitt nøyaktighet, nivå12–18 | Liten mørk gjenstand i sørlige gressfeltet ved kantgangen, ikke entydig identifisert | −28.67925194, −49.34825376 |
| [Esri World Imagery](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) | 04.05.2025, Vantor WV03, 0,31 m, 5 m, nivå12–18 | Lys rektangulær flate omtrent på samme sted, **etter fjerningen** av maskinen | −28.67926371, −49.34824973 |

Begge visuelle kandidater faller i den navngitte plasspolygonen. Forskjellen mellom de avleste punktene er ca. 1,37 m, altså vesentlig mindre enn oppgitt 5 m kildeposisjonsnøyaktighet. Den nyere visuelle kandidaten ligger ca. 44,8 m fra plassens verifiserte arealanker og 304 m fra den gamle ugyldige maskinkandidaten. Punktavlesning i sammensatt z18-flis (256 px, Web Mercator), ingen påstand om målt objektsentrum. Ni z19-svar var identiske plassholdere, derfor ikke høyere oppløsningsbevis. Den eldre flaten er datert via [Wayback metadata](https://www.arcgis.com/home/item.html?id=bc5c86ab47604a409ec96097a5f71fb9), ikke via publiseringsdato. Nyere flate via Imagery Identify.

## Kildekvitteringer

- Engeplus HTML, SHA-256 `8ed8667d19305f23111401cf1895b974cab4091faf010e4f51c6a1a3cbd897cb`; ARKEOS PDF `efddfd024feb73ebc4a228f9568c90e69c43059b9cc7fbb5bfdae3abd0a293da`.
- OSM map.json, SHA-256 `ea1e180b950b8c20d9f05b3072c868f425fe2004b9cd8f51a845f22d602f3677`.
- Wayback metadata Identify `fbd500e537a31e53e100f875c503b87529fad21001bb1e6b24b93611cf7039c1`; nyere Esri Identify `7ed98ac59ceebbe793494c58325313000485b8882389418f3181e3ba375a3403`.
- Fire fotoreferanser, ni eldre og ni nyere kartfliser kontrollert. Ingen foto/kartpiksler publisert, ingen originalbilder kopiert. Full kildekvittering privat.

## Beslutning

**HOLD.** To daterte bilder antyder en mulig sokkel, men mørk gjenstand og lys flate er ikke sikkert identifisert på z18; nyere bildet er fra perioden maskinen var fjernet, og de senere fotografiene har ingen georeferert posisjon. Fotoretning og nærliggende høyhus er forenlige med gressfeltet uten å gi en entydig triangulering. Behold eksisterende ugyldig markør, ikke flytt GPS/check-in, ikke påstå fysisk inngang. Krev separat objekt-/sokkelidentitet og digital godkjenning før et nytt kartpunkt.
