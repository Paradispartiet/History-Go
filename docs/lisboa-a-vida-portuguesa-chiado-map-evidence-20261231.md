# Lisboa – A Vida Portuguesa / Chiado: flytting og digital kartidentitet (K0)

31.12.2026. Kilde- og motivkontroll av den inaktive V1. Ingen endring av kartpunkt, GPS, radius, adgang eller aktivt motiv.

## Identitet og tid

- [Butikkens egen Chiado-presentasjon](https://www.avidaportuguesa.com/pt/lojas/chiado) og [flyttemelding](https://www.avidaportuguesa.com/pt/coisas-da-vida/da-anchieta-para-a-rua-nova-do-almada-mas-continuamos-no-chiado), begge faktisk HTTP 200, identifiserer Rua Nova do Almada 72, i tidligere Livraria Férin. Flyttemeldingen sier den nye butikken tok imot kunder fra 2. august. [Time Outs samtidige august 2024-reportasje](https://www.timeout.pt/lisboa/pt/noticias/ja-pode-fazer-compras-na-nova-a-vida-portuguesa-do-chiado-082724), faktisk 200, bekrefter flyttingen i 2024 og at nedre etasje ennå ikke var åpnet da reportasjen ble skrevet. Rua Anchieta 11 er det tidligere lokalet, ikke denne plasseringen.
- [e-Chiado](https://www.e-chiado.pt/patrimonio/a-vida-portuguesa/), faktisk 200, beskriver den gjenåpnede virksomheten i Férins tidligere lokale og oppgir samme adresse. [Lisbohemian](https://lisbohemian.com/pt/places/a-vida-portuguesa-pt/), faktisk 200, beskriver samme flytting og viser gatefasaden.
- [Nyere Time Out-oppføring](https://www.timeout.pt/lisboa/pt/compras/a-vida-portuguesa-chiado), faktisk 200, oppgir Rua Nova do Almada 72 og innebygd geometri 38.710144,-9.139164. Den omtaler den tidligere butikkens stenging som sommeren 2025, mot den daterte augustreportasjen fra 2024, operatørens flyttemelding og OSM-versjonen fra september 2024. Denne nyere dateringen brukes ikke som historisk kilde; adressen og punktet vurderes uavhengig.
- [OSM node 8401831135 v3](https://www.openstreetmap.org/node/8401831135), faktisk API HTTP 200, 17.09.2024, navngitt A Vida Portuguesa, Rua Nova do Almada, husnumre 70;72;74, 38.7101331,-9.1392222. Adressespennet er kartbidragsyterens registrering, ikke ny dokumentasjon på virksomhetens eiendomsgrenser.

## Geometri

[Kommunens Edificado e Vias lag 0](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0), faktisk 200 for begge kildepunkter, returnerer samme bygningsflate OBJECTID 1672. OSM-punktet ligger ca. 0,04 m innenfor kanten, og Time Out-punktet ca. 4,48 m innenfor i et tilnærmet lokalt tangentplan. Innbyrdes haversineavstand 5,19 m. Gammelt kanonisk punkt 38.7122,-9.1428, radius 80 m, ligger 386,25 m fra OSM og 389,61 m fra Time Out. Ni faktiske z19-flyfotofliser ble gjennomgått visuelt; kvartalet er sammenhengende bybebyggelse, ikke et frittstående butikkanlegg. De to digitale punktene er ikke fysisk dokumenterte innganger eller GPS-ankere.

## Motiv

Operatørens eget utvendige detaljfoto og den nye Lisbohemian-fasaden (1536 × 1152) ble hentet som faktiske HTTP 200. Den viser lys stein, mørkt treverk, en sentral innfelt dør, lyse stripete markiser, glassfelt og innrammede oppslag på begge sider av døren. Time Outs 2024-foto viser historisk butikkinnredning, ikke den fullstendige fasaden. Kommunens historiske bokhandler-PDF ga HTTP 403 ved direkte henting; den er ikke brukt som selvstendig belegg. Eksisterende V1 samsvarer godt med fasadens hovedtrekk, uten å kopiere fotografier, annonser, logoer eller mennesker; motivet er en egen, forenklet KI-illustrasjon, ikke fotografi eller oppmåling.

Eksisterende V1: `bilder/kart/steder/lisbon_a_vida_portuguesa_chiado-v1.webp`, 512 × 341, SHA256 391b4095bbef0a704d1c9e0567acc74d93c54f3ef6bd65add8de5447743581eb, Git blob 69fb852b201cccdd6b1dce2ae3add68181107901; original prosjektillustrasjon History Go.

**HOLD.** Kildene støtter digital stedsidentitet i Rua Nova do Almada, men ingen aktivering, flytting, fysisk registrering eller endring av besøk, radius, GPS eller åpningstider. Nyere dateringskonflikt holdt adskilt. Bilder og flyfoto kun visuell kildekontroll, ikke republiserte kildepiksler.
