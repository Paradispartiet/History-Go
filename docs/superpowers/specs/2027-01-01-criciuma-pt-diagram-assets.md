# Criciúma: portugisiske etiketter inne i fem fagillustrasjoner

Avgrenset visningsrettelse for tidligere bestilt brasiliansk portugisisk. De fem egne originalvektorene beholdes byte-identisk. Nye separate PT-BR SVG-er har oversatt tekst, tittel og beskrivelse; original geometri og tall er uendret. Tre naturdiagrammer har i tillegg en solid mørk fagdiagramflate for lesbarhet. Dette er ikke kartikoner, fotokopier eller besøksbevis.

`mediaAsset` velger en PT-variant bare for de fem navngitte sted/rolle-kombinasjonene, eksakt kildefilbane, SHA-256 og fersk kildebundet mediepakke. Manglende/stale/andre språk beholder den kanoniske banen. PlaceCard hero, front, mini og fullbilde bruker visningsbanen; feil ved lasting faller tilbake til kanonisk original. Fagverk velger samme variant når den kanoniske hovedillustrasjonen brukes. Identiteter, dokumentarfoto, kreditering, kilde/lisens, kart, quiz, GPS, koordinater og adgang er uendret.

## Eksakte filer

| Sted / rolle | Norsk original | Original SHA-256 | PT-variant | PT SHA-256 |
|---|---|---|---|---|
| criciuma_rio_criciuma / image | `bilder/illustrasjoner/places/criciuma_rio_criciuma_2012_oksygen_hero.svg` | `98da5b95afc43e258339471ff0bdf981bed6d69a8ab5373dd06b01a628de8f0b` | `bilder/illustrasjoner/places/criciuma_rio_criciuma_2012_oksygen_hero_pt_br.svg` | `110c5b9f4d0543216164faf6c7a3d0a381d7f06742686cf112bb98efb6564c49` |
| criciuma_parque_ecologico_jose_milanese / image | `bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_hero.svg` | `7951e2371f35ecec739fe7a3a2d997f751e1b107f607af4d30b3c1191580adf7` | `bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_hero_pt_br.svg` | `17a043ca0a53b517cd1fb33578e36bc3c4e2012fc1a9c5982b20124a55a78040` |
| criciuma_parque_ecologico_jose_milanese / frontImage | `bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_front.svg` | `102ea946eccc0b81faaf4ab878f8ecdd256c041377df50cbf0e0500d101ca96b` | `bilder/illustrasjoner/places/criciuma_parque_ecologico_jose_milanese_bromelia_front_pt_br.svg` | `939a72abf0a48d3d8eb0fbfd4759d6c2dbfaadb00a3af47bb14a8577b215a744` |
| criciuma_cruz_sao_paulo_apostolo / image | `bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_hero_v667.svg` | `316ac262d362b1884a7c028670466ad9539224c40affbc734ac2c970ace165f6` | `bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_hero_v667_pt_br.svg` | `d7ab22ea4dab62cf52b2a93e309a9559fd14cf8b5facb4c0160a38193fdd4df4` |
| criciuma_cruz_sao_paulo_apostolo / frontImage | `bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_front_v673.svg` | `9c1ca893239438aa07a1525e40dce0b7d3473f997bac0072e6dbf0b7f537eabf` | `bilder/illustrasjoner/places/criciuma_cruz_sao_paulo_apostolo_front_v673_pt_br.svg` | `a38a4d0cf0059883dc0f72f2c1e637bae4b00e63c13ee208e1da08d1f8b6eaad` |

Kilde og rettigheter følger fortsatt originalens `imageMeta` / `frontImageMeta`; de nye filene er kun bearbeidelser av History Gos egne fag- og redaksjonelle vektorer. Ingen eksterne foto eller kart kopiert. Den portugisiske varianten av korsets abstrakte materialmotiv er ikke en gjengivelse av Jussara Guimarães' kors.

## Kontroll

- 20 Node-tester i eksisterende mediepakke/regresjon; de nye testene feilet først mot original implementasjon og består med varianten.
- Faktisk Chromium i lokal avgrenset fixture med full i18n-loader og bildeviser, eksakt PlaceCard medieblokk, 390/768/1440 px: 18 hero/front/fullbilde-visninger. Norsk gjenopprettes; HTTP404 for ny variant gir originalbilde i alle bredder. Ikke innlogget produksjonsapp-bevis.
- Full repository-CI og produksjonsparitet gjenstår; ingen kart- eller besøksaktivering.
