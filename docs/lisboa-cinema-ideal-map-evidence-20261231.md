# Lisboa – Cinema Ideal: kommunalt stedsbelegg og adresseavgrensning (K0)

31.12.2026. Separat kildekontroll av det inaktive V1-kartmotivet. Ingen ny kartplassering eller besøksregel.

- [ICA, Cinetoscópio 2026](https://ica-ip.pt/fotos/downloads/catalogodigital_2026__estatistica_jan2026_919950769698b3fc986aef.pdf#page=147), PDF-side 147, oppfører kinooperatøren ved Rua do Loreto 15/17, Lisboa. [Trienal de Arquitectura de Lisboa](https://www.trienaldelisboa.com/ohl/espaco/cinema-ideal/) oppgir samme adresse og beskriver rehabiliteringen i 2014.
- Kommunens offentlig tilgjengelige [POICultura – Cinemas](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POICultura/FeatureServer/2) returnerer OBJECTID 1, Cinema Ideal, Rua do Loreto 15, aktiv oppføring (INF_ACTIVO=1), punkt 38.7105419552,-9.1442189006.
- [OSM node 3999905204 v3](https://www.openstreetmap.org/node/3999905204) er navngitt Cinema Ideal og oppgir 15/17; punkt 38.7106017,-9.1443796, ca. 15,46 m fra kommunens punkt.

| Kontroll | Resultat |
|---|---|
| Eksisterende 38.7100,-9.1457, radius 80 m → kommunalt punkt | ca. 142,10 m |
| Eksisterende punkt → navngitt OSM-punkt | ca. 132,82 m |
| Kommunalt punkt | Innenfor CML Edificado OBJECTID 17494 (ca. 5,26 m fra ringen) |
| OSM-punkt | Innenfor CML Edificado OBJECTID 26804, bare ca. 0,47 m fra kanten mot naboflaten 13492 |

De to navngitte punktene svarer til samme institusjon og samme adresseområde, men ligger i forskjellige bygningsflater. Kommunale bygningsflater er ikke selvstendig navngitte kinobygg og kan derfor ikke avgjøre nøyaktig lokale, faktisk inngang eller besøksrute. Beregningene er tilnærmede, i lokal tangentprojeksjon.

Ni ulike z19-flyfotofliser viser tett, historisk bebyggelse i dette kvartalet. De dokumenterer ikke kinoens innvendige areal. Trienalens referansefoto er et interiørfoto, ikke en ny fasadekilde; det er ikke publisert eller kopiert. Det eksisterende kildebaserte, illustrative V1-fasademotivet er beholdt, med abstrakte plakatfelt, ingen gjenbruk av filmplakater.

Kildekvitteringer (direkte HTTP 200):
- ICA PDF 21 312 060 byte SHA-256 ffbc16cf9d369ddb9b68345376eaadcf2d53be4acae3d1e08568b967d9ec2e2e.
- Trienal HTML SHA-256 03c1087056ec79ceceb27e5d94acf22d4d172acc2b7e36a58f80d37afb24f83d.
- OSM node SHA-256 a03a70ea840e62c2c242117123a15e807e51aa98ee6094fb08b43382ba258fe0.
- CML Cinemas query SHA-256 278fe13bb8692b5afda9ebb0ead3b504040786e9dd0bbf80ea5fe69f537260b7.
- CML Edificado query SHA-256 946daf6742150414929bc624717622c10fac56b5ad0ab5577d13280bd49db7b2.

**HOLD:** kommunen og OSM gir et godt digitalt identitetsbelegg, men ingen endring av eksisterende kartpunkt uten separat beslutning. Ingen endring av canonical lat/lon/r, mapDisplayCoordinate, GPS, adgang, rute, kartmotiv, hovedbilder eller quiz.
