# Fire siste Oslo-pakker – konkret pakkerevisjon

Utgangspunkt: `b9c06e0f6ea564f161d61cbaf5e0efc630d06e92`, PR #7663.
Scope: produksjonspakker og deres avledede epokeindeks. Stedsprosa, koordinater, aktive quizspørsmål, QuizCard og Knowledge er ikke endret.

| Sted | Quizgrunnlag før | Etter | Konkret forbedring |
| --- | ---: | ---: | --- |
| Tigeren | 8 | 10 | To spørsmål om kommunens ønske og diktets bysymbolikk |
| Jernbanetorget | 8 | 10 | Snælda og Bulls stasjonsfløy; eksplisitt kildebelegg for ingressens byggeperiode og vanntrappens år |
| Oslo bussterminal | 8 | 10 | Kvegtorget og byggherren; eget claim som faktisk dokumenterer åpningen i 1989 |
| Bogstadveien | 8 | 10 | Gatens endepunkter og etasjenes bruk; schema- og tidsstatusrettelser |

Alle åtte nye spørsmål bygger direkte på allerede eksisterende artikkelstoff og claim-ID-er. De er quizgrunnlag uten nye svaralternativer eller aktiv runtime-binding.

## Faktiske rettelser

- Jernbanetorget: ingressen nevnte 1879–82, men den tilknyttede påstanden manglet årstallet. En egen kildebelagt påstand dekker nå intervallet. Stasjonsutvidelsen er registrert som naboinstitusjonens kontekst; intervallet blir ikke omgjort til et eksakt år i torgets tidslinje. Vanntrappens påstand bruker nå 1988 i stedet for det avhengige uttrykket «året etter».
- Bogstadveien: nåtidsopplysningen om butikker er merket `current` og kontrollert på nytt. Sporveiens ankomst i 1894 er historisk, ikke `current`.
- Bogstadveien: streng JSON Schema-kontroll fant tre ekstra toppnivåfelt og sju ekstra felt i `quizReadiness`. Opplysningene er bevart ordrett som JSON-verdier i `bogstadveien-legacy-packet-fields-20261203.json`. Gamle merkelapper som `complete` i arkivet er historiske påstander, ikke nye godkjenninger. Ingen samling eller aktiv quiz er slettet.
- Bussterminalen: flytting av bussruter er ikke alene belegg for åpningsår. Det nye åpningsclaimet dokumenterer 1989 med [Galleri Oslo Utviklings historikkside](https://nyegallerioslo.no/historie), avsnittet «Nyere historie», og [Kommunal Rapport, 9. juni 2010](https://www.kommunal-rapport.no/debatt/nyoppusset-oslo-bussterminal/289408), avsnittet om åpningen. [Lokalhistoriewiki](https://lokalhistoriewiki.no/wiki/Oslo_bussterminal) oppgir 1987; avviket er eksplisitt bevart i claimets merknad. Det samtidige NyOslo-bilagets plan for mars 1989 brukes ikke alene som bevis for faktisk åpning.

## Separat quizrevisjon – konkrete restpunkter

Gjennomlest spørsmåls-/fasitoversikt i de fire eksisterende filene: 45 + 42 + 15 + 56 = 158 spørsmål. Dette er filinventar, ikke en påstand om at alle er aktive i samme manifest eller faglig godkjent.

- `oslo_bussterminal_quiz_3` spør fortsatt uttrykkelig hva Lokalhistoriewiki oppgir og har 1987 som svar. Det er ikke en korrekturløsning å endre fasiten uten å endre det kildeattribuerte spørsmålet. Neste separate quizrevisjon må gi et kildebelagt spørsmål, håndtere Knowledge og bevare opptjente ID-er.
- `bogstadveien_quiz_38`, `_39`, `_43` og `_51` legger prisnivå, kjøpekraft eller økonomisk sortering til grunn. Produksjonspakkens eldre avvisningsmerknader godkjenner ikke disse runtime-påstandene. De trenger dokumentert økonomisk kildegrunnlag eller omskriving uten slike stedspremisser.
- `jernbanetorget_quiz_6_6` spør om canonical mapping. Det er intern produksjonskunnskap og skal ikke godkjennes som brukerrettet spørsmål.
- Tigerens eksisterende spørsmål inneholder flere vurderende teori- og bysymbolspørsmål. Den nye ti-spørsmålsbanken er ikke en godkjenning av hele den gamle quizen.

Quizrevisjon følger `docs/QUIZ_PRODUCTION_PIPELINE.md`; denne tekstpakke-PR-en aktiverer ikke en parallell quiz.

## Kontroller

- Fire pakker: JSON Schema 2020-12 med formatkontroll bestod.
- Alle fire teksthash-par samsvarer med uendret canonical stedsprosa.
- 40/40 quizgrunnlag har eksisterende claim-ID-er; de åtte tilleggene er lest mot artikkelstoffet.
- Det separate arkivet er maskinelt sammenlignet med originalfeltene på utgangspunktet: alle JSON-verdier identiske.
- Hele beskrivelsespolicyen: 276 pakker, 260 ready, 0 blokkerende feil.
- Epokeindeksen er regenerert fra kildene og kontrollert; 1 538 Place-open-payloads består eksakt kontroll.
- 25 eksisterende tester for epokeindeks og 14 for epokeviser/runtime bestod. De siste 14 ble kjørt etter at den manglende lokale testavhengigheten jsdom 29.1.1 ble installert midlertidig; ingen pakkefiler er endret.
- `git diff --check` består.

## Avgrenset kvalitetsvurdering

| Dimensjon | Score | Evidens og grense |
| --- | ---: | --- |
| Korrekthet/evidens | 4/5 | Konkrete kildeoppslag, eksplicit åpningsclaim og periodeavgrensning; ingen ekstern fagfellekontroll |
| Dekning | 5/5 | Fire pakker, åtte tillegg, schemafeil og påviste claim-mangler håndtert |
| Redaksjonell kvalitet | 4/5 | Direkte, forskjellige faktaspørsmål fra artikkelstoffet; hele gammel fullquiz ikke godkjent |
| Teknisk integritet | 5/5 | Schema, tekstdigester, tapfri bevaring og kontroller av generert tilstand |
| Ansvarlighet | 5/5 | Kildeavvik synlig; ingen opptjente ID-er endret eller automatisk fullstedsstatus satt |
| Etterprøvbarhet | 5/5 | Canonical stier, stabile claims, eksakt utgangspunkt og bevarte originalfelter |

28/30 gjelder denne pakkerevisjonen. Hele PR-en er fortsatt utkast frem til separat quiz-/oversettelsesavklaring og relevant ordinær CI er fullført.
