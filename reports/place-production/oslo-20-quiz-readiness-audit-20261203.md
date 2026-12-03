# Oslo – quizrevisjon for 20 historiske stedspakker

Status: redaksjonell inventering, ikke runtime-godkjenning.

Grunnlag: stedspakkene på c9212051a81bf91211dce91c864741186424dd47, quizmanifest og quizfiler på main 20ae582fe7df3c6d3526de8df7494015372a4ca5. De 170 readiness-spørsmålene er kildekoblet; tekstlikhet mellom spørsmål/fasit er kun et hjelpemiddel, ikke en semantisk godkjenning. Ingen quiz-, Knowledge- eller set-ID er endret.

| Sted | Hovedfil under data/quiz/by/ | Spørsmålsrader | Readiness | Prioritet |
|---|---|---:|---:|---|
| Tøyen torg | toyen_torg_sets.json | 28 | 8 | Behold 4x7; sjekk lysmaster og teglgulv |
| Helsfyr | helsfyr_sets.json | 28 | 8 | Alle åtte readiness-spørsmål har eksakt samsvar; behold |
| St. Hanshaugen | st_hanshaugen_park_sets.json | 42 | 8 | Konkret parkhistorie; vurder navn, plantingen, reservoar og værvarsling |
| Helgesens gate | grunerlokka_helgesens_tm_sets_merged.json | 10 | 8 | P1: stedsspesifikk bokhandelshistorie; dobbel registrering |
| Bjørvika | bjorvika_sets.json | 56 | 10 | Behold Snøhetta/Herreros-fakta; vurder øvrig dekning |
| Kampen kirke | kampen_kirke_sets.json | 36 | 10 | Behold arkitekt, innvielse og altertavle; vurder øvrig dekning |
| Oslo S | oslo_s_sets.json | 42 | 10 | Prioriter tunnel, bevaring og byggetrinn |
| Ring 3 | ring_3_sets.json | 42 | 10 | Prioriter trase og historiske veianlegg |
| Bispelokket | bispelokket_sets.json | 35 | 8 | P1: konkret historie og fasitfordeling |
| Grønland Basar | gronland_basarene_sets.json | 42 | 8 | P1: skill kjøpesenter fra tidligere politistasjon |
| Rådhusplassen | radhusplassen_sets.json | 35 | 8 | Bevar skille mellom 1990 og 1994 |
| Torggata | torggata_sets.json | 35 | 10 | Avklar legacyfil før endring |
| Aker Brygge | aker_brygge_sets.json | 56 | 8 | Behold dokumenterte verftsfakta; vurder ny dekning |
| Karl Johan | karl_johans_gate_sets.json | 42 | 8 | Behold Slotsveien og navneåret; vurder ny dekning |
| Majorstuen | majorstua_sets.json | 44 | 8 | P1: konkret stasjonshistorie og fasitfordeling |
| Vulkan | vulkan_energisentral_sets.json | 15 | 8 | P1: tekniske tall ved åpningen, fasitfordeling |
| Bogstadveien | bogstadveien_sets.json | 56 | 8 | Behold eksisterende balansert 8x7; vurder ny dekning |
| Jernbanetorget | jernbanetorget_sets.json | 42 | 8 | P1: konkrete historiske spørsmål og fasitfordeling |
| Oslo bussterminal | oslo_bussterminal_sets_merged.json | 15 | 8 | P1: konkrete Galleri Oslo-fakta og fasitfordeling |
| Tigeren | tigeren_sets.json | 45 | 8 | P1: behold kunstner/materiale/giver; vurder diktet og fasitfordeling |

Sum hovedfiler: 746 spørsmålsrader. I tillegg grunerlokka_sets.json (42) og torggata_sets_merged.json (30); totalt 818 rader i 22 inspiserte filer. Dette er ikke antall unike aktive spillspørsmål: resolver og deduplisering er ikke kontrollert. Helgesens gate har to set-registrerte filer i quizmanifestet, begge med targetId grunerlokka_helgesens_tm. Torggatas merged-fil ligger også i manifestets files-liste; canonical fagmanifest peker på torggata_sets.json.

## Fasitfordeling
Bekreftet alle answerIndex=0 i ni filer: bispelokket_sets (35), gronland_basarene_sets (42), majorstua_sets (44), vulkan_energisentral_sets (15), jernbanetorget_sets (42), oslo_bussterminal_sets_merged (15), tigeren_sets (45), grunerlokka_sets (42), torggata_sets_merged (30). Til sammen 310 rader. Ikke anta at klienten viser lagret rekkefølge; kontroller eventuell stokking og identitets-/progresjonskontrakt før endring. Bogstadveien har 19/19/18.

## Helgesens gate: avgrenset neste produksjon
Den 10-spørsmåls stedsspesifikke filen dekker allerede utparsellering, bygningstype og Max Manus' samband. De nye readiness-fakta om arkitekten Eilert Paulsen, byggeåret 1900, bokhandlerbrødrene Birger og Oskar Halvorsen, Barneboka, Karius og Baktus, antikvariatet og Snorres boktrykkeri må vurderes for konkret stedsspesifikk dekning. Eksisterende ti spørsmål er ikke uten videre erstattbare: bevar semantisk identitet for gjenbrukte ID-er. Arkiver utgående spørsmål med originale quiz- og Knowledge-ID-er etter canonical migreringsprosedyre; nye faktakjerner får nye ID-er. Avklar først hvilken av de to registrerte filene resolver bruker. Ikke skriv over en historisk Knowledge-enhet med en ny betydning.

## Gjenstående før quizaktivering
1. Les gjeldende quizstandard, resolver og ID-/progresjonskontrakt.
2. For hvert sted sammenhold alle aktive spørsmåls faktakjerner med artikkel, claims og egne quizkilder; registrer behold/omformuler/arkiver/ny. Eksakt samsvar er ikke nødvendig, og manglende tekstsamsvar beviser ikke manglende faglig dekning.
3. Utarbeid kildekoblede alternativer, fasit og forklaringer med normalåpning og passende profil. Unngå årstallsovervekt.
4. Synkroniser QuizCard og Knowledge med canonical byggere når migreringen er klar; ingen parallelle, tunge testløp.
5. Oversettelser, runtime-paritet og faktisk publisering gjenstår.

Den samlede stedspakkeintegreringen (Actions 47222696517) sto i kø ved gjennomgangen. Rapporten endrer ingen runtime-data og er ikke en godkjenning for merge.
