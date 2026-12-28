# Felles produksjonsflyt — innhold først, samlet testing til slutt

Versjon: 1.1
Vedtatt av prosjekteier: 2026-12-15
Revidert etter prosjekteiers instruks: 2026-12-28 — behovsstyrt sikkerhetskopiering.
Status: canonical arbeidsrekkefølge for all produksjon i dette repositoriet; felles standard for prosjektporteføljen ved innføring i hvert repository.

## Hovedregel

**Planlegg hele leveransen → produser alt avtalt innhold → sikre arbeid som trenger et separat gjenopprettingspunkt → samle og integrer kandidaten → kjør samlet sluttkontroll → rett påviste feil → publiser når kravene består.**

Ikke avbryt innholdsproduksjonen med en ny teknisk test-, CI- eller nettleserrunde etter hver fil, illustrasjon, tekst eller deloppgave. En grønn deltest er ikke et mål som skal forfølges mens resten av leveransen mangler.

Denne regelen gjelder tekster, fagstoff, quizer, Knowledge, illustrasjoner, bilder, samlinger, data, oversettelser, kode og integrasjoner. Domenets canonical krav bestemmer fortsatt hvilket innhold og hvilke sluttkontroller som kreves. Regelen endrer tidspunktet for testing og sikkerhetskopiering, ikke kvalitetskrav eller publiseringsporter.

## 1. Avgrens en hel produksjonsenhet

Før produksjonen starter, registrer:

- prosjekt, canonical mål-ID og ansvarlig kildeplassering;
- hele avtalt innholdsplan og alle berørte flater;
- obligatoriske, relevante betingede og begrunnet irrelevante deler;
- kilder, originalfiler, avhengigheter og tidligere innhold som skal bevares;
- hva som konkret må være ferdig før enheten kan gå til sluttkontroll;
- behov for separat backup, valgt varig lagringssted og navneregler når backup er nødvendig;
- samlet testplan etter relevant K-nivå og domenekontrakter.

For et ordinært History Go-sted er produksjonsenheten **hele stedet etter valgt profil**, med relevante underløp. Separat eierskap og separate PR-grenser for quiz, stedsdata og runtime skal bevares, men er ikke grunn til å kjøre full testing etter hvert underløp. En eksplisitt avgrenset bilde- eller kodeoppgave har sin egen mindre produksjonsenhet; den skal ikke fremstilles som et ferdig sted.

## 2. Produser sammenhengende

Arbeid gjennom innholdsplanen før teknisk sluttkontroll. Kildelesing, påstandsbank, eksisterende innholdsaudit, redaksjonell vurdering og visuell vurdering av originalbilder er del av produksjonen og utføres underveis. De skal ikke utsettes til etter at spørsmål eller tekster er skrevet.

For et sted omfatter planen etter relevans identitet, historisk tekst, kildegrunnlag, hovedbilde og separat frontbilde, Fagverk, språk, quiz og QuizCard, Knowledge, personer, gjenstander, virksomhetsidentiteter, produksjoner, historier og øvrige valgte flater. Ingen samling fylles med oppdiktet innhold for å nå en kvote. Uavklarte obligatoriske deler føres som mangler og løses før stedet går til sluttkontroll.

Arbeidsrapporten skal vise **produsert**, **mangler**, **holdt tilbake med grunn** og **klar for sluttkontroll**. Disse er menneskelige arbeidsbeskrivelser, ikke nye schema- eller V3-statusverdier. Tekniske testfelter settes til `NOT_RUN` når kontrollen er utsatt; tidligere resultater bevares med sitt faktiske testede kildegrunnlag og tidspunkt.

## 3. Behovsstyrt sikkerhetskopiering

Vurder tapsrisikoen for hele arbeidsenheten. Drive-backup er ikke et generelt krav, en fast deloppgave eller en publiseringsport. GitHub er canonical kilde for integrert kode og data; normal versjonshistorikk der er tilstrekkelig for arbeid som kan gjenopprettes fullstendig derfra. Ikke lag ekstra ZIP-kopier etter hver liten endring.

Et separat, verifisert gjenopprettingspunkt er nødvendig når minst ett av disse forholdene gjelder:

- originale bilder, kildemetadata eller andre unike filer finnes ikke allerede i varig lagring;
- vesentlig upublisert arbeid bare finnes i et midlertidig arbeidsområde og vil være kostbart eller umulig å gjenskape;
- en migrering, massesletting eller større overskriving gjør eksisterende Git-historikk utilstrekkelig for en full gjenoppretting.

Bruk et egnet varig lagringssted med tilstrekkelig kapasitet. Google Drive brukes bare når Drive er nødvendig for gjenoppretting eller en uttrykkelig avtalt leveranse, og ingen allerede verifisert kopi dekker behovet. ChatGPTs lagrede filer eller et annet avtalt arkiv kan oppfylle samme backupbehov. Full Drive-kvote skal ikke stoppe testing eller publisering når nødvendig materiale allerede er verifisert sikret et annet sted. Hvis nødvendig materiale fortsatt bare finnes midlertidig, sikre det før risikofylt overskriving eller sletting og rapporter den konkrete mangelen.

Registrer kort hvorfor backup trengs, eller hvorfor eksisterende Git-historikk/arkiv er tilstrekkelig. Ved separat backup opprettes en datert versjon etter en vesentlig innholdsbolk eller før den risikofylte handlingen; ikke overskriv siste gyldige gjenopprettingspunkt.

Standard filnavn: `<prosjekt>-<maal>-backup-<YYYYMMDDTHHMMSSZ>.zip`. Bruk UTC i filnavnet, og registrer Europe/Oslo-tid i backupmanifestet.

Backupen skal inneholde:

- faktiske redigerbare kildefiler, ikke bare lenker til GitHub eller en statusrapport;
- originale bilder og lisens-/kildemetadata som hører til leveransen;
- berørte runtime-/indeksfiler når de allerede er generert;
- arbeidsplan, kilder, restpunkter og relevante produksjonsrapporter;
- et manifest med filbaner, SHA-256, kildegren/commit hvis kjent, og merking av lokalt arbeid som ennå ikke er pushet;
- en kort gjenopprettingsbeskrivelse og reell teststatus.

Kontroller at ZIP-filen kan leses og at manifestets filer finnes. Lagre på valgt varig lagringssted og verifiser mottatt navn, fil-ID eller revisjon og størrelse før backup omtales som lagret. Behold eksisterende deling og tidligere versjoner. Mislykket eller uavklart opplasting må rapporteres som sådan.

En separat backup er sikker lagring, ikke godkjenning eller publisering. Git forblir canonical kilde for integrert repository-innhold. Ikke push uferdige deloppgaver til en CI-utløsende branch bare for mellomlagring. En lokal commit kan brukes uten push, men alene er den ikke et varig arkiv når arbeidsområdet er midlertidig.

## 4. Samle kandidaten før testing

Når alt avtalt innhold foreligger, gjennomgå hele planen og identifiser eventuelle mangler. Materialiser deretter alle berørte manifester, indekser, leveransefiler og runtime-projeksjoner som én integreringsbolk. Registrer hvilke generatorer som er kjørt og hvilke filer de eier.

Vurder kandidatens backupbehov etter §3; ta bare en ny separat kopi når eksisterende gjenopprettingspunkt ikke dekker det nødvendige materialet. Klargjør de nødvendige PR-ene og én samlet testmatrise. Push først den sammenhengende kandidaten til grenene som starter CI; ikke utløs nye runder for hver enkelt generert fil.

## 5. Kjør samlet sluttkontroll

Kjør alle relevante obligatoriske kontroller på den ferdige produksjonsenheten: schema og referanser, kilder og innhold, genereringsparitet, Knowledge/quiz-integrasjon, funksjon, relevant regresjon og faktisk nettleser-/visningskontroll. Behold domenets krav til final head, fresh main og seksdimensjonal kvalitetsvurdering.

For et sted kontrolleres alle produserte flater, riktig QuizCard/flip, besøks-/premiesemantikk og relevant mobil-/desktopvisning samlet. Tidligere deltester kan være historisk evidens, men erstatter ikke sluttkontroll av hele den ferdige kandidaten.

Eksisterende obligatorisk CI som allerede kjører, kan fullføres og resultatet registreres. Ikke start eller gjenta jobber for å få status under videre innholdsarbeid. Dokumentet slår ikke av workflows, endrer branch protection eller tillater å omgå en gate.

## 6. Rett samlet og test målrettet på nytt

Samle feilene fra sluttkontrollen i én retteliste. Rett årsaker og regenerer avhengige filer i en sammenhengende bolk. Oppdater gjenopprettingspunktet ved behov etter §3 før en risikofylt rettelse.

Kjør deretter de feilede og faktisk berørte kontrollene på nytt. Gjenta hele den brede kontrollen bare når en rettelse har bred påvirkning, eller når en obligatorisk gate krever det. Ikke gjenbruk grønn evidens på tvers av endrede relevante input. Ingen ny innholdspulje skal presses inn i en sluttkontrollert kandidat uten ny vurdering av omfang og berørte kontroller.

## Innføring og forhold til eldre dokumentasjon

Denne arbeidsrekkefølgen overstyrer eldre formuleringer som krever test, push, CI eller merge etter hver produksjonsdel eller hvert arkivert bilde. Et checkpoint under produksjon betyr **oppdatert restliste og dokumentert gjenopprettbarhet, med separat backup bare ved behov etter §3**. Behovsregelen overstyrer eldre generelle formuleringer om obligatorisk Drive-backup i dette repoets veiledninger og AGENTS.md. Krav til originalbevaring, rettigheter og faktisk gjenopprettbarhet består. Kildekontroll, originalbevaring og faktuelle krav gjelder fortsatt fra starten.

`docs/COMMON_CONTROL_STANDARD_V1.md` bestemmer kontrollomfanget. Domenets canonical dokumenter bestemmer innholdet. Denne filen bestemmer når produksjon, backup, integrering og testing utføres.

Felles standard må henvises fra hvert repos AGENTS-/produksjonsinngang før den regnes som innført der. Dokumentasjon i History Go er ikke bevis på at andre repos eller deres CI-innstillinger er endret.
