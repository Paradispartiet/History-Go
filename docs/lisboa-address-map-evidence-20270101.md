# Lisboa – ny kontroll av tre kommunale adresseflater (K0)

1. januar 2027. Bare dokumentasjon, ingen endring av kart-, GPS-, radius-, besøks-, quiz- eller illustrasjonsdata.

# Cinema Ideal – avklaring av de kommunale bygningsadressene

1. januar 2027. Kildebelegg for digital kartplassering, ikke fysisk inngang. Viderefører #9040.

Cinema Ideal er oppført av ICA og Trienal de Arquitectura ved Rua do Loreto 15/17. Kommunens aktive kinoregister (POICultura, OBJECTID 1) oppgir nr. 15 og punktet 38.7105419552, -9.1442189006. OSM node 3999905204 v3 er navngitt med adressen 15/17, men punktet ligger ca. 15,5 meter fra kommunens punkt.

Den nye, avgjørende kontrollen er at CMLs tre Edificado-polygoner faktisk har registrerte adresseintervaller:

| CML OBJECTID | Registrert adresse | Resultat |
| --- | --- | --- |
| 17494 | Rua do Loreto, 13–19 | Omfatter dokumentert kinonummer 15/17; CML-punkt 5,255 m innenfor ringen |
| 26804 | Rua do Loreto, 21–25 | Omfatter ikke 15/17; OSM-punkt 0,468 m innenfor ringen |
| 13492 | Rua da Emenda, 114–124 | OSM-punkt 0,468 m utenfor ringen |

Dette fjerner den tidligere uklarheten om hvilken bygningsadresse som passer med kildene. Det kommunale punktet ligger ca. 142 m fra nåværende markør, innenfor riktig adresseintervall. Det er det sterkeste kildebaserte digitale kartpunktet. Kildene viser ikke nøyaktig besøkstilgang, inngang, rom eller gangrute.

**HOLD:** Ingen endring av mapDisplayCoordinate, canonical lat/lon/r, GPS, radius, fysisk adgang, quiz eller illustrasjon. Aktivering krever særskilt beslutning. Eksisterende inaktive V1-fasademotiv beholdes.

Kilder: CML Edificado og POICultura Cinema, OSM node 3999905204 v3, ICA Cinetoscópio 2026 p. 147 og Trienal de Arquitectura (se eksisterende #9040 for kildelenker). Direkte HTTP 200 og SHA-256 er arkivert. Avstandsberegning i lokal tangentprojeksjon; tilnærmet nøyaktighet.


---

# Jerónimo Martins – kontroll av kommunale bygningsadresser

Den eksakte CML Edificado-spørringen MORADA LIKE '%Actor António Silva%' 1. januar 2027 returnerte HTTP 200 og to bygningsflater: OBJECTID 6792 (Rua Actor António Silva 5–5C) og 53091 (3–3D). Ingen rad med selskapets oppgitte husnummer 7 ble returnert. Operatørens eksisterende navngitte punkt 38.7601126,-9.1566948 ligger henholdsvis ca. 18,7 m og 44,8 m utenfor disse ringene. Dermed kan ingen av de to adressene brukes til å plassere selskapets husnummer 7. Fravær i kommunens lag er ikke bevis for at adressen ikke finnes.

Kilde: CML Edificado_e_Vias FeatureServer/0/query; JSON 2193 byte SHA-256 8367e815b0c35539218eafb4561de556204a77844e94ace191065ebaaa2f7155. Supplerer #9058. Ingen fysisk adgang, koordinat, GPS, radius, kartmotiv eller besøksanker endres. V1 historisk illustrasjon og HOLD beholdes.


---

# Village Underground Lisboa – operatørens adresseflate avgrenset

1. januar 2027. Supplerer #9051. Ingen kartaktivering.

Ny CML Edificado-spørring viser to separate adresseflater:
- OBJECTID 26988, Rua Primeiro de Maio a Alcântara 103, ca. 50,32 m²: kommunens POICultura-punkt ligger 3,59 m innenfor flaten. Støtter den eldre institusjonelle adressen ved Museu da Carris.
- OBJECTID 56496, Avenida da Índia 52, ca. 165,29 m²: samsvarer med dagens operatøradresse. Omtrentlig flatesentrum 38.70087073,-9.17851002 ligger ca. 34,78 m fra den navngitte OSM-kafémarkøren; OSM-punktet ligger 25,78 m utenfor adresseflaten. Det kommunale eldre punktet ligger 226,44 m fra den nye flatens sentrum.

Kildene skiller altså institusjonell referanse og dagens adresse, men verifiserer fortsatt ikke utstrekningen til det navngitte kulturmiljøet, de enkelte containerne, adgang eller fysisk besøk. Flatesentrum er kun forskningsbelegg, ikke foreslått fysisk inngang. Eksisterende V1 og nåværende canonical lat/lon/r, mapDisplayCoordinate, GPS, radius, adgang, illustrasjon og quiz beholdes uendret.

Kilde: CML Edificado query HTTP 200, 2820 byte, SHA-256 e1bd937d20b0db29b9319ba209704f27c210aa810e521bb51d2ebe29dc547fd0. Operator https://vulisboa.com/contacto; øvrige POI-, OSM- og arkitekturkilder i #9051. Lokal tangentberegning, ikke oppmåling.

## Direkte dataforespørsler og kontrollspor

Alle kommunale forespørsler var GET mot det offentlige CML-laget [Edificado e Vias](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0). Filteret og returfeltene er gjengitt slik at kontrollen kan gjentas:

- Cinema Ideal: `OBJECTID IN (17494,26804,13492)`, HTTP 200, 2489 byte, SHA-256 `69b87874f0283877065b4cc1e7ccb5edb5d8480e3477ddc68dc7e31e853c6d2a`. [CML kinopunkt](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POICultura/FeatureServer/2/query?where=OBJECTID%3D1&outFields=%2A&returnGeometry=true&outSR=4326&f=json) HTTP 200, SHA-256 `092792e1f6d31742dac76473987c3753a1f96ee7ae0827a47e8e5e639a0b753c`. [OSM node](https://api.openstreetmap.org/api/0.6/node/3999905204.json) HTTP 200 SHA-256 `e420b77a9ed1b86ea6ef016a3fb42ba332eed5e5eec743ec102f38e02ea6baef`.
- Jerónimo Martins: `MORADA LIKE '%Actor António Silva%'`, HTTP 200, 2193 byte, SHA-256 `8367e815b0c35539218eafb4561de556204a77844e94ace191065ebaaa2f7155`.
- Village Underground: `OBJECTID=26988 OR MORADA LIKE '%Avenida da Índia,%52%' OR MORADA LIKE '%Avenida da Índia,%50-54%'`, HTTP 200, 2820 byte, SHA-256 `e1bd937d20b0db29b9319ba209704f27c210aa810e521bb51d2ebe29dc547fd0`.

Returfelter i bygningsspørringene var OBJECTID, COD_SIG, IDTIPO, NPRINCIP, MORADA og Shape__Area (og Shape__Length for Cinema Ideal), `returnGeometry=true`, `outSR=4326`, `f=json`. Alle tre holdes fortsatt uten aktivering.
