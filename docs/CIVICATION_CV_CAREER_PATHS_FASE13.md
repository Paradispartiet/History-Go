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

## Videreføring: arbeidsprøver for første jobb (10.12.2026)
Aktiver CV og den nye, eksplisitte arbeidsprøvepiloten i utviklingsinstansen: `Civication.html?civicationCVPilot=1&civicationWorkSamplePilot=1`. Eksisterende CV-pilot og akademi beholder sine separate flagg. Tre eksisterende direkte NOK-stillinger (ekspeditør, renholder og lager-/driftsmedarbeider) har to trinn hver: grunnforståelse og situasjonsprøve. Tre flervalgsspørsmål per trinn, 3/3 for bestått, 18 spørsmål totalt. Dette er et lokalt spilldesignvalg, ikke en fagprøve, virkelig autorisasjon eller en akkreditert kvalifikasjon.

Svar og forsøks-ID lagres i den eksisterende CivicationState under feltet `cv_work_samples_v1`; ingen ny localStorage-nøkkel. Progresjon beregnes fra råsvar, ikke lagret score. Trinn 2 er låst til trinn 1 bestås; allerede beståtte trinn gir ingen nye forsøk. Maks 30 forsøk per trinn. Ugyldig rekkefølge, ukjent versjon, duplikat-ID og manglende bekreftet lagring avvises. En identisk retry er idempotent. Ingen automatiske tilbud, nye meritter, skills, jobblæringssteg, lønnsutbetaling eller sertifikater. Bestått lokal prøve kan kun åpne eksplisitt søknad i eksisterende Jobs API; den verifiseres på nytt ved aksept, med eksisterende lønnskontrakt, stillingsprosent, direct-policy, reentry-lock og eligibility. Eksisterende kunnskapsport skiller mellom sikkert manglende progresjon og ukjent progresjon; denne semantikken er uendret. En prøves beståelse kan ikke brukes på en annen stilling.

24 nye scenarier + 21 opprinnelige karrierescenarier = 45/45 bestått ved utførelse av tilbakehentet kilde og test i isolert V8 med simulert storage/URL/DOM-hendelser. Ikke full Node, ekte DOM/mobil, kontoskifte, flerspiller, skyrestore eller produksjonsgodkjenning. Fasit er klientlokal, så produksjonsaktivering krever autentisert servervurdering, innholdsversjonering, idempotent lagring og test av jobbporten mot autoritativt resultat. Læringsdatoer, faktisk praksis, intervju og formelle sertifiseringsnivåer gjenstår. Ingen ny separat jobb- eller læringsmotor.

## Videreføring: simulert intervju (10.12.2026)
Tilleggspilot: `Civication.html?civicationCVPilot=1&civicationWorkSamplePilot=1&civicationInterviewPilot=1`. Tre stillinger med tre yrkesspesifikke intervjuspørsmål hver (9 nye spørsmål). Intervjuet er trinn 3, tilgjengelig etter to beståtte arbeidsprøvetrinn. Krever 3/3 i lokal flervalgsvurdering. Ved aktiv intervjupilot må denne alternative veien ha alle tre trinn; erfarings- og quizveiene endres ikke. De gamle arbeidsprøvekvitteringene bevares; intervjuet bruker separat innholdsversjon `cv-interview-v1` i samme `cv_work_samples_v1`-felt. Deaktiveres intervjuflagget, gjenstår den opprinnelige totrinnspiloten; flagget er en utviklingsavgrensning, ikke en sikkerhetsport. Ingen ekte arbeidsgiverintervju, sertifisering, ekstra lønn eller meritter. Produksjonsversjon må ha autoritativ vurdering og serverstyrte krav.

61/61 karrierescenarier bestått fra tilbakehentet kode og test i isolert V8, hvorav 16 nye intervjuscenarier. Samordning med #7740 ved `8956fe4e9b1f`: mergecommit `06de0b6d7897` har begge utviklingsspor som foreldre, fem disjunkte historikkhunker på to overlappende filer; 64/64 historikkassertions etter sammenslåingen. Ikke full TypeScript, Node, nettleser, konto eller produksjonstest. Neste: praksis og serverbasert sertifisering, samlet mobil-/skygjennomspilling.
