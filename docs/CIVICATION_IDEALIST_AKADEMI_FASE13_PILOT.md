# Samfunnsakademiet – fase 13, avgrenset vertspilot

Åpne `Civication.html?civicationAcademyPilot=1` i en utviklings-/preview-instans. Piloten legges under Min dag, ikke i aktiv fasemail. Ingen innlasting av pilotinnhold i UI uten flagget. Modul MOD-0001 / SAM-0001 fra fase 12, TEST-0001–TEST-0003. Innhold og fasit er klientdata, kun egnet for øving.

Lagrer forsøk under `academy_practice_v1` i eksisterende CivicationState via getState/setState. Kun svar og forsøks-ID lagres; poeng beregnes ved lesing. Ingen nye lagringsnøkler. Lokalt resultat er ikke autoritativt og gir ikke skills, jobbtilgang, sertifikat, samlekort, valuta, besøk eller tid. Eksisterende skybackup kan omfatte spilltilstanden; kontoovergang, samtidige faner, restart og faktisk skysynkronisering er ikke testet.

## Kontroll og samordning
- `node tests/civication-academy-pilot.test.js`: 14 isolerte logikkontroller og seks invariantsjekker med den faktiske CivicationState-koden og simulert localStorage.
- 14 logikkontroller kjørt mot tilbakehentet GitHub-kode i isolert JavaScript; de seks vertsinvariantene kontrollert på samme måte. Node/CI, DOM/nettleser og fysisk iPad er ikke kjørt.
- Endrer ikke kalender, DayProgression, sosialmotor, lommebok, skillmotor eller History Go. Aktiv fasemail er uendret.
- #7709 og #7740 har pågående Civication-arbeid; #7740 berører Civication.html. Avklar retarget/merge med denne grenen før aktivering. Ikke start ekstra full-CI manuelt.

## Gjenstående produksjonsport
1. Kontroller flagget, DOM, rollebytte, restart, kontoovergang, skysave og Min dag på mobil/iPad; avklar hvilken gren som eier HTML.
2. Integrer autorisert studieaktivitet med eksisterende kalender og avtaler; ingen tidsreservasjon i pilot.
3. Serverbasert innlogget, atomisk, idempotent vurdering og migrering før ekte kompetanseprogresjon; ikke stol på klientscore.
4. Importer hele fase 12-katalogen (175 moduler, 1113 spørsmål) og beskytt fasiten for autoritativ vurdering.
5. Samordne eksisterende yrkeskompetanse, faktiske steds- og person-ID-er, kildebelagte NOK-referanser og spillbare institusjoner.
