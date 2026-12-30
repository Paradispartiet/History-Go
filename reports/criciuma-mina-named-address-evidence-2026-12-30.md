# Criciúma – Mina de Visitação Octávio Fontana: navngitt adressebelegg 30.12.2026

**Evidensundersøkelse, ikke godkjenning av nytt kartpunkt eller besøksanker.** Eksisterende `criciuma_mina_octavio_fontana` beholder `coordStatus: invalid`, `coordType: retained_invalid_visitor_anchor`, `physicalVisitDisabled: true`, tidligere punkt −28.65343, −49.36903 og radius 155 m. Ingen GPS, fysisk adgang, digital kartmarkør eller runtime endres.

## Uavhengig navngitt adresse – etterprøvbar kontroll

[IBGE CNEFE, Censo 2022, Criciúma – kommunefil 4204608](https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio/42_SC/4204608_CRICIUMA.zip) ga én eksakt navngitt, ikke-bolig etableringsoppføring fra 104 585 adresseposter ved et avgrenset navnesøk. Offentlig etablerings-ID **106578134** er `MINA DE VISITACAO OCTAVIO FONTANA`, Rua Quintino Dal Pont, Naspolini, nummer 0, CEP 88810560, koordinat **−28.652546, −49.368490**. `COD_ESPECIE=6` betegner annet etablissementsformål og `NV_GEO_COORD=1` betyr opprinnelig adressekoordinat fra Censo 2022, ikke en blokk-/områdesentrumsberegning, jf. [IBGE metode- og feltbeskrivelse, PDF s. 21](https://www.ibge.gov.br/biblioteca/visualizacao/livros/liv102091.pdf#page=21). Private boligposter er ikke gjengitt eller brukt som stedsbelegg.

[SATC – Mina de Visitação](https://unisatc.com.br/mina-de-visitacao-octavio-fontana/) bekrefter samme gatenavn og bydel, men CEP 88810-800. Den beskriver et overflatemuseum som startpunkt for formidlingen og en separat underjordisk del. [MuseusBr](https://cadastro.museus.gov.br/museus/mina-de-visitacao-octavio-fontana/) oppgir samme navn og adresse, men et tredje, vesentlig forskjellig kartpunkt. Ingen av disse punktene alene må tolkes som oppmålt resepsjonsdør, start på offentlig gangrute eller gjeldende besøksadgang.

| Kilde | Punkt | Rolle |
| --- | --- | --- |
| IBGE CNEFE 2022, ID 106578134 | −28.652546, −49.368490 | Navngitt statistisk adresseobservasjon, opprinnelig koordinat. |
| [OSM node 4487410260 v3](https://www.openstreetmap.org/node/4487410260) | −28.6534246, −49.3690272 | Navngitt museum-POI fra 2017, 110,87 m fra IBGE. |
| [OSM node 13176775519 v1](https://www.openstreetmap.org/node/13176775519) | −28.6533918, −49.3690194 | Portobjekt fra 2025, 3,73 m fra museum-POI; ikke identifisert som publikumsdør. [Way 958431404 v2](https://www.openstreetmap.org/way/958431404) er en kort sti, ikke bygningsgeometri. |
| MuseusBr | −28.6512569, −49.365730 | Registrert kartpunkt, 305,09 m fra IBGE og 402,01 m fra OSM museum-POI. |

Alle avstander er haversine med jordradius 6 371 008,8 m. OSM © OpenStreetMap-bidragsytere, ODbL. Punktgjennomsnitt er ikke tillatt; kildene må først knyttes til det samme fysiske objektet.

## Visuell identitets- og geometriavgrensning

Dette dokumenterer etterprøvbart de navngitte adressekildene fra tidligere undersøkelse, med særskilt datering av den nå kontrollerte satellittflaten. Det erstatter ikke tidligere virtuell tur eller den avviste besøksforankringen.

Ni individuelle Esri World Imagery-fliser ved z18 ble hentet og kontrollert som private referanser. [Esri Imagery REST-tjeneste](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) – Identify ved IBGE-punktet oppga satellittkilde Vantor, WV03, opptaksdato **04.05.2025**, kildeoppløsning 0,31 m, oppgitt posisjonsnøyaktighet 5 m og cache-nivå 12–18. IBGE-punktet ligger i en åpen grus-/veiflate ved skogen; ingen sikkert identifiserbar museumsbygning er synlig på selve punktet. OSM-portobjektet og museums-POI ligger sørover ved tett vegetasjon. [OSM-området](https://api.openstreetmap.org/api/0.6/map.json?bbox=-49.3704,-28.6544,-49.3648,-28.6508) har navngitt vei, museum-POI og port, men ingen navngitt museumsbygning i nærområdet.

SATCs side viser en separat veiskiltstruktur, tunnelportal, lokomotiv foran en trebygning og utstillingsrom. Bildene #1, #2, #6 og #15 ble sett som referanser, men viser ikke en entydig georeferert overflatebygning eller plassering av resepsjonsdøren. [SATCs års-/samfunnsrapport 2023, PDF s. 44](https://unisatc.com.br/wp-content/uploads/2024/10/BALANCO-SOCIAL-2023.pdf#page=44) beskriver hele anlegget som ca. 18 000 m²; tallet alene gir ikke en målt eiendomsgrense. Kartfliser og SATCs fotografier er ikke publisert her, ikke kopiert til kartkunst og ikke brukt som grunnlag for adkomstløfter.

En 2022 utvidelseskonkurranse for gruva ble omtalt som tilbakekalt i [Diário Oficial de Santa Catarina 07.07.2022, s. 105](https://portal.doe.sea.sc.gov.br/repositorio/2022/20220707/Jornal/2936.pdf#page=105). Kommunal kopi ga direkte HTTP 503 og er bare indeksbelagt. Historiske prosjektplaner kan ikke dokumentere en ferdig forbindelse til Mirante; kildeundersøkelsen gir ingen slik påstand.

## Kvitteringer og beslutning

- Første kilde: IBGE ZIP 2 258 652 byte, SHA-256 `f223f390bab1ab4868315cf81753b7764b77dabbb9fad553edcc5acfcc733fef`; metodikk 719 762 byte, SHA-256 `271264541cb4be550fd3aa695f036cf6bef242d61d7b82687cfcea417e5371aa`.
- OSM map.json-svar 55 566 byte, SHA-256 `96d003f565db75b4b0c9fca586ace73801d549df8255ae5deb7e13f40650f74b`.
- Esri Identify-svar 6 759 byte, SHA-256 `3be8d4d7afdd202445fdd7da2e6a58385d777f9f14dcfa5b5954bff5195ccc0a`; ni bildesvar var distinkte, ikke plassholdere.
- SATC stedsside 252 716 byte, SHA-256 `497ddb7068c513297850e49f8ed359c3960b2fe1b016f8ffb84c64201598a228`; årsrapport 4 269 812 byte, SHA-256 `630658e148623d75255dbf46653ff380c5cad17fa06c59ea7b2e3ee0af96a55f`. Direkte kilder HTTP 200 30.12.2026.

**Beslutning HOLD:** Det uavhengige IBGE-belegget identifiserer et navngitt statistisk adressepunkt. Den daterte 2025-satellittflaten viser hvorfor det ikke bør overføres som en eksakt museumsbygning eller publikumsinngang. Overflatemuseet, tunnelportalen og den statistiske adressen må skilles. Digitalt kartpunkt krever egen objektrelasjon og godkjenning; fysisk GPS er fortsatt AV. Ingen endring i canonical Place, indeks, mapDisplayCoordinate, runtime eller GPS/adgang.
