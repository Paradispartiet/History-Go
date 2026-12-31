# Lisboa – Anjos70: tidligere lokale identifisert, ikke nåværende markedsplass

**HOLD.** Ingen koordinat, digital aktivering, GPS, radius, adgang eller fysisk besøksmulighet endres. Det tidligere lokalet er ikke en fast lokalisering for dagens flyttende marked.

## To kommunale kartregistre og faktisk vertsbygning

[Anjos70s egen historikk](https://anjos70.org/sobre) beskriver at markedet begynte i 2012 ved Regueirão dos Anjos 70, at bygningen ble solgt og at det faste lokalet ble stengt. Markedet fortsatte på forskjellige arenaer; organisasjonens historie er ikke det samme som en nåværende, fast besøksadresse. [NiT om stengingen](https://www.nit.pt/cultura/teatro-e-exposicoes/espaco-anjos70-vai-fechar-definitivamente-mas-novos-projetos-podem-nascer-daqui) gir supplerende samtidshistorikk. Begge sidene ble lest via det offentlig tilgjengelige søkeindekserte materialet; nye direkte forespørsler fikk HTTP403, og er ikke registrert som verifiserte HTTP200-svar.

Nye faktiske direkte kommunale GIS-spørringer 31.12.2026:

- CML [Edificado e Vias](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0), OBJECTID 64340, COD_SIG 0602302004001, Regueirão dos Anjos **68–70**, areal 860,32 m².
- [POICultura lag 5](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POICultura/FeatureServer/5), OBJECTID78, navn Núcleo Criativo do Regueirão, adresse nr.70, punkt 38.725338987489, −9.13571713062119. Det ligger 11,80 m innenfor CMLs bygningsflate.
- [POICultura lag 7](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POICultura/FeatureServer/7), OBJECTID22, Anjos 70 – Núcleo Criativo do Regueirão, samme adresse, men punkt 38.7254911008411, −9.1358620551391 ligger 3,80 m utenfor bygningsflaten.
- [OSM way 98824308 v4](https://www.openstreetmap.org/way/98824308), merket lagerbygning på nr.70, og navngitt [node 5954033585 v2](https://www.openstreetmap.org/node/5954033585). Bygningspolygonet overlapper CML-bygningen med 717,78 m², dvs. 97,24 % av OSM-flaten. OSM-punktet ligger innen begge bygningsflater, 0,82 m fra kommunens lag5-punkt; det er ikke sikkert punktene er uavhengig innmålt.

Beregning i ETRS89/Portugal TM06 (EPSG:3763). Gammel kanonisk markør 38.7261, −9.1359/r100 ligger 70,84 m utenfor den identifiserte bygningsflaten. Det tidligere vertsstedets identitet er dermed betydelig bedre dokumentert. Ni ulike Esri z19-fliser ble kontrollert visuelt mot polygonet, uten å kopiere eller distribuere bildepiksler.

**Registerkonflikt:** begge kommunale POI-rader er fortsatt merket aktive, mens arrangørens historikk uttrykkelig beskriver stengingen av det faste lokalet. Ingen av de kommunale punktene på egen hånd dokumenterer nåværende marked eller lovlig adgang. Eksisterende symbolske, tematiske illustrasjoner er egnet for den flyttende virksomheten og beholdes som sådan; de er ikke nye fasaderekonstruksjoner. Dette er dokumentasjon av tidligere vertsbygning, ikke ny aktivering.

## Kildekvitteringer

| Kilde | HTTP | Byte | SHA-256 |
| --- | ---: | ---: | --- |
| CML Edificado, adressefilter | 200 | 20478 | 2a7a1c5b6f9a811e78b95937b38be43fa3aed0e4c82c40995661a5d714d21b53 |
| CML POICultura lag5 | 200 | 376 | b5b406d9305928d5e5c9b6f5d439dc457e3f67e61d07ed9800e70dec02150549 |
| CML POICultura lag7 | 200 | 398 | fd810a7bd13576a2862d2ade00ccf148b47d0d353380fa674314ffaf677777cb |

Ingen endring på kartet, tilgang, GPS, stedskort eller runtime.
