# Lisboa – Palácio Ratton: uavhengig kommunalt kulturminnepunkt (K0)

2. januar 2027. **HOLD.** Dette er offentlig kulturhistorisk kartforskning om palasset. Ingen aktivering, GPS, radius, innsjekking, faktisk adgang, rute eller annen teknisk dataendring. Ingen opplysninger om innvendige rom, drift eller sikkerhet.

[Tribunal Constitucional sitt kontaktside](https://www.tribunalconstitucional.pt/tc/contactos.html) bekrefter offentlig adresse Rua de “O Século” 111. [Nasjonalt kulturminneregister 72428](https://imovel.patrimoniocultural.gov.pt/detalhes.php?code=72428) identifiserer Palácio Ratton/Tribunal Constitucional på samme adresse. Det dokumenterte stedets identitet er ikke et besøkspunkt.

Câmara Municipal de Lisboa, [Património FeatureServer lag 4 (Arquitectura Nobre)](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Patrimonio/FeatureServer/4), returnerer **OBJECTID 79**, COD_SIG 2402, INF_NOME Palácio Ratton, INF_ACTIVO 1, Misericórdia, punkt **38.7140020443, -9.1478402935**. Dette er kommunens navngitte kulturminnepunkt, ikke inngang eller rute. [OSM way 200699369 v4](https://www.openstreetmap.org/way/200699369) navngir samme anlegg på Rua de O Século 111. Kommunepunktet ligger ca. 3,69 meter innenfor den offentlige bygningsflaten og 2,84 meter fra flatesentrum, så kildene støtter hverandre. Tilnærmet lokal beregning, ikke oppmåling.

Dagens canonical History Go-punkt 38.7227, -9.1421 (r=100) ligger ca. **1087,87 m** unna. Eksakt canonical blob ved kontroll c968e2f93e59cbfec0e8c46a85031893286a23a7: `a44729db57cacce5e1ae2e62224d9a5753a16b8d`. Et eventuelt fremtidig kildebasert digitalt punkt: 38.714002, -9.147840. Dette krever særskilt godkjenning; ingen GPS/onsite slutning.

Eksisterende inaktive kartvariant V2 (512×348 RGBA, SHA-256 `6f4df6f38da1855f55286b02c63e3686af66adabba83dc652fd45c5b5b16a250`, Git blob d546e3360f63fd6c6911b677480ddac84756d972) er kontrollert mot det offentlig tilgjengelige [dokumentarfotoet av fasaden](https://commons.wikimedia.org/wiki/File:Pal%C3%A1cio_Ratton.png): lys pusset nyklassisistisk fasade, sentralt rustikert steinparti og dekorative jernrekkverk. V2 er en forenklet, representativ kunstillustrasjon, ikke eksakt dokumentarisk fasade eller inngang; det eldre symbolske V1 forblir også inaktivt. Ingen ny kunstvariant nødvendig på dette grunnlaget. Ingen kildemedia kopieres.

| Direkte hentet kilde | HTTP | Byte | SHA-256 |
|---|---:|---:|---|
| Domstolens offentlige adresse | 200 | 60 321 | `4f412fa81ef4c7957e19ecb23e4c58540bf6bc0f8f6ca30003fed0bd05762f5d` |
| Nasjonalt kulturminneregister 72428 | 200 | 17 955 | `cd08aa612167fd4cec517dbf3a7187cdab27b3b75ebeee2fe1d0b5712c8e67c3` |
| CML Património 4 query | 200 | 1 328 | `603729e6e58918181479d312eb4d24008b7cd794d5b1993ffbd86f1390af8cf0` |
| Navngitt OSM way full JSON | 200 | 1 809 | `9cfe44998c54fc64a9fa03111f3ebf9caf2e978e02dcafc1778519773281230d` |
| Offentlig fasadefoto fra Commons (visuell kontroll) | 200 | 1 261 047 | `b41cf7ce2102230920f2549eff2d098c594af06c997a037b5e0a1f87dcbe59e4` |

CML GET-filter: `UPPER(INF_NOME) LIKE '%RATTON%' OR UPPER(INF_NOME) LIKE '%TRIBUNAL CONSTITUCIONAL%'`; `outFields=OBJECTID,COD_SIG,INF_NOME,INF_MORADA,FREGUESIA,INF_ACTIVO`, `returnGeometry=true`, `outSR=4326`. Kun offentlig stedets identitet og kartpunkt. Det gjøres ingen påstand om offentlig besøksrett.
