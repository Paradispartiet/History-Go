# Kanonisk Knowledge og quizkontekst

Denne implementeringskontrakten presiserer gjenbruksregelen i
`data/knowledge/knowledge_system_policy_v1.json`: én kanonisk kunnskapsenhet
kan møtes gjennom flere fag, steder og spørsmål.

## Eierskap og oppslag

`js/knowledgeCanonicalRegistry.ts` leser registerbanene fra
`data/knowledge/knowledge_manifest.json`. Den laster først ved behov, deler
samtidige forespørsler og gjenbruker ferdig indeks i samme sidelevetid.
Det eksisterende hovedregisteret er stort; ingen ny oppstartsforespørsel eller
innebygd kopi av registeret legges til JavaScript-bundlen. Nettleserens vanlige
HTTP-cache kan gjenbrukes. Ytelse på langsomme nett må vurderes før live-godkjenning.

Registerets eksakte ID bestemmer kanonisk tekst, fag, emner, begreps-ID-er,
term-ID-er, historie-ID-er og kildeproveniens. ID-prefikset bestemmer aldri fag.
En enhet med flere setninger deles ikke opp bare fordi den møter en setningsparser.

Ingen delindeks godkjennes dersom et manifestdeklarert register ikke kan leses.
Manglende ID, ugyldig metadata og motstridende registeroppføringer blir eksplisitt
uavklart. Synkron capture kan derfor returnere en uavklart oppføring før første
oppslag er ferdig. Quizfullføring og profilbygging avventer oppslaget når det trengs.

## Personlig lagring

| Felt eller lag | Betydning |
|---|---|
| Enhetens `subject_id`, `emne_ids` og øvrige kanoniske lenker | Registerets eierskap |
| Bundlens `subject_id` | Faget quizen ble gjennomført i |
| `delivery_contexts` | Quizens fag, sted, spørsmål, tekst og lokale emne-/begrepslenker |
| `canonical_sources` | Kildeoppføringene fra den kanoniske enheten |
| `memory_evidence_by_question` | Separat vurdering per bundle og spørsmål |
| `canonical_resolution` | Om et aktuelt registeroppslag er verifisert eller uavklart |

Verifiserte personlige oppføringer samles etter kanonisk ID. Quizbundlene beholder
separate spørsmål og vurderinger. Et riktig svar i ett spørsmål fjerner ikke et
annet spørsmåls repetisjonsbehov. Et spørsmål som prøver to enheter, er fortsatt
én repetisjonsoppgave.

Tidligere verifisert tekst og eierskap beholdes ved omlasting uten registertilgang,
men merkes uavklart inntil nytt oppslag lykkes. Et nytt quizmøte får ikke overskrive
den lagrede kanoniske teksten med sin lokale forklaring. Eldre genererte ID-er
beholder sin kompatibilitetsbehandling; det utledes ingen ny kanonisk kobling.

## Indekser og telling

| Felt | Tellegrunnlag |
|---|---|
| `indexes.by_subject` | Kunnskapsenhetens fag |
| `indexes.by_delivery_subject` | Quizbundlens fag |
| `summary.knowledge_unit_count` | Unike enhets-ID-er i quizminnet |
| `summary.encounter_count` | Enhetsforekomster i spørsmål og quizbundler |
| `summary.mastered_count` | Unike enhets-ID-er med minst ett riktig svar |
| `summary.review_count` | Spørsmål som trenger repetisjon, telt per bundle |

Mestringstallet betyr ikke at alle spørsmål om en enhet er besvart riktig.
Gale svar beholder sin egen vurdering og kan fortsatt gjentas.

## Kontroll og tilbakeføring

`npm run test:knowledge-core`, lagringskontrakttesten og
`npm run test:knowledge-browser` dekker registeroppslag, rekkefølge på fagmøter,
gjentatt profilbygging, separate vurderinger, flere enheter per spørsmål,
nettverksfeil, konflikter og omlasting. Nettlesertesten bruker Hovedbanens
eksisterende ID og kanoniske tekst; testquizen er et undervisningsscenario.

Rettelsen endrer ikke kanoniske registerenheter eller quizproduksjonsdata.
Tilbakeføring skjer ved å reversere kode-/bundle-endringen. Nye kontekstfelt er
additive, og quizbundlene beholdes; den eldre koden kan imidlertid gjeninnføre
den opprinnelige fagtilhørighetsfeilen. Ingen automatisk sletting av personlig
lagring inngår i tilbakeføring.
