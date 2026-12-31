# Lisboa – Hemeroteca Municipal: offentlig lesesal i Laranjeiras (K0)

31.12.2026. Avgrenset kildekontroll av den inaktive V1-illustrasjonen. Ingen aktivering, koordinat-, GPS-, radius- eller besøksendring.

## Sted og tidsstatus

- [Assembleia Municipal de Lisboa, møteinnkalling 20.02.2015](https://www.am-lisboa.pt/251500/1/002096%2C000042/index.htm), faktisk HTTP 200, omtaler planlagte lokaler for Hemeroteca i Rua Lúcio de Azevedo 21-B i Laranjeiras.
- [Observador, 07.07.2015](https://observador.pt/2015/07/07/hemeroteca-de-portas-abertas-mas-com-futuro-por-decidir/) og [Sábado, 07.07.2015](https://www.sabado.pt/gps/detalhe/hemeroteca-municipal-de-lisboa-reabriu-nas-laranjeiras), begge faktisk HTTP 200, omtaler gjenåpningen i Laranjeiras etter flyttingen fra Bairro Alto. Observador omtaler den nye adressen som midlertidig den gangen, ikke en bekreftelse på varig plassering.
- [Time Out](https://www.timeout.pt/lisboa/pt/coisas-para-fazer/hemeroteca-municipal-de-lisboa), faktisk HTTP 200, oppgir Rua Lúcio de Azevedo 21B. [BLX, offentlig nettoppføring](https://blx.cm-lisboa.pt/horarios-e-contactos/hemeroteca-municipal-de-lisboa/) er indeksert med samme Laranjeiras-adresse, men ga HTTP 403 ved direkte henting i denne kontrollen. Det samme gjelder den eldre pressemeldingen og nyere driftsmeldingen. De er ikke brukt som selvstendig verifikasjon av nåværende åpningstilstand.
- Kommunens [POICultura, Bibliotecas Arquivos e Centros de Documentação, lag 1](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POICultura/FeatureServer/1) returnerer den navngitte Hemeroteca Municipal de Lisboa, OBJECTID 165, Rua Lúcio de Azevedo 21B, aktiv registermarkering, punkt 38.7548986009,-9.1725855112. En annen hemeroteca-oppføring gjelder et italiensk kulturinstitutt og er ikke samme sted. Kommunens registermarkering er ikke en kontrollert åpningstid.
- [OSM node 13302278757 v1](https://www.openstreetmap.org/node/13302278757) er merket Hemeroteca Municipal de Lisboa i samme gate, punkt 38.7548199,-9.172594. OSMs adressefelt er ikke identisk med den kommunale oppføringen; navneidentitet og geometri er sterkere enn detaljadressen i OSM.

## Kartgeometri

Kommunens [Edificado e Vias, lag 0](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0) returnerer samme bygningsflate OBJECTID 22951 for de to punktene. Innbyrdes haversineavstand er ca. 8,78 m. Begge ligger svært nær flatekanten, OSM om lag 1,08 m og CML om lag 0,52 m innenfor i et tilnærmet lokalt tangentplan. Gammelt kanonisk punkt 38.7185,-9.1556, radius 80 m, ligger om lag 4299,16 m fra OSM og 4307,13 m fra CML.

Ni faktiske HTTP 200 z19-flyfotofliser ble visuelt vurdert. Illustrasjonen gjelder et segment av et større bygningsmiljø, ikke et frittstående bygg. De kantsnære punktene er digitale visningskandidater, ikke påviste åpne innganger.

## Motiv

Det daterte gatefotoet fra Observador i juli 2015 ble hentet og visuelt kontrollert mot V1. Det viser den rosa fasaden, røde vinduer og markiser, lyst steinpreg og plantefeltet. V1 forenkler disse kjennetegnene, og er en selvstendig KI-illustrasjon, ikke fotografi, plantegning eller en presis beskrivelse av fasaden i 2026. Fotoet er bare kildelenke; ingen personbilder, kildefoto eller flyfotopiksler republiseres.

Eksisterende V1 `bilder/kart/steder/lisbon_hemeroteca_municipal-v1.webp`, 512 × 341, SHA256 f9ef00ac0b60b68412e10dd07215fea737d5a61dbd50cd1ed607885732e86ad4, Git blob 89caf89cf5ae51b861f2ff56433327025ecff40f, History Go, project_asset. Beholdes uendret.

**Beslutning: HOLD.** Kildene underbygger den offentlige Laranjeiras-identiteten og historisk fasademotiv, men ingen ny kartaktivering eller fysisk tilgang; ingen endring av koordinat, radius, GPS, besøksregler eller art. Andre avdelingar eller konsultasjonsrom inngår ikke i denne kartkandidaten.
