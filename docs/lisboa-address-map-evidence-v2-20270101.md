# Lisboa – fire nye kommunale adressekontroller (K0 V2)

1. januar 2027. Dokumentasjon alene. Alle kart-, koordinat-, GPS-, radius-, besøks-, quiz- og illustrasjonsinnstillinger er uendret.

# EDP – den todelte adresseflaten skilt fra indre gårdsrom (V2)

1. januar 2027. Kildebasert digital kartforskning, ikke fysisk besøksbelegg. Viderefører #9051. V2 kontrollerer **alle ringer** i de flerflatede kommunepolygonene; den første ringkontrollen var ikke fullt dekkende.

EDP oppgir Avenida 24 de Julho 12; CML Edificado returnerer to poster med nøyaktig samme adresse og COD_SIG 4901006034001:

- OBJECTID 54914, NPRINCIP 0, areal 2064,88 m², består av to separate ringer, i samsvar med den arkitektoniske beskrivelsen av to bygningsvolumer. Sentrene for ringene er henholdsvis 38.7071169729,-9.1486749316 og 38.7071298845,-9.1492597519; begge er inne i det navngitte OSM-bygget (relation 7555178 v4). Full arealvektet sentroide 38.7071233847,-9.1489653470 ligger derimot mellom volumene. Tilnærmet 0,5 m sampling av begge ringene gir 99,50 % overlapp med OSM-bygningsflaten (8213 samplepunkter).
- OBJECTID 55148, NPRINCIP X, areal 1155,89 m², består også av to ringer. Begge ringsentrene ligger i OSM-relasjonens indre ring; ca. 96,91 % av hele sampleflaten (4599 punkter) ligger i hullet, ikke i bygningsflaten.

Dette forklarer hvorfor en generell kompleks-sentroide havner i mellomrommet. Ved eventuell særskilt godkjenning er ett av de dokumenterte ringsentrene en mulig digital representasjon av et faktisk volum, mens den samlede sentroiden ikke er inne i takflaten. Ingen av punktene er påvist besøkspunkt eller inngang. NPRINCIP tolkes ikke som en inngangsklassifikasjon.

**HOLD:** V1 og alle eksisterende koordinat-, radius-, GPS-, besøk-, kartmotiv- og quizinnstillinger beholdes. Krever særskilt beslutning før digital aktivering. Ingen kildefoto republiseres.

Kilder: [EDP kontaktinformasjon](https://edp.com/pt/contact), [CML Edificado](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0), [OSM relation 7555178](https://www.openstreetmap.org/relation/7555178). Direkte HTTP 200, SHA-256 og spørring arkivert. Lokal tangentprojeksjon, signert ringareal og paritetsinneslutning, 0,5 m sampling – tilnærmet, ikke oppmåling.


---

# RTP / RTP Arquivos – tre kommunale poster, ett institusjonsområde

1. januar 2027. Supplerer #9040; ingen ny kartaktivering.

Både RTP og arkivtjenesten oppgir Avenida Marechal Gomes da Costa 37. CML Edificado returnerer tre poster med samme adresse og COD_SIG 2105106021001. OBJECTID 57231 (NPRINCIP 0) har 7114,49 m² registrert areal fordelt over sju separate kommunale ringer. De andre postene er 57235 (1932,05 m²) og 57236 (820,24 m²), begge NPRINCIP X. Den navngitte OSM-institusjonsflaten 222783795 v10 har samsvarende adresse og access=private. Lokal maskesampling av **alle** ringene gir 99,99 %, 100,00 % og 100,00 % overlapp med institusjonsflaten. Full arealvektet sentroide for 57231 (38.7587610553,-9.1181206862) ligger i institusjonsflaten, men utenfor de sju individuelle bygningsringene.

Kildene bekrefter ett sammenhengende institusjonsområde med flere bygningsvolumer. Ingen av adresseflatene er særskilt navngitt RTP Arquivos, og NPRINCIP tolkes ikke som inngang. Det er ikke grunnlag for å slå sammen eller flytte de to kulturhistoriske stedene, å tildele arkivet egen bygning eller å utlede et besøksanker.

**HOLD:** Begge kartmotiver beholdes inaktive, eksisterende kart-/GPS-/radius-/besøks-/quizregler uendret.

Kilder: [RTPs kontaktinformasjon](https://media.rtp.pt/empresa/contactos/gerais/), [arkivets kontaktinformasjon](https://arquivos.rtp.pt/contactos/), [CML Edificado](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0), [OSM way 222783795](https://www.openstreetmap.org/way/222783795). Direkte HTTP 200, spørringer og SHA-256 arkivert. 1 m maskesampling i lokal tangentprojeksjon; ikke oppmåling.


---

# Tobis Portuguesa – kulturminnepunktet er samlet adressegeometri

1. januar 2027. Ny kommunal kontroll, supplerer #9048. Ingen aktivering.

CML Edificado returnerer OBJECTID 629, COD_SIG 1806801013001, Praça Bernardino Machado 2–4, registrert areal 3258,76 m². Posten har to separate ringer. Lokal tangentberegning gir:
- Sørlig ring: ca. 1909,55 m², ringsentrum 38.767464792,-9.156026552, punktet i ringen selv.
- Nordlig ring: ca. 1330,51 m², ringsentrum 38.767870030,-9.156026961, punktet i ringen selv.
- Det arealvektede sentrummet for begge ringene er 38.7676312004,-9.1560267198, praktisk talt identisk med kommunens Património, Arquitetura Industrial, OBJECTID 29, 38.7676311962,-9.1560267179. Det sistnevnte ligger ca. 2,18 m utenfor sørlig ring og 11,25 m utenfor nordlig ring.

Dette er sterk geometrisk indikasjon på at kulturminnepunktet er et **samlet ensemblepunkt**, ikke et uavhengig målt studio-, inngangs- eller besøksanker. De andre nærliggende polygonene er CML 54079 Rua Luís Pastor de Macedo 27–27D og 55948 metrostasjon; de skal ikke benyttes som Tobis-studio. Historisk studio og laboratorium er dokumentert som forskjellige bygninger, men adressedataene markerer ikke hvilken ring som er hvilken. Areal og retning alene gir ikke sikker tilordning.

**HOLD:** eksisterende V1 historisk studiovariant beholdes inaktiv, ingen endring i canonical koordinat/radius, mapDisplayCoordinate, GPS, besøk, quiz eller kartillustrasjon.

Kilder: [CML Edificado](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0), [CML Património](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Patrimonio/FeatureServer/2), [kulturminneregisteret 6711446](https://imovel.patrimoniocultural.gov.pt/detalhes.php?code=6711446). Ny CML spørring HTTP 200, 7391 byte, SHA-256 b33942ecdbb3134d547d2e1155a449ee5cdb77013f7f675c9172a467c7416e83. Nøyaktighet er lokal tilnærming, ikke oppmåling.


---

# Culturgest – ingen entydig offentlig kommunal adresseflate

1. januar 2027. Kontroll av det offentlige kulturstedets adresse, ikke bankens interne geometri, driftsområde eller adgang. Supplerer #9048.

Operatørens offentlige kulturprogram oppgir Rua do Arco do Cego 50. CML POICultura oppgir det samme navnet og adressen for galleri og auditorier. En ny begrenset søking i det offentlige CML Edificado-adressefeltet etter `MORADA LIKE '%Arco do Cego,%50%'` returnerte HTTP 200, null treff (257 byte, SHA-256 cf4ebcfcc74358f6b8005616e1544c334a2fba9f1408458b6b05c3d1e3a9ce22). Et bredt søk `MORADA LIKE '%Arco do Cego,%'` med **ingen geometri** returnerte 11 offentlige adresser, ingen oppgitt nummer 50 eller intervall som omfatter det (2911 byte, SHA-256 f0e797e5d6310160558a3cba99b850f8b81b42fd10747b78fd44a95dcf058c8a). Null treff er ikke bevis for fravær av adressen.

Det navngitte offentlige kulturpunktet er fremdeles bedre digital kandidat enn den gamle markøren, men adressegeometrien er ikke selvstendig bekreftet. Ingen fysisk inngang, banktilgang eller innvendige forhold er undersøkt. Eksisterende V1 og alle kart-, GPS-, radius-, besøks- og quizinnstillinger forblir uendret.

Kilde: [CML Edificado](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0). Forespørslene og svarene er arkivert. HOLD.


## Direkte dataforespørsler

### lisboa-edp-address
- [cml-edp-exact-address](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0/query?where=OBJECTID+IN+%2854914%2C55148%29&outFields=OBJECTID%2CCOD_SIG%2CIDTIPO%2CNPRINCIP%2CMORADA%2CShape__Area&returnGeometry=true&outSR=4326&f=json), HTTP 200, 2652 byte, SHA-256 `363b27de3363e7b4a5b4bd5cd7075baafc1337914b7c27b0ad875d0722619d6a`.
- [osm-edp-relation-full](https://api.openstreetmap.org/api/0.6/relation/7555178/full.json), HTTP 200, 4923 byte, SHA-256 `cbfe48e39fb671df538fa319f23ea95ac976a19699b5d323f5c06d91400a4ffb`.

### lisboa-rtp-address
- [cml-rtp-exact-address](https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/Edificado_e_Vias/FeatureServer/0/query?where=OBJECTID+IN+%2857231%2C57235%2C57236%29&outFields=OBJECTID%2CCOD_SIG%2CIDTIPO%2CNPRINCIP%2CMORADA%2CShape__Area&returnGeometry=true&outSR=4326&f=json), HTTP 200, 6865 byte, SHA-256 `6012cdbfc5df08bf58d6780965affc1ceb94127b3efc548c4e7a32446796f164`.
- [osm-rtp-way-full](https://api.openstreetmap.org/api/0.6/way/222783795/full.json), HTTP 200, 4978 byte, SHA-256 `d072188a3e9346bd862ce1f271f4fb292f74bdd0be0d5611043e91a8fdd45584`.

Tobis: CML Edificado lag 0, filter `OBJECTID IN (629,55948,54079) OR MORADA LIKE '%Bernardino Machado,%' OR MORADA LIKE '%Linhas Torres,%144%'`, geometri, outSR=4326. HTTP 200, SHA-256 som ovenfor. Culturgest: bare adresserelaterte CML Edificado-filter, detaljer ovenfor.
