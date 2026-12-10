# Civication – Min CV og alternative karriereveier (fase 13)

## Avgrenset pilot
Åpne en utviklingsinstans med `Civication.html?civicationCVPilot=1`. For akademipiloten samtidig, legg til `&civicationAcademyPilot=1`. CV er en lokal, lesbar projeksjon av eksisterende spilldata, ikke et nytt autoritativt personregister eller et dokument for reell ansettelse.

CV leser aktiv stilling, avsluttet arbeidshistorikk, History Go-meritter og fullførte quiz, målte Skills, job_learning_progress og overførbar kompetanse. Akademi MOD-0001 vises kun som øvingsforsøk; ingen påståtte sertifikater. Ingen nye CV-lagringsnøkler eller CV-poeng. CV skal ikke eksportere spillerdata uten eget eksplisitt valg.

## Erfaringsveien
Tre eksisterende NOK-stillinger med eksplisitte direct-policy-kontrakter i næringslivsoverlegget får en alternativ, eksplisitt søknadsvei:
- Ekspeditør / butikkmedarbeider: naer_ekspeditor, mestret, minst 7 læringssteg og 7 ulike dokumenterte jobbmailer.
- Renholder: naer_renholder, mestret, minst 7 læringssteg og 7 ulike dokumenterte jobbmailer.
- Lager- og driftsmedarbeider: naer_lager_og_driftsmedarbeider (7/7) ELLER naer_arbeider (8/8). Sistnevnte er et redaksjonelt spilldesignvalg begrunnet i praktisk drift, rutineforståelse og avvikshåndtering i eksisterende jobLearningProfiles.
- Ingen automatisk utstedelse av tilbud via erfaring. Eksplisitt søknad går gjennom applyForNokJob, eksisterende lønnsprofil, merit-eller-erfaring-port, eksisterende eligibility og public pushOffer. Ved aksept reevalueres eksisterende gate og kvalifiserende erfaring hvis quizmeritt fortsatt mangler. URL-flagget må være aktivt.
- Ingen nye lønnsbeløp, skillpoeng, meritter eller autorisasjoner. Ingen endring av formelle krav, gjeninntredelseslås, pending-offer eller aktiv-jobb-sperrer. Øvingsresultater gir ikke adgang. Lagring er klientlokal og ikke sikker attestasjon.

## Kontroll
21/21 isolerte tester i JavaScript med tilbakehentet kildekode, faktiske State/Jobs/NokBudget/Merits/Skills/JobLearning/JobEligibility-moduler og eksisterende data, simulert localStorage/DOM-hendelser. Se tests/civication-cv-career-paths.test.js. Ikke full browser, Node/CI eller produksjon. Historikkfeil ved uinitialisert nøkkel reparert defensivt: null eller ikke-array blir tom historikk ved første append.

## Neste leveranse
Samordne Civication.html og state/job-endringer med andre grener, kjør nettleser-, konto-, skysave-, restart- og mobiltest. Utvid til arbeidsprøver, praksis, trainee/inngangsstillinger uten tidligere erfaring, godkjent utdanning, intervjuer og arbeidsgiverbehov. Utarbeid rollebaserte, etterprøvbare krav; ikke la relasjoner eller quiz overstyre autorisasjonskrav. Eksisterende blokkering av søknad under aktivt arbeidsforhold beholdes i piloten.
