# History Go — separat quizproduksjonsløp

**Status:** Operativ arbeidsdeling. Innholdsreglene eies fortsatt utelukkende av `data/quiz/regler/QUIZ_PRODUCTION_CANONICAL.md`.

## Produksjon, backup og sluttkontroll

Følg [`PRODUCTION_AND_TESTING_WORKFLOW.md`](PRODUCTION_AND_TESTING_WORKFLOW.md). Quizens kildeaudit, fagmanifest, påstandsbank og settplan gjøres i canonical rekkefølge under produksjonen. Skriv hele den avtalte quizpakken og dens leveranser før tekniske audits/tester kjøres samlet. Lagre versjonerte Drive-backuper underveis. Separate quiz-/steds-PR-er beholdes ved behov, men skal ikke skape en testsyklus etter hver deloppgave. For et fullt sted samordnes quiz/Knowledge/QuizCard med resten av stedet før den samlede sluttkontrollen.

## Formål og eierskap

Stedsproduksjon og quizproduksjon kan foregå uavhengig og i separate PR-er, men deler samme canonical `place_id`/`targetId` og source-grunnlag. Denne filen er en arbeidsruter, **ikke** en konkurrerende quizkontrakt.

- **Stedsproduksjonen** eier identitet, koordinater, kilder, Badge-/underbadge-routing, beskrivelser, Fagverk, PlaceCard, QuizCard/flip og statusoverlevering.
- **Quizproduksjonen** eier eksistensaudit, faktisk eksternt kildegrunnlag, påstandsbank, utvalg, adaptiv settplan, spørsmål, troverdige feilalternativer, kilde- og Knowledge-koblinger, quizregistrering og quiz-QA.
- **Integrasjonen** kontrollerer at riktig `categoryId` og `targetId` når riktig quiz, at ingen legacy-alias eller person/sted-ID er forvekslet, og at den fysiske besøksgaten og QuizCard-handlingen virker.

## Først dekning med v1, så faglig fullproduksjon

`docs/PLACE_PRODUCTION_MINIMUM_V1.md` beskriver første pass for alle gjenstående steder: **ti konkrete, kildebaserte spørsmål og samme ti i QuizCard** sammen med historisk tekst og et korrekt publiserbart stedbilde. Bruk eksisterende godkjente fullquizsett når de finnes – ikke krymp dem. Formatet `minimum_v1_1x10` er en særskilt implementeringsoppgave og må bestå runtime-/schema- og quiz-/Knowledge-integrasjon før nye steder kan telles som publisert v1. Eksisterende fullquizprofil (3×7/4×7 osv.) og global 2×7-åpning for flersettquizer er uendret. Svaralternativer stokkes av runtime og skal ikke omorganiseres mekanisk i kildefilene.

Produser 20–50 steder per batch, med én kildestyrt innholdsrunde, gjenbruk av tidligere spørsmål, eksisterende quizkortaudit og én målrettet integrasjonskontroll av sluttbolken. Steder med uavklarte bilderettigheter skal i egen bildekø, ikke blokkere andre steder eller få oppdiktede illustrasjoner.

## Fra dekningsrapport til aktiv quizoppgave

Utgangspunkt per 8. oktober 2026: `reports/quiz-place-coverage-2026-10-08.csv`. Rapporten viste 308 av 1 533 steder med eksplisitt quizkobling. Rapportstatus er et *snapshot*, ikke sannhet etter senere merges; oppdater og sammenlign mot gjeldende manifest og stedsindeks før en ny produksjonsbatch.

Velg ett sted eller én tydelig avgrenset batch. Før spørsmål skrives må produsenten:

1. verifisere canonical `targetId`, kategori, stedsscope og eksisterende manifest/aktive-/arkiverte quizfiler;
2. skille **ikke registrert**, **eksisterende quiz på annen ID**, **ferdig quiz med mangelfull kobling** og **reelt spørsmålshull**;
3. kontrollere relevant `source_brief`, fagmanifest og alle `required_inputs`, og gjennomgå eksterne kilder;
4. bygge stedets påstandsbank før settplan og spørsmål;
5. la `QUIZ_PRODUCTION_CANONICAL.md` styre valg av antall sett, normalåpning, progresjon, quizfelter og synkronisering med Knowledge;
6. kjøre quiz- og innholdsvalideringer, teste registrering og quizåpning, kontrollere korrekt premie-/besøkssemantikk og gjennomføre PR/CI på exact head.

Eksisterende godt innhold bevares. Nye quizfiler for samme bygg/sted skal ikke lages uten først å avklare alias, tidligere quiz og kategoriscope. Eksempel til særskilt audit: `operahuset` (sted i Scenekunst) versus eldre `operaen` (quizmål i By).

## Arbeidsstatus

I arbeidsrapporter kan quizarbeidet skilles som **mangler/ukjent**, **eksisterende under audit**, **kildegrunnlag klart**, **quizpakke i produksjon**, **quiz faglig godkjent**, **integrasjon godkjent**. Disse er beskrivende arbeidsstatuser, ikke nye maskinelle V3-statusverdier; schema, generatorer og existing `PASS`/`BLOCKED` skal ikke endres ved dokumentasjonsvedtak alene.

Et sted kan være **canonical stedsinnhold ferdig** før quizen. Stedet kan ikke merkes **`SLUTTFØRT`/spillbart fullført** mens en obligatorisk quiz, QuizCard/flip eller korrekt runtime-binding mangler. Stedschecklisten viser den reelle integrasjonsstatusen uten å eie produksjonen av spørsmålene.

## Kontroller og PR-grenser

Ren quiztekst eller quizdata må testes med Quiz Production Canonical og relevante quiz-/Knowledge-gater. Endringer som også treffer genererte manifests, release-feeds eller PlaceCard-runtime krever synkronisering og kontroll av disse avhengighetene før merge. En rød avledet gate er ikke grunn til å svekke kvalitetskravet; identifiser den presise genererte input-/output-grensen.

Ikke bruk stedschecklisten som spørsmålsmal. Ikke behold falsk dekning ved å koble en quiz til en annen canonical identitet bare fordi navnet ligner.

Relevante styrende dokumenter:

- `docs/PLACE_PRODUCTION_CHECKLIST.md`
- `docs/PLACE_PRODUCTION_V3.md`
- `data/quiz/regler/QUIZ_PRODUCTION_CANONICAL.md`
- `data/quiz/regler/QUIZ_NORMAL_OPENING_POLICY_V1.json`
- `docs/QUIZ_AND_PHYSICAL_VISIT_MODEL.md`
