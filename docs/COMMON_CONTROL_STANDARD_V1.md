# Felles kontrollstandard v1.2 — produksjon, CI og publisering
Dato: 2026-12-15. Revidert 2026-12-28: behovsstyrt backup; øvrige kontrollkrav uendret. Omfang: felles arbeidsstandard for prosjektporteføljen; innføres per repository. Dette dokumentet regulerer kontrollomfang og arbeidsflyt, ikke faglige minstekrav. Eksisterende canonical kontrakter, branch protection og obligatoriske gates gjelder fortsatt. Ved konflikt gjelder strengeste relevante krav inntil en eksplisitt vedtatt revisjon.
 
## Bindende rekkefølge

[`PRODUCTION_AND_TESTING_WORKFLOW.md`](PRODUCTION_AND_TESTING_WORKFLOW.md) eier rekkefølgen: hele avtalt innholdsenhet først, behovsstyrt sikring av gjenopprettbarhet etter §3, deretter samlet integrering og sluttkontroll. Produksjonscheckpoints er backup og restliste, ikke nye CI-runder. K0–K4 bestemmer omfanget ved sluttkontroll; nivåene krever ikke testing etter hver deloppgave.

## Klassifisering før arbeid
Velg høyeste relevante nivå ut fra diff, avhengigheter, påvirket runtime og konsekvens; begrunn nivå og eventuelle eskaleringer i PR. Ukjent påvirkning skal undersøkes, ikke nedklassifiseres.
| Nivå | Omfang | Minimum før merge |
|---|---|---|
| K0 | Ren dokumentasjon, ingen runtime-/byggepåvirkning | Les diff, lenker og regelkonsistens. Dokumentasjonsendringer som påvirker kontrollkontrakter eskaleres etter risiko. |
| K1 | Data, tekst, bilder, logoer, oversettelser | Berørte schemas, innholds-/kildekrav, filintegritet, referanser, genererte data og relevante visningskontrakter. |
| K2 | Avgrenset UI eller kode | Målrettet lint/typecheck/build og berørte tester/visuell kontroll etter faktisk påvirkning. |
| K3 | Nye funksjoner, integrasjoner, delt runtime | Berørte funksjons- og integrasjonstester, relevant build og regresjon; nettlesertest på berørte flater når nødvendig. |
| K4 | Sikkerhet, tilgang, database/migrasjon, CI/gates, kritisk arkitektur eller bred påvirkning | Full relevant suite, sikkerhet/data-/migrasjonskontroll etter domene, rollback og eksplisitt vurdering av konsekvens. |
Klassifisering fritar aldri en endring fra obligatoriske repository-gates. Blandede puljer bruker høyeste relevante nivå; del opp ved uavhengig scope.
 
## Kontrollregister
Hver repo-adapter skal registrere kontroll-ID, formål, eierdokument, faktisk kommando/workflow, fil-/avhengighetstriggere, nivå, obligatorisk før merge eller periodisk, forventet evidens og skriveeffekter. Ingen ny kontroll uten identifisert risiko og ingen fjerning av eksisterende gate uten dokumentert kontraktparitet og godkjent migrasjon. Samle duplikater først når de beviselig tester samme kontrakt. Manglende registeroppføring betyr ikke at en kontroll kan hoppes over.
 
## Arbeidsflyt
1. Les gjeldende AGENTS.md og relevante canonical krav. Klassifiser og bestem kontrollplan før produksjon.
2. Produser hele avtalt innholdsenhet i sammenhengende bolker. Behold originaler, sporbarhet og eksisterende data; les kilder og gjør redaksjonell gjennomgang underveis. Vurder separat backup etter produksjonsveiledningen §3; bruk Drive bare når det er nødvendig og ikke dupliser allerede sikret materiale. Ikke push deloppgaver bare for lagring når det utløser CI.
3. Når hele innholdsenheten foreligger, materialiser alle berørte leveransefiler samlet og sikre kandidaten ved behov etter produksjonsveiledningen §3. Kjør deretter én samlet relevant sluttkontroll. Før dette er tekniske testresultater NOT_RUN; kilde-/redaksjonelt arbeid og enkel kontroll av backupens lesbarhet fortsetter under produksjonen. Rapporter utilgjengelig kjørbar kontroll som ikke utført.
4. Åpne PR med kontrollplan og bevis. Før ny Actions-kjøring: sjekk om tilsvarende jobb for samme head og input allerede finnes (queued, in_progress, success). Ikke rerun queued/running jobber. Ved feilet jobb, reparer årsak eller rerun kun feilede jobber ved dokumentert transient feil.
5. Før merge: bekreft forventet head/base, diff, faglige gates og obligatoriske checks. Gjenbruk bare bevis for identisk kontrollversjon, relevante input, avhengigheter og miljø; repoets krav til final head og fresh-main gjelder. Et tidligere grønt resultat for annen head er ikke en grønn status for ny head.
6. Merge når eksisterende autorisasjon og gates tillater det. Ikke omgå branch protection, bruk ikke admin-bypass for kapasitet. Verifiser faktisk merge og påkrevde post-merge integritetskontroller. Vercel-kø og live-bekreftelse er separate; fortsett med uavhengig produksjon.
 
## Kø og orkestrering
- Samordne jobber etter repo, branch/PR og kontrollfamilie; for rene PR-checks kan concurrency-gruppen avbryte utdaterte kjøringer på samme PR. Ikke avbryt aktive skrivende jobber eller bruk GitHub concurrency som tapsfri FIFO-kø: pending jobber kan erstattes. Bruk idempotent, låst integrering med eksplisitt manifest og gjenopptak for datawrites.
- Unngå dobbeltkjøring på både push og pull_request for samme formål. Endringsbasert ruting skal inkludere delte avhengigheter. Behold stabilt obligatorisk sluttsignal på alle PR-er, også når en delkontroll ikke er relevant; ikke innfør path-filter på obligatorisk workflow uten å løse pending-status. Sluttsignalet må feile ved feil, avbrutt eller manglende forventet kontroll.
- Ikke opprett teststøy for å få status; ikke poll i løkke. Hvis queued: registrer run/PR og fortsett neste uavhengige pulje. Hvis vedvarende kø: sjekk runner-kapasitet, kvote, concurrency og duplikater før nye tester eller kapasitetskjøp.
- Periodiske brede tester (forslag: nattlig på main, forskjøvet mellom repos) erstatter bare ikke-obligatoriske per-PR-regresjoner etter verifisert kontraktparitet. Kritiske eller berørte regresjoner forblir før merge. Periodiske feil registreres og triageres; alvorlige feil stopper berørt publisering.
 
## PR-bevis og status
PR skal inneholde: scope, K-nivå + begrunnelse, canonical regler, kontroll-ID/kommando, resultat (PASS/FAIL/QUEUED/RUNNING/NOT_RUN/NOT_APPLICABLE), evidenslenke eller logg, head-SHA og relevante input, begrunnelse for ikke-relevans, gjenstående blockers. Ved History Go gjelder også eksisterende seksdimensjonal kvalitetsvurdering. Status skiller produsert, overført, validert, merget, deploy queued og live-verifisert. Ingen ferdigstatus uten faktisk påkrevd evidens.
 
## Repo-adaptere og innføring
History Go: les AGENTS.md, PLACE_PRODUCTION_CHECKLIST, PLACE_PRODUCTION_MINIMUM_V1 og relevante canonical kontrakter; behold READ-FIRST, rule_preflight, claim-/setningsparitet, quiz, bilder/QuizCard, Knowledge, runtime, indeks og kvalitetsscore etter scope. Verifiser faktiske script/workflow-navn før automatisering.
Fysen: les eksisterende fag- og datakontrakter. For meny: identitet, kilde, aktualitet, korrekt restaurantkobling, koordinater ved endring, arkiv-/indeksintegritet. For media: bevar original, dokumenter kilde/bruksgrunnlag, integritet og riktig restaurantkobling; illustrasjon merkes. For oversettelser: dekning, semantikk, mengder, fallback og skjema. For kode: eksisterende pnpm lint/typecheck/test/build etter påvirkning og obligatoriske gates.
Civication/Finn Fauna: egne domeneadaptere der de faktisk ligger, med eksisterende simulerings-/arts- og illustrasjonskontrakter. FootballManager, Paradisavisa, akademiene og øvrige repos: kartlegg eksisterende krav før innføring.
 
## Teknisk håndheving og endringsstyring
Innfør i tre trinn: (A) dokumentasjon + AGENTS-referanse, (B) komplett register og eksisterende workflow/required-check-inventar, (C) PR med risikobasert routing og stabilt aggregert gate-signal, verifisert på K0–K4, inkludert negativ test og kø/avbrudd. Ikke endre required checks før ny gate er bevist og migrasjonen godkjent. Dokumentet alene håndhever arbeidsregler, ikke GitHub-innstillinger. Før endring av standard: oppdater versjon, begrunnelse, berørte adaptere og migrasjonsplan. Ikke bruk uverifiserte statuspåstander.
