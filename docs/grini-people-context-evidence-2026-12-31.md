# Grini People – to kildebelagte stedstekster

**Avgrensning:** To allerede tilknyttede personer, ingen nye identiteter eller endring av canonical personprofil, sted, quiz, besøk, GPS, adgang eller bilder. K3 avgrenset presentasjonsendring i delt runtime; K4 kontrollomfang på grunn av nytt regresjonssteg i eksisterende Grini-gate. Ingen eksisterende kontroller fjernet; ingen endring av branch protection eller required checks.

## Reprodusert problem
PR #9000 faktisk nettleserartefakt 18328323143, SHA-256 f30939e5646be453c787815abb58b0de804aa6e705337ed4d9e08c22366ade0d, viste Einar Gerhardsens Høyblokka-tekst og 1958, samt Frode Rinnans Hammersborg-tekst og 1964, i Grinis People-popup. Bildene og identitetene var korrekte. Canonical profilene har primærstedsspesifikke korte tekster; disse skal beholdes på sine respektive primærsteder. Begge er allerede knyttet til Grini. Den tidligere runtime-pakken hadde ingen kuraterte relasjoner her.

## Kildemapping
| Person/relasjon | Korttekst | Belagt kilde og lokalisering |
|---|---|---|
| Einar Gerhardsen, rel_grini_einar_gerhardsen_fangenskap | Satt på Grini fra 1944 til frigjøringen i 1945. | [Stortingets biografi](https://stortinget.no/no/Representanter-og-komiteer/Representantene/Representant/?perid=EIGE), Utdanning og yrkeserfaring → Annen aktivitet, fangenskap på Grini 1944–45; [Stortingets samlingsregjering](https://www.stortinget.no/no/Stortinget-og-demokratiet/Historikk/andre_verdenskrig/samlingsregjeringen/) bekrefter Grini og Sachsenhausen. |
| Frode Rinnan, rel_grini_frode_rinnan_fangenskap | Arkitekt som var fange på Grini i 1941–42 og på nytt i 1943. | [Norsk digitalt fangearkiv 1940–45](https://www.fanger.no/persons/23330), yrke og tidslinje, første Grini-opphold juli 1941–mai 1942, andre august–september 1943. [Norsk biografisk leksikon/SNL](https://snl.no/Frode_Rinnan), krigsårene. Dokumentert to opphold; ingen påstand om sammenhengende Grini-fangenskap. |

Kildene direkte lest 31.12.2026. Stortingets og fange­arkivets faktiske weboppføringer er avgrenset til relevant fangenskap; øvrige personopplysninger og fotografier gjenbrukes uendret. Norsk original og portugisisk variant benytter eksisterende kildesnapshot-bundet lokalisering; øvrige språk beholder eksisterende fallback. Eksakte datoer som kildene ikke entydig samordner, benyttes ikke.

## Presentasjonskontrakt
Samme canonical personkort med samme identitet, portrett og klikknavigasjon. Kun en eksakt, entydig, kildebelagt opt-in relasjon vises på sitt sted; usikker, manglende, utdatert eller migrert relasjon skal ikke endre andre kort. Ingen primærstedsår ved observasjon av kontekstspesifikk tekst. Generert runtime skal kun endre de to relasjonene i Grinis payload. Ny faktisk nettleserkontroll må bevise begge synlige radene på desktop og mobil, uten dobbel relasjonsseksjon men med begge canonical kildelenkene. Alle 70 spørsmål per viewport og de tidligere staging-/Knowledge-kontrollene forblir obligatoriske.
