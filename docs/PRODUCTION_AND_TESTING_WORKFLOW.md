# Felles produksjonsflyt — innhold først, samlet testing til slutt

Versjon: 1.0  
Vedtatt av prosjekteier: 2026-12-15  
Status: canonical arbeidsrekkefølge for all produksjon i dette repositoriet; felles standard for prosjektporteføljen ved innføring i hvert repository.

## Hovedregel

**Planlegg hele leveransen → produser alt avtalt innhold → lagre versjonerte backuper på Google Drive underveis → samle og integrer kandidaten → kjør samlet sluttkontroll → rett påviste feil → publiser når kravene består.**

Ikke avbryt innholdsproduksjonen med en ny teknisk test-, CI- eller nettleserrunde etter hver fil, illustrasjon, tekst eller deloppgave. En grønn deltest er ikke et mål som skal forfølges mens resten av leveransen mangler.

Denne regelen gjelder tekster, fagstoff, quizer, Knowledge, illustrasjoner, bilder, samlinger, data, oversettelser, kode og integrasjoner. Domenets canonical krav bestemmer fortsatt hvilket innhold og hvilke sluttkontroller som kreves. Regelen endrer tidspunktet for testing og sikkerhetskopiering, ikke kvalitetskrav eller publiseringsporter.

## 1. Avgrens en hel produksjonsenhet

Før produksjonen starter, registrer:

- prosjekt, canonical mål-ID og ansvarlig kildeplassering;
- hele avtalt innholdsplan og alle berørte flater;
- obligatoriske, relevante betingede og begrunnet irrelevante deler;
- kilder, originalfiler, avhengigheter og tidligere innhold som skal bevares;
- hva som konkret må være ferdig før enheten kan gå til sluttkontroll;
- Drive-mappe og navneregler for backup;
- samlet testplan etter relevant K-nivå og domenekontrakter.

For et ordinært History Go-sted er produksjonsenheten **hele stedet etter valgt profil**, med relevante underløp. Separat eierskap og separate PR-grenser for quiz, stedsdata og runtime skal bevares, men er ikke grunn til å kjøre full testing etter hvert underløp. En eksplisitt avgrenset bilde- eller kodeoppgave har sin egen mindre produksjonsenhet; den skal ikke fremstilles som et ferdig sted.

## 2. Produser sammenhengende

Arbeid gjennom innholdsplanen før teknisk sluttkontroll. Kildelesing, påstandsbank, eksisterende innholdsaudit, redaksjonell vurdering og visuell vurdering av originalbilder er del av produksjonen og utføres underveis. De skal ikke utsettes til etter at spørsmål eller tekster er skrevet.

For et sted omfatter planen etter relevans identitet, historisk tekst, kildegrunnlag, hovedbilde og separat frontbilde, Fagverk, språk, quiz og QuizCard, Knowledge, personer, gjenstander, virksomhetsidentiteter, produksjoner, historier og øvrige valgte flater. Ingen samling fylles med oppdiktet innhold for å nå en kvote. Uavklarte obligatoriske deler føres som mangler og løses før stedet går til sluttkontroll.

Arbeidsrapporten skal vise **produsert**, **mangler**, **holdt tilbake med grunn** og **klar for sluttkontroll**. Disse er menneskelige arbeidsbeskrivelser, ikke nye schema- eller V3-statusverdier. Tekniske testfelter settes til `NOT_RUN` når kontrollen er utsatt; tidligere resultater bevares med sitt faktiske testede kildegrunnlag og tidspunkt.

## 3. Drive-backup underveis

Lagre backup etter hver vesentlig innholdsbolk og før større omskriving eller samordning. En backup skal være en ny, datert versjon; ikke overskriv forrige gjenopprettingspunkt.

Standard filnavn: `<prosjekt>-<maal>-backup-<YYYYMMDDTHHMMSSZ>.zip`. Bruk UTC i filnavnet, og registrer Europe/Oslo-tid i backupmanifestet.

Backupen skal inneholde:

- faktiske redigerbare kildefiler, ikke bare lenker til GitHub eller en statusrapport;
- originale bilder og lisens-/kildemetadata som hører til leveransen;
- berørte runtime-/indeksfiler når de allerede er generert;
- arbeidsplan, kilder, restpunkter og relevante produksjonsrapporter;
- et manifest med filbaner, SHA-256, kildegren/commit hvis kjent, og merking av lokalt arbeid som ennå ikke er pushet;
- en kort gjenopprettingsbeskrivelse og reell teststatus.

Kontroller at ZIP-filen kan leses og at manifestets filer finnes. Last opp til den avklarte Drive-mappen og verifiser mottatt navn, fil-ID og størrelse før backup omtales som lagret. Behold eksisterende deling og tidligere versjoner. Mislykket eller uavklart opplasting må rapporteres som sådan.

Drive-backup er sikker lagring, ikke godkjenning eller publisering. Git forblir canonical kilde for integrert repository-innhold. Nye produksjonscheckpoints lagres lokalt og på Drive; de skal ikke pushes til en CI-utløsende branch bare for mellomlagring. En lokal commit kan brukes uten push.

## 4. Samle kandidaten før testing

Når alt avtalt innhold foreligger, gjennomgå hele planen og identifiser eventuelle mangler. Materialiser deretter alle berørte manifester, indekser, leveransefiler og runtime-projeksjoner som én integreringsbolk. Registrer hvilke generatorer som er kjørt og hvilke filer de eier.

Ta en ny Drive-backup av den samlede kandidaten. Klargjør de nødvendige PR-ene og én samlet testmatrise. Push først den sammenhengende kandidaten til grenene som starter CI; ikke utløs nye runder for hver enkelt generert fil.

## 5. Kjør samlet sluttkontroll

Kjør alle relevante obligatoriske kontroller på den ferdige produksjonsenheten: schema og referanser, kilder og innhold, genereringsparitet, Knowledge/quiz-integrasjon, funksjon, relevant regresjon og faktisk nettleser-/visningskontroll. Behold domenets krav til final head, fresh main og seksdimensjonal kvalitetsvurdering.

For et sted kontrolleres alle produserte flater, riktig QuizCard/flip, besøks-/premiesemantikk og relevant mobil-/desktopvisning samlet. Tidligere deltester kan være historisk evidens, men erstatter ikke sluttkontroll av hele den ferdige kandidaten.

Eksisterende obligatorisk CI som allerede kjører, kan fullføres og resultatet registreres. Ikke start eller gjenta jobber for å få status under videre innholdsarbeid. Dokumentet slår ikke av workflows, endrer branch protection eller tillater å omgå en gate.

## 6. Rett samlet og test målrettet på nytt

Samle feilene fra sluttkontrollen i én retteliste. Rett årsaker og regenerer avhengige filer i en sammenhengende bolk. Ta backup før ny testkandidat.

Kjør deretter de feilede og faktisk berørte kontrollene på nytt. Gjenta hele den brede kontrollen bare når en rettelse har bred påvirkning, eller når en obligatorisk gate krever det. Ikke gjenbruk grønn evidens på tvers av endrede relevante input. Ingen ny innholdspulje skal presses inn i en sluttkontrollert kandidat uten ny vurdering av omfang og berørte kontroller.

## Innføring og forhold til eldre dokumentasjon

Denne arbeidsrekkefølgen overstyrer eldre formuleringer som krever test, push, CI eller merge etter hver produksjonsdel eller hvert arkivert bilde. Et checkpoint under produksjon betyr nå **versjonert Drive-backup og oppdatert restliste**. Kildekontroll, originalbevaring og faktuelle krav gjelder fortsatt fra starten.

`docs/COMMON_CONTROL_STANDARD_V1.md` bestemmer kontrollomfanget. Domenets canonical dokumenter bestemmer innholdet. Denne filen bestemmer når produksjon, backup, integrering og testing utføres.

Felles standard må henvises fra hvert repos AGENTS-/produksjonsinngang før den regnes som innført der. Dokumentasjon i History Go er ikke bevis på at andre repos eller deres CI-innstillinger er endret.
