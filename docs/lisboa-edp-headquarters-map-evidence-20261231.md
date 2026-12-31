# Lisboa – EDP Headquarters: arkitekturidentitet og kartmotiv (K0)

31.12.2026. Kildekontroll av inaktiv V1. Ingen kartaktivering, koordinat-, radius-, besøks- eller GPS-endring.

## Identitet

- [EDP, kontakt](https://edp.com/pt/contact), HTTP 200, oppgir hovedkontorets institusjonelle adresse Avenida 24 de Julho 12, Lisboa.
- [Secil, referanseprosjekt](https://www.secil-group.com/en/a-secil/o-que-fazemos/obras-de-referencia/sede-da-edp), HTTP 200, identifiserer hovedkontorets arkitektur fra 2015 og Aires Mateus, og beskriver to bygningsvolumer og arkitekturpriser. Kilden støtter stedets arkitekturhistorie, ikke allmenn adgang.
- [Trienal de Lisboa / Open House, Sede EDP](https://www.trienaldelisboa.com/ohl/en/espaco/sede-edp/), HTTP 200, identifiserer bygningen som et arkitekturprosjekt; et historisk Open House-program er ikke en generell besøksrett.
- [OSM relation 7555178, v4](https://www.openstreetmap.org/relation/7555178) ble hentet i en faktisk avgrenset map-API-respons HTTP 200. Relation har navnet EDP - Energias de Portugal S.A., alternativt Sede da EDP, building=office og Wikidata Q131279052. Den er en kompleks bygningsflate med ytre og indre ring. Andre navngitte objekter i området er ikke brukt som belegg for hovedkontorets posisjon.
- [Wikidata Q131279052](https://www.wikidata.org/wiki/Q131279052), faktisk JSON HTTP 200, navngir samme bygning, koordinat 38.70713151,-9.14896625. [Commons-kategorien](https://commons.wikimedia.org/wiki/Category:Edif%C3%ADcio_EDP_(Av._24_de_Julho,_Lisboa)) har et annet objektpunkt 38.706770,-9.148890. Commons-punktet er kun sammenligningsreferanse.

## Digital kartidentitet og begrensninger

Den eksisterende kanoniske markøren 38.7059,-9.1517 med radius 120 m ligger utenfor den navngitte flaten. Målt mot OSM-flatesenteret er avstanden om lag 274 m, mot Wikidata ca. 274 m og mot Commons ca. 262 m. Begge punktkildene ligger innenfor ytre ring, men i hullet i den aktuelle OSM-geometrien; også beregnet flatesentroide ligger der. Kommunens [Edificado e Vias](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0) returnerte ingen bygningspolygon som traff Commons-punktet. Dette avgrenser hva kandidatpunktene betyr: et objekt-/kompleksreferansepunkt, ikke et punkt inne i en bekreftet bygning. Ingen inngang, adgangsvei, driftsområde eller GPS-anker utledes fra dette.

## Visuell kontroll

Ni faktiske z19-flyfotofliser av Esri World Imagery ble kontrollert som en sammenhengende mosaikk; opptaksdato er ikke fastslått. Det særegne uttrykket med to hvite volumer, repetitive fasadeelementer og mellomrom framgår. [Martifer, Commercial & Offices, PDF s. 26](https://www.martifer.com/multimedia/martifer/en/n3FSUOd7-Brochura250117_small.pdf), faktisk HTTP 200, viser samme offentlige arkitektursilhuett og de hvite loddrette lamellene mot mørkere glasspartier. Bildene er kontrollert visuelt, ikke kopiert eller republisert.

Eksisterende V1 gjengir fremre hjørne, to volumer og de karakteristiske hvite lamellene. Det er en selvstendig, stilisert arkitektursilhuett, ikke et fotografi, en målfast plan eller en representasjon av intern drift.

V1: `bilder/kart/steder/lisbon_edp_headquarters-v1.webp`, 512 × 341 RGBA, SHA256 5d95d9f3cebb801287881ffec0afe5b9141f27617713fae309befe4b3ab0d0c1, Git blob d133f3f18af0ad7fdd90dfaaf79b2c609f418405, History Go prosjektillustrasjon.

**HOLD – K0.** Stedet har en dokumentert arkitektonisk identitet, men de aktuelle kildepunktene kan bare vurderes som kartvisning av komplekset. Krever egen beslutning om eventuell digital motivplassering. Ingen endring av koordinater, besøk, radius, adgang eller GPS er gjort.
