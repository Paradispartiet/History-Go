# Lisboa — ny kommunal geometri-krysskontroll for fire inaktive kartmotiver (K0)

02.01.2027. Supplerer de fire individuelle rapportene fra 31.12.2026 i `docs/lisboa-{armazens-chiado,hemeroteca,cinema-ideal,cinema-nimas}-map-evidence-20261231.md`. Kun kildebelegg; ikke publiseringstillatelse eller besøksbelegg. Eksisterende fasademotiver, kartregister, kanoniske stedsdata, GPS, radius, rute, tilgang og quiz endres ikke.

## Nytt kommunalt datagrunnlag

Kommunens ArcGIS-organisasjon `1dSrzEWVQn5kHHyK` har separate POI- og kulturinventar-lag. Faktiske HTTPS 200 JSON-svar hentet 02.01.2027 med `outSR=4326`, kun relevante navn, offentlige adresse- og identitetsfelter. CML [POIComprar, Centros Comerciais](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POIComprar/FeatureServer/0), [POICultura, Bibliotecas](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POICultura/FeatureServer/1), [POICultura, Cinemas](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POICultura/FeatureServer/2), [EquipamentosCulturaisFinais, Bibliotecas](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/EquipamentosCulturaisFinais/FeatureServer/1), [EquipamentosCulturaisFinais, Cinemas](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/EquipamentosCulturaisFinais/FeatureServer/2).

| Sted | Ny kommunal kontroll | WGS84 (lat, lon) | Avstand fra eksisterende kanonisk punkt |
|---|---|---|---:|
| Armazéns do Chiado | POIComprar OBJECTID 3, COD_SIG 3979; Rua Nova do Almada 102–126, Rua do Crucifixo 81–125, Rua do Carmo 2–24 | 38.7109732296,-9.1393608438 | 110,40 m |
| Hemeroteca Municipal | EquipamentosCulturaisFinais OBJECTID 31, COD_SIG 3904812009001010; Rua Lúcio de Azevedo 21 B | 38.7548320167,-9.1727090673 | 4303,91 m |
| Cinema Ideal | EquipamentosCulturaisFinais OBJECTID 2, COD_SIG 1501101003001; tidligere Cine Paraíso, Rua do Loreto 15 | 38.7105419557,-9.1442189011 | 141,91 m |
| Cinema Nimas | EquipamentosCulturaisFinais OBJECTID 1, COD_SIG 2305004003001; Avenida Cinco de Outubro 42B | 38.7356900311,-9.1471827769 | 164,02 m |

## Geometri og uavhengighet

Fersk [CML Edificado e Vias](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0) GeoJSON ved OBJECTID 12820, 22951, 17494, 26804 og 25054; punkter innenfor polygon testet med ray casting, minste avstand til ringsegmentet i et lokalt meterplan (38,73° N, tilnærmet equirektangulært). Ikke oppmåling.

- **Armazéns:** det nye POIComprar-punktet ligger 0,64 m fra tidligere OSM-flatesentrum, 15,90 m innenfor CML 12820. Dette styrker flatesentrum som digital representasjon av det samlede navngitte handelskomplekset, ikke en målt inngang eller takdetalj. Motsatt er turistpunktet i tidligere rapport kantsnært. Ikke forveksle OBJECTID 4, Espaço Chiado, som er et annet handelssted.
- **Hemeroteca:** tidligere POICultura OBJECTID 165 (38.7548986009,-9.1725855112) ligger 0,52 m innenfor CML 22951; det nye kulturinventarpunktet ligger 2,29 m innenfor samme flate. Forskjellen mellom disse er 13,03 m; det tidligere navngitte OSM-punktet ligger 8,78 m fra POICultura. Tre referanser støtter samme offentlige adresseområde i Laranjeiras, men ikke nøyaktig lokale/entré. Det italienske kulturinstituttets hemeroteca er en annen oppføring og ekskludert. Registerstatus er ikke åpningstidskontroll.
- **Cinema Ideal:** andre kulturinventarlag og POICultura OBJECTID 1 har koordinater som er sammenfallende på under 0,001 m; sannsynligvis gjenbrukt registergeometri, derfor ikke uavhengig måling. Begge ligger 5,25 m innenfor CML 17494; navngitt OSM-punkt ca. 15,44 m unna i en annen flate, som tidligere dokumentert. Kinoen er offentlig beskrevet ved samme adresse, ikke hele vertsbebyggelsen.
- **Cinema Nimas:** kulturinventarlaget og POICultura OBJECTID 8 har sammenfallende geometri under 0,001 m, ikke uavhengige målinger. Begge ligger 7,46 m innenfor CML 25054, ca. 3,50 m fra OSM-punktet. Avstanden bekrefter stedsidentitet, ikke eksakt inngang eller fysisk kontroll.

## Kvitteringer

Nye faktiske HTTP 200-svar, SHA-256 av mottatte bytes:
- POIComprar /0, `UPPER(INF_NOME) LIKE '%CHIADO%'`, 1999 B: dce40d1447dd201c4122d8f05ea62a0376102a5a5e0bee1fead66914f2d4904d.
- POICultura /1, Hemeroteca, 2038 B: 4f3e20f3ce3d5ed8e74b2763e398e7b3f540bf2e216398a06852f51e041e3065.
- EquipamentosCulturaisFinais /1, Hemeroteca, 1794 B: 8ac41c6ff50759a16ef7c74a3c4ce5468919f2ff84adede2835214c65a51ddb0.
- POICultura /2, Ideal/Nimas, 1889 B: a77464fe775627e2c11876e6e0ed41abe3738dc07bcc1bacc82318a9a945e374.
- EquipamentosCulturaisFinais /2, Ideal/Nimas, 1759 B: 848c431a93e2927a37954c28db7a88841a7c04581c2b4faada644650e2e09d26.
- Edificado selected polygons, 2455 B: e5cd6eb0babc732f3f9654832cd07724781396249af25d3c74afbad4709e1c1a.

**HOLD.** Alle fire eksisterende motiver er fortsatt inaktive. Det nye kommunale belegget styrker kildegrunnlaget, særlig navngitt handelspunkt ved flatesentrum og en sekundær Hemeroteca-geometri. Ingen nye kartkoordinater, GPS eller besøksgodkjenninger. Ingen kildetekst eller kildefotopiksler kopiert.
