# Youngstorget – aktivt stedproduksjonskort

- Oppdatert: 2026-08-25
- Place ID: `youngstorget`
- Permanent branch: `agent/content-factory-pilot-01-youngstorget-phase7d-before-after`
- Canonical source: `data/places/politikk/oslo/places_politikk/youngstorget.json`
- Autoritative produksjonskontrakter: `PLACE_PRODUCTION_CHECKLIST (2).md` og `PLACE_PRODUCTION_CHECKLIST_REFERENCE_V1 (2).md` i HG Data/Kilder
- Tidligere leveranser: PR #5213, #5214, #5215, #5216, #5218, #5222, #5227, #5228, #5230, #5231 og #5232

## Scope

Youngstorget er selve det navngitte offentlige torget fra anlegget i 1846 til dagens plassrom. Torggata og Storgata er gater, mens Folkets Hus, Folketeateret og Møllergata 19 er egne nabosteder. Nærhet gir aldri automatisk People-, Brand-, Object- eller Story-eierskap.

## Fasestatus

| Fase | Status | Evidens |
| --- | --- | --- |
| 0–7C | **FERDIG OG MERGET** | Tidligere PR-er gjennom #5232 |
| 7D Før/etter | **FERDIG** | Sammenlignbart 1939/2025-par, 86 år, faste ankre, proveniens og lisens |
| 7E Nyheter | **FERDIG** | Tre daterte 2026-notiser med `archived`/`scheduled` og ferske kilder |
| 7F Lesespor | **FERDIG** | Tre nye åpne spor fra Arbark og LO; paywalled legacyspor er ikke omklassifisert |
| 7G Kilder | **FERDIG** | Tolv inspectable HTTPS-lenker, inkludert kilde-, kart- og bildeproveniens |
| 7H Språk og tolkning | **FERDIG** | Nytorvet, Youngstorget og meningstorg; Legg merke til, Betydning og Motpunkter |
| 8 PlaceCard | **FERDIG** | Eksakt `people · objects · brands · related`; Badges separat; Quiz tydelig; ingen Images-reserve |
| 9 Onsite | **FERDIG** | Canonical universell onsite-rad og stedseide observasjonsankre beholdt; ingen nye falske oppgaver |
| 10 Quiz | **FERDIG** | Rich 5 × 7, 19 fakta / 9 sammenheng / 7 teori, normal første 14, 35 claims |
| 11 Observer / Notat / Rute | **FERDIG / BEGRUNNET N/A** | Observer/Notat eies av runtime; ingen uverifisert historisk rute er opprettet |
| 12 People | **FERDIG** | Fire direkte kildebelagte personer; brede legacy-koblinger er eksplisitt holdt ute |
| 13 Brands | **FERDIG MED ÆRLIG TOMTILSTAND** | Fire nabovirksomheter fjernet; ingen kandidat bestod own-place + logo/proveniens |
| 14 Discovery | **FERDIG** | Alias, index, Related, Nearby/NextUp-kompatibilitet, søk og tre fulltekstoversettelser |
| 15–18 Besøk/progresjon/profil/legacy | **FERDIG / BEGRUNNET N/A** | Besøk er separat fra Quiz; eksisterende state-kontrakter bevart; ingen falske belønninger eller Wonderkammer-innhold |
| 19 Bilder | **FERDIG** | Hero + reelt før/etter-par; ingen irrelevante bilder som collection eller object-reserve |
| 20 Data-QA | **FERDIG** | Schema, indeks, People, Stories, Leksikon, fagverk, Knowledge og quiz-porter grønne lokalt og i CI |
| 21 Manuell UI-QA | **FERDIG** | Desktop 1363×936 kontrollert i sky-preview; 1100×760 og mobil 390×844 bestått i registrert Chrome-regresjon uten skip |
| 22 Innholds-QA | **FERDIG** | Stedsspesifisitet, grenselinjer, kildekjede, språk, popupflater og tomtilstander kontrollert manuelt og automatisk |
| 23 CI | **FERDIG** | 62 av 62 workflow-kjøringer grønne på PR-head `6ae5dcd0f` |
| 24 Ett-sted-gate | **KLAR FOR MERGE** | PR #5316 er mergeable; audit 29/30 uten kritiske avvik eller blokkere |

## Redaksjonelle beslutninger

- `year: 1852` beholdes som navnemilepæl; tekst og kronologi skiller 1846, 1852 og 1951.
- Synlige People er Jørgen Young, Jacob Wilhelm Nordan, Per Palle Storm og Hagbart Solløs. De har hver en direkte Youngstorget-kobling.
- Objects er Pioneren, Fredsmonumentet, den permanente fotoutstillingen og fontenen. Alle fire er fysiske, stedsspesifikke og kildebelagte.
- Brands bruker canonical tomtilstand. Internasjonalen, Mono, Sentrum Scene og Stratos var nabo-/virksomhetsproxyer og er fjernet. LO, Arbeiderpartiet og Arbark tilhører egne bygg/organisasjonssteder rundt torget; Bymiljøetaten mangler den krevde own-place-logo-/wordmark-proveniensen. Derfor er også legacy `actors_by_place`-proxyene fjernet.
- Related bruker canonicale naboer som relasjon, aldri som Youngstorget-innhold.
- Max Manus-relasjonen ble fjernet fordi den var en automatisk migrert kobling uten dokumentert egen Youngstorget-evidens.
- Ingen ny historisk rute materialiseres: 1890-Storyen går til Tullinløkka, som ikke er canonical Place i dagens datagrunnlag. Et falskt eller delvis løst stopp ville bryte rutekontrakten.

## Kvalitetsport

Seksdimensjonal vurdering: korrekthet/evidens 5, dekning/ferdigstillelse 5, faglig/redaksjonell kvalitet 5, teknisk integritet 5, sikkerhet/ansvarlighet 4 og vedlikeholdbarhet/etterprøvbarhet 5. Sum **29/30**, høy kvalitet, 0 kritiske avvik og 0 uløste blokkere.

## Neste handling

Merge PR #5316 og verifiser at GitHub viser den som merget og at `main` peker på mergecommit. Storgata/Brugata starter først etter verifisert merge.


## Gjenåpnet visuell sluttkontroll – 2026-12-16

Status: **PÅGÅENDE – ikke publisert eller sluttgodkjent**. Brukers skjermbilde av iPad viser en tom frontbildeflate og en separat høyrekolonne med gjenstandsrunding.

- Originalfotoet fra 23.08.2019 (Nemo bis, CC BY-SA 3.0) er beholdt. Tidligere Wikimedia-adresse hadde feil mappe `7/70`; korrekt originalfil ligger i `2/28`. [Kilde](https://commons.wikimedia.org/wiki/File:2019-08-23_Oslo_09_-_Youngstorget.jpg).
- Ny separat stående frontbildeflate: Anders Castus Svarstad, *Youngstorget* (1927), Oslo Museum OB.11032, foto Rune Aakvik, CC BY 4.0. [Kilde](https://commons.wikimedia.org/wiki/File:Anders_Svarstad_-_Youngstorget_-_1927_-_Oslo_Museum_-_OB.11032.jpg). Bildet er et maleri, ikke et historisk fotografi.
- Canonical place, places_index og place-open er samordnet; gammelt cardImage-felt er fjernet for Youngstorget.
- Gjenstandsrunding: Fontenen har nå et bilde fra 26.09.2025, Gunnar Klack, CC BY-SA 4.0. Pioneren, Fredsmonumentet og fotoutstillingen mangler fortsatt godkjente egne bilder.
- Checklist v2.7: individuell, faglig integrert plassering av samlingsrundinger; ingen høyrekolonne. Youngstorget er første pilot. Stedsmerket beholder identitetsrollen ved tittelen; samlingskontrollene flyttes redaksjonelt.
- Nye regresjonstester er skrevet for kilde-/runtime-samsvar, individuelle plasseringer og popupvideresending. Testresultat, faktisk nettleserkontroll på mobil/iPad/desktop og produksjonsmerge gjenstår.
- Tidligere sluttgodkjenning kan ikke brukes som bevis for nåværende visuell tilstand. Tidligere historikk og quizinnhold bevares.

Neste gate: test av eksakt PR-head, korrekt lastet bildeflate og faktiske popupåpninger; kontroll av quizflip og gjenstående objektbilder; revisjon av legacy-samlingsprofil før endelig closeout.


## Samlingsrevisjon – 2026-12-16

- Canonical profil, runtime-payload og produksjonsregister bruker nå kun `people` og `objects`. Fem Related-ID-er beholdes uendret i navigasjon; Mono beholdes i den selvstendige Civication-koblingen, ikke som synlig Brands-samling.
- People-preview og popup avgrenses til de fire allerede kildebelagte person-ID-ene. Den brede runtime-listen (22 kandidater) er ikke det samme som kuratert medlemskap.
- Fontenens 500px-foto og Svarstads 500 × 678-frontbilde er visuelt åpnet direkte fra Wikimedia. Fotoet av fontenen viser den fysisk foran Folketeaterbygningen.
- Bildekandidater for Pioneren: Oslobilder ARB/0035318 og ARB/0027209. Publiseringsrett og direkte filadresse må avklares. Commons advarer om opphavsrett til Per Palle Storms skulpturer.
- Fredsmonumentet og fotoutstillingen er bekreftet i kommunens kilder; eget gjenbrukbart bilde er ikke godkjent. Ikke bruk et generisk torgfoto som medlemsillustrasjon.
- Gjenstående: tre egne objektbilder, reell nettlesertest og grønn CI på nyeste PR-head. Ingen ny sluttgodkjenning.

PR: https://github.com/Paradispartiet/History-Go/pull/8164


## Illustrasjonskontroll – 2026-12-16

Checklist v2.8 åpner for naturtro redaksjonelle illustrasjoner ved manglende rettighetsklarert foto, men krever kildebasert utforming, synlig merking og rettighetsvurdering også av avbildet kunstverk.

Tre første AI-kandidater: **0/3 godkjent; ingen lagt inn i runtime**.

| Medlem | Avvik | Korrekt visuelt grunnlag |
|---|---|---|
| Pioneren | Kandidat viser arbeider med lue, stav, fot på stein og relieffsokkel. | Rank, marsjerende bronsearbeider, verktøy over skulderen, jakke over motsatt skulder, enkel steinsokkel foran Folkets Hus. Se [Oslobilder ARB/0035318](https://www.oslobilder.no/ARB/0035318), [Norsk biografisk leksikon](https://nbl.snl.no/Per_Palle_Storm) og [Fagforbundet](https://www.fagforbundet.no/a/382899/fagforeninger/oslo/aktuelt/lo-kongressen-2025-her-blir-fremtiden-smidd-for-de-neste-fire-arene/). |
| Fredsmonumentet | Kandidat viser oppdiktet figurgruppe i bronse. | Sju meter høyt abstrakt granittmonument med to ytre vertikale steinpartier, buet åpning og polert mørk indre søyle; liten Hiroshima-stein ved foten. Se [SNL](https://snl.no/Hagbart_Soll%C3%B8s), [VisitOSLO](https://www.visitoslo.com/no/attraksjon/youngstorget) og [VårtOslo](https://www.vartoslo.no/hagbart-sollos-kulturetaten-oslo/risikovurderer-alle-installasjoner-hadde-aldri-forestilt-meg-at-noe-sant-kunne-skje/476616). |
| Fotoutstillingen | Kandidat viser oppdiktet plassrom og ikke-verifiserte arkivmotiver. | Høye, stående mørke utstillingspaneler på Youngstorget med historiske foto og tekstfelt, dokumentert i [FriFagbevegelse](https://www.frifagbevegelse.no/lo-aktuelt/apnet-historisk-fotoutstilling-pa-youngstorget/945093). Ny illustrasjon skal ikke etterligne et bestemt arkivfoto eller presentere oppdiktede fotografier som kilder. |

Nettlesergate for forrige PR-head df779ad: [4/4 skjermbredder bestått](https://github.com/Paradispartiet/History-Go/actions/runs/49777118654), med [skjermbildebevis](https://github.com/Paradispartiet/History-Go/actions/runs/49777118654/artifacts/16989292520). Gjelder tidligere head, ikke automatisk senere commits. Tre objektbilder gjenstår.
