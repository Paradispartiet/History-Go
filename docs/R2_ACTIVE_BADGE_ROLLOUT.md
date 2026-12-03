# R2 – aktive merkebilder, gruppevis migreringsgrunnlag

Status 29.11.2026. Kategori- og bildestier er hentet fra `data/badges/index.json` og de 19 tilhørende kategorifilene på commit `86c6c7af5c5ad65fdb784803fa4b89038ab4453f`. Filstørrelser er slått opp i eksisterende [medieregister](R2_MEDIA_INVENTORY.tsv), som er et historisk snapshot. Alle stier finnes i registeret. Dette er ikke en ny byteverifisering, rettighetsgodkjenning eller opplastingsrapport.

| Kategori | Referanser | Byte i registeret | Format |
|---|---:|---:|---|
| historie | 15 | 7641327 | PNG/WebP |
| religion | 9 | 108908 | WebP |
| vitenskap | 17 | 7828014 | WebP |
| filosofi | 1 | 340060 | WebP |
| kunst | 11 | 5184356 | WebP |
| scenekunst | 8 | 4362162 | WebP |
| by | 11 | 7123696 | WebP |
| musikk | 10 | 4665278 | WebP |
| litteratur | 9 | 4139784 | WebP |
| natur | 1 | 76044 | WebP |
| sport | 1 | 2753409 | PNG |
| politikk | 1 | 2592220 | PNG |
| naeringsliv | 1 | 13964 | WebP |
| subkultur | 1 | 2444118 | PNG |
| film_tv | 13 | 5844272 | WebP |
| media | 1 | 8792 | WebP |
| psykologi | 1 | 378340 | WebP |
| helse | 1 | 365982 | WebP |
| utdanning | 1 | 377838 | WebP |
| Sum | 113 | 56248564 | |

Hver kategori teller unike stier innenfor eget hovedmerke og `subBadgeImages`. Sum er kategorireferanser, ikke en garanti for globalt unike filer. Originaler, masterfiler, inaktive kandidater, språkvarianter utenfor disse feltene, QuizCards og stedsbilder inngår ikke.

## Neste produksjonsporter

1. Fullfør PlaceCard-piloten (#7612), og kontroller faktisk iPad/Safari, lokal reserve og offline. Separat pilotvisning og simulert Chromium er ikke alene produksjonsgodkjenning.
2. Musikk er byteverifisert i R2 (10 filer). Kunst er teknisk klargjort (11 filer), men [proveniensgjennomgangen](R2_KUNST_PROVENANCE.md) har åpne rettighetspunkter. Ikke overfør hele gruppen før avklaring.
3. Prioriter rene WebP-grupper med verifiserbart opphav, eksempelvis Religion, Scenekunst og Vitenskap. Ingen nye kategorier er opplastet gjennom dette arbeidet. Faktiske aktive filer må inventeres på nytt før hver overføring.
4. Historie har blandede formater; Sport, Politikk og Subkultur har PNG. Eksisterende pilot avviser PNG. Utvid MIME-/headerkontroll og resolver eksplisitt før eventuell overføring; ikke rekomprimer originaler i denne migreringen.
5. Kart: `js/map.ts` har to separate opprettelsesbaner for område- og detaljmarkører. Behold kategoriens lokale bildesti som identitet; behold zoom, symbolfallback og størrelsesoppdatering. Den genererte `js/map.js` skal samsvare med TypeScript-kilden. Test markørfjerning og raske zoomskifter.
6. Bruk permanent godkjent distribusjonsorigin før ordinær aktivering. Utviklingsorigin er kun pilot. Ingen sletting eller endring i eksisterende appadresse.

Ingen runtime- eller bildeendringer i denne dokumentasjonen.
