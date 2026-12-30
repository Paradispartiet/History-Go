# Criciúma – Gruta Nossa Senhora de Lourdes: navngitt adresse- og kartbelegg

Kontrollert 30.12.2026. Dette er **kildeundersøkelse, ikke godkjenning av kartmarkør eller fysisk besøksanker**. Den eldre adresserevisjonen [25.07.2026](criciuma-coordinate-batch-6-gruta-repair-2026-07-25.md) fastsatte identiteten, men ikke en eksakt geometri. Place-recordens `coordStatus: invalid` og `physicalVisitDisabled: true` skal fortsatt gjelde.

## Nye, uavhengige stedsbelegg

| Kilde | Hva den faktisk identifiserer | Begrensning |
| --- | --- | --- |
| [Fundação Cultural de Criciúma – Unidades](https://www.fcc.criciuma.sc.gov.br/unidades) og [kommunens åpenhetsportal](https://www.transparencia.criciuma.sc.gov.br/unidades?page=5&url=unidades) | Gruta Nossa Senhora de Lourdes, Rua Engenheiro Fiuza da Rocha 512, Lote Seis. | Offentlig nettvisning bekrefter navnet og adressen; direkte FCC-kilde returnerte 503. Adresse og åpningstidsoppføring dokumenterer ikke en målt grottefasade, aktiv dør eller aktuell besøksmulighet. |
| [IBGE CNEFE, Censo 2022, Criciúma](https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio/42_SC/4204608_CRICIUMA.zip) | Én eksakt navngitt offentlig etablissementsoppføring, `GRUTA N S DE LOURDES`, logradouro `FIUZA DA ROCHA`, `COD_ESPECIE=6`, `NV_GEO_COORD=1`, koordinat -28.672075, -49.371043. | Nummerfeltet er 0 og CEP avviker fra den nåværende kommunale siden. CNEFE er en statistisk adresseobservasjon fra 2022, ikke presis, oppdatert grottegeometri; ingen eksakt 512-rad funnet. Andre eller private adresseopplysninger er ikke brukt. |
| [Bairu – Gruta](https://bairu.com.br/criciuma/eventos/turismo-passeios/gruta-nossa-senhora-de-lourdes), [navngitt Google Maps-oppføring](https://maps.app.goo.gl/ynP5BLUtsep9M4rZ6) | Kartlenken løste seg til navngitt Google-sted med punkt -28.6721408, -49.370922 (stedets `3d/4d`, ikke kartets `@`-visningssentrum). | Kartpunktet ligger nær gatekrysset med Rua Timóteo Batista. Det er ikke fotografisk bevis på at grottens fysiske fasade ligger akkurat på punktet. Direkte lenke ga HTTP 200. |

Avstand mellom IBGE-punktet og Google-stedspunktet: **13,89 m**, beregnet med haversine (jordradius 6 371 008,8 m). Det gamle place-punktet ligger **1 329,80 m** fra IBGE-punktet (målt punktavstand, ikke gangrute). Samsvaret dokumenterer en betydelig bedre lokalisert **digital nærhet** til det navngitte kulturminnet, men etablerer ikke nøyaktig geometri for steingrotta. Punktene skal ikke gjennomsnittberegnes eller omtales som to målinger av den samme grottefasaden.

## Objekt- og billedkontroll

- [OpenStreetMap-bounding box](https://api.openstreetmap.org/api/0.6/map.json?bbox=-49.3730,-28.6740,-49.3688,-28.6704) ga HTTP 200 og et faktisk kartdatasett. Ingen navngitt grotte eller eksakt bygningsomriss for grotta ble funnet. De navngitte veiene Rua Engenheiro Fiúza da Rocha og Rua Timóteo Batista er linjeobjekter og representerer ikke grotta.
- Esri World Imagery z18: ni faktisk tilgjengelige satellittfliser. Begge kandidatpunktene følger kanten av et tett vegetert område, men vegetasjonsdekket og bygningsskygger gjør at den lille steinfasaden ikke kan identifiseres sikkert. Z19 returnerte ni «Map data not yet available»-fliser, selv om HTTP-status var 200. De teller ikke som fotografisk belegg. Ingen satellittutsnitt er lagt inn i repertoaret.
- [Meromídia, 2026 – Gruta](https://www.meromidia.com.br/visite-a-gruta-nossa-senhora-de-lourdes-patrimonio-historico-e-religioso-de-criciuma): to direkte hentede utvendige fotografier (600 × 400 og 800 × 533) viser den lille steinfasaden med grønn karm, gitter, klokker og tett vegetasjon, sammenfallende med den historiske monumentbeskrivelsen. Fotografiene har ingen georeferert, synlig vei eller målbar posisjon som kan knytte akkurat fasaden til ett av de to markørpunktene. [Oktoberreportasjen i Engeplus](https://engeplus.com.br/noticia/geral/235261/gruta-nossa-senhora-de-lourdes-ja-recebeu-mais-de-28-mil-visitantes-em-criciuma) og Mais Sul viser interiøret; ingen eksakt fasadeplassering. Fotografier refereres som lenker, ikke gjengis eller publiseres som kartillustrasjon.

## Etterprøvbare kildekvitteringer

- CNEFE-original ZIP, 2 258 652 byte, SHA-256 `f223f390bab1ab4868315cf81753b7764b77dabbb9fad553edcc5acfcc733fef`.
- OSM-respons, 28 045 byte, SHA-256 `719fd521efe067993121f6961a99b004458677d9f0ed1f623451c2b56d3b2838`.
- Meromídia nærbilde, SHA-256 `1ef7023d7762bf327e936781abca3730075b3286671dadcaae7f2287704dd2c2`; bredere motiv, SHA-256 `2d68135509fd2f5cb98cbc2824caf513680ea2860d98b224c2fc873634ba573e`.

**Beslutning: HOLD.** Den andre, uavhengige navngitte kilden styrker den omtrentlige digitale plasseringen vesentlig. Det er fremdeles ikke dokumentert hvor den konkrete steingrotta eller en offentlig tilgjengelig ganginngang ligger innenfor området. Separat beslutning om en eksplisitt digital visningsmarkør må ikke tolkes som fysisk adgang. Eksisterende koordinat, radius, GPS, besøkslogikk, kartregister, runtime og stedsinnhold står uendret.
