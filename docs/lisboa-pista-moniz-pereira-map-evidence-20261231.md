# Lisboa – Pista de Atletismo Professor Moniz Pereira: anleggsidentitet, kartgeometri og motiv (K0)

31.12.2026. Kontroll av inaktiv V1. Ingen koordinat-, radius-, besøks- eller GPS-endring.

## Navngitte kilder og avgrensning

- [Federação Portuguesa de Atletismo, Regulamento técnico, Campeonato Nacional de Clubes 2024](https://fpaportalonline.blob.core.windows.net/portalfpa-public/2024/05/RTecnica_AL_2024_CNac_CLubes_Apuramento_-_vfinal2.pdf), faktisk HTTP 200. PDF side 4 navngir Pista de Atletismo Municipal Professor Moniz Pereira og Rua João Amaral, 1750-423 Lisboa, ved 38.78256532337495,-9.153937287969358. Dette er et arrangementssteds oppgitte kartpunkt, ikke en dokumentert fysisk inngang. Det er historisk dokumentasjon fra 2024, ingen påstand om aktuelle åpningstider.
- [Associação de Atletismo de Lisboa, contactos](https://aalisboa.com.pt/contactos), faktisk HTTP 200, skiller foreningens kontoradresse fra Pista Moniz Pereira i Rua João Amaral og bekrefter sistnevnte postnummer.
- [Polytan, prosjektbeskrivelse](https://www.polytan.com/en/references/pista-de-atletismo-municipal-professor-moniz-pereira-lissabon), faktisk HTTP 200, navngir banen i Santa Clara og beskriver eget arbeid i 2024 med rødt løpedekke, åtte løpebaner, forlenget sprintstrekning og friidrettsfasiliteter. Prosjektets sju fotografier ble hentet og kontrollert som privat visuelt kildegrunnlag, herunder ett flyfoto og bilder av kastbur, banemerking og tribunene. Ubekreftet reklametekst brukes ikke som selvstendig historisk autoritet.
- [OSM way 105283575 v5](https://www.openstreetmap.org/way/105283575), faktisk API HTTP 200, er en lukket ring med 45 distinkte koordinatposisjoner som er navngitt Pista de Atletismo Municipal Professor Moniz Pereira; tags leisure=sports_centre, sport=athletics, Rua João Amaral, Lisboa. Geometrien avgrenser sportsanlegg, ikke inngang eller en verifisert adgangsgrense. Den aktuelle kommunale stedskatalogen og sportskart-PDF ga HTTP 403 ved henting, og er ikke selvstendig bekreftelse i dette notatet.

## Beregnet kartgeometri

| Kartreferanse | Koordinat | Forhold til OSM-ringen |
| --- | --- | --- |
| Eksisterende kanonisk punkt, radius 200 m | 38.76260000,-9.16320000 | Utenfor, ca. 2 345–2 361 m fra de kildebaserte punktene |
| FPA arrangement 2024, s. 4 | 38.78256532,-9.15393729 | Inne, 53,09 m fra nærmeste ringkant |
| Beregnet flatesentroide | 38.78240606,-9.15389767 | Inne, 45,06 m fra nærmeste ringkant |

Polygonareal ca. 26 666 m² (lokal tangentplan med middeljordradius 6 371 008,8 m); sentrum beregnet med shoelace-metode på samme plan, avstander mellom koordinater med haversine. FPA-punktet ligger 18,04 m fra flatesentroiden. Begge er inne i navngitt sportsanlegg, men representerer ikke en spesifikk dør, port, kjørerute eller godkjent GPS-innsjekking. Det gamle punktet er klart utenfor den navngitte anleggsflaten.

## Motivkontroll

25 faktiske z19-fliser av Esri World Imagery ble satt sammen og kontrollert visuelt, sammen med de sju prosjektfotografiene fra banedekkleverandøren. Flyfotomosaikkens opptaksdato er ikke fastslått. Den viser en nord-nordøst/sør-sørvest-orientert rød løpeoval rundt en grønn rektangulær infield, et kastbur ved sørenden, tribunetrinn i sør, en lys plass og bygning mot nord og vegetasjon rundt den buede enden. Polytans bilder viser den røde ovalen, grønne infield, felter, kastbur og tribuner i nærbilder. De gir uavhengig identitetsstøtte, ikke adgang eller nåtilstand.

Eksisterende V1 gjengir denne særegne grunnformen og orienteringen, den nordlige bygningen, grønt midtfelt, rød bane, blå felter og kastbur ved sørenden. Motivet er fortsatt en stilisert, selvstendig illustrasjon; vegetasjon og smådetaljer er ikke en målfast plan eller presise inspeksjonsopplysninger. Ingen kildefotografipiksler, flyfotopiksler eller kommersielle prosjektbilder republiseres.

V1: `bilder/kart/steder/lisbon_pista_moniz_pereira-v1.webp`, 512 × 512 RGBA, SHA256 0856659376d283b623cc26441a04b8c9082d6dda220fd224d0f2561719e5a690, Git blob 7d649de7759be1048b8983123ddc8e60e74602da, History Go prosjektillustrasjon.

**HOLD – dokumentasjonsklasse K0.** Aktiv kartmarkør og GPS/innsjekking forblir uendret. Geometrien støtter en senere særskilt beslutning om digital kartvisning av idrettsanlegget og en egen motivplassering, ikke fysisk adgang, radius, besøksanker eller rute.
