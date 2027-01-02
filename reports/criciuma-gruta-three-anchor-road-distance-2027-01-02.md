# Criciúma – Gruta Nossa Senhora de Lourdes: tre kildepunkter og målt gateavvik

Kontrollert 2. januar 2027. **K0: kildebelegg, ingen endring i kartpunkt, GPS, radius, adgang, rute eller digital åpning.** Supplerer [Integratur-undersøkelsen](criciuma-gruta-integratur-reference-2027-01-02.md) og [Geo360/CNUC-kontrollen](criciuma-cnuc-geo360-evidence-2027-01-02.md).

## To lenker er én og samme navngitte kartoppføring

[Bairu](https://bairu.com.br/criciuma/eventos/turismo-passeios/gruta-nossa-senhora-de-lourdes) ble faktisk hentet (HTTP 200, 49 724 byte, SHA-256 `403af49522864f6b4220faad6ad74b3f85aebe4913110faa3230b99d592ab5a4`). Dets [kartlenke](https://maps.app.goo.gl/ynP5BLUtsep9M4rZ6) og den tidligere [Viva Criciúma-kartlenken](https://maps.app.goo.gl/p7egqwtQMuU7aGSE7) ble også faktisk fulgt, begge HTTP 200. Begge lander på samme Google Maps-stedsidentifikator `0x95218284a3659365:0xcad61465733bdb15` og samme navngitte objektpunkt -28.6721408, -49.370922; URL-ens brede kartkamerasenter er ikke et objektpunkt. Dette er to henvisninger til én kilde, ikke uavhengige landmålinger.

Bairu-kartets svar: 232 258 byte, SHA-256 `b300edc0418bf6780b1fcc61bd75b32155a57eddfab009f4e4b6b95fee2bdd7e`. Viva-kartets svar: 234 171 byte, SHA-256 `73f802f8f85b2b679e2ee28503e5137c7047ee49e76509e5f2b4a9d333ccbdea`. HTML er dynamisk. Det eldre History Go-punktet -28.6641, -49.3812 ligger om lag 1,34 km fra Google-punktet; den eksisterende `coordStatus: invalid` og `physicalVisitDisabled: true` er intakt.

## Faktiske OSM-linjer: nærhet til gate er ikke en inngang

[Avgrenset OSM-uttrekk](https://api.openstreetmap.org/api/0.6/map.json?bbox=-49.3720,-28.6732,-49.3699,-28.6711) 2. januar: HTTP 200, 10 075 byte, SHA-256 `5b3116fe3da2ac116f0410cec903757f8fae34defb89a3fb67826daff939bbf1`. Det inneholder 36 elementer, men ingen navngitt grotte eller geometri for anlegget. [Rua Engenheiro Fiúza da Rocha, way 501107869 v2](https://www.openstreetmap.org/way/501107869) og [Rua Timóteo Batista, way 222916927 v3](https://www.openstreetmap.org/way/222916927) er kartlagte veisenterlinjer, ikke oppmålte kantlinjer eller besøksinnganger. Avstandene nedenfor er minste avstand til et faktisk polyline-segment, beregnet i en lokal equirektangulær projeksjon (111 195 m per breddegrad, lengdegrad skalert med cosinus av breddegrad). Dette er omtrentlige GIS-avstander, ikke gangavstander eller målenøyaktighet for kildene.

| Kildepunkt | WGS84 | Til Fiúza da Rocha | Til Timóteo Batista |
|---|---|---:|---:|
| IBGE CNEFE 2022 (tidligere dokumentert etableringspunkt) | -28.672075, -49.371043 | 5,61 m | 14,00 m |
| Google-navngitt attraksjon (to lenker, samme ID) | -28.6721408, -49.370922 | 2,05 m | 0,87 m |
| Integratur UNESC/AMREC (tidligere dokumentert portalpunkt) | -28.672089, -49.370688 | 18,51 m | 21,26 m |

Dermed er Google-punktet praktisk talt på den kartlagte sidegatens senterlinje nær krysset. Dette støtter tidligere visuell mistanke om et generelt attraksjons-/gatemarkørpunkt. IBGE og Integratur er heller ikke dokumentasjon på porten, vaktbua eller steinnisjen. Tallene er ikke en ny kandidatlokalisering; interpolasjon eller gjennomsnitt av punktene ville skape falsk presisjon. OSM-data © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright).

Tre direkte Nominatim-søk (navn, eksakt adresse 512, gatenavn) ga henholdsvis 0 treff, vegtreff uten husnummer, og vegtreff. Ingen eksakt offentlig nummer-/objektgeometri ble returnert.

## Flyfotokontroll og kildebegrensning

25 faktiske Google-satellittfliser z20 over Google-punktet ble dekodet og visuelt kontrollert; grønt tredekke, høye bygg og skygge ved gatekrysset er tydelige. Ved [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer), z19 svarte 9/9 fliser HTTP 200, men de var tekstplasserholdere («Map data not yet available»), **ikke flyfoto**. Derimot ga z18 9/9 dekodbare faktiske flyfotofliser. De viser samme overordnede by- og vegetasjonskontekst, uten en entydig avgrensning av grotta. Ingen opptaksdato er påvist. Det tidligere Integratur-portbildet befestet grønn port, vaktbu og nabobyggets fasade som visuell referanse; flyfoto kan ikke identifisere disse sikkert under skyggen/vegetasjonen. Ingen kartfliser, skjermbilder eller kildefoto kopieres inn i History Go.

Direkte forespørsler til Viva, FCC, kommunens 2026-melding, transparensoversikten og CDM-PDF fra 2021 svarte HTTP 503 i denne kontrollen; tidligere belegg og søkeindeks er ikke en ny direkte verifisering. [Engeplus 2026](https://engeplus.com.br/noticia/gruta-nossa-senhora-de-lourdes-ja-recebeu-mais-de-2-8-mil-visitantes-em-criciuma-235261) svarte HTTP 200 (179 042 byte, SHA-256 `fe4823deee58926415f48e5264f88c650d7ab78ebb5657c82cf5ea134a4071d0`), og er fortsatt historisk bekreftelse på gjenåpningen og utdanningsvirksomheten, ikke et målsatt kartpunkt.

**Beslutning: HOLD.** Ingen lokalisering av steinnisje, port eller inngang er bevist. Ingen ny koordinat, kartmerkeflytting, fysisk adgang, besøksradius, rute, quiz, PlaceCard, visuell aktivisering eller GPS. De neste relevante beleggene er uavhengig navngitt offentlig geometri for attraksjonen eller georeferert gate-/objektreferanse, ikke mer av det samme Google-punktet. Ingen nye private eiendoms- eller personopplysninger innhentet.
