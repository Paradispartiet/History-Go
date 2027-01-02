# Locomóvel / Praça da Chaminé – navngitt historisk objektkart (K0)

**Dato:** 2027-01-01. **Status: HOLD.** Tillegg til [rapporten om de to daterte satellittflatene](criciuma-locomovel-two-date-pad-evidence-2026-12-30.md). Ingen endringer i sted, kanonisk koordinat, radius, kartvisning, adgang, GPS eller runtime.

## Originalkilden som manglet

Ivanete de Mesquita Orsi Vieira, *Configuração e apropriação do espaço público: estudo de duas praças em Criciúma/SC*, Universidade Federal de Santa Catarina (2010), [repository](https://repositorio.ufsc.br/handle/123456789/103312), [original PDF, ordinær alternativ XMLUI-lenke](https://repositorio.ufsc.br/xmlui/bitstream/handle/123456789/103312/286697.pdf?sequence=1). HTTP 200, 29 619 311 byte, SHA-256 `eb318444e06ebbe6b79163fb282726101f55310312bd4e1f026c27100e5ce4ce`, 108 PDF-sider.

På PDF-side 91, trykt side 90, figur 41, er Praça da Chaminé tegnet i målestokk 1:1000. En rød, avlang, kantet form i det sørøstlige hjørnet er særskilt merket «locomotiva à vapor» (forfatterens betegnelse). Skorsteinen, betongmonumentet, idrettshallen, helsestasjonen, parken og passasjerskuret er egne elementer. Figuren dokumenterer dermed den historiske plasseringen av et damputstillingsobjekt som er **adskilt fra skorsteinen**, ikke en oppmålt besøkssone eller en presis identifikasjon av dagens maskin. Den tekniske betegnelsen «locomotiva» i studien er ikke automatisk identisk med «locomóvel» i den nyere kilden.

## Historisk kart mot dagens plasspolygon

Et nytt [OSM-uttrekk](https://api.openstreetmap.org/api/0.6/map?bbox=-49.3505,-28.681,-49.3465,-28.677) ga HTTP 200, 201 946 byte, SHA-256 `ca87e32d674102544f04395656cc8ea6fa604ebea6aebf3bb3fbb5adcaf780fa`. Det inneholder navngitt Praça da Chaminé [way 240565342 v2](https://www.openstreetmap.org/way/240565342), separat navngitt Ginásio de Esportes way 241636408 v2 og klinikken 24 Horas Prospera way 921808203 v1. © OpenStreetMap contributors (ODbL).

Vektorformen i originalens figur 41 består av fire fylte vektortrekanter, indeks 7764–7767 etter siderotasjon i PyMuPDF. Vektet geometrisk sentrum ble beregnet fra disse og kalibrert mot seks håndavleste omtrentlige hjørner/bendepunkter langs plassens eksisterende OSM-polygon, **uten å bruke den tidligere foreslåtte maskin-/sokkelposisjonen som kontroll**.

- Kontrollenes RMS-restavvik: 5,50 m; maksimum 6,90 m. Avledet historisk formareal omtrent 33 m², ikke et målt nåværende sokkelareal.
- Seks leave-one-out-beregninger: avvik mellom resultatene og full tilpasning 0,14–3,02 m; utelatt kontrollpunkt har maksimum 11,55 m restavvik. Dette er ikke absolutt nøyaktighet.
- Omtrentlig uavhengig kontroll mot sentrum av den navngitte idrettshallens nåværende OSM-form: 5,87 m avvik. Ulike eldre/nye takformer begrenser kontrollen.
- Historisk formtyngdepunkt, kun undersøkelsesposisjon: ca. **-28.679285, -49.348301**. Det er 44,4 m fra plassens digitale arealanker og ca. 299 m fra den ugyldige kanoniske maskinkandidaten.

| Tidligere visuelt forskningspunkt (ikke godkjent anker) | Dato | Avstand til historisk estimat |
|---|---|---:|
| -28.67925194, -49.34825376, mørk gjenstand | 24.01.2023 | 5,92 m |
| -28.67926371, -49.34824973, lys flate | 04.05.2025 | 5,54 m |

De omtrent 6 meterne er i samme størrelsesorden som både det historiske kartets interne tilpasningsavvik og den tidligere dokumenterte satellittkildens 5 m oppgitte posisjonsnøyaktighet. Ny kilde gir **uavhengig støtte til det tidligere avgrensede sørøstlige sokkelområdet**, ikke et verifisert objektsentrum. Ikke kombiner estimatene til et falskt mer presist kartpunkt.

[ARKEOS 58, s.331–332](https://canionsdosul.org/wp-content/uploads/2025/04/Revista_Arkeos-58_2024.pdf#page=332) og [Engeplus, restaureringen](https://engeplus.com.br/noticia/locomovel-da-praca-da-chamine-e-restaurado-em-criciuma-veja-fotos-225238) fra forrige dokumentasjon gir type- og fotobelegg, men ingen ny målt posisjon etter gjenplasseringen. Satellittbildet fra mai 2025 ble tatt mens maskinen var fjernet. Det er ikke bevist at gjenplasseringen skjedde på identisk sokkel, eller at det historiske kartet viser akkurat samme stående maskin. Ingen kartfigur, foto eller tredjeparts kildepiksler gjengis her.

## Vedtak

**HOLD.** Bevar eksisterende `criciuma_locomovel_praca_da_chamine` med `coordStatus=invalid`, `physicalVisitDisabled=true`, radius 25; ikke endre `criciuma_praca_da_chamine` sitt verifiserte separate arealanker. Ny, uavhengig historisk objektavgrensning ligger innen omtrent seks meter fra den identifiserte mulige sokkelen i begge tidligere satellittflater. Neste trinn krever faktisk kildebekreftet, nåværende maskin-/sokkelidentitet etter restaureringen og avgrenset digital godkjenning. Ingen fysisk inngang, veivisning eller GPS-innsjekk godkjennes. Criciúma forblir 51 steder, 43 digitalt åpne, åtte holdt lukket, fysisk 0/51.
