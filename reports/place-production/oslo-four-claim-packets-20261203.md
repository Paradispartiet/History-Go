# Fire produksjonspakker – 3. desember 2026

Omfang: Ring 3, Bjørvika, Oslo S og Kampen kirke. Fire nye canonicale 4.2-pakker kobles til de eksisterende steds-ID-ene. Denne leveransen gjelder tekst, kildebelegg og quizgrunnlag; den er ikke en attestasjon på full V1-/V3-stedsproduksjon.

| Sted | Påstander | Setninger i ingress/artikkel | Quizgrunnlag |
| --- | ---: | ---: | ---: |
| Ring 3 | 22 | 3 / 16 | 10 |
| Bjørvika | 17 | 3 / 16 | 10 |
| Oslo S | 19 | 3 / 21 | 10 |
| Kampen kirke | 18 | 3 / 18 | 10 |
| Sum | 76 | 12 / 71 | 40 |

Hver pakke ligger i `data/places/production/<place_id>.json` og peker til eksisterende canonical fil under `data/places/by/oslo/places/`. Alle setninger har eksplisitte claim-ID-er. Alle quizgrunnlag har fasit, spørsmålstype og konkrete claim-ID-er. SHA-256 binder registrene til begge tekstfeltene. Separate fakta- og redaksjonspasseringer er dokumentert i pakkene; begge er utført av Codex, ikke av eksterne fagfeller.

## Konkrete rettelser under claim-arbeidet

- Ring 3: udatert trafikktall, udokumenterte bredde-/årsaksforklaringer og skoleepisoden uten kontrollert kilde er utelatt. Krysshistorien og den dokumenterte delingen på Teisen beholdes. Gang-/sykkelprosjektet merkes som prosjekt, ikke ferdig anlegg.
- Bjørvika: omstridt tunnelavgrensning og arealtall er utelatt; kilder opererer med ulike avgrensninger. Barcode-tall er datert til 2017. Fremtidsanslag fremstilles ikke som dagens situasjon. Åpningene av Operaen, Deichman og MUNCH belegges i institusjonelle/offentlige kilder.
- Oslo S: anlegget skilles fra den historiske Østbanestasjonen. Konkurransen, bevaringsvedtaket og byggetrinnene er kildekoblet. Åpningshistorikk for innganger er ikke en garanti om dagens adkomst.
- Kampen kirke: påstanden om at Alf Bastiansen ble biskop er fjernet. Opplysningen om prestestaben i 1987 beholdes uten en utilstrekkelig uavhengig dokumentert enerpåstand.

Kilde-URL, konkret plassering og kontrolldato står per påstand. Aktive quizer, QuizCard og Knowledge-/progresjons-ID-er er ikke erstattet av quizgrunnlaget.

## Integrering og telling

Innholds-PR: fire stedsfiler, fire produksjonspakker og denne rapporten. Runtimeindeks og Place-open synkroniseres i en separat integrerings-PR for å følge tekststandardens PR-isolasjon. De fire pakkene øker den oppgitte arbeidsbolkens overførte pakker fra 4/20 til 8/20 når GitHub-overføringen er bekreftet. Dette tallet betyr ikke at åtte steder er produksjonspublisert eller fullprodusert. De tidligere fire pakkene er ikke revidert i denne leveransen.

## Kontroller og kvalitetsvurdering

- JSON Schema 2020-12 med formatkontroll: alle fire pakker bestod.
- Hele repoets gjeldende beskrivelsespolicy: 277 pakker, 261 ready, ingen blokkerende feil. Eksisterende ordtallsveiledning og Micro-unntak er uendret.
- Eksisterende regresjonstester for beskrivelsesproduksjon, lengdepolicy og ingress: 22/22 bestod.
- Endrede tekstfelt og pakkereferanser kontrolleres mot låst base/head; resultat registreres i PR-en.
- Diff: bare planlagte filer; ingen koordinater, samlingsprofiler eller spillprogresjon endres.

| Dimensjon | Score | Evidens og praktisk grense |
| --- | ---: | --- |
| Korrekthet og evidens | 4/5 | 76 kildekontrollerte påstander; konkret kildeplassering; tvetydige tall og udokumenterte roller fjernet. Ingen ekstern historikerreview. |
| Dekning og ferdigstillelse | 5/5 | Fire pakker, full 83-setningsdekning og 40 direkte spørsmål med fasit. Scope er tekstpakker og integrering. |
| Faglig/redaksjonell kvalitet | 4/5 | Fire ulike historiske forløp; faktiske hendelser og personer; ingen metodespråk i prosaen. Redigeringen er vurdert av samme produsent. |
| Teknisk integritet | 5/5 | Fire schemaer, hash-/claimkontroll og 22 eksisterende tester består. GitHub-CI og nettsidepublisering rapporteres separat. |
| Sikkerhet og ansvarlighet | 5/5 | Offentlige historiske kilder; daterte tall; ingen personklassifisering, innloggingsendringer eller endring av opptjente ID-er. |
| Vedlikeholdbarhet og etterprøvbarhet | 5/5 | Canonical pakkestier, stabile claim-ID-er, kildeplasseringer, tekstdigester og isolert integrering. |

**28/30 for det avtalte tekstpakkescope.** Automatisk PASS beviser struktur og samsvar; den erstatter ikke kilde- og innholdslesingen beskrevet over. Fullquizaktivering, full stedsproduksjon og innlogget appaksept inngår ikke i denne statusen.
